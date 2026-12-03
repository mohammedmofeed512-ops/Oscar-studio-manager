import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import { createServer as createViteServer } from 'vite';
import { getAll, getOne, run, rawQuery, withTransaction, initSchema, closeDb, dbKind } from './pgdb.js';
import os from 'os';
import { registerWeddingRoutes, initWeddingsSchema } from './weddings.js';
import { registerAcademyRoutes, initAcademySchema } from './academy.js';
import { registerProductionRoutes, initProductionSchema } from './production.js';
import { registerFinanceRoutes, initFinanceSchema, DEPT_SQL } from './finance.js';
import { registerInstallRoutes } from './install.js';
import { registerRemoteAccess, startTunnel, stopTunnel } from './remote.js';
import { cloudStatus, syncNow, listCloudSnapshots, restoreFromCloud, startCloudSync } from './cloudSync.js';
import path from 'path';
import { fileURLToPath } from 'url';
import twilio from 'twilio';
import cron from 'node-cron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let twilioClient: twilio.Twilio | null = null;
function getTwilioClient() {
  if (!twilioClient && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  }
  return twilioClient;
}

async function sendWhatsAppNotification(message: string) {
  const client = getTwilioClient();
  if (!client || !process.env.TWILIO_WHATSAPP_NUMBER || !process.env.TWILIO_TO_NUMBER) {
    console.warn('Twilio not configured, skipping WhatsApp notification');
    return;
  }
  try {
    await client.messages.create({
      body: message,
      from: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
      to: `whatsapp:${process.env.TWILIO_TO_NUMBER}`,
    });
  } catch (error) {
    console.error('Error sending WhatsApp notification:', error);
  }
}

const TABLES_FOR_BACKUP = [
  'projects', 'tasks', 'team', 'expenses', 'goals',
  'evaluations', 'trainee_evaluations', 'notifications',
  'project_updates', 'project_items', 'marketing_strategies',
  'sponsored_ads', 'reels_schedule', 'tasbeeh_records',
  'login_streaks', 'user_badges', 'user_selected_badges',
  'admin_evaluations', 'company_feedback',
  'equipment', 'wedding_bookings', 'wedding_crew', 'wedding_equipment', 'wedding_payments', 'wedding_archives', 'wedding_archive_items', 'wedding_archive_checks',
  'academy_courses', 'academy_sections', 'academy_students', 'academy_payments', 'academy_costs',
  'academy_addons', 'academy_student_addons', 'recorded_courses', 'recorded_sales', 'recorded_marketing',
  'social_accounts', 'social_stats', 'prod_clients', 'prod_jobs', 'prod_job_payments'
];

async function createBackup(type: string, label?: string) {
  try {
    const data: Record<string, any[]> = {};
    for (const table of TABLES_FOR_BACKUP) {
      try {
        const rows = await getAll(`SELECT * FROM ${table}`);
        if (table === 'team') {
          data[table] = rows.map((r: any) => { const { password, ...rest } = r; return rest; });
        } else {
          data[table] = rows;
        }
      } catch { data[table] = []; }
    }
    data._export_date = [{ date: new Date().toISOString() }];
    const json = JSON.stringify(data);
    const sizeBytes = Buffer.byteLength(json, 'utf8');
    await run(
      `INSERT INTO studio_backups (backup_type, label, data, size_bytes) VALUES (?, ?, ?, ?)`,
      [type, label || null, json, sizeBytes]
    );
    console.log(`[Backup] ${type} backup created (${Math.round(sizeBytes / 1024)}KB)`);
    await cleanOldBackups(type);
  } catch (err) {
    console.error(`[Backup] Failed to create ${type} backup:`, err);
  }
}

async function cleanOldBackups(type: string) {
  const limits: Record<string, number> = { daily: 30, weekly: 52, monthly: 24, yearly: 999, manual: 50 };
  const limit = limits[type] || 30;
  await rawQuery(`
    DELETE FROM studio_backups
    WHERE backup_type = $1
      AND id NOT IN (
        SELECT id FROM studio_backups
        WHERE backup_type = $1
        ORDER BY created_at DESC
        LIMIT $2
      )
  `, [type, limit]);
}

function setupBackupSchedule() {
  cron.schedule('0 2 * * *', () => createBackup('daily'), { timezone: process.env.TZ || 'Asia/Gaza' });
  cron.schedule('0 3 * * 0', () => createBackup('weekly'), { timezone: process.env.TZ || 'Asia/Gaza' });
  cron.schedule('0 4 1 * *', () => createBackup('monthly'), { timezone: process.env.TZ || 'Asia/Gaza' });
  cron.schedule('0 5 1 1 *', () => createBackup('yearly'), { timezone: process.env.TZ || 'Asia/Gaza' });
  console.log('[Backup] Scheduled: daily 2AM, weekly Sun 3AM, monthly 1st 4AM, yearly Jan1 5AM');
}

const BADGE_RULES: Record<string, (stats: any) => boolean> = {
  'streak_7': (s) => s.maxStreak >= 7,
  'streak_15': (s) => s.maxStreak >= 15,
  'streak_30': (s) => s.maxStreak >= 30,
  'streak_60': (s) => s.maxStreak >= 60,
  'first_task': (s) => s.completedTasks >= 1,
  'tasks_10': (s) => s.completedTasks >= 10,
  'tasks_30': (s) => s.completedTasks >= 30,
  'tasks_50': (s) => s.completedTasks >= 50,
  'tasks_100': (s) => s.completedTasks >= 100,
  'tasbeeh_7': (s) => s.tasbeehCompletions >= 7,
  'tasbeeh_30': (s) => s.tasbeehCompletions >= 30,
  'tasbeeh_100': (s) => s.tasbeehCompletions >= 100,
  'points_50': (s) => s.tasbeehPoints >= 50,
  'points_200': (s) => s.tasbeehPoints >= 200,
  'points_500': (s) => s.tasbeehPoints >= 500,
  'projects_10': (s) => s.projectCount >= 10,
};

async function checkAndAwardBadges(userId: number | string) {
  const maxStreakRow = await getOne('SELECT MAX(streak_count) as val FROM login_streaks WHERE user_id = ?', [userId]);
  const completedTasksRow = await getOne("SELECT COUNT(*) as val FROM tasks WHERE assigned_to = ? AND status = 'done'", [userId]);
  const tasbeehCompletionsRow = await getOne('SELECT COUNT(*) as val FROM tasbeeh_records WHERE user_id = ? AND completed = 1', [userId]);
  const tasbeehPointsRow = await getOne('SELECT COALESCE(SUM(points_earned), 0) as val FROM tasbeeh_records WHERE user_id = ?', [userId]);
  const projectCountRow = await getOne("SELECT COUNT(DISTINCT project_id) as val FROM tasks WHERE assigned_to = ? AND status = 'done'", [userId]);

  const stats = {
    maxStreak: maxStreakRow?.val || 0,
    completedTasks: completedTasksRow?.val || 0,
    tasbeehCompletions: tasbeehCompletionsRow?.val || 0,
    tasbeehPoints: tasbeehPointsRow?.val || 0,
    projectCount: projectCountRow?.val || 0,
  };

  const today = new Date().toISOString().split('T')[0];
  const earnedBadges = await getAll('SELECT badge_id FROM user_badges WHERE user_id = ?', [userId]);
  const earnedSet = new Set(earnedBadges.map((b: any) => b.badge_id));

  for (const [badgeId, checkFn] of Object.entries(BADGE_RULES)) {
    if (!earnedSet.has(badgeId) && checkFn(stats)) {
      try {
        await rawQuery(
          'INSERT INTO user_badges (user_id, badge_id, earned_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [userId, badgeId, today]
        );
      } catch {}
    }
  }
  return getAll('SELECT * FROM user_badges WHERE user_id = ? ORDER BY earned_at DESC', [userId]);
}

const errorLog: { time: string; path: string; method: string; message: string; stack?: string }[] = [];
function logError(method: string, path: string, err: any) {
  const entry = {
    time: new Date().toISOString(),
    method,
    path,
    message: err?.message || String(err),
    stack: err?.stack?.split('\n').slice(0, 3).join(' | ')
  };
  errorLog.unshift(entry);
  if (errorLog.length > 100) errorLog.pop();
  console.error(`[ERROR] ${method} ${path}:`, err?.message || err);
}

