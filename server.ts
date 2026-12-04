import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import { createServer as createViteServer } from 'vite';
import { getAll, getOne, run, rawQuery, withTransaction, initSchema, closeDb, dbKind } from './pgdb.js';
import os from 'os';
import { initWeddingsSchema } from './weddings.js';
import { initAcademySchema } from './academy.js';
import { initProductionSchema } from './production.js';
import { initFinanceSchema } from './finance.js';
import { registerApiRoutes, createBackup, TABLES_FOR_BACKUP, logError } from './routes.js';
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

function setupBackupSchedule() {
  cron.schedule('0 2 * * *', () => createBackup('daily'), { timezone: process.env.TZ || 'Asia/Gaza' });
  cron.schedule('0 3 * * 0', () => createBackup('weekly'), { timezone: process.env.TZ || 'Asia/Gaza' });
  cron.schedule('0 4 1 * *', () => createBackup('monthly'), { timezone: process.env.TZ || 'Asia/Gaza' });
  cron.schedule('0 5 1 1 *', () => createBackup('yearly'), { timezone: process.env.TZ || 'Asia/Gaza' });
  console.log('[Backup] Scheduled: daily 2AM, weekly Sun 3AM, monthly 1st 4AM, yearly Jan1 5AM');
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
  registerApiRoutes(app, { notify: sendWhatsAppNotification, bigJson: express.json({ limit: '50mb' }) });
  registerInstallRoutes(app, PORT);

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
