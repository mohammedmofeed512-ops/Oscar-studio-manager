import express from 'express';
import { createServer as createViteServer } from 'vite';
import db from './db.js';
import path from 'path';
import { fileURLToPath } from 'url';
import twilio from 'twilio';
import 'dotenv/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Initialize Twilio client lazily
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
    console.log('WhatsApp notification sent');
  } catch (error) {
    console.error('Error sending WhatsApp notification:', error);
  }
}

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '5000', 10);

  app.use(express.json());

  // --- API Routes ---

  // Projects
  app.get('/api/projects', (req, res) => {
    const stmt = db.prepare(`
      SELECT 
        p.*,
        COUNT(t.id) as total_tasks,
        SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END) as completed_tasks
      FROM projects p
      LEFT JOIN tasks t ON p.id = t.project_id
      GROUP BY p.id
      ORDER BY p.date DESC
    `);
    const projects = stmt.all();
    res.json(projects);
  });

  app.post('/api/projects', (req, res) => {
    const { title, type, client, status, date, budget, description, created_by, category, partner_id, account_manager_id, partner_policy, partner_package } = req.body;
    const stmt = db.prepare('INSERT INTO projects (title, type, client, status, date, budget, description, created_by, category, partner_id, account_manager_id, partner_policy, partner_package) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const info = stmt.run(title, type, client, status || 'pending', date, budget, description, created_by, category || 'piecework', partner_id || null, account_manager_id || null, partner_policy || null, partner_package || null);
    const projectId = info.lastInsertRowid;

    const effectiveCategory = category || 'piecework';
    if (budget && budget > 0 && effectiveCategory !== 'piecework') {
      db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(
        `إيرادات مشروع: ${title} [مشروع: ${projectId}]`, budget, 'إيرادات_مشروع', date || new Date().toISOString().slice(0, 10), projectId, 'نظام تلقائي'
      );
    }

    res.json({ id: projectId });
  });

  app.get('/api/projects/:id', (req, res) => {
    const stmt = db.prepare('SELECT * FROM projects WHERE id = ?');
    const project = stmt.get(req.params.id);
    if (project) {
      res.json(project);
    } else {
      res.status(404).json({ error: 'Project not found' });
    }
  });

  app.put('/api/projects/:id', (req, res) => {
    const current = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id) as any;
    if (!current) return res.status(404).json({ error: 'Project not found' });
    const b = req.body;
    const newBudget = b.budget ?? current.budget;
    const newCategory = b.category ?? current.category ?? 'piecework';
    const newTitle = b.title ?? current.title;
    const newDate = b.date ?? current.date;
    const stmt = db.prepare('UPDATE projects SET title = ?, type = ?, client = ?, status = ?, date = ?, budget = ?, description = ?, category = ?, partner_id = ?, account_manager_id = ?, partner_policy = ?, partner_package = ?, payment_status = ? WHERE id = ?');
    stmt.run(
      newTitle, b.type ?? current.type, b.client ?? current.client, b.status ?? current.status,
      newDate, newBudget, b.description ?? current.description,
      newCategory, b.partner_id ?? current.partner_id ?? null,
      b.account_manager_id ?? current.account_manager_id ?? null, b.partner_policy ?? current.partner_policy ?? null,
      b.partner_package ?? current.partner_package ?? null, b.payment_status ?? current.payment_status ?? 'unpaid',
      req.params.id
    );

    if (newCategory !== 'piecework' && newBudget && newBudget > 0) {
      const existingIncome = db.prepare("SELECT id FROM expenses WHERE category = 'إيرادات_مشروع' AND title LIKE ?").get(`%[مشروع: ${req.params.id}]%`) as any;
      if (existingIncome) {
        db.prepare('UPDATE expenses SET title = ?, amount = ?, date = ? WHERE id = ?').run(
          `إيرادات مشروع: ${newTitle} [مشروع: ${req.params.id}]`, newBudget, newDate || new Date().toISOString().slice(0, 10), existingIncome.id
        );
      } else {
        db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(
          `إيرادات مشروع: ${newTitle} [مشروع: ${req.params.id}]`, newBudget, 'إيرادات_مشروع', newDate || new Date().toISOString().slice(0, 10), req.params.id, 'نظام تلقائي'
        );
      }
    } else if (newCategory === 'piecework' || !newBudget || newBudget <= 0) {
      db.prepare("DELETE FROM expenses WHERE category = 'إيرادات_مشروع' AND title LIKE ?").run(`%[مشروع: ${req.params.id}]%`);
    }

    res.json({ success: true });
  });

  app.delete('/api/projects/:id', (req, res) => {
    const projectId = req.params.id;
    try {
      const deleteProject = db.transaction(() => {
        db.prepare('DELETE FROM tasks WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM expenses WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM project_updates WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM project_items WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM marketing_strategies WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM sponsored_ads WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM reels_schedule WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
      });
      deleteProject();
      res.json({ success: true });
    } catch (error) {
      console.error('Failed to delete project:', error);
      res.status(500).json({ error: 'Failed to delete project' });
    }
  });

  // Project Updates
  app.get('/api/projects/:id/updates', (req, res) => {
    const stmt = db.prepare('SELECT * FROM project_updates WHERE project_id = ? ORDER BY created_at DESC');
    const updates = stmt.all(req.params.id);
    res.json(updates);
  });

  app.post('/api/projects/:id/updates', (req, res) => {
    const { content, created_by } = req.body;
    const stmt = db.prepare('INSERT INTO project_updates (project_id, content, created_at, created_by) VALUES (?, ?, ?, ?)');
    const info = stmt.run(req.params.id, content, new Date().toISOString(), created_by);
    res.json({ id: info.lastInsertRowid });
  });

  app.get('/api/updates/recent', (req, res) => {
    const stmt = db.prepare(`
      SELECT u.*, p.title as project_title
      FROM project_updates u
      JOIN projects p ON u.project_id = p.id
      ORDER BY u.created_at DESC
      LIMIT 5
    `);
    const updates = stmt.all();
    res.json(updates);
  });

  // Project Items
  app.get('/api/projects/:id/items', (req, res) => {
    const stmt = db.prepare('SELECT * FROM project_items WHERE project_id = ? ORDER BY created_at ASC');
    const items = stmt.all(req.params.id);
    res.json(items);
  });

  app.post('/api/projects/:id/items', (req, res) => {
    const { name, price, is_paid } = req.body;
    const stmt = db.prepare('INSERT INTO project_items (project_id, name, price, is_paid, created_at) VALUES (?, ?, ?, ?, ?)');
    const info = stmt.run(req.params.id, name, price || 0, is_paid ? 1 : 0, new Date().toISOString());
    const itemId = info.lastInsertRowid;

    if (is_paid && price > 0) {
      const project = db.prepare('SELECT title FROM projects WHERE id = ?').get(req.params.id) as any;
      const projectTitle = project ? project.title : '';
      db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(
        `إيرادات قطعة: ${name} — ${projectTitle} [قطعة: ${itemId}]`, price, 'إيرادات_مهمة', new Date().toISOString().split('T')[0], req.params.id, 'نظام تلقائي'
      );
    }

    res.json({ id: itemId });
  });

  app.put('/api/project-items/:id', (req, res) => {
    const { name, price, is_paid } = req.body;
    const currentItem = db.prepare('SELECT * FROM project_items WHERE id = ?').get(req.params.id) as any;
    if (!currentItem) return res.status(404).json({ error: 'Item not found' });

    const wasPaid = currentItem.is_paid === 1;
    const nowPaid = is_paid ? true : false;

    const stmt = db.prepare('UPDATE project_items SET name = ?, price = ?, is_paid = ? WHERE id = ?');
    stmt.run(name, price, nowPaid ? 1 : 0, req.params.id);

    const project = db.prepare('SELECT title FROM projects WHERE id = ?').get(currentItem.project_id) as any;
    const projectTitle = project ? project.title : '';
    const itemDate = new Date().toISOString().split('T')[0];

    if (!wasPaid && nowPaid && price > 0) {
      db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(
        `إيرادات قطعة: ${name} — ${projectTitle} [قطعة: ${req.params.id}]`, price, 'إيرادات_مهمة', itemDate, currentItem.project_id, 'نظام تلقائي'
      );
    } else if (wasPaid && !nowPaid) {
      db.prepare("DELETE FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?").run(`%[قطعة: ${req.params.id}]%`);
    } else if (wasPaid && nowPaid) {
      const existingRec = db.prepare("SELECT id FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?").get(`%[قطعة: ${req.params.id}]%`) as any;
      if (existingRec) {
        if (price > 0) {
          db.prepare('UPDATE expenses SET title = ?, amount = ? WHERE id = ?').run(
            `إيرادات قطعة: ${name} — ${projectTitle} [قطعة: ${req.params.id}]`, price, existingRec.id
          );
        } else {
          db.prepare('DELETE FROM expenses WHERE id = ?').run(existingRec.id);
        }
      } else if (price > 0) {
        db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(
          `إيرادات قطعة: ${name} — ${projectTitle} [قطعة: ${req.params.id}]`, price, 'إيرادات_مهمة', itemDate, currentItem.project_id, 'نظام تلقائي'
        );
      }
    }

    res.json({ success: true });
  });

  app.delete('/api/project-items/:id', (req, res) => {
    db.prepare("DELETE FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?").run(`%[قطعة: ${req.params.id}]%`);
    const stmt = db.prepare('DELETE FROM project_items WHERE id = ?');
    stmt.run(req.params.id);
    res.json({ success: true });
  });

  // Tasks
  app.get('/api/tasks', (req, res) => {
    const stmt = db.prepare(`
      SELECT tasks.*, projects.title as project_title, projects.partner_id, projects.category as project_category, team.name as assignee_name, supervisor.name as supervisor_name, project_items.name as project_item_name, project_items.price as project_item_price
      FROM tasks 
      LEFT JOIN projects ON tasks.project_id = projects.id
      LEFT JOIN team ON tasks.assigned_to = team.id
      LEFT JOIN team as supervisor ON tasks.supervisor_id = supervisor.id
      LEFT JOIN project_items ON tasks.project_item_id = project_items.id
      ORDER BY tasks.due_date ASC
    `);
    const tasks = stmt.all();
    res.json(tasks);
  });

  app.post('/api/tasks', (req, res) => {
    const { title, project_id, assigned_to, priority, status, due_date, created_by, description, service_name, service_price, content_text, caption, hashtags, publish_accounts, supervisor_id, client_approval, content_type, pieces_count, project_item_id, participating_trainees } = req.body;
    const stmt = db.prepare('INSERT INTO tasks (title, project_id, assigned_to, priority, status, due_date, created_by, description, service_name, service_price, content_text, caption, hashtags, publish_accounts, supervisor_id, client_approval, content_type, pieces_count, project_item_id, participating_trainees) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const info = stmt.run(title, project_id || null, assigned_to || null, priority, status || 'todo', due_date, created_by, description, service_name || null, service_price || null, content_text || null, caption || null, hashtags || null, publish_accounts || null, supervisor_id || null, client_approval || 'pending', content_type || null, pieces_count || 1, project_item_id || null, participating_trainees ? JSON.stringify(participating_trainees) : null);
    res.json({ id: info.lastInsertRowid });
  });

  app.put('/api/tasks/:id', (req, res) => {
    const currentTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id) as any;
    if (!currentTask) return res.status(404).json({ error: 'Task not found' });
    const b = req.body;
    
    let ptVal = currentTask.participating_trainees;
    if (b.participating_trainees !== undefined) {
      ptVal = Array.isArray(b.participating_trainees) ? JSON.stringify(b.participating_trainees) : b.participating_trainees;
    }
    
    const stmt = db.prepare('UPDATE tasks SET title = ?, project_id = ?, assigned_to = ?, priority = ?, status = ?, due_date = ?, description = ?, service_name = ?, service_price = ?, content_text = ?, caption = ?, hashtags = ?, publish_accounts = ?, supervisor_id = ?, client_approval = ?, content_type = ?, pieces_count = ?, project_item_id = ?, participating_trainees = ? WHERE id = ?');
    stmt.run(
      b.title ?? currentTask.title, b.project_id ?? currentTask.project_id, b.assigned_to ?? currentTask.assigned_to,
      b.priority ?? currentTask.priority, b.status ?? currentTask.status, b.due_date ?? currentTask.due_date,
      b.description ?? currentTask.description, b.service_name ?? currentTask.service_name,
      b.service_price ?? currentTask.service_price, b.content_text ?? currentTask.content_text,
      b.caption ?? currentTask.caption, b.hashtags ?? currentTask.hashtags,
      b.publish_accounts ?? currentTask.publish_accounts, b.supervisor_id ?? currentTask.supervisor_id,
      b.client_approval ?? currentTask.client_approval ?? 'pending', b.content_type ?? currentTask.content_type,
      b.pieces_count ?? currentTask.pieces_count ?? 1, b.project_item_id ?? currentTask.project_item_id,
      ptVal, req.params.id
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
        const assignedMember = db.prepare('SELECT name, contract_type FROM team WHERE id = ?').get(taskAssignedTo) as any;
        if (assignedMember && assignedMember.contract_type === 'piecework') {
          const existingCost = db.prepare("SELECT id FROM expenses WHERE category = 'تكلفة_مهمة' AND title LIKE ?").get(`%[تكلفة_مهمة: ${currentTask.id}]%`);
          if (!existingCost) {
            db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(
              `تكلفة تنفيذ: ${taskTitle} — ${assignedMember.name} [تكلفة_مهمة: ${currentTask.id}]`, taskPrice, 'تكلفة_مهمة', taskDate, taskProjectId || null, 'نظام تلقائي'
            );
          }
        }
      }

      if (taskPrice && taskPrice > 0) {
        const existing = db.prepare('SELECT id FROM expenses WHERE category = ? AND title LIKE ?').get('إيرادات_مهمة', `%[مهمة: ${currentTask.id}]%`);
        if (!existing) {
          db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(
            `إيرادات مهمة: ${taskTitle} [مهمة: ${currentTask.id}]`, taskPrice, 'إيرادات_مهمة', taskDate, taskProjectId || null, 'نظام تلقائي'
          );
        }
      }
    }

    if (currentTask.status === 'done' && newStatus !== 'done') {
      db.prepare("DELETE FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?").run(`%[مهمة: ${currentTask.id}]%`);
      db.prepare("DELETE FROM expenses WHERE category = 'تكلفة_مهمة' AND title LIKE ?").run(`%[تكلفة_مهمة: ${currentTask.id}]%`);
    }

    if (currentTask.status === 'done' && newStatus === 'done') {
      const updatedTitle = b.title ?? currentTask.title;
      const updatedPrice = b.service_price ?? currentTask.service_price;
      const updatedDate = b.due_date ?? currentTask.due_date ?? new Date().toISOString().slice(0, 10);
      const existingRec = db.prepare("SELECT id FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?").get(`%[مهمة: ${currentTask.id}]%`) as any;
      if (existingRec && updatedPrice && updatedPrice > 0) {
        db.prepare('UPDATE expenses SET title = ?, amount = ?, date = ? WHERE id = ?').run(
          `إيرادات مهمة: ${updatedTitle} [مهمة: ${currentTask.id}]`, updatedPrice, updatedDate, existingRec.id
        );
      }
      const updatedAssignedTo = b.assigned_to ?? currentTask.assigned_to;
      const existingCostRec = db.prepare("SELECT id FROM expenses WHERE category = 'تكلفة_مهمة' AND title LIKE ?").get(`%[تكلفة_مهمة: ${currentTask.id}]%`) as any;
      let shouldHaveCost = false;
      let costMemberName = '';
      if (updatedAssignedTo && updatedPrice && updatedPrice > 0) {
        const mem = db.prepare('SELECT name, contract_type FROM team WHERE id = ?').get(updatedAssignedTo) as any;
        if (mem && mem.contract_type === 'piecework') {
          shouldHaveCost = true;
          costMemberName = mem.name;
        }
      }
      if (shouldHaveCost && existingCostRec) {
        db.prepare('UPDATE expenses SET title = ?, amount = ?, date = ? WHERE id = ?').run(
          `تكلفة تنفيذ: ${updatedTitle} — ${costMemberName} [تكلفة_مهمة: ${currentTask.id}]`, updatedPrice, updatedDate, existingCostRec.id
        );
      } else if (shouldHaveCost && !existingCostRec) {
        db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(
          `تكلفة تنفيذ: ${updatedTitle} — ${costMemberName} [تكلفة_مهمة: ${currentTask.id}]`, updatedPrice, 'تكلفة_مهمة', updatedDate, (b.project_id ?? currentTask.project_id) || null, 'نظام تلقائي'
        );
      } else if (!shouldHaveCost && existingCostRec) {
        db.prepare("DELETE FROM expenses WHERE id = ?").run(existingCostRec.id);
      }
    }
    
    res.json({ success: true });
  });

  app.delete('/api/tasks/:id', (req, res) => {
    db.prepare("DELETE FROM expenses WHERE category = 'إيرادات_مهمة' AND title LIKE ?").run(`%[مهمة: ${req.params.id}]%`);
    db.prepare("DELETE FROM expenses WHERE category = 'تكلفة_مهمة' AND title LIKE ?").run(`%[تكلفة_مهمة: ${req.params.id}]%`);
    const stmt = db.prepare('DELETE FROM tasks WHERE id = ?');
    stmt.run(req.params.id);
    res.json({ success: true });
  });

  // Marketing Strategies
  app.get('/api/projects/:id/marketing-strategies', (req, res) => {
    const stmt = db.prepare('SELECT * FROM marketing_strategies WHERE project_id = ? ORDER BY created_at DESC');
    const strategies = stmt.all(req.params.id);
    res.json(strategies);
  });

  app.post('/api/projects/:id/marketing-strategies', (req, res) => {
    const { title, content } = req.body;
    const stmt = db.prepare('INSERT INTO marketing_strategies (project_id, title, content, created_at) VALUES (?, ?, ?, ?)');
    const info = stmt.run(req.params.id, title, content, new Date().toISOString());
    res.json({ id: info.lastInsertRowid });
  });

  app.put('/api/marketing-strategies/:id', (req, res) => {
    const { title, content } = req.body;
    db.prepare('UPDATE marketing_strategies SET title = ?, content = ? WHERE id = ?').run(title, content, req.params.id);
    res.json({ success: true });
  });

  app.delete('/api/marketing-strategies/:id', (req, res) => {
    db.prepare('DELETE FROM marketing_strategies WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // Sponsored Ads
  app.get('/api/projects/:id/sponsored-ads', (req, res) => {
    const stmt = db.prepare('SELECT * FROM sponsored_ads WHERE project_id = ? ORDER BY start_date DESC');
    const ads = stmt.all(req.params.id);
    res.json(ads);
  });

  app.post('/api/projects/:id/sponsored-ads', (req, res) => {
    const { platform, budget, start_date, end_date, notes, client_approval, assigned_to, supervisor_id, participating_trainees } = req.body;
    const stmt = db.prepare('INSERT INTO sponsored_ads (project_id, platform, budget, start_date, end_date, notes, client_approval, assigned_to, supervisor_id, participating_trainees) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const info = stmt.run(req.params.id, platform, budget, start_date, end_date, notes, client_approval || 'pending', assigned_to || null, supervisor_id || null, participating_trainees ? JSON.stringify(participating_trainees) : null);
    res.json({ id: info.lastInsertRowid });
  });

  app.put('/api/sponsored-ads/:id', (req, res) => {
    const current = db.prepare('SELECT * FROM sponsored_ads WHERE id = ?').get(req.params.id) as any;
    if (!current) return res.status(404).json({ error: 'Ad not found' });
    const b = req.body;
    let ptVal = current.participating_trainees;
    if (b.participating_trainees !== undefined) {
      ptVal = Array.isArray(b.participating_trainees) ? JSON.stringify(b.participating_trainees) : b.participating_trainees;
    }
    const stmt = db.prepare('UPDATE sponsored_ads SET platform = ?, budget = ?, start_date = ?, end_date = ?, notes = ?, client_approval = ?, assigned_to = ?, supervisor_id = ?, participating_trainees = ? WHERE id = ?');
    stmt.run(
      b.platform ?? current.platform,
      b.budget ?? current.budget,
      b.start_date ?? current.start_date,
      b.end_date ?? current.end_date,
      b.notes ?? current.notes,
      b.client_approval ?? current.client_approval ?? 'pending',
      b.assigned_to !== undefined ? b.assigned_to : current.assigned_to,
      b.supervisor_id !== undefined ? b.supervisor_id : current.supervisor_id,
      ptVal,
      req.params.id
    );
    res.json({ success: true });
  });

  app.delete('/api/sponsored-ads/:id', (req, res) => {
    db.prepare('DELETE FROM sponsored_ads WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // Reels Schedule
  app.get('/api/projects/:id/reels-schedule', (req, res) => {
    const stmt = db.prepare(`
      SELECT r.*, t.name as assignee_name
      FROM reels_schedule r
      LEFT JOIN team t ON r.assigned_to = t.id
      WHERE r.project_id = ?
      ORDER BY r.publish_date DESC
    `);
    const schedule = stmt.all(req.params.id);
    res.json(schedule);
  });

  app.post('/api/projects/:id/reels-schedule', (req, res) => {
    const { title, shoot_date, publish_date, assigned_to, notes, client_approval, supervisor_id, participating_trainees } = req.body;
    const stmt = db.prepare('INSERT INTO reels_schedule (project_id, title, shoot_date, publish_date, assigned_to, notes, client_approval, supervisor_id, participating_trainees) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const info = stmt.run(req.params.id, title, shoot_date, publish_date, assigned_to || null, notes, client_approval || 'pending', supervisor_id || null, participating_trainees ? JSON.stringify(participating_trainees) : null);
    res.json({ id: info.lastInsertRowid });
  });

  app.put('/api/reels-schedule/:id', (req, res) => {
    const current = db.prepare('SELECT * FROM reels_schedule WHERE id = ?').get(req.params.id) as any;
    if (!current) return res.status(404).json({ error: 'Reel not found' });
    const b = req.body;
    let ptValR = current.participating_trainees;
    if (b.participating_trainees !== undefined) {
      ptValR = Array.isArray(b.participating_trainees) ? JSON.stringify(b.participating_trainees) : b.participating_trainees;
    }
    const stmt = db.prepare('UPDATE reels_schedule SET title = ?, shoot_date = ?, publish_date = ?, assigned_to = ?, notes = ?, status = ?, client_approval = ?, supervisor_id = ?, participating_trainees = ? WHERE id = ?');
    stmt.run(
      b.title ?? current.title,
      b.shoot_date ?? current.shoot_date,
      b.publish_date ?? current.publish_date,
      b.assigned_to !== undefined ? b.assigned_to : current.assigned_to,
      b.notes ?? current.notes,
      b.status ?? current.status,
      b.client_approval ?? current.client_approval ?? 'pending',
      b.supervisor_id !== undefined ? b.supervisor_id : current.supervisor_id,
      ptValR,
      req.params.id
    );
    res.json({ success: true });
  });

  app.delete('/api/reels-schedule/:id', (req, res) => {
    db.prepare('DELETE FROM reels_schedule WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // Team
  app.get('/api/team', (req, res) => {
    const stmt = db.prepare(`
      SELECT t.*, 
        AVG(
          (e.attendance_score + e.deadline_score + e.policy_score + 
           e.teamwork_score + e.development_score + e.property_score) / 6.0
        ) as avg_rating
      FROM team t
      LEFT JOIN evaluations e ON t.id = e.employee_id
      GROUP BY t.id
    `);
    const team = stmt.all();
    res.json(team);
  });

  app.get('/api/team-stats', (req, res) => {
    const stmt = db.prepare(`
      SELECT 
        t.id, t.name, t.role, t.type, t.avatar, t.avatar_icon,
        COUNT(DISTINCT tk.id) as total_tasks,
        SUM(CASE WHEN tk.status = 'done' THEN 1 ELSE 0 END) as completed_tasks,
        COUNT(DISTINCT tk.project_id) as projects_count,
        AVG(
          (e.attendance_score + e.deadline_score + e.policy_score + 
           e.teamwork_score + e.development_score + e.property_score) / 6.0
        ) as avg_rating
      FROM team t
      LEFT JOIN tasks tk ON t.id = tk.assigned_to
      LEFT JOIN evaluations e ON t.id = e.employee_id
      GROUP BY t.id
    `);
    const stats = stmt.all();
    res.json(stats);
  });

  app.post('/api/team', (req, res) => {
    const { name, role, phone, type, password, description, avatar, avatar_icon, contract_type, salary, piece_name, piece_price, services, reward } = req.body;
    const stmt = db.prepare('INSERT INTO team (name, role, phone, type, password, description, avatar, avatar_icon, contract_type, salary, piece_name, piece_price, services, reward) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const info = stmt.run(name, role, phone, type || 'member', password || '123456', description, avatar, avatar_icon, contract_type || 'piecework', salary || null, piece_name || null, piece_price || null, services ? JSON.stringify(services) : null, reward || 0);
    res.json({ id: info.lastInsertRowid });
  });

  // Notifications
  app.get('/api/notifications', (req, res) => {
    const { target_group, limit, exclude_user_id } = req.query;
    let query = 'SELECT * FROM notifications WHERE 1=1';
    const params = [];
    
    if (target_group) {
      query += " AND (target_group = ? OR target_group = 'all')";
      params.push(target_group);
    }
    
    if (exclude_user_id) {
      query += ' AND (source_id IS NULL OR source_id != ?)';
      params.push(exclude_user_id);
    }
    
    query += ' ORDER BY created_at DESC';
    
    if (limit) {
      query += ' LIMIT ?';
      params.push(limit);
    } else {
      query += ' LIMIT 5';
    }

    const stmt = db.prepare(query);
    const notifications = stmt.all(...params);
    res.json(notifications);
  });

  app.delete('/api/notifications', (req, res) => {
    try {
      db.prepare('DELETE FROM notifications').run();
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting notifications:', error);
      res.status(500).json({ error: 'Failed to delete notifications' });
    }
  });

  app.put('/api/team/:id', (req, res) => {
    const currentMember = db.prepare('SELECT * FROM team WHERE id = ?').get(req.params.id) as any;
    if (!currentMember) return res.status(404).json({ error: 'Member not found' });
    const b = req.body;
    
    try {
      const newReward = b.reward !== undefined ? parseFloat(b.reward) : currentMember.reward || 0;
      const oldReward = currentMember.reward || 0;

      if (b.reward !== undefined && !isNaN(newReward) && newReward !== oldReward) {
        const rewardDiff = newReward - oldReward;
        const rewardDate = new Date().toISOString().split('T')[0];
        if (rewardDiff > 0) {
          db.prepare('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)').run(
            `مكافأة: ${b.name ?? currentMember.name}`, rewardDiff, 'مكافآت', rewardDate, 'نظام تلقائي'
          );
          const targetGroup = (currentMember.type && currentMember.type.startsWith('trainee')) ? 'trainees' : 'team';
          const message = `حصل زميلك ${currentMember.name} على مكافأة كن انت التالي`;
          db.prepare('INSERT INTO notifications (type, message, target_group, source_id) VALUES (?, ?, ?, ?)').run('reward', message, targetGroup, req.params.id);
        } else if (rewardDiff < 0) {
          db.prepare('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)').run(
            `خصم مكافأة: ${b.name ?? currentMember.name}`, rewardDiff, 'مكافآت', rewardDate, 'نظام تلقائي'
          );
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
          const message = `تم ترقية زميلكم ${currentMember.name} إلى ${newLevelName}!`;
          db.prepare('INSERT INTO notifications (type, message, target_group, source_id) VALUES (?, ?, ?, ?)').run('promotion', message, 'trainees', req.params.id);
        }
      }
    } catch (e) {
      console.error('Error creating notification:', e);
    }

    let servicesVal = currentMember.services;
    if (b.services !== undefined) {
      servicesVal = Array.isArray(b.services) ? JSON.stringify(b.services) : b.services;
    }

    const stmt = db.prepare('UPDATE team SET name = ?, role = ?, phone = ?, type = ?, password = ?, description = ?, avatar = ?, avatar_icon = ?, contract_type = ?, salary = ?, piece_name = ?, piece_price = ?, services = ?, reward = ? WHERE id = ?');
    stmt.run(
      b.name ?? currentMember.name, b.role ?? currentMember.role, b.phone ?? currentMember.phone,
      b.type ?? currentMember.type, b.password ?? currentMember.password,
      b.description ?? currentMember.description, b.avatar ?? currentMember.avatar,
      b.avatar_icon ?? currentMember.avatar_icon, b.contract_type ?? currentMember.contract_type ?? 'piecework',
      b.salary ?? currentMember.salary, b.piece_name ?? currentMember.piece_name,
      b.piece_price ?? currentMember.piece_price, servicesVal,
      b.reward ?? currentMember.reward ?? 0, req.params.id
    );
    res.json({ success: true });
  });

  app.post('/api/team/:id/reward', (req, res) => {
    const { amount } = req.body;
    try {
      const member = db.prepare('SELECT * FROM team WHERE id = ?').get(req.params.id);
      if (!member) return res.status(404).json({ error: 'Member not found' });

      const rewardAmount = parseFloat(amount);
      if (isNaN(rewardAmount) || rewardAmount <= 0) {
        return res.status(400).json({ error: 'Invalid amount' });
      }

      const newReward = (member.reward || 0) + rewardAmount;
      
      db.prepare('UPDATE team SET reward = ? WHERE id = ?').run(newReward, req.params.id);

      const rewardDate = new Date().toISOString().split('T')[0];
      db.prepare('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)').run(
        `مكافأة: ${member.name}`, rewardAmount, 'مكافآت', rewardDate, 'نظام تلقائي'
      );

      const targetGroup = (member.type && member.type.startsWith('trainee')) ? 'trainees' : 'team';
      const message = `حصل زميلك ${member.name} على مكافأة كن انت التالي`;
      db.prepare('INSERT INTO notifications (type, message, target_group, source_id) VALUES (?, ?, ?, ?)').run('reward', message, targetGroup, req.params.id);

      res.json({ success: true, new_reward: newReward });
    } catch (e) {
      console.error('Error giving reward:', e);
      res.status(500).json({ error: 'Failed to give reward' });
    }
  });

  // Evaluations
  app.get('/api/evaluations', (req, res) => {
    const stmt = db.prepare(`
      SELECT e.*, t.name as employee_name, ev.name as evaluator_name
      FROM evaluations e
      JOIN team t ON e.employee_id = t.id
      LEFT JOIN team ev ON e.evaluator_id = ev.id
      ORDER BY e.month DESC, e.created_at DESC
    `);
    const evaluations = stmt.all();
    res.json(evaluations);
  });

  app.get('/api/evaluations/:employeeId', (req, res) => {
    const stmt = db.prepare('SELECT * FROM evaluations WHERE employee_id = ? ORDER BY month DESC');
    const evaluations = stmt.all(req.params.employeeId);
    res.json(evaluations);
  });

  app.post('/api/evaluations', (req, res) => {
    const { 
      employee_id, evaluator_id, month, 
      attendance_score, deadline_score, policy_score, 
      teamwork_score, development_score, property_score, 
      notes 
    } = req.body;

    // Check if evaluation already exists for this month
    const existing = db.prepare('SELECT id FROM evaluations WHERE employee_id = ? AND month = ?').get(employee_id, month);
    
    if (existing) {
      const stmt = db.prepare(`
        UPDATE evaluations SET 
          attendance_score = ?, deadline_score = ?, policy_score = ?, 
          teamwork_score = ?, development_score = ?, property_score = ?, 
          notes = ?
        WHERE id = ?
      `);
      stmt.run(
        attendance_score, deadline_score, policy_score, 
        teamwork_score, development_score, property_score, 
        notes, existing.id
      );
      res.json({ id: existing.id, updated: true });
    } else {
      const stmt = db.prepare(`
        INSERT INTO evaluations (
          employee_id, evaluator_id, month, 
          attendance_score, deadline_score, policy_score, 
          teamwork_score, development_score, property_score, 
          notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const info = stmt.run(
        employee_id, evaluator_id, month, 
        attendance_score, deadline_score, policy_score, 
        teamwork_score, development_score, property_score, 
        notes, new Date().toISOString()
      );
      res.json({ id: info.lastInsertRowid, created: true });
    }
  });

  // Trainee Evaluations
  app.get('/api/trainee-evaluations', (req, res) => {
    const stmt = db.prepare(`
      SELECT e.*, t.name as trainee_name, ev.name as evaluator_name
      FROM trainee_evaluations e
      JOIN team t ON e.trainee_id = t.id
      LEFT JOIN team ev ON e.evaluator_id = ev.id
      ORDER BY e.month DESC, e.created_at DESC
    `);
    const evaluations = stmt.all();
    res.json(evaluations);
  });

  app.get('/api/trainee-evaluations/:traineeId', (req, res) => {
    const stmt = db.prepare('SELECT * FROM trainee_evaluations WHERE trainee_id = ? ORDER BY month DESC');
    const evaluations = stmt.all(req.params.traineeId);
    res.json(evaluations);
  });

  app.post('/api/trainee-evaluations', (req, res) => {
    const { 
      trainee_id, evaluator_id, month, 
      discipline_score, punctuality_score, technical_score, 
      productivity_score, teamwork_score, belonging_score, 
      notes 
    } = req.body;

    const existing = db.prepare('SELECT id FROM trainee_evaluations WHERE trainee_id = ? AND month = ?').get(trainee_id, month);
    
    if (existing) {
      const stmt = db.prepare(`
        UPDATE trainee_evaluations SET 
          discipline_score = ?, punctuality_score = ?, technical_score = ?, 
          productivity_score = ?, teamwork_score = ?, belonging_score = ?, 
          notes = ?
        WHERE id = ?
      `);
      stmt.run(
        discipline_score, punctuality_score, technical_score, 
        productivity_score, teamwork_score, belonging_score, 
        notes, existing.id
      );
      res.json({ id: existing.id, updated: true });
    } else {
      const stmt = db.prepare(`
        INSERT INTO trainee_evaluations (
          trainee_id, evaluator_id, month, 
          discipline_score, punctuality_score, technical_score, 
          productivity_score, teamwork_score, belonging_score, 
          notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const info = stmt.run(
        trainee_id, evaluator_id, month, 
        discipline_score, punctuality_score, technical_score, 
        productivity_score, teamwork_score, belonging_score, 
        notes, new Date().toISOString()
      );
      res.json({ id: info.lastInsertRowid, created: true });
    }
  });

  app.get('/api/team/:id', (req, res) => {
    const stmt = db.prepare('SELECT * FROM team WHERE id = ?');
    const member = stmt.get(req.params.id);
    if (member) {
      res.json(member);
    } else {
      res.status(404).json({ error: 'Member not found' });
    }
  });

  app.post('/api/login', (req, res) => {
    const { username, password, type, id } = req.body;
    
    let user;
    if (type === 'admin') {
      // For admins, we check by name and type='admin'
      const stmt = db.prepare('SELECT * FROM team WHERE name = ? AND type = ?');
      user = stmt.get(username, 'admin');
    } else if (type === 'trainee') {
      // For trainees, we check by ID and ensure type starts with 'trainee_'
      const stmt = db.prepare('SELECT * FROM team WHERE id = ? AND type LIKE ?');
      user = stmt.get(Number(id), 'trainee_%');
    } else if (type === 'partner') {
      // For partners, we check by ID and ensure they are 'partner'
      const stmt = db.prepare('SELECT * FROM team WHERE id = ? AND type = ?');
      user = stmt.get(Number(id), 'partner');
    } else {
      // For team members, we check by ID and ensure they are 'member'
      const stmt = db.prepare('SELECT * FROM team WHERE id = ? AND type = ?');
      user = stmt.get(Number(id), 'member');
    }

    if (user) {
      // Check password
      // If user has no password set (migration), allow login or require setup?
      // Let's assume '123456' default if null, or check exact match if present.
      const dbPass = user.password || '123456';
      
      if (password === dbPass) {
        res.json({ success: true, user: { name: user.name, role: user.role, id: user.id, type: user.type } });
      } else {
        res.status(401).json({ error: 'كلمة المرور غير صحيحة' });
      }
    } else {
      // If admin not found in DB, check hardcoded MANAGERS for backward compatibility or initial setup
      // But we are moving to DB only.
      res.status(404).json({ error: 'المستخدم غير موجود' });
    }
  });

  app.get('/api/team/:id/dependencies', (req, res) => {
    try {
      const id = req.params.id;
      const activeTasks = db.prepare("SELECT COUNT(*) as count FROM tasks WHERE assigned_to = ? AND status IN ('todo', 'in_progress')").get(id) as any;
      const taskProjects = db.prepare("SELECT COUNT(DISTINCT p.id) as count FROM projects p INNER JOIN tasks t ON t.project_id = p.id WHERE t.assigned_to = ? AND p.status IN ('pending', 'in_progress')").get(id) as any;
      const partnerProjects = db.prepare("SELECT COUNT(*) as count FROM projects WHERE partner_id = ? AND status IN ('pending', 'in_progress')").get(id) as any;
      const managerProjects = db.prepare("SELECT COUNT(*) as count FROM projects WHERE account_manager_id = ? AND status IN ('pending', 'in_progress')").get(id) as any;
      const supervisedTasks = db.prepare("SELECT COUNT(*) as count FROM tasks WHERE supervisor_id = ? AND status IN ('todo', 'in_progress')").get(id) as any;
      const activeProjects = (taskProjects?.count || 0) + (partnerProjects?.count || 0) + (managerProjects?.count || 0);
      res.json({
        activeTasks: activeTasks?.count || 0,
        activeProjects,
        supervisedTasks: supervisedTasks?.count || 0,
        hasActiveWork: (activeTasks?.count || 0) > 0 || activeProjects > 0 || (supervisedTasks?.count || 0) > 0
      });
    } catch (error) {
      console.error('Error checking dependencies:', error);
      res.status(500).json({ error: 'Failed to check dependencies' });
    }
  });

  app.delete('/api/team/:id', (req, res) => {
    try {
      const id = req.params.id;
      db.prepare('DELETE FROM evaluations WHERE employee_id = ?').run(id);
      db.prepare('DELETE FROM trainee_evaluations WHERE trainee_id = ?').run(id);
      db.prepare('DELETE FROM login_streaks WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM tasbeeh_records WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM user_badges WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM user_selected_badges WHERE user_id = ?').run(id);
      db.prepare('DELETE FROM admin_evaluations WHERE admin_id = ? OR evaluator_id = ?').run(id, id);
      db.prepare('DELETE FROM company_feedback WHERE user_id = ?').run(id);
      db.prepare('UPDATE tasks SET assigned_to = NULL WHERE assigned_to = ?').run(id);
      db.prepare('UPDATE tasks SET supervisor_id = NULL WHERE supervisor_id = ?').run(id);
      db.prepare('UPDATE projects SET partner_id = NULL WHERE partner_id = ?').run(id);
      db.prepare('UPDATE projects SET account_manager_id = NULL WHERE account_manager_id = ?').run(id);
      db.prepare('UPDATE reels_schedule SET assigned_to = NULL WHERE assigned_to = ?').run(id);
      db.prepare('UPDATE reels_schedule SET supervisor_id = NULL WHERE supervisor_id = ?').run(id);
      db.prepare('UPDATE sponsored_ads SET assigned_to = NULL WHERE assigned_to = ?').run(id);
      db.prepare('UPDATE sponsored_ads SET supervisor_id = NULL WHERE supervisor_id = ?').run(id);
      db.prepare('DELETE FROM notifications WHERE source_id = ?').run(id);
      const result = db.prepare('DELETE FROM team WHERE id = ?').run(id);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'العضو غير موجود' });
      }
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting team member:', error);
      res.status(500).json({ error: 'Failed to delete team member' });
    }
  });

  // Expenses
  app.get('/api/expenses', (req, res) => {
    const stmt = db.prepare('SELECT * FROM expenses ORDER BY date DESC');
    const expenses = stmt.all();
    res.json(expenses);
  });

  app.post('/api/expenses/record-salaries', (req, res) => {
    const { month, created_by } = req.body;
    
    try {
      const teamStmt = db.prepare('SELECT * FROM team');
      const team = teamStmt.all();
      
      let totalSalaries = 0;
      let recordedCount = 0;
      
      const recordTransaction = db.transaction(() => {
        for (const member of team) {
          let salary = 0;
          if (member.contract_type === 'contract') {
            salary = member.salary || 0;
          } else if (member.contract_type === 'piecework') {
            const tasksStmt = db.prepare(`
              SELECT service_price
              FROM tasks 
              WHERE assigned_to = ? AND status = 'done' AND due_date LIKE ?
            `);
            const tasks = tasksStmt.all(member.id, `${month}%`);
            
            for (const task of tasks) {
              if (task.service_price !== null && task.service_price !== undefined) {
                salary += task.service_price;
              } else {
                salary += (member.piece_price || 0);
              }
            }
          }
          
          if (salary > 0) {
            const title = `راتب ${member.name} - ${month}`;
            
            const checkStmt = db.prepare('SELECT id FROM expenses WHERE title = ? AND category = ?');
            const existing = checkStmt.get(title, 'salaries');
            
            if (!existing) {
              const insertStmt = db.prepare('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)');
              const date = new Date().toISOString().split('T')[0];
              insertStmt.run(title, salary, 'salaries', date, created_by);
              totalSalaries += salary;
              recordedCount++;
            }
          }
        }
      });
      
      recordTransaction();
      res.json({ success: true, total: totalSalaries, count: recordedCount });
    } catch (error) {
      console.error('Error recording salaries:', error);
      res.status(500).json({ error: 'Failed to record salaries' });
    }
  });

  app.post('/api/expenses', (req, res) => {
    const { title, amount, category, date, project_id, created_by } = req.body;
    const stmt = db.prepare('INSERT INTO expenses (title, amount, category, date, project_id, created_by) VALUES (?, ?, ?, ?, ?, ?)');
    const info = stmt.run(title, amount, category, date, project_id || null, created_by);
    res.json({ id: info.lastInsertRowid });
  });

  app.put('/api/expenses/:id', (req, res) => {
    const { title, amount, category, date, project_id } = req.body;
    const stmt = db.prepare('UPDATE expenses SET title = ?, amount = ?, category = ?, date = ?, project_id = ? WHERE id = ?');
    stmt.run(title, amount, category, date, project_id || null, req.params.id);
    res.json({ success: true });
  });

  app.delete('/api/expenses/:id', (req, res) => {
    const stmt = db.prepare('DELETE FROM expenses WHERE id = ?');
    stmt.run(req.params.id);
    res.json({ success: true });
  });

  // Goals
  app.get('/api/goals-history', (req, res) => {
    const stmt = db.prepare('SELECT * FROM goals WHERE saved_at IS NOT NULL ORDER BY month DESC');
    const history = stmt.all();
    res.json(history);
  });

  app.get('/api/goals/:month', (req, res) => {
    const stmt = db.prepare('SELECT * FROM goals WHERE month = ?');
    const goal = stmt.get(req.params.month);
    res.json(goal || {});
  });

  app.get('/api/stats/:month', (req, res) => {
    const month = req.params.month; // YYYY-MM
    
    try {
      const incomeStmt = db.prepare("SELECT SUM(amount) as total FROM expenses WHERE date LIKE ? AND category IN ('إيرادات_مشروع', 'إيرادات_مهمة')");
      const incomeFromRecords = incomeStmt.get(`${month}%`).total || 0;

      const fixedRevenueStmt = db.prepare("SELECT SUM(budget) as total FROM projects WHERE date LIKE ? AND budget > 0 AND category != 'piecework'");
      const fixedRevenue = fixedRevenueStmt.get(`${month}%`).total || 0;

      const pieceworkPaidStmt = db.prepare(`
        SELECT SUM(pi.price) as total FROM project_items pi
        JOIN projects p ON pi.project_id = p.id
        WHERE p.category = 'piecework' AND pi.is_paid = 1 AND p.date LIKE ?
      `);
      const pieceworkPaidRevenue = pieceworkPaidStmt.get(`${month}%`).total || 0;

      const dynamicRevenue = fixedRevenue + pieceworkPaidRevenue;
      const revenue = Math.max(incomeFromRecords, dynamicRevenue);

      const expensesStmt = db.prepare("SELECT SUM(amount) as total FROM expenses WHERE date LIKE ? AND category NOT IN ('إيرادات_مشروع', 'إيرادات_مهمة')");
      const expenses = expensesStmt.get(`${month}%`).total || 0;

      res.json({
        revenue,
        expenses,
        profit: revenue - expenses
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
      res.status(500).json({ error: 'Failed to fetch stats' });
    }
  });

  app.get('/api/finance/export/:month', (req, res) => {
    const month = req.params.month;
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: 'Invalid month format' });
    }

    const sanitizeCell = (val: string) => {
      let s = (val || '').replace(/\s*\[.*?\]\s*$/g, '').replace(/,/g, '،');
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return s;
    };

    try {
      const allExpenses = db.prepare('SELECT * FROM expenses WHERE date LIKE ? ORDER BY date ASC').all(`${month}%`) as any[];
      const incomeRecords = allExpenses.filter((e: any) => e.category === 'إيرادات_مشروع' || e.category === 'إيرادات_مهمة');
      const expenseRecords = allExpenses.filter((e: any) => e.category !== 'إيرادات_مشروع' && e.category !== 'إيرادات_مهمة');

      const categoryLabels: Record<string, string> = {
        general: 'نثريات عامة', equipment: 'معدات', rent: 'إيجار', salaries: 'رواتب',
        marketing: 'تسويق', maintenance: 'صيانة', hospitality: 'ضيافة',
        'مكافآت': 'مكافآت', 'تكلفة_مهمة': 'تكلفة تنفيذ مهمة',
        'إيرادات_مشروع': 'ميزانية مشروع', 'إيرادات_مهمة': 'إيرادات قطعة / مهمة',
      };

      const totalIncome = incomeRecords.reduce((sum: number, r: any) => sum + Number(r.amount), 0);
      const totalExpenses = expenseRecords.reduce((sum: number, r: any) => sum + Number(r.amount), 0);

      const BOM = '\uFEFF';
      let csv = BOM;
      csv += 'النوع,الوصف,التصنيف,المبلغ,التاريخ,بواسطة\n';

      for (const r of incomeRecords) {
        const title = sanitizeCell(r.title);
        const cat = categoryLabels[r.category] || r.category || 'عام';
        const by = sanitizeCell(r.created_by);
        csv += `إيراد,${title},${cat},${Number(r.amount)},${r.date},${by}\n`;
      }

      for (const r of expenseRecords) {
        const title = sanitizeCell(r.title);
        const cat = categoryLabels[r.category] || r.category || 'عام';
        const by = sanitizeCell(r.created_by);
        csv += `مصروف,${title},${cat},${Number(r.amount)},${r.date},${by}\n`;
      }

      csv += `\n`;
      csv += `,,إجمالي الإيرادات,${totalIncome},,\n`;
      csv += `,,إجمالي المصروفات,${totalExpenses},,\n`;
      csv += `,,صافي الربح,${totalIncome - totalExpenses},,\n`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="finance_report_${month}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error('Error exporting finance:', error);
      res.status(500).json({ error: 'Failed to export' });
    }
  });

  app.post('/api/goals', (req, res) => {
    const { month, revenue_target, target_wedding, target_content, target_commercial, target_charity, actual_revenue, actual_profit, actual_expenses } = req.body;
    
    console.log('Saving goals for month:', month, req.body);

    if (!month) {
      return res.status(400).json({ error: 'Month is required' });
    }

    try {
      const existing = db.prepare('SELECT id FROM goals WHERE month = ?').get(month);
      
      if (existing) {
        // If actuals are provided, update them along with targets
        // If not provided, keep existing values (handled by COALESCE or just not updating if undefined, but here we update all if present)
        
        let updateQuery = `
          UPDATE goals 
          SET revenue_target = COALESCE(?, revenue_target), 
              target_wedding = COALESCE(?, target_wedding), 
              target_content = COALESCE(?, target_content), 
              target_commercial = COALESCE(?, target_commercial), 
              target_charity = COALESCE(?, target_charity)
        `;
        
        const params = [revenue_target, target_wedding, target_content, target_commercial, target_charity];

        if (actual_revenue !== undefined) {
          updateQuery += `, actual_revenue = ?, saved_at = CURRENT_TIMESTAMP`;
          params.push(actual_revenue);
        } else {
           // If not provided in update but we want to ensure it's recorded if it's a "save results" call
           // But the client sends it.
        }
        if (actual_profit !== undefined) {
          updateQuery += `, actual_profit = ?`;
          params.push(actual_profit);
        }
        if (actual_expenses !== undefined) {
          updateQuery += `, actual_expenses = ?`;
          params.push(actual_expenses);
        }

        updateQuery += ` WHERE month = ?`;
        params.push(month);

        const stmt = db.prepare(updateQuery);
        stmt.run(...params);
      } else {
        const stmt = db.prepare(`
          INSERT INTO goals (month, revenue_target, target_wedding, target_content, target_commercial, target_charity, actual_revenue, actual_profit, actual_expenses, saved_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        
        // Check if actuals are provided to determine if we should set saved_at
        const isSavingResults = actual_revenue !== undefined;
        
        stmt.run(
          month, 
          revenue_target || 0, 
          target_wedding || 0, 
          target_content || 0, 
          target_commercial || 0, 
          target_charity || 0,
          actual_revenue || 0,
          actual_profit || 0,
          actual_expenses || 0,
          isSavingResults ? new Date().toISOString() : null
        );
      }
      res.json({ success: true });
    } catch (error) {
      console.error('Error saving goals:', error);
      res.status(500).json({ error: 'Failed to save goals' });
    }
  });


  // Tasbeeh endpoints
  app.get('/api/tasbeeh/today/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      let record = db.prepare('SELECT * FROM tasbeeh_records WHERE user_id = ? AND date = ?').get(userId, today) as any;
      if (!record) {
        db.prepare('INSERT INTO tasbeeh_records (user_id, date, count, completed, points_earned) VALUES (?, ?, 0, 0, 0)').run(userId, today);
        record = db.prepare('SELECT * FROM tasbeeh_records WHERE user_id = ? AND date = ?').get(userId, today);
      }
      res.json(record);
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.post('/api/tasbeeh/tap/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      const tapTransaction = db.transaction(() => {
        let record = db.prepare('SELECT * FROM tasbeeh_records WHERE user_id = ? AND date = ?').get(userId, today) as any;
        if (!record) {
          db.prepare('INSERT INTO tasbeeh_records (user_id, date, count, completed, points_earned) VALUES (?, ?, 0, 0, 0)').run(userId, today);
          record = db.prepare('SELECT * FROM tasbeeh_records WHERE user_id = ? AND date = ?').get(userId, today) as any;
        }
        if (record.completed) {
          return record;
        }
        db.prepare('UPDATE tasbeeh_records SET count = count + 1, completed = CASE WHEN count + 1 >= 100 THEN 1 ELSE 0 END, points_earned = CASE WHEN count + 1 >= 100 THEN 10 ELSE 0 END WHERE id = ? AND completed = 0').run(record.id);
        return db.prepare('SELECT * FROM tasbeeh_records WHERE id = ?').get(record.id);
      });
      const result = tapTransaction();
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.get('/api/tasbeeh/leaderboard', (req, res) => {
    try {
      const leaderboard = db.prepare(`
        SELECT t.id as user_id, t.name, t.type, t.avatar_icon,
          COALESCE(SUM(tr.points_earned), 0) as total_points,
          COALESCE(SUM(tr.completed), 0) as total_completions
        FROM team t
        LEFT JOIN tasbeeh_records tr ON t.id = tr.user_id
        WHERE t.type IN ('admin', 'member', 'trainee_1', 'trainee_2', 'trainee_3')
        GROUP BY t.id
        ORDER BY total_points DESC, total_completions DESC
      `).all();
      res.json(leaderboard);
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  // Login streak endpoints
  app.post('/api/login-streak/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      const existing = db.prepare('SELECT * FROM login_streaks WHERE user_id = ? AND login_date = ?').get(userId, today) as any;
      if (existing) {
        return res.json(existing);
      }
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      const yesterdayRecord = db.prepare('SELECT * FROM login_streaks WHERE user_id = ? AND login_date = ?').get(userId, yesterday) as any;
      const streakCount = yesterdayRecord ? yesterdayRecord.streak_count + 1 : 1;
      db.prepare('INSERT INTO login_streaks (user_id, login_date, streak_count) VALUES (?, ?, ?)').run(userId, today, streakCount);
      const record = db.prepare('SELECT * FROM login_streaks WHERE user_id = ? AND login_date = ?').get(userId, today);
      res.json(record);
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.get('/api/login-streak/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const today = new Date().toISOString().split('T')[0];
      const current = db.prepare('SELECT * FROM login_streaks WHERE user_id = ? AND login_date = ?').get(userId, today) as any;
      const last7 = db.prepare('SELECT login_date, streak_count FROM login_streaks WHERE user_id = ? ORDER BY login_date DESC LIMIT 7').all(userId);
      res.json({
        streak: current?.streak_count || 0,
        today_logged: !!current,
        history: last7
      });
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  // Badge definitions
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

  function checkAndAwardBadges(userId: number | string) {
    const maxStreakRow = db.prepare('SELECT MAX(streak_count) as val FROM login_streaks WHERE user_id = ?').get(userId) as any;
    const completedTasksRow = db.prepare("SELECT COUNT(*) as val FROM tasks WHERE assigned_to = ? AND status = 'done'").get(userId) as any;
    const tasbeehCompletionsRow = db.prepare('SELECT COUNT(*) as val FROM tasbeeh_records WHERE user_id = ? AND completed = 1').get(userId) as any;
    const tasbeehPointsRow = db.prepare('SELECT COALESCE(SUM(points_earned), 0) as val FROM tasbeeh_records WHERE user_id = ?').get(userId) as any;
    const projectCountRow = db.prepare("SELECT COUNT(DISTINCT project_id) as val FROM tasks WHERE assigned_to = ? AND status = 'done'").get(userId) as any;

    const stats = {
      maxStreak: maxStreakRow?.val || 0,
      completedTasks: completedTasksRow?.val || 0,
      tasbeehCompletions: tasbeehCompletionsRow?.val || 0,
      tasbeehPoints: tasbeehPointsRow?.val || 0,
      projectCount: projectCountRow?.val || 0,
    };

    const today = new Date().toISOString().split('T')[0];
    const earnedBadges = db.prepare('SELECT badge_id FROM user_badges WHERE user_id = ?').all(userId) as any[];
    const earnedSet = new Set(earnedBadges.map((b: any) => b.badge_id));

    for (const [badgeId, checkFn] of Object.entries(BADGE_RULES)) {
      if (!earnedSet.has(badgeId) && checkFn(stats)) {
        try {
          db.prepare('INSERT INTO user_badges (user_id, badge_id, earned_at) VALUES (?, ?, ?)').run(userId, badgeId, today);
        } catch (e) {}
      }
    }

    return db.prepare('SELECT * FROM user_badges WHERE user_id = ? ORDER BY earned_at DESC').all(userId);
  }

  app.get('/api/badges/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const earned = checkAndAwardBadges(userId);
      res.json(earned);
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.get('/api/badges/:userId/selected', (req, res) => {
    try {
      const { userId } = req.params;
      const selected = db.prepare('SELECT badge_id, slot FROM user_selected_badges WHERE user_id = ? ORDER BY slot').all(userId);
      res.json(selected);
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.put('/api/badges/:userId/selected', (req, res) => {
    try {
      const { userId } = req.params;
      const { badges } = req.body;
      if (!Array.isArray(badges) || badges.length > 3) {
        return res.status(400).json({ error: 'Maximum 3 badges allowed' });
      }
      const earned = db.prepare('SELECT badge_id FROM user_badges WHERE user_id = ?').all(userId) as any[];
      const earnedSet = new Set(earned.map((b: any) => b.badge_id));
      const validBadges = [...new Set(badges.filter((b: string) => earnedSet.has(b)))];

      db.prepare('DELETE FROM user_selected_badges WHERE user_id = ?').run(userId);
      const insert = db.prepare('INSERT INTO user_selected_badges (user_id, badge_id, slot) VALUES (?, ?, ?)');
      validBadges.forEach((badgeId: string, i: number) => {
        insert.run(userId, badgeId, i + 1);
      });

      const selected = db.prepare('SELECT badge_id, slot FROM user_selected_badges WHERE user_id = ? ORDER BY slot').all(userId);
      res.json(selected);
    } catch (err) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  // Admin Evaluations (by team/trainees)
  app.get('/api/admin-evaluations', (req, res) => {
    try {
      const evals = db.prepare(`
        SELECT ae.*, t1.name as admin_name, t2.name as evaluator_name 
        FROM admin_evaluations ae 
        LEFT JOIN team t1 ON ae.admin_id = t1.id 
        LEFT JOIN team t2 ON ae.evaluator_id = t2.id 
        ORDER BY ae.created_at DESC
      `).all();
      res.json(evals);
    } catch (error) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.post('/api/admin-evaluations', (req, res) => {
    try {
      const { admin_id, evaluator_id, evaluator_type, month, communication_score, support_score, fairness_score, leadership_score, organization_score, notes } = req.body;
      const stmt = db.prepare(`INSERT INTO admin_evaluations (admin_id, evaluator_id, evaluator_type, month, communication_score, support_score, fairness_score, leadership_score, organization_score, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      stmt.run(admin_id, evaluator_id, evaluator_type, month, communication_score, support_score, fairness_score, leadership_score, organization_score, notes);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  // Company Feedback (by trainees and team)
  app.get('/api/company-feedback', (req, res) => {
    try {
      const feedback = db.prepare(`
        SELECT cf.*, t.name as user_name, t.role as user_role
        FROM company_feedback cf 
        LEFT JOIN team t ON cf.user_id = t.id 
        ORDER BY cf.created_at DESC
      `).all();
      res.json(feedback);
    } catch (error) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.post('/api/company-feedback', (req, res) => {
    try {
      const { user_id, user_type, month, overall_rating, environment_rating, growth_rating, suggestions, notes } = req.body;
      const stmt = db.prepare(`INSERT INTO company_feedback (user_id, user_type, month, overall_rating, environment_rating, growth_rating, suggestions, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      stmt.run(user_id, user_type, month, overall_rating, environment_rating, growth_rating, suggestions, notes);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.get('/api/export-data', (req, res) => {
    try {
      const tables = [
        'projects', 'tasks', 'team', 'expenses', 'goals',
        'evaluations', 'trainee_evaluations', 'notifications',
        'project_updates', 'project_items', 'marketing_strategies',
        'sponsored_ads', 'reels_schedule', 'tasbeeh_records',
        'login_streaks', 'user_badges', 'user_selected_badges',
        'admin_evaluations', 'company_feedback'
      ];
      const data: Record<string, any[]> = {};
      for (const table of tables) {
        try {
          const rows = db.prepare(`SELECT * FROM ${table}`).all();
          if (table === 'team') {
            data[table] = rows.map((r: any) => { const { password, ...rest } = r; return rest; });
          } else {
            data[table] = rows;
          }
        } catch { data[table] = []; }
      }
      data._export_date = [{ date: new Date().toISOString() }];
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="studio_backup_${new Date().toISOString().slice(0, 10)}.json"`);
      res.send(JSON.stringify(data, null, 2));
    } catch (error) {
      console.error('Export error:', error);
      res.status(500).json({ error: 'Failed to export data' });
    }
  });

  app.post('/api/import-data', express.json({ limit: '50mb' }), (req, res) => {
    try {
      const data = req.body;
      if (!data || typeof data !== 'object') {
        return res.status(400).json({ error: 'Invalid data format' });
      }

      const tableOrder = [
        'team', 'projects', 'tasks', 'expenses', 'goals',
        'evaluations', 'trainee_evaluations', 'notifications',
        'project_updates', 'project_items', 'marketing_strategies',
        'sponsored_ads', 'reels_schedule', 'tasbeeh_records',
        'login_streaks', 'user_badges', 'user_selected_badges',
        'admin_evaluations', 'company_feedback'
      ];

      const importTransaction = db.transaction(() => {
        const reverseOrder = [...tableOrder].reverse();
        for (const table of reverseOrder) {
          try { db.prepare(`DELETE FROM ${table}`).run(); } catch {}
        }

        for (const table of tableOrder) {
          const rows = data[table];
          if (!Array.isArray(rows) || rows.length === 0) continue;

          if (table === 'team') {
            for (const row of rows) {
              if (!row.password) {
                row.password = '123456';
              }
            }
          }

          const columns = Object.keys(rows[0]);
          if (table === 'team' && !columns.includes('password')) {
            columns.push('password');
          }
          const placeholders = columns.map(() => '?').join(', ');
          const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`);
          for (const row of rows) {
            try {
              stmt.run(...columns.map(col => row[col] ?? null));
            } catch (e) {
              console.warn(`Skipped row in ${table}:`, e);
            }
          }
        }
      });

      importTransaction();
      res.json({ success: true, message: 'Data imported successfully' });
    } catch (error) {
      console.error('Import error:', error);
      res.status(500).json({ error: 'Failed to import data' });
    }
  });

  // Vite middleware
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: undefined,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (!req.path.startsWith('/api')) {
        res.sendFile(path.join(distPath, 'index.html'));
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  const shutdown = () => {
    console.log('Shutting down gracefully...');
    server.close(() => {
      console.log('Server closed.');
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer();