async function startServer() {
  await initSchema();
  await initWeddingsSchema((sql) => rawQuery(sql));
  await initAcademySchema((sql) => rawQuery(sql));
  await initProductionSchema((sql) => rawQuery(sql));
  await initFinanceSchema((sql) => rawQuery(sql));
  const app = express();
  const PORT = parseInt(process.env.PORT || '5000', 10);
  app.use(compression());
  registerRemoteAccess(app);
  app.use(express.json());

  // --- Projects ---
  app.get('/api/projects', async (req, res) => {
    try {
      const projects = await getAll(`
        SELECT p.*,
          COUNT(t.id) as total_tasks,
          SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END) as completed_tasks
        FROM projects p
        LEFT JOIN tasks t ON p.id = t.project_id
        GROUP BY p.id
        ORDER BY p.date DESC
      `);
      res.json(projects);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/projects', async (req, res) => {
    try {
      const { title, type, client, status, date, budget, description, created_by, category, partner_id, account_manager_id, partner_policy, partner_package } = req.body;
      const result = await run(
        'INSERT INTO projects (title, type, client, status, date, budget, description, created_by, category, partner_id, account_manager_id, partner_policy, partner_package) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [title, type, client, status || 'pending', date, budget, description, created_by, category || 'piecework', partner_id || null, account_manager_id || null, partner_policy || null, partner_package || null]
      );
      const projectId = result.id;
      const effectiveCategory = category || 'piecework';
      if (budget && budget > 0 && effectiveCategory !== 'piecework') {
        await run(
          'INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
          [`إيرادات مشروع: ${title} [مشروع: ${projectId}]`, budget, 'إيرادات_مشروع', date || new Date().toISOString().slice(0, 10), projectId, 'نظام تلقائي']
        );
      }
      res.json({ id: projectId });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/projects/:id', async (req, res) => {
    try {
      const project = await getOne('SELECT * FROM projects WHERE id = ?', [req.params.id]);
      if (project) res.json(project);
      else res.status(404).json({ error: 'Project not found' });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.put('/api/projects/:id', async (req, res) => {
    try {
      const current = await getOne('SELECT * FROM projects WHERE id = ?', [req.params.id]);
      if (!current) return res.status(404).json({ error: 'Project not found' });
      const b = req.body;
      const newBudget = b.budget ?? current.budget;
      const newCategory = b.category ?? current.category ?? 'piecework';
      const newTitle = b.title ?? current.title;
      const newDate = b.date ?? current.date;
      await run(
        'UPDATE projects SET title = ?, type = ?, client = ?, status = ?, date = ?, budget = ?, description = ?, category = ?, partner_id = ?, account_manager_id = ?, partner_policy = ?, partner_package = ?, payment_status = ? WHERE id = ?',
        [newTitle, b.type ?? current.type, b.client ?? current.client, b.status ?? current.status,
          newDate, newBudget, b.description ?? current.description,
          newCategory, b.partner_id ?? current.partner_id ?? null,
          b.account_manager_id ?? current.account_manager_id ?? null,
          b.partner_policy ?? current.partner_policy ?? null,
          b.partner_package ?? current.partner_package ?? null,
          b.payment_status ?? current.payment_status ?? 'unpaid',
          req.params.id]
      );
      if (newCategory !== 'piecework' && newBudget && newBudget > 0) {
        const existingIncome = await getOne("SELECT id FROM expenses WHERE category = 'إيرادات_مشروع' AND title LIKE ?", [`%[مشروع: ${req.params.id}]%`]);
        if (existingIncome) {
          await run('UPDATE expenses SET title = ?, amount = ?, date = ? WHERE id = ?',
            [`إيرادات مشروع: ${newTitle} [مشروع: ${req.params.id}]`, newBudget, newDate || new Date().toISOString().slice(0, 10), existingIncome.id]);
        } else {
          await run('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
            [`إيرادات مشروع: ${newTitle} [مشروع: ${req.params.id}]`, newBudget, 'إيرادات_مشروع', newDate || new Date().toISOString().slice(0, 10), req.params.id, 'نظام تلقائي']);
        }
      } else {
        await run("DELETE FROM expenses WHERE category = 'إيرادات_مشروع' AND title LIKE ?", [`%[مشروع: ${req.params.id}]%`]);
      }
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.delete('/api/projects/:id', async (req, res) => {
    try {
      const projectId = req.params.id;
      await withTransaction(async (client) => {
        await client.query('DELETE FROM tasks WHERE project_id = $1', [projectId]);
        await client.query('DELETE FROM expenses WHERE project_id = $1', [projectId]);
        await client.query('DELETE FROM project_updates WHERE project_id = $1', [projectId]);
        await client.query('DELETE FROM project_items WHERE project_id = $1', [projectId]);
        await client.query('DELETE FROM marketing_strategies WHERE project_id = $1', [projectId]);
        await client.query('DELETE FROM sponsored_ads WHERE project_id = $1', [projectId]);
        await client.query('DELETE FROM reels_schedule WHERE project_id = $1', [projectId]);
        await client.query('DELETE FROM projects WHERE id = $1', [projectId]);
      });
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Failed to delete project' }); }
  });

  // --- Project Updates ---
  app.get('/api/projects/:id/updates', async (req, res) => {
    try {
      const updates = await getAll('SELECT * FROM project_updates WHERE project_id = ? ORDER BY created_at DESC', [req.params.id]);
      res.json(updates);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/projects/:id/updates', async (req, res) => {
    try {
      const { content, created_by } = req.body;
      const result = await run(
        'INSERT INTO project_updates (project_id, content, created_at, created_by) VALUES (?, ?, ?, ?)',
        [req.params.id, content, new Date().toISOString(), created_by]
      );
      res.json({ id: result.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/updates/recent', async (req, res) => {
    try {
      const updates = await getAll(`
        SELECT u.*, p.title as project_title
        FROM project_updates u
        JOIN projects p ON u.project_id = p.id
        ORDER BY u.created_at DESC
        LIMIT 5
      `);
      res.json(updates);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Project Items ---
  app.get('/api/projects/:id/items', async (req, res) => {
    try {
      const items = await getAll('SELECT * FROM project_items WHERE project_id = ? ORDER BY created_at ASC', [req.params.id]);
      res.json(items);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/projects/:id/items', async (req, res) => {
    try {
      const { name, price, is_paid } = req.body;
      const result = await run(
        'INSERT INTO project_items (project_id, name, price, is_paid, created_at) VALUES (?, ?, ?, ?, ?)',
        [req.params.id, name, price || 0, is_paid ? 1 : 0, new Date().toISOString()]
      );
      const itemId = result.id;
      if (is_paid && price > 0) {
        const project = await getOne('SELECT title FROM projects WHERE id = ?', [req.params.id]);
        const projectTitle = project ? project.title : '';
        await run(
          'INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
          [`إيرادات قطعة: ${name} — ${projectTitle} [قطعة: ${itemId}]`, price, 'إيرادات_مهمة', new Date().toISOString().split('T')[0], req.params.id, 'نظام تلقائي']
        );
      }
      res.json({ id: itemId });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.put('/api/project-items/:id', async (req, res) => {
    try {
      const { name, price, is_paid } = req.body;
      const currentItem = await getOne('SELECT * FROM project_items WHERE id = ?', [req.params.id]);
      if (!currentItem) return res.status(404).json({ error: 'Item not found' });
      const wasPaid = currentItem.is_paid === 1;
      const nowPaid = is_paid ? true : false;
      await run('UPDATE project_items SET name = ?, price = ?, is_paid = ? WHERE id = ?', [name, price, nowPaid ? 1 : 0, req.params.id]);
      const project = await getOne('SELECT title FROM projects WHERE id = ?', [currentItem.project_id]);
      const projectTitle = project ? project.title : '';
      const itemDate = new Date().toISOString().split('T')[0];
      if (!wasPaid && nowPaid && price > 0) {
        await run('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
          [`إيرادات قطعة: ${name} — ${projectTitle} [قطعة: ${req.params.id}]`, price, 'إيرادات_مهمة', itemDate, currentItem.project_id, 'نظام تلقائي']);
      } else if (wasPaid && !nowPaid) {
        await run("DELETE FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?", [`%[قطعة: ${req.params.id}]%`]);
      } else if (wasPaid && nowPaid) {
        const existingRec = await getOne("SELECT id FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?", [`%[قطعة: ${req.params.id}]%`]);
        if (existingRec) {
          if (price > 0) {
            await run('UPDATE expenses SET title = ?, amount = ? WHERE id = ?',
              [`إيرادات قطعة: ${name} — ${projectTitle} [قطعة: ${req.params.id}]`, price, existingRec.id]);
          } else {
            await run('DELETE FROM expenses WHERE id = ?', [existingRec.id]);
          }
        } else if (price > 0) {
          await run('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
            [`إيرادات قطعة: ${name} — ${projectTitle} [قطعة: ${req.params.id}]`, price, 'إيرادات_مهمة', itemDate, currentItem.project_id, 'نظام تلقائي']);
        }
      }
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.delete('/api/project-items/:id', async (req, res) => {
    try {
      await run("DELETE FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?", [`%[قطعة: ${req.params.id}]%`]);
      await run('DELETE FROM project_items WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Tasks ---
  app.get('/api/tasks', async (req, res) => {
    try {
      const tasks = await getAll(`
        SELECT tasks.*, projects.title as project_title, projects.partner_id, projects.category as project_category,
               team.name as assignee_name, supervisor.name as supervisor_name,
               project_items.name as project_item_name, project_items.price as project_item_price
        FROM tasks
        LEFT JOIN projects ON tasks.project_id = projects.id
        LEFT JOIN team ON tasks.assigned_to = team.id
        LEFT JOIN team as supervisor ON tasks.supervisor_id = supervisor.id
        LEFT JOIN project_items ON tasks.project_item_id = project_items.id
        ORDER BY tasks.due_date ASC
      `);
      res.json(tasks);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/tasks', async (req, res) => {
    try {
      const { title, project_id, assigned_to, priority, status, due_date, created_by, description, service_name, service_price, content_text, caption, hashtags, publish_accounts, supervisor_id, client_approval, content_type, pieces_count, project_item_id, participating_trainees } = req.body;
      const result = await run(
        'INSERT INTO tasks (title, project_id, assigned_to, priority, status, due_date, created_by, description, service_name, service_price, content_text, caption, hashtags, publish_accounts, supervisor_id, client_approval, content_type, pieces_count, project_item_id, participating_trainees) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [title, project_id || null, assigned_to || null, priority, status || 'todo', due_date, created_by, description, service_name || null, service_price || null, content_text || null, caption || null, hashtags || null, publish_accounts || null, supervisor_id || null, client_approval || 'pending', content_type || null, pieces_count || 1, project_item_id || null, participating_trainees ? JSON.stringify(participating_trainees) : null]
      );
      res.json({ id: result.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.put('/api/tasks/:id', async (req, res) => {
    try {
      const currentTask = await getOne('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
      if (!currentTask) return res.status(404).json({ error: 'Task not found' });
      const b = req.body;
      const safeNum = (val: any, fallback: any) => (val !== undefined && val !== null && val !== '') ? Number(val) : fallback;
      let ptVal = currentTask.participating_trainees;
      if (b.participating_trainees !== undefined) {
        ptVal = Array.isArray(b.participating_trainees) ? JSON.stringify(b.participating_trainees) : b.participating_trainees;
      }
      await run(
        'UPDATE tasks SET title = ?, project_id = ?, assigned_to = ?, priority = ?, status = ?, due_date = ?, description = ?, service_name = ?, service_price = ?, content_text = ?, caption = ?, hashtags = ?, publish_accounts = ?, supervisor_id = ?, client_approval = ?, content_type = ?, pieces_count = ?, project_item_id = ?, participating_trainees = ? WHERE id = ?',
        [b.title ?? currentTask.title, safeNum(b.project_id, currentTask.project_id), safeNum(b.assigned_to, currentTask.assigned_to),
          b.priority ?? currentTask.priority, b.status ?? currentTask.status, b.due_date ?? currentTask.due_date,
          b.description ?? currentTask.description, b.service_name ?? currentTask.service_name,
          safeNum(b.service_price, currentTask.service_price ?? null), b.content_text ?? currentTask.content_text,
          b.caption ?? currentTask.caption, b.hashtags ?? currentTask.hashtags,
          b.publish_accounts ?? currentTask.publish_accounts, safeNum(b.supervisor_id, currentTask.supervisor_id ?? null),
          b.client_approval ?? currentTask.client_approval ?? 'pending', b.content_type ?? currentTask.content_type,
          safeNum(b.pieces_count, currentTask.pieces_count ?? 1), safeNum(b.project_item_id, currentTask.project_item_id ?? null),
          ptVal, req.params.id]
      );
      const newStatus = b.status ?? currentTask.status;
      if (currentTask.status !== 'done' && newStatus === 'done') {
        sendWhatsAppNotification(`تم إنجاز المهمة: ${b.title ?? currentTask.title}`);
        const taskTitle = b.title ?? currentTask.title;
        const taskPrice = b.service_price ?? currentTask.service_price;
        const taskProjectId = b.project_id ?? currentTask.project_id;
        const taskDate = b.due_date ?? currentTask.due_date ?? new Date().toISOString().slice(0, 10);
        const taskAssignedTo = b.assigned_to ?? currentTask.assigned_to;
        if (taskPrice && taskPrice > 0 && taskAssignedTo) {
          const assignedMember = await getOne('SELECT name, contract_type FROM team WHERE id = ?', [taskAssignedTo]);
          if (assignedMember && assignedMember.contract_type === 'piecework') {
            const existingCost = await getOne("SELECT id FROM expenses WHERE category = 'تكلفة_مهمة' AND title LIKE ?", [`%[تكلفة_مهمة: ${currentTask.id}]%`]);
            if (!existingCost) {
              await run('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
                [`تكلفة تنفيذ: ${taskTitle} — ${assignedMember.name} [تكلفة_مهمة: ${currentTask.id}]`, taskPrice, 'تكلفة_مهمة', taskDate, taskProjectId || null, 'نظام تلقائي']);
            }
          }
        }
        if (taskPrice && taskPrice > 0) {
          const existing = await getOne('SELECT id FROM expenses WHERE category = $1 AND title LIKE $2', ['إيرادات_مهمة', `%[مهمة: ${currentTask.id}]%`]);
          if (!existing) {
            await run('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
              [`إيرادات مهمة: ${taskTitle} [مهمة: ${currentTask.id}]`, taskPrice, 'إيرادات_مهمة', taskDate, taskProjectId || null, 'نظام تلقائي']);
          }
        }
      }
      if (currentTask.status === 'done' && newStatus !== 'done') {
        await run("DELETE FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?", [`%[مهمة: ${currentTask.id}]%`]);
        await run("DELETE FROM expenses WHERE category = 'تكلفة_مهمة' AND title LIKE ?", [`%[تكلفة_مهمة: ${currentTask.id}]%`]);
      }
      if (currentTask.status === 'done' && newStatus === 'done') {
        const updatedTitle = b.title ?? currentTask.title;
        const updatedPrice = b.service_price ?? currentTask.service_price;
        const updatedDate = b.due_date ?? currentTask.due_date ?? new Date().toISOString().slice(0, 10);
        const existingRec = await getOne("SELECT id FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?", [`%[مهمة: ${currentTask.id}]%`]);
        if (existingRec && updatedPrice && updatedPrice > 0) {
          await run('UPDATE expenses SET title = ?, amount = ?, date = ? WHERE id = ?',
            [`إيرادات مهمة: ${updatedTitle} [مهمة: ${currentTask.id}]`, updatedPrice, updatedDate, existingRec.id]);
        }
        const updatedAssignedTo = b.assigned_to ?? currentTask.assigned_to;
        const existingCostRec = await getOne("SELECT id FROM expenses WHERE category = 'تكلفة_مهمة' AND title LIKE ?", [`%[تكلفة_مهمة: ${currentTask.id}]%`]);
        let shouldHaveCost = false;
        let costMemberName = '';
        if (updatedAssignedTo && updatedPrice && updatedPrice > 0) {
          const mem = await getOne('SELECT name, contract_type FROM team WHERE id = ?', [updatedAssignedTo]);
          if (mem && mem.contract_type === 'piecework') { shouldHaveCost = true; costMemberName = mem.name; }
        }
        if (shouldHaveCost && existingCostRec) {
          await run('UPDATE expenses SET title = ?, amount = ?, date = ? WHERE id = ?',
            [`تكلفة تنفيذ: ${updatedTitle} — ${costMemberName} [تكلفة_مهمة: ${currentTask.id}]`, updatedPrice, updatedDate, existingCostRec.id]);
        } else if (shouldHaveCost && !existingCostRec) {
          await run('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
            [`تكلفة تنفيذ: ${updatedTitle} — ${costMemberName} [تكلفة_مهمة: ${currentTask.id}]`, updatedPrice, 'تكلفة_مهمة', updatedDate, (b.project_id ?? currentTask.project_id) || null, 'نظام تلقائي']);
        } else if (!shouldHaveCost && existingCostRec) {
          await run('DELETE FROM expenses WHERE id = ?', [existingCostRec.id]);
        }
      }
      res.json({ success: true });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
  });

  app.delete('/api/tasks/:id', async (req, res) => {
    try {
      await run("DELETE FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?", [`%[مهمة: ${req.params.id}]%`]);
      await run("DELETE FROM expenses WHERE category = 'تكلفة_مهمة' AND title LIKE ?", [`%[تكلفة_مهمة: ${req.params.id}]%`]);
      await run('DELETE FROM tasks WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Marketing Strategies ---
  app.get('/api/projects/:id/marketing-strategies', async (req, res) => {
    try {
      const strategies = await getAll('SELECT * FROM marketing_strategies WHERE project_id = ? ORDER BY created_at DESC', [req.params.id]);
      res.json(strategies);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/projects/:id/marketing-strategies', async (req, res) => {
    try {
      const { title, content } = req.body;
      const result = await run('INSERT INTO marketing_strategies (project_id, title, content, created_at) VALUES (?, ?, ?, ?)',
        [req.params.id, title, content, new Date().toISOString()]);
      res.json({ id: result.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.put('/api/marketing-strategies/:id', async (req, res) => {
    try {
      const { title, content } = req.body;
      await run('UPDATE marketing_strategies SET title = ?, content = ? WHERE id = ?', [title, content, req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.delete('/api/marketing-strategies/:id', async (req, res) => {
    try {
      await run('DELETE FROM marketing_strategies WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Sponsored Ads ---
  app.get('/api/projects/:id/sponsored-ads', async (req, res) => {
    try {
      const ads = await getAll('SELECT * FROM sponsored_ads WHERE project_id = ? ORDER BY start_date DESC', [req.params.id]);
      res.json(ads);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/projects/:id/sponsored-ads', async (req, res) => {
    try {
      const { platform, budget, start_date, end_date, notes, client_approval, assigned_to, supervisor_id, participating_trainees } = req.body;
      const result = await run(
        'INSERT INTO sponsored_ads (project_id, platform, budget, start_date, end_date, notes, client_approval, assigned_to, supervisor_id, participating_trainees) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [req.params.id, platform, budget, start_date, end_date, notes, client_approval || 'pending', assigned_to || null, supervisor_id || null, participating_trainees ? JSON.stringify(participating_trainees) : null]
      );
      res.json({ id: result.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.put('/api/sponsored-ads/:id', async (req, res) => {
    try {
      const current = await getOne('SELECT * FROM sponsored_ads WHERE id = ?', [req.params.id]);
      if (!current) return res.status(404).json({ error: 'Ad not found' });
      const b = req.body;
      let ptVal = current.participating_trainees;
      if (b.participating_trainees !== undefined) {
        ptVal = Array.isArray(b.participating_trainees) ? JSON.stringify(b.participating_trainees) : b.participating_trainees;
      }
      await run(
        'UPDATE sponsored_ads SET platform = ?, budget = ?, start_date = ?, end_date = ?, notes = ?, client_approval = ?, assigned_to = ?, supervisor_id = ?, participating_trainees = ? WHERE id = ?',
        [b.platform ?? current.platform, b.budget ?? current.budget, b.start_date ?? current.start_date,
          b.end_date ?? current.end_date, b.notes ?? current.notes, b.client_approval ?? current.client_approval ?? 'pending',
          b.assigned_to !== undefined ? b.assigned_to : current.assigned_to,
          b.supervisor_id !== undefined ? b.supervisor_id : current.supervisor_id,
          ptVal, req.params.id]
      );
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.delete('/api/sponsored-ads/:id', async (req, res) => {
    try {
      await run('DELETE FROM sponsored_ads WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Reels Schedule ---
  app.get('/api/projects/:id/reels-schedule', async (req, res) => {
    try {
      const schedule = await getAll(`
        SELECT r.*, t.name as assignee_name
        FROM reels_schedule r
        LEFT JOIN team t ON r.assigned_to = t.id
        WHERE r.project_id = ?
        ORDER BY r.publish_date DESC
      `, [req.params.id]);
      res.json(schedule);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/projects/:id/reels-schedule', async (req, res) => {
    try {
      const { title, shoot_date, publish_date, assigned_to, notes, client_approval, supervisor_id, participating_trainees } = req.body;
      const result = await run(
        'INSERT INTO reels_schedule (project_id, title, shoot_date, publish_date, assigned_to, notes, client_approval, supervisor_id, participating_trainees) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [req.params.id, title, shoot_date, publish_date, assigned_to || null, notes, client_approval || 'pending', supervisor_id || null, participating_trainees ? JSON.stringify(participating_trainees) : null]
      );
      res.json({ id: result.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.put('/api/reels-schedule/:id', async (req, res) => {
    try {
      const current = await getOne('SELECT * FROM reels_schedule WHERE id = ?', [req.params.id]);
      if (!current) return res.status(404).json({ error: 'Reel not found' });
      const b = req.body;
      let ptValR = current.participating_trainees;
      if (b.participating_trainees !== undefined) {
        ptValR = Array.isArray(b.participating_trainees) ? JSON.stringify(b.participating_trainees) : b.participating_trainees;
      }
      await run(
        'UPDATE reels_schedule SET title = ?, shoot_date = ?, publish_date = ?, assigned_to = ?, notes = ?, status = ?, client_approval = ?, supervisor_id = ?, participating_trainees = ? WHERE id = ?',
        [b.title ?? current.title, b.shoot_date ?? current.shoot_date, b.publish_date ?? current.publish_date,
          b.assigned_to !== undefined ? b.assigned_to : current.assigned_to,
          b.notes ?? current.notes, b.status ?? current.status,
          b.client_approval ?? current.client_approval ?? 'pending',
          b.supervisor_id !== undefined ? b.supervisor_id : current.supervisor_id,
          ptValR, req.params.id]
      );
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.delete('/api/reels-schedule/:id', async (req, res) => {
    try {
      await run('DELETE FROM reels_schedule WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Team ---
  app.get('/api/team', async (req, res) => {
    try {
      const team = await getAll(`
        SELECT t.*,
          AVG((e.attendance_score + e.deadline_score + e.policy_score +
               e.teamwork_score + e.development_score + e.property_score) / 6.0) as avg_rating
        FROM team t
        LEFT JOIN evaluations e ON t.id = e.employee_id
        GROUP BY t.id
      `);
      res.json(team);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/team-stats', async (req, res) => {
    try {
      const stats = await getAll(`
        SELECT t.id, t.name, t.role, t.type, t.avatar, t.avatar_icon,
          COUNT(DISTINCT tk.id) as total_tasks,
          SUM(CASE WHEN tk.status = 'done' THEN 1 ELSE 0 END) as completed_tasks,
          COUNT(DISTINCT tk.project_id) as projects_count,
          AVG((e.attendance_score + e.deadline_score + e.policy_score +
               e.teamwork_score + e.development_score + e.property_score) / 6.0) as avg_rating
        FROM team t
        LEFT JOIN tasks tk ON t.id = tk.assigned_to
        LEFT JOIN evaluations e ON t.id = e.employee_id
        GROUP BY t.id
      `);
      res.json(stats);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/team', async (req, res) => {
    try {
      const { name, role, phone, type, password, description, avatar, avatar_icon, contract_type, salary, piece_name, piece_price, services, reward } = req.body;
      const result = await run(
        'INSERT INTO team (name, role, phone, type, password, description, avatar, avatar_icon, contract_type, salary, piece_name, piece_price, services, reward) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [name, role, phone, type || 'member', password || '123456', description, avatar, avatar_icon, contract_type || 'piecework', salary || null, piece_name || null, piece_price || null, services ? JSON.stringify(services) : null, reward || 0]
      );
      if (req.body.department) await run('UPDATE team SET department = ? WHERE id = ?', [req.body.department, result.id]);
      res.json({ id: result.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Notifications ---
  app.get('/api/notifications', async (req, res) => {
    try {
      const { target_group, limit, exclude_user_id } = req.query;
      let query = 'SELECT * FROM notifications WHERE 1=1';
      const params: any[] = [];
      if (target_group) {
        params.push(target_group);
        query += ` AND (target_group = $${params.length} OR target_group = 'all')`;
      }
      const excludeIdNum = exclude_user_id && exclude_user_id !== 'null' ? parseInt(exclude_user_id as string) : NaN;
      if (!isNaN(excludeIdNum)) {
        params.push(excludeIdNum);
        query += ` AND (source_id IS NULL OR source_id != $${params.length})`;
      }
      query += ' ORDER BY created_at DESC';
      const limitVal = limit ? parseInt(limit as string) : 5;
      params.push(limitVal);
      query += ` LIMIT $${params.length}`;
      const notifications = (await rawQuery(query, params)).rows;
      res.json(notifications);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.delete('/api/notifications', async (req, res) => {
    try {
      await run('DELETE FROM notifications', []);
      res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Failed to delete notifications' }); }
  });

  app.put('/api/team/:id', async (req, res) => {
    try {
      const currentMember = await getOne('SELECT * FROM team WHERE id = ?', [req.params.id]);
      if (!currentMember) return res.status(404).json({ error: 'Member not found' });
      const b = req.body;
      try {
        const newReward = b.reward !== undefined ? parseFloat(b.reward) : currentMember.reward || 0;
        const oldReward = currentMember.reward || 0;
        if (b.reward !== undefined && !isNaN(newReward) && newReward !== oldReward) {
          const rewardDiff = newReward - oldReward;
          const rewardDate = new Date().toISOString().split('T')[0];
          if (rewardDiff > 0) {
            await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
              [`مكافأة: ${b.name ?? currentMember.name}`, rewardDiff, 'مكافآت', rewardDate, 'نظام تلقائي']);
            const targetGroup = (currentMember.type && currentMember.type.startsWith('trainee')) ? 'trainees' : 'team';
            await run('INSERT INTO notifications (type, message, target_group, source_id) VALUES (?, ?, ?, ?)',
              ['reward', `حصل زميلك ${currentMember.name} على مكافأة كن انت التالي`, targetGroup, req.params.id]);
          } else if (rewardDiff < 0) {
            await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
              [`خصم مكافأة: ${b.name ?? currentMember.name}`, rewardDiff, 'مكافآت', rewardDate, 'نظام تلقائي']);
          }
        }
        const newType = b.type ?? currentMember.type;
        if (b.type && b.type !== currentMember.type) {
          const isTraineePromotion =
            (currentMember.type === 'trainee_3' && newType === 'trainee_2') ||
            (currentMember.type === 'trainee_2' && newType === 'trainee_1') ||
            (currentMember.type === 'trainee_1' && newType === 'member');
          if (isTraineePromotion) {
            let newLevelName = '';
            if (newType === 'trainee_2') newLevelName = 'المستوى الثاني';
            if (newType === 'trainee_1') newLevelName = 'المستوى الأول';
            if (newType === 'member') newLevelName = 'فريق العمل';
            await run('INSERT INTO notifications (type, message, target_group, source_id) VALUES (?, ?, ?, ?)',
              ['promotion', `تم ترقية زميلكم ${currentMember.name} إلى ${newLevelName}!`, 'trainees', req.params.id]);
          }
        }
      } catch (e) { console.error('Error creating notification:', e); }
      let servicesVal = currentMember.services;
      if (b.services !== undefined) {
        servicesVal = Array.isArray(b.services) ? JSON.stringify(b.services) : b.services;
      }
      await run(
        'UPDATE team SET name = ?, role = ?, phone = ?, type = ?, password = ?, description = ?, avatar = ?, avatar_icon = ?, contract_type = ?, salary = ?, piece_name = ?, piece_price = ?, services = ?, reward = ? WHERE id = ?',
        [b.name ?? currentMember.name, b.role ?? currentMember.role, b.phone ?? currentMember.phone,
          b.type ?? currentMember.type, b.password ?? currentMember.password,
          b.description ?? currentMember.description, b.avatar ?? currentMember.avatar,
          b.avatar_icon ?? currentMember.avatar_icon, b.contract_type ?? currentMember.contract_type ?? 'piecework',
          b.salary ?? currentMember.salary, b.piece_name ?? currentMember.piece_name,
          b.piece_price ?? currentMember.piece_price, servicesVal,
          b.reward ?? currentMember.reward ?? 0, req.params.id]
      );
      if (b.department !== undefined) await run('UPDATE team SET department = ? WHERE id = ?', [b.department || 'general', req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/team/:id/reward', async (req, res) => {
    try {
      const { amount } = req.body;
      const member = await getOne('SELECT * FROM team WHERE id = ?', [req.params.id]);
      if (!member) return res.status(404).json({ error: 'Member not found' });
      const rewardAmount = parseFloat(amount);
      if (isNaN(rewardAmount) || rewardAmount <= 0) return res.status(400).json({ error: 'Invalid amount' });
      const newReward = (member.reward || 0) + rewardAmount;
      await run('UPDATE team SET reward = ? WHERE id = ?', [newReward, req.params.id]);
      const rewardDate = new Date().toISOString().split('T')[0];
      await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
        [`مكافأة: ${member.name}`, rewardAmount, 'مكافآت', rewardDate, 'نظام تلقائي']);
      const targetGroup = (member.type && member.type.startsWith('trainee')) ? 'trainees' : 'team';
      await run('INSERT INTO notifications (type, message, target_group, source_id) VALUES (?, ?, ?, ?)',
        ['reward', `حصل زميلك ${member.name} على مكافأة كن انت التالي`, targetGroup, req.params.id]);
      res.json({ success: true, new_reward: newReward });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Failed to give reward' }); }
  });

  app.post('/api/team/:id/reward/disburse', async (req, res) => {
    try {
      const member = await getOne('SELECT * FROM team WHERE id = ?', [req.params.id]);
      if (!member) return res.status(404).json({ error: 'Member not found' });
      const currentReward = parseFloat(member.reward) || 0;
      if (currentReward <= 0) return res.status(400).json({ error: 'No reward to disburse' });
      await run('UPDATE team SET reward = 0 WHERE id = ?', [req.params.id]);
      const rewardDate = new Date().toISOString().split('T')[0];
      await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
        [`صرف مكافأة: ${member.name}`, currentReward, 'مكافآت_مصروفة', rewardDate, 'نظام تلقائي']);
      await run('INSERT INTO notifications (type, message, target_group, source_id) VALUES (?, ?, ?, ?)',
        ['reward', `تم صرف مكافأة ${member.name} بقيمة ${currentReward} ₪`, 'team', req.params.id]);
      res.json({ success: true, disbursed: currentReward });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Failed to disburse reward' }); }
  });

  // --- Evaluations ---
  app.get('/api/evaluations', async (req, res) => {
    try {
      const evaluations = await getAll(`
        SELECT e.*, t.name as employee_name, ev.name as evaluator_name
        FROM evaluations e
        JOIN team t ON e.employee_id = t.id
        LEFT JOIN team ev ON e.evaluator_id = ev.id
        ORDER BY e.month DESC, e.created_at DESC
      `);
      res.json(evaluations);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/evaluations/:employeeId', async (req, res) => {
    try {
      const evaluations = await getAll('SELECT * FROM evaluations WHERE employee_id = ? ORDER BY month DESC', [req.params.employeeId]);
      res.json(evaluations);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/evaluations', async (req, res) => {
    try {
      const { employee_id, evaluator_id, month, attendance_score, deadline_score, policy_score, teamwork_score, development_score, property_score, notes } = req.body;
      const existing = await getOne('SELECT id FROM evaluations WHERE employee_id = ? AND month = ?', [employee_id, month]);
      if (existing) {
        await run(
          'UPDATE evaluations SET attendance_score = ?, deadline_score = ?, policy_score = ?, teamwork_score = ?, development_score = ?, property_score = ?, notes = ? WHERE id = ?',
          [attendance_score, deadline_score, policy_score, teamwork_score, development_score, property_score, notes, existing.id]
        );
        res.json({ id: existing.id, updated: true });
      } else {
        const result = await run(
          'INSERT INTO evaluations (employee_id, evaluator_id, month, attendance_score, deadline_score, policy_score, teamwork_score, development_score, property_score, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [employee_id, evaluator_id, month, attendance_score, deadline_score, policy_score, teamwork_score, development_score, property_score, notes, new Date().toISOString()]
        );
        res.json({ id: result.id, created: true });
      }
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Trainee Evaluations ---
  app.get('/api/trainee-evaluations', async (req, res) => {
    try {
      const evaluations = await getAll(`
        SELECT e.*, t.name as trainee_name, ev.name as evaluator_name
        FROM trainee_evaluations e
        JOIN team t ON e.trainee_id = t.id
        LEFT JOIN team ev ON e.evaluator_id = ev.id
        ORDER BY e.month DESC, e.created_at DESC
      `);
      res.json(evaluations);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/trainee-evaluations/:traineeId', async (req, res) => {
    try {
      const evaluations = await getAll('SELECT * FROM trainee_evaluations WHERE trainee_id = ? ORDER BY month DESC', [req.params.traineeId]);
      res.json(evaluations);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/trainee-evaluations', async (req, res) => {
    try {
      const { trainee_id, evaluator_id, month, discipline_score, punctuality_score, technical_score, productivity_score, teamwork_score, belonging_score, notes } = req.body;
      const existing = await getOne('SELECT id FROM trainee_evaluations WHERE trainee_id = ? AND month = ?', [trainee_id, month]);
      if (existing) {
        await run(
          'UPDATE trainee_evaluations SET discipline_score = ?, punctuality_score = ?, technical_score = ?, productivity_score = ?, teamwork_score = ?, belonging_score = ?, notes = ? WHERE id = ?',
          [discipline_score, punctuality_score, technical_score, productivity_score, teamwork_score, belonging_score, notes, existing.id]
        );
        res.json({ id: existing.id, updated: true });
      } else {
        const result = await run(
          'INSERT INTO trainee_evaluations (trainee_id, evaluator_id, month, discipline_score, punctuality_score, technical_score, productivity_score, teamwork_score, belonging_score, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [trainee_id, evaluator_id, month, discipline_score, punctuality_score, technical_score, productivity_score, teamwork_score, belonging_score, notes, new Date().toISOString()]
        );
        res.json({ id: result.id, created: true });
      }
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/team/:id', async (req, res) => {
    try {
      const member = await getOne('SELECT * FROM team WHERE id = ?', [req.params.id]);
      if (member) res.json(member);
      else res.status(404).json({ error: 'Member not found' });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/login', async (req, res) => {
    try {
      const { username, password, type, id } = req.body;
      let user;
      if (type === 'admin') {
        user = await getOne('SELECT * FROM team WHERE name = ? AND type = ?', [username, 'admin']);
      } else if (type === 'trainee') {
        user = await getOne("SELECT * FROM team WHERE id = ? AND type LIKE 'trainee_%'", [Number(id)]);
      } else if (type === 'partner') {
        user = await getOne('SELECT * FROM team WHERE id = ? AND type = ?', [Number(id), 'partner']);
      } else {
        user = await getOne('SELECT * FROM team WHERE id = ? AND type = ?', [Number(id), 'member']);
      }
      if (user) {
        const dbPass = user.password || '123456';
        if (password === dbPass) {
          res.json({ success: true, user: { name: user.name, role: user.role, id: user.id, type: user.type } });
        } else {
          res.status(401).json({ error: 'كلمة المرور غير صحيحة' });
        }
      } else {
        res.status(404).json({ error: 'المستخدم غير موجود' });
      }
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/team/:id/dependencies', async (req, res) => {
    try {
      const id = req.params.id;
      const activeTasks = await getOne("SELECT COUNT(*) as count FROM tasks WHERE assigned_to = ? AND status IN ('todo', 'in_progress')", [id]);
      const taskProjects = await getOne("SELECT COUNT(DISTINCT p.id) as count FROM projects p INNER JOIN tasks t ON t.project_id = p.id WHERE t.assigned_to = ? AND p.status IN ('pending', 'in_progress')", [id]);
      const partnerProjects = await getOne("SELECT COUNT(*) as count FROM projects WHERE partner_id = ? AND status IN ('pending', 'in_progress')", [id]);
      const managerProjects = await getOne("SELECT COUNT(*) as count FROM projects WHERE account_manager_id = ? AND status IN ('pending', 'in_progress')", [id]);
      const supervisedTasks = await getOne("SELECT COUNT(*) as count FROM tasks WHERE supervisor_id = ? AND status IN ('todo', 'in_progress')", [id]);
      const activeProjects = (taskProjects?.count || 0) + (partnerProjects?.count || 0) + (managerProjects?.count || 0);
      res.json({
        activeTasks: activeTasks?.count || 0,
        activeProjects,
        supervisedTasks: supervisedTasks?.count || 0,
        hasActiveWork: (activeTasks?.count || 0) > 0 || activeProjects > 0 || (supervisedTasks?.count || 0) > 0
      });
    } catch (e) { res.status(500).json({ error: 'Failed to check dependencies' }); }
  });

  app.delete('/api/team/:id', async (req, res) => {
    try {
      const id = req.params.id;
      await withTransaction(async (client) => {
        await client.query('DELETE FROM evaluations WHERE employee_id = $1', [id]);
        await client.query('DELETE FROM trainee_evaluations WHERE trainee_id = $1', [id]);
        await client.query('DELETE FROM login_streaks WHERE user_id = $1', [id]);
        await client.query('DELETE FROM tasbeeh_records WHERE user_id = $1', [id]);
        await client.query('DELETE FROM user_badges WHERE user_id = $1', [id]);
        await client.query('DELETE FROM user_selected_badges WHERE user_id = $1', [id]);
        await client.query('DELETE FROM admin_evaluations WHERE admin_id = $1 OR evaluator_id = $1', [id]);
        await client.query('DELETE FROM company_feedback WHERE user_id = $1', [id]);
        await client.query('UPDATE tasks SET assigned_to = NULL WHERE assigned_to = $1', [id]);
        await client.query('UPDATE tasks SET supervisor_id = NULL WHERE supervisor_id = $1', [id]);
        await client.query('UPDATE projects SET partner_id = NULL WHERE partner_id = $1', [id]);
        await client.query('UPDATE projects SET account_manager_id = NULL WHERE account_manager_id = $1', [id]);
        await client.query('UPDATE reels_schedule SET assigned_to = NULL WHERE assigned_to = $1', [id]);
        await client.query('UPDATE reels_schedule SET supervisor_id = NULL WHERE supervisor_id = $1', [id]);
        await client.query('UPDATE sponsored_ads SET assigned_to = NULL WHERE assigned_to = $1', [id]);
        await client.query('UPDATE sponsored_ads SET supervisor_id = NULL WHERE supervisor_id = $1', [id]);
        await client.query('DELETE FROM notifications WHERE source_id = $1', [id]);
        // weddings / production links to this member
        await client.query(`DELETE FROM expenses WHERE created_by = 'نظام الأفراح' AND title ~ ('طاقم:(' || (SELECT COALESCE(string_agg(id::text, '|'), '0') FROM wedding_crew WHERE member_id = $1) || ')\\]')`, [id]);
        await client.query('DELETE FROM wedding_crew WHERE member_id = $1', [id]);
        await client.query('UPDATE prod_jobs SET assignee_id = NULL WHERE assignee_id = $1', [id]);
        const result = await client.query('DELETE FROM team WHERE id = $1', [id]);
        if (result.rowCount === 0) throw new Error('Member not found');
      });
      res.json({ success: true });
    } catch (e: any) {
      if (e.message === 'Member not found') res.status(404).json({ error: 'العضو غير موجود' });
      else res.status(500).json({ error: 'Failed to delete team member' });
    }
  });

  // --- Expenses ---
  app.get('/api/expenses', async (req, res) => {
    try {
      const expenses = await getAll(`SELECT e.*, ${DEPT_SQL} AS dept_effective FROM expenses e ORDER BY e.date DESC`);
      res.json(expenses);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/expenses/record-salaries', async (req, res) => {
    try {
      const { month, created_by } = req.body;
      const team = await getAll('SELECT * FROM team');
      let totalSalaries = 0;
      let recordedCount = 0;
      await withTransaction(async (client) => {
        for (const member of team) {
          let salary = 0;
          if (member.contract_type === 'contract') {
            salary = member.salary || 0;
          } else if (member.contract_type === 'piecework') {
            const tasks = (await client.query(
              `SELECT service_price FROM tasks WHERE assigned_to = $1 AND status = 'done' AND due_date LIKE $2`,
              [member.id, `${month}%`]
            )).rows;
            for (const task of tasks) {
              salary += task.service_price !== null ? task.service_price : (member.piece_price || 0);
            }
          }
          if (salary > 0) {
            const title = `راتب ${member.name} - ${month}`;
            const existing = (await client.query('SELECT id FROM expenses WHERE title = $1 AND category = $2', [title, 'salaries'])).rows[0];
            if (!existing) {
              const date = new Date().toISOString().split('T')[0];
              await client.query('INSERT INTO expenses (title, amount, category, date, created_by) VALUES ($1, $2, $3, $4, $5)',
                [title, salary, 'salaries', date, created_by]);
              totalSalaries += salary;
              recordedCount++;
            }
          }
        }
      });
      res.json({ success: true, total: totalSalaries, count: recordedCount });
    } catch (e) { res.status(500).json({ error: 'Failed to record salaries' }); }
  });

  app.post('/api/expenses', async (req, res) => {
    try {
      const { title, amount, category, date, project_id, created_by, department } = req.body;
      const result = await run('INSERT INTO expenses (title, amount, category, date, project_id, created_by, department) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [title, amount, category, date, project_id || null, created_by, department || null]);
      res.json({ id: result.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.put('/api/expenses/:id', async (req, res) => {
    try {
      const { title, amount, category, date, project_id, department } = req.body;
      await run('UPDATE expenses SET title = ?, amount = ?, category = ?, date = ?, project_id = ?, department = COALESCE(?, department) WHERE id = ?',
        [title, amount, category, date, project_id || null, department || null, req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.delete('/api/expenses/:id', async (req, res) => {
    try {
      await run('DELETE FROM expenses WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Goals & Stats ---
  app.get('/api/goals-history', async (req, res) => {
    try {
      const history = await getAll('SELECT * FROM goals WHERE saved_at IS NOT NULL ORDER BY month DESC');
      res.json(history);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/goals/:month', async (req, res) => {
    try {
      const goal = await getOne('SELECT * FROM goals WHERE month = ?', [req.params.month]);
      res.json(goal || {});
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/stats/:month', async (req, res) => {
    try {
      const month = req.params.month;
      const incomeRow = await getOne("SELECT SUM(amount) as total FROM expenses WHERE date LIKE ? AND category IN ('إيرادات_مشروع', 'إيرادات_مهمة')", [`${month}%`]);
      const incomeFromRecords = incomeRow?.total || 0;
      const fixedRevenueRow = await getOne("SELECT SUM(budget) as total FROM projects WHERE date LIKE ? AND budget > 0 AND category != 'piecework'", [`${month}%`]);
      const fixedRevenue = fixedRevenueRow?.total || 0;
      const pieceworkRow = await getOne(`SELECT SUM(pi.price) as total FROM project_items pi JOIN projects p ON pi.project_id = p.id WHERE p.category = 'piecework' AND pi.is_paid = 1 AND p.date LIKE ?`, [`${month}%`]);
      const pieceworkPaidRevenue = pieceworkRow?.total || 0;
      const dynamicRevenue = fixedRevenue + pieceworkPaidRevenue;
      const revenue = Math.max(Number(incomeFromRecords), Number(dynamicRevenue));
      // 'مكافآت_مصروفة' is the payout of a reward already booked as 'مكافآت' — not a second expense
      const expensesRow = await getOne("SELECT SUM(amount) as total FROM expenses WHERE date LIKE ? AND category NOT IN ('إيرادات_مشروع', 'إيرادات_مهمة', 'مكافآت_مصروفة')", [`${month}%`]);
      const expenses = expensesRow?.total || 0;
      res.json({ revenue, expenses, profit: revenue - Number(expenses) });
    } catch (e) { res.status(500).json({ error: 'Failed to fetch stats' }); }
  });

  app.get('/api/finance/export/:month', async (req, res) => {
    const month = req.params.month;
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: 'Invalid month format' });
    const sanitizeCell = (val: string) => {
      let s = (val || '').replace(/\s*\[.*?\]\s*$/g, '').replace(/,/g, '،');
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return s;
    };
    try {
      const allExpenses = await getAll('SELECT * FROM expenses WHERE date LIKE ? ORDER BY date ASC', [`${month}%`]);
      const incomeRecords = allExpenses.filter((e: any) => e.category === 'إيرادات_مشروع' || e.category === 'إيرادات_مهمة');
      const expenseRecords = allExpenses.filter((e: any) => e.category !== 'إيرادات_مشروع' && e.category !== 'إيرادات_مهمة' && e.category !== 'مكافآت_مصروفة');
      const categoryLabels: Record<string, string> = {
        general: 'نثريات عامة', equipment: 'معدات', rent: 'إيجار', salaries: 'رواتب',
        marketing: 'تسويق', maintenance: 'صيانة', hospitality: 'ضيافة',
        'مكافآت': 'مكافآت', 'تكلفة_مهمة': 'تكلفة تنفيذ مهمة',
        'إيرادات_مشروع': 'ميزانية مشروع', 'إيرادات_مهمة': 'إيرادات قطعة / مهمة',
      };
      const totalIncome = incomeRecords.reduce((sum: number, r: any) => sum + Number(r.amount), 0);
      const totalExpenses = expenseRecords.reduce((sum: number, r: any) => sum + Number(r.amount), 0);
      const BOM = '\uFEFF';
      let csv = BOM + 'النوع,الوصف,التصنيف,المبلغ,التاريخ,بواسطة\n';
      for (const r of incomeRecords) {
        csv += `إيراد,${sanitizeCell(r.title)},${categoryLabels[r.category] || r.category || 'عام'},${Number(r.amount)},${r.date},${sanitizeCell(r.created_by)}\n`;
      }
      for (const r of expenseRecords) {
        csv += `مصروف,${sanitizeCell(r.title)},${categoryLabels[r.category] || r.category || 'عام'},${Number(r.amount)},${r.date},${sanitizeCell(r.created_by)}\n`;
      }
      csv += `\n,,إجمالي الإيرادات,${totalIncome},,\n,,إجمالي المصروفات,${totalExpenses},,\n,,صافي الربح,${totalIncome - totalExpenses},,\n`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="finance_report_${month}.csv"`);
      res.send(csv);
    } catch (e) { res.status(500).json({ error: 'Failed to export' }); }
  });

  app.post('/api/goals', async (req, res) => {
    try {
      const { month, revenue_target, target_wedding, target_content, target_commercial, target_charity, actual_revenue, actual_profit, actual_expenses } = req.body;
      if (!month) return res.status(400).json({ error: 'Month is required' });
      const existing = await getOne('SELECT id FROM goals WHERE month = ?', [month]);
      if (existing) {
        const params: any[] = [revenue_target, target_wedding, target_content, target_commercial, target_charity];
        let setClauses = `revenue_target = COALESCE($1, revenue_target), target_wedding = COALESCE($2, target_wedding), target_content = COALESCE($3, target_content), target_commercial = COALESCE($4, target_commercial), target_charity = COALESCE($5, target_charity)`;
        let paramIdx = 6;
        if (actual_revenue !== undefined) { setClauses += `, actual_revenue = $${paramIdx}, saved_at = CURRENT_TIMESTAMP`; params.push(actual_revenue); paramIdx++; }
        if (actual_profit !== undefined) { setClauses += `, actual_profit = $${paramIdx}`; params.push(actual_profit); paramIdx++; }
        if (actual_expenses !== undefined) { setClauses += `, actual_expenses = $${paramIdx}`; params.push(actual_expenses); paramIdx++; }
        params.push(month);
        await rawQuery(`UPDATE goals SET ${setClauses} WHERE month = $${paramIdx}`, params);
      } else {
        const isSavingResults = actual_revenue !== undefined;
        await rawQuery(
          `INSERT INTO goals (month, revenue_target, target_wedding, target_content, target_commercial, target_charity, actual_revenue, actual_profit, actual_expenses, saved_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [month, revenue_target || 0, target_wedding || 0, target_content || 0, target_commercial || 0, target_charity || 0, actual_revenue || 0, actual_profit || 0, actual_expenses || 0, isSavingResults ? new Date().toISOString() : null]
        );
      }
      res.json({ success: true });
    } catch (e) { console.error(e); res.status(500).json({ error: 'Failed to save goals' }); }
  });

  // --- Tasbeeh ---
  app.get('/api/tasbeeh/today/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      let record = await getOne('SELECT * FROM tasbeeh_records WHERE user_id = ? AND date = ?', [userId, today]);
      if (!record) {
        await rawQuery('INSERT INTO tasbeeh_records (user_id, date, count, completed, points_earned) VALUES ($1, $2, 0, 0, 0) ON CONFLICT DO NOTHING', [userId, today]);
        record = await getOne('SELECT * FROM tasbeeh_records WHERE user_id = ? AND date = ?', [userId, today]);
      }
      res.json(record);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/tasbeeh/tap/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      const result = await withTransaction(async (client) => {
        let r = (await client.query('SELECT * FROM tasbeeh_records WHERE user_id = $1 AND date = $2', [userId, today])).rows[0];
        if (!r) {
          await client.query('INSERT INTO tasbeeh_records (user_id, date, count, completed, points_earned) VALUES ($1, $2, 0, 0, 0) ON CONFLICT DO NOTHING', [userId, today]);
          r = (await client.query('SELECT * FROM tasbeeh_records WHERE user_id = $1 AND date = $2', [userId, today])).rows[0];
        }
        if (r.completed) return r;
        await client.query(
          'UPDATE tasbeeh_records SET count = count + 1, completed = CASE WHEN count + 1 >= 100 THEN 1 ELSE 0 END, points_earned = CASE WHEN count + 1 >= 100 THEN 10 ELSE 0 END WHERE id = $1 AND completed = 0',
          [r.id]
        );
        return (await client.query('SELECT * FROM tasbeeh_records WHERE id = $1', [r.id])).rows[0];
      });
      res.json(result);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/tasbeeh/leaderboard', async (req, res) => {
    try {
      const leaderboard = await getAll(`
        SELECT t.id as user_id, t.name, t.type, t.avatar_icon,
          COALESCE(SUM(tr.points_earned), 0) as total_points,
          COALESCE(SUM(tr.completed), 0) as total_completions
        FROM team t
        LEFT JOIN tasbeeh_records tr ON t.id = tr.user_id
        WHERE t.type IN ('admin', 'member', 'trainee_1', 'trainee_2', 'trainee_3')
        GROUP BY t.id
        ORDER BY total_points DESC, total_completions DESC
      `);
      res.json(leaderboard);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Login Streaks ---
  app.post('/api/login-streak/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      const existing = await getOne('SELECT * FROM login_streaks WHERE user_id = ? AND login_date = ?', [userId, today]);
      if (existing) return res.json(existing);
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      const yesterdayRecord = await getOne('SELECT * FROM login_streaks WHERE user_id = ? AND login_date = ?', [userId, yesterday]);
      const streakCount = yesterdayRecord ? yesterdayRecord.streak_count + 1 : 1;
      await rawQuery('INSERT INTO login_streaks (user_id, login_date, streak_count) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [userId, today, streakCount]);
      const record = await getOne('SELECT * FROM login_streaks WHERE user_id = ? AND login_date = ?', [userId, today]);
      res.json(record);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/login-streak/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      const current = await getOne('SELECT * FROM login_streaks WHERE user_id = ? AND login_date = ?', [userId, today]);
      const last7 = await getAll('SELECT login_date, streak_count FROM login_streaks WHERE user_id = ? ORDER BY login_date DESC LIMIT 7', [userId]);
      res.json({ streak: current?.streak_count || 0, today_logged: !!current, history: last7 });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Badges ---
  app.get('/api/badges/:userId', async (req, res) => {
    try {
      const earned = await checkAndAwardBadges(req.params.userId);
      res.json(earned);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/badges/:userId/selected', async (req, res) => {
    try {
      const selected = await getAll('SELECT badge_id, slot FROM user_selected_badges WHERE user_id = ? ORDER BY slot', [req.params.userId]);
      res.json(selected);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.put('/api/badges/:userId/selected', async (req, res) => {
    try {
      const { userId } = req.params;
      const { badges } = req.body;
      if (!Array.isArray(badges) || badges.length > 3) return res.status(400).json({ error: 'Maximum 3 badges allowed' });
      const earned = await getAll('SELECT badge_id FROM user_badges WHERE user_id = ?', [userId]);
      const earnedSet = new Set(earned.map((b: any) => b.badge_id));
      const validBadges = [...new Set(badges.filter((b: string) => earnedSet.has(b)))];
      await run('DELETE FROM user_selected_badges WHERE user_id = ?', [userId]);
      for (let i = 0; i < validBadges.length; i++) {
        await rawQuery('INSERT INTO user_selected_badges (user_id, badge_id, slot) VALUES ($1, $2, $3) ON CONFLICT (user_id, slot) DO UPDATE SET badge_id = $2',
          [userId, validBadges[i], i + 1]);
      }
      const selected = await getAll('SELECT badge_id, slot FROM user_selected_badges WHERE user_id = ? ORDER BY slot', [userId]);
      res.json(selected);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Admin Evaluations ---
  app.get('/api/admin-evaluations', async (req, res) => {
    try {
      const evals = await getAll(`
        SELECT ae.*, t1.name as admin_name, t2.name as evaluator_name
        FROM admin_evaluations ae
        LEFT JOIN team t1 ON ae.admin_id = t1.id
        LEFT JOIN team t2 ON ae.evaluator_id = t2.id
        ORDER BY ae.created_at DESC
      `);
      res.json(evals);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/admin-evaluations', async (req, res) => {
    try {
      const { admin_id, evaluator_id, evaluator_type, month, communication_score, support_score, fairness_score, leadership_score, organization_score, notes } = req.body;
      await run(
        'INSERT INTO admin_evaluations (admin_id, evaluator_id, evaluator_type, month, communication_score, support_score, fairness_score, leadership_score, organization_score, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [admin_id, evaluator_id, evaluator_type, month, communication_score, support_score, fairness_score, leadership_score, organization_score, notes]
      );
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Company Feedback ---
  app.get('/api/company-feedback', async (req, res) => {
    try {
      const feedback = await getAll(`
        SELECT cf.*, t.name as user_name, t.role as user_role
        FROM company_feedback cf
        LEFT JOIN team t ON cf.user_id = t.id
        ORDER BY cf.created_at DESC
      `);
      res.json(feedback);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/company-feedback', async (req, res) => {
    try {
      const { user_id, user_type, month, overall_rating, environment_rating, growth_rating, suggestions, notes } = req.body;
      await run(
        'INSERT INTO company_feedback (user_id, user_type, month, overall_rating, environment_rating, growth_rating, suggestions, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [user_id, user_type, month, overall_rating, environment_rating, growth_rating, suggestions, notes]
      );
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Export / Import ---
  app.get('/api/export-data', async (req, res) => {
    try {
      const data: Record<string, any[]> = {};
      for (const table of TABLES_FOR_BACKUP) {
        try {
          const rows = await getAll(`SELECT * FROM ${table}`);
          data[table] = table === 'team' ? rows.map((r: any) => { const { password, ...rest } = r; return rest; }) : rows;
        } catch { data[table] = []; }
      }
      data._export_date = [{ date: new Date().toISOString() }];
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="studio_backup_${new Date().toISOString().slice(0, 10)}.json"`);
      res.send(JSON.stringify(data, null, 2));
    } catch (e) { res.status(500).json({ error: 'Failed to export data' }); }
  });

  app.post('/api/import-data', express.json({ limit: '50mb' }), async (req, res) => {
    try {
      const data = req.body;
      if (!data || typeof data !== 'object') return res.status(400).json({ error: 'Invalid data format' });
      const tableOrder = [
        'team', 'projects', 'tasks', 'expenses', 'goals',
        'evaluations', 'trainee_evaluations', 'notifications',
        'project_updates', 'project_items', 'marketing_strategies',
        'sponsored_ads', 'reels_schedule', 'tasbeeh_records',
        'login_streaks', 'user_badges', 'user_selected_badges',
        'admin_evaluations', 'company_feedback',
  'equipment', 'wedding_bookings', 'wedding_crew', 'wedding_equipment', 'wedding_payments', 'wedding_archives', 'wedding_archive_items', 'wedding_archive_checks',
  'academy_courses', 'academy_sections', 'academy_students', 'academy_payments', 'academy_costs',
  'academy_addons', 'academy_student_addons', 'recorded_courses', 'recorded_sales', 'recorded_marketing',
  'social_accounts', 'social_stats', 'prod_clients', 'prod_jobs', 'prod_job_payments'
      ];
      await withTransaction(async (client) => {
        for (const table of [...tableOrder].reverse()) {
          try { await client.query(`DELETE FROM ${table}`); } catch {}
        }
        for (const table of tableOrder) {
          const rows = data[table];
          if (!Array.isArray(rows) || rows.length === 0) continue;
          if (table === 'team') {
            for (const row of rows) { if (!row.password) row.password = '123456'; }
          }
          for (const row of rows) {
            const columns = Object.keys(row);
            if (table === 'team' && !columns.includes('password')) columns.push('password');
            const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
            const values = columns.map(col => row[col] ?? null);
            try {
              await client.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`, values);
            } catch (e) { console.warn(`Skipped row in ${table}:`, e); }
          }
        }
        for (const table of tableOrder) {
          try {
            await client.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE(MAX(id), 1)) FROM ${table}`);
          } catch {}
        }
      });
      res.json({ success: true, message: 'Data imported successfully' });
    } catch (e) { res.status(500).json({ error: 'Failed to import data' }); }
  });

  // --- Backup Management API ---
  app.get('/api/backups', async (req, res) => {
    try {
      const backups = await rawQuery(
        `SELECT id, backup_type, label, created_at, size_bytes FROM studio_backups ORDER BY created_at DESC LIMIT 200`,
        []
      );
      res.json(backups.rows);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.post('/api/backups/create', async (req, res) => {
    try {
      const { label } = req.body;
      await createBackup('manual', label || `نسخة يدوية ${new Date().toLocaleString('ar-EG')}`);
      res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Failed to create backup' }); }
  });

  app.post('/api/backups/restore/:id', async (req, res) => {
    try {
      const backup = await rawQuery('SELECT data FROM studio_backups WHERE id = $1', [req.params.id]);
      if (!backup.rows[0]) return res.status(404).json({ error: 'Backup not found' });
      const data = typeof backup.rows[0].data === 'string' ? JSON.parse(backup.rows[0].data) : backup.rows[0].data;
      const tableOrder = [
        'team', 'projects', 'tasks', 'expenses', 'goals',
        'evaluations', 'trainee_evaluations', 'notifications',
        'project_updates', 'project_items', 'marketing_strategies',
        'sponsored_ads', 'reels_schedule', 'tasbeeh_records',
        'login_streaks', 'user_badges', 'user_selected_badges',
        'admin_evaluations', 'company_feedback',
  'equipment', 'wedding_bookings', 'wedding_crew', 'wedding_equipment', 'wedding_payments', 'wedding_archives', 'wedding_archive_items', 'wedding_archive_checks',
  'academy_courses', 'academy_sections', 'academy_students', 'academy_payments', 'academy_costs',
  'academy_addons', 'academy_student_addons', 'recorded_courses', 'recorded_sales', 'recorded_marketing',
  'social_accounts', 'social_stats', 'prod_clients', 'prod_jobs', 'prod_job_payments'
      ];
      await withTransaction(async (client) => {
        for (const table of [...tableOrder].reverse()) {
          try { await client.query(`DELETE FROM ${table}`); } catch {}
        }
        for (const table of tableOrder) {
          const rows = data[table];
          if (!Array.isArray(rows) || rows.length === 0) continue;
          if (table === 'team') {
            for (const row of rows) { if (!row.password) row.password = '123456'; }
          }
          for (const row of rows) {
            const columns = Object.keys(row);
            const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
            const values = columns.map(col => row[col] ?? null);
            try {
              await client.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`, values);
            } catch {}
          }
        }
        for (const table of tableOrder) {
          try {
            await client.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE(MAX(id), 1)) FROM ${table}`);
          } catch {}
        }
      });
      res.json({ success: true, message: 'تم استرداد البيانات بنجاح' });
    } catch (e) { res.status(500).json({ error: 'Failed to restore backup' }); }
  });

  app.delete('/api/backups/:id', async (req, res) => {
    try {
      await rawQuery('DELETE FROM studio_backups WHERE id = $1', [req.params.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // ============================================================
  // SUPER ADMIN — Settings & Monitoring
  // ============================================================
  const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || 'superadmin2025';

  app.post('/api/superadmin/login', (req, res) => {
    const { password } = req.body;
    if (password === SUPER_ADMIN_PASSWORD) {
      res.json({ success: true, token: Buffer.from(SUPER_ADMIN_PASSWORD).toString('base64') });
    } else {
      res.status(401).json({ error: 'كلمة المرور غير صحيحة' });
    }
  });

  const verifySuperAdmin = (req: any, res: any, next: any) => {
    const auth = req.headers['x-superadmin-token'];
    if (auth === Buffer.from(SUPER_ADMIN_PASSWORD).toString('base64')) return next();
    res.status(401).json({ error: 'غير مصرح' });
  };

  const DEFAULT_SETTINGS = {
    app_name: 'Oscar Team Work',
    short_name: 'Oscar',
    primary_color: '#4f46e5',
    logo_url: '',
    favicon_url: '',
    theme: 'glassmorphism',
    color_palette: 'custom',
    sections: {
      projects: true, tasks: true, management: true, team: true,
      trainees: true, partners: true, finance: true, expenses: true,
      goals: true, financial_history: true, company_status: true, tasbeeh: true
    }
  };

  app.get('/api/settings', async (_req, res) => {
    try {
      const row = await rawQuery(`SELECT value FROM app_settings WHERE key = 'main'`);
      if (row.rows.length > 0) {
        res.json({ ...DEFAULT_SETTINGS, ...row.rows[0].value });
      } else {
        res.json(DEFAULT_SETTINGS);
      }
    } catch { res.json(DEFAULT_SETTINGS); }
  });

  app.put('/api/superadmin/settings', verifySuperAdmin, async (req, res) => {
    try {
      const settings = req.body;
      await rawQuery(`
        INSERT INTO app_settings (key, value, updated_at) VALUES ('main', $1, NOW())
        ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()
      `, [JSON.stringify(settings)]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  app.get('/api/superadmin/monitoring', verifySuperAdmin, async (req, res) => {
    try {
      const [
        dbSize, tableStats, backupStats, teamCount,
        projectCount, taskCount, expenseCount
      ] = await Promise.all([
        rawQuery(`SELECT pg_size_pretty(pg_database_size(current_database())) AS size, pg_database_size(current_database()) AS bytes`),
        rawQuery(`
          SELECT relname AS table_name, n_live_tup AS row_count
          FROM pg_stat_user_tables ORDER BY n_live_tup DESC
        `),
        rawQuery(`SELECT backup_type, COUNT(*) as count, MAX(created_at) as last_backup FROM studio_backups GROUP BY backup_type`),
        rawQuery(`SELECT COUNT(*) as count FROM team`),
        rawQuery(`SELECT COUNT(*) as count FROM projects`),
        rawQuery(`SELECT COUNT(*) as count FROM tasks`),
        rawQuery(`SELECT COUNT(*) as count FROM expenses`),
      ]);

      res.json({
        database: { size: dbSize.rows[0]?.size || '0 bytes', bytes: dbSize.rows[0]?.bytes || 0 },
        tables: tableStats.rows,
        backups: backupStats.rows,
        counts: {
          team: Number(teamCount.rows[0]?.count || 0),
          projects: Number(projectCount.rows[0]?.count || 0),
          tasks: Number(taskCount.rows[0]?.count || 0),
          expenses: Number(expenseCount.rows[0]?.count || 0),
        },
        uptime: process.uptime(),
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development',
        recentErrors: errorLog.slice(0, 50),
      });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // ============================================================

  registerWeddingRoutes(app, logError);
  registerAcademyRoutes(app, logError);
  registerProductionRoutes(app, logError);
  registerFinanceRoutes(app, logError);
  registerInstallRoutes(app, PORT);

  // --- Personal appearance (design style per user) ---
  app.get('/api/team/:id/appearance', async (req, res) => {
    try {
      const row = await getOne('SELECT ui_theme, ui_color FROM team WHERE id = ?', [Number(req.params.id)]);
      res.json(row || { ui_theme: null, ui_color: null });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/team/:id/appearance', async (req, res) => {
    try {
      const { ui_theme, ui_color } = req.body || {};
      const okTheme = ui_theme == null || ['basic', 'bauhaus', 'pop-art', 'scrapbook', 'glassmorphism', 'neo-brutalism'].includes(ui_theme);
      const okColor = ui_color == null || /^#[0-9a-fA-F]{6}$/.test(ui_color);
      if (!okTheme || !okColor) return res.status(400).json({ error: 'قيمة غير صالحة' });
      await run('UPDATE team SET ui_theme = ?, ui_color = ? WHERE id = ?', [ui_theme ?? null, ui_color ?? null, Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // --- Cloud backup (Supabase) ---
  app.get('/api/cloud/status', (_req, res) => res.json(cloudStatus));
  app.post('/api/cloud/sync-now', async (_req, res) => res.json(await syncNow()));
  app.get('/api/cloud/snapshots', async (_req, res) => {
    try { res.json(await listCloudSnapshots()); }
    catch (e: any) { res.status(503).json({ error: 'لا يوجد اتصال بالسحابة', detail: e?.message }); }
  });
  app.post('/api/cloud/restore/:id', async (req, res) => {
    try {
      const id = req.params.id === 'latest' ? null : Number(req.params.id);
      await createBackup('manual', 'قبل الاسترداد من السحابة');
      await restoreFromCloud(id);
      res.json({ success: true });
    } catch (e: any) { logError(req.method, req.path, e); res.status(500).json({ error: 'فشل الاسترداد من السحابة', detail: e?.message }); }
  });

  // --- Vite or Static ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server: undefined } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (!req.path.startsWith('/api')) res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}  (database: ${dbKind})`);
    for (const addrs of Object.values(os.networkInterfaces())) {
      for (const a of addrs || []) {
        if (a.family === 'IPv4' && !a.internal) console.log(`  Team link (same Wi-Fi): http://${a.address}:${PORT}`);
      }
    }
    setupBackupSchedule();
    startCloudSync();
    startTunnel(PORT);
    createBackup('daily', 'نسخة تلقائية عند الإقلاع').catch(() => {});
  });

  const shutdown = () => {
    console.log('Shutting down gracefully...');
    stopTunnel();
    server.close();
    closeDb().catch(() => {}).finally(() => { console.log('Server closed.'); process.exit(0); });
    setTimeout(() => process.exit(0), 8000);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  process.on('SIGHUP', shutdown);
}

startServer();
