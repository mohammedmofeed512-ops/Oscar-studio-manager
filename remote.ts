// Remote access: (1) a free Cloudflare quick tunnel started by the server itself, whose address is
// published to Supabase so the fixed link .../functions/v1/oscar always redirects to it;
// (2) a team password gate for every request that arrives through the tunnel (LAN stays open).
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, execFileSync, type ChildProcess } from 'child_process';
import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import { getOne, run } from './pgdb.js';

const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_KEY || '';
const TOKEN = process.env.CLOUD_BACKUP_TOKEN || '';
export const FIXED_LINK = URL_ ? `${URL_}/functions/v1/oscar` : '';
const BIN_DIR = path.join(process.cwd(), 'bin');
const BIN = path.join(BIN_DIR, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');

export const remoteStatus = {
  enabled: process.env.REMOTE_ACCESS !== 'off',
  state: 'off' as 'off' | 'downloading' | 'starting' | 'online' | 'error',
  url: null as string | null,
  fixedLink: FIXED_LINK,
  error: null as string | null,
  passwordSet: false,
};

// ---------- settings ----------
async function getSetting(key: string): Promise<any> {
  const r: any = await getOne('SELECT value FROM app_settings WHERE key = ?', [key]);
  return r ? r.value : null;
}
async function setSetting(key: string, value: any) {
  await run('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()', [key, JSON.stringify(value)]);
}

// ---------- password gate ----------
let gate: { hash: string; salt: string; secret: string } | null = null;
async function loadGate() {
  let secret = await getSetting('remote_secret');
  if (!secret) { secret = crypto.randomBytes(32).toString('hex'); await setSetting('remote_secret', secret); }
  const pw = await getSetting('remote_password');
  gate = pw ? { hash: pw.hash, salt: pw.salt, secret } : { hash: '', salt: '', secret };
  remoteStatus.passwordSet = Boolean(pw);
}
const hashPw = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 32).toString('hex');
const cookieValue = () => crypto.createHmac('sha256', gate!.secret).update(gate!.hash).digest('hex');

function isRemote(req: Request) {
  // anything coming through Cloudflare carries cf-* headers; the tunnel connects from localhost
  if (req.headers['cf-ray'] || req.headers['cf-connecting-ip']) return true;
  const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  const lan = ip === '127.0.0.1' || ip === '::1' || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|fe80:|fd)/i.test(ip);
  return !lan;
}
function readCookie(req: Request, name: string) {
  const m = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
}
function safeEq(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
function gatePage(msg = '', next = '/') {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Oscar — دخول الفريق</title><link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#4f46e5">
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;background:linear-gradient(135deg,#312e81,#7c3aed,#db2777)}
.c{background:rgba(255,255,255,.12);backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,.25);border-radius:20px;padding:32px;width:min(340px,88vw);color:#fff;text-align:center}
input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:0;font-size:16px;margin:14px 0;text-align:center}
button{width:100%;padding:12px;border:0;border-radius:10px;background:#fff;color:#4f46e5;font-weight:700;font-size:16px;cursor:pointer}.e{color:#fecaca;font-size:14px;margin-top:10px}</style></head>
<body><form class="c" method="post" action="/__access"><h2 style="margin:0 0 6px">أوسكار ستوديو</h2><div style="opacity:.8;font-size:14px">كلمة سر الفريق</div>
<input type="password" name="password" autofocus autocomplete="current-password" required><input type="hidden" name="next" value="${esc(next)}">
<button>دخول</button>${msg ? `<div class="e">${esc(msg)}</div>` : ''}</form></body></html>`;
}

const tries = new Map<string, { n: number; t: number }>();

export function registerRemoteAccess(app: Express) {
  // must be registered before every other route
  app.use(async (req: Request, res: Response, next: NextFunction) => {
    if (!isRemote(req)) return next();
    if (!gate) await loadGate();
    if (req.path === '/manifest.json' || req.path.startsWith('/icons/')) return next();
    if (req.path === '/__access' && req.method === 'POST') {
      const ip = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || '');
      const t = tries.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - t.t > 15 * 60_000) { t.n = 0; t.t = Date.now(); }
      if (t.n >= 10) return res.status(429).send(gatePage('محاولات كثيرة، جرّب بعد ربع ساعة'));
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
        const pw = form.get('password') || '';
        const nxt = (form.get('next') || '/').startsWith('/') && !(form.get('next') || '').startsWith('//') ? form.get('next')! : '/';
        if (!gate!.hash) return res.status(403).send(gatePage('لم يُحدَّد كلمة سر بعد. المدير يحددها من صفحة «تثبيت البرنامج» داخل الاستوديو.'));
        if (!safeEq(hashPw(pw, gate!.salt), gate!.hash)) { t.n++; tries.set(ip, t); return res.status(401).send(gatePage('كلمة السر غير صحيحة', nxt)); }
        tries.delete(ip);
        res.setHeader('Set-Cookie', `oscar_access=${cookieValue()}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
        res.redirect(303, nxt);
      });
      return;
    }
    if (gate!.hash && safeEq(readCookie(req, 'oscar_access'), cookieValue())) return next();
    if (req.path.startsWith('/api/') || req.path.startsWith('/download/')) return res.status(401).json({ error: 'team password required' });
    res.status(401).send(gatePage(gate!.hash ? '' : 'لم يُحدَّد كلمة سر بعد. المدير يحددها من صفحة «تثبيت البرنامج» داخل الاستوديو.', req.originalUrl));
  });

  app.get('/api/remote/status', async (_req, res) => { if (!gate) await loadGate(); res.json(remoteStatus); });

  // setting the password is only allowed from inside the studio network
  app.post('/api/remote/password', express.json(), async (req, res) => {
    if (isRemote(req)) return res.status(403).json({ error: 'من داخل الاستوديو فقط' });
    if (!gate) await loadGate();
    if (gate!.hash && !safeEq(hashPw(String(req.body?.current || ''), gate!.salt), gate!.hash)) return res.status(401).json({ error: 'كلمة السر الحالية غير صحيحة' });
    const pw = String(req.body?.password || '');
    if (pw.length < 6) return res.status(400).json({ error: 'كلمة السر 6 أحرف على الأقل' });
    const salt = crypto.randomBytes(16).toString('hex');
    await setSetting('remote_password', { hash: hashPw(pw, salt), salt });
    await loadGate();
    res.json({ ok: true });
  });
}

// ---------- tunnel ----------
async function publish(url: string | null) {
  if (!URL_ || !KEY || !TOKEN) return;
  try {
    await fetch(`${URL_}/rest/v1/rpc/oscar_set_link`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: TOKEN, p_url: url }),
    });
  } catch (e: any) { console.error('[Remote] could not publish link:', e?.message); }
}

async function ensureBinary(): Promise<boolean> {
  if (fs.existsSync(BIN)) return true;
  const arch = os.arch() === 'arm64' ? 'arm64' : 'amd64';
  let asset = '';
  if (process.platform === 'darwin') asset = `cloudflared-darwin-${arch}.tgz`;
  else if (process.platform === 'linux') asset = `cloudflared-linux-${arch}`;
  else if (process.platform === 'win32') asset = `cloudflared-windows-${arch}.exe`;
  else return false;
  remoteStatus.state = 'downloading';
  fs.mkdirSync(BIN_DIR, { recursive: true });
  const res = await fetch(`https://github.com/cloudflare/cloudflared/releases/latest/download/${asset}`);
  if (!res.ok) throw new Error(`download failed ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (asset.endsWith('.tgz')) {
    const tgz = path.join(BIN_DIR, asset);
    fs.writeFileSync(tgz, buf);
    execFileSync('tar', ['-xzf', tgz, '-C', BIN_DIR]);
    fs.renameSync(tgz, tgz + '.done');
  } else fs.writeFileSync(BIN, buf);
  fs.chmodSync(BIN, 0o755);
  return true;
}

let child: ChildProcess | null = null;
let stopping = false;

export async function startTunnel(port: number) {
  if (!remoteStatus.enabled) return;
  try {
    if (!(await ensureBinary())) { remoteStatus.state = 'error'; remoteStatus.error = 'نظام غير مدعوم'; return; }
  } catch (e: any) {
    remoteStatus.state = 'error'; remoteStatus.error = 'لم يتم تحميل أداة النفق (يحتاج إنترنت)';
    console.error('[Remote]', e?.message);
    setTimeout(() => startTunnel(port), 5 * 60_000);
    return;
  }
  remoteStatus.state = 'starting';
  child = spawn(BIN, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  const onData = (b: Buffer) => {
    const m = b.toString().match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
    if (m && m[0] !== remoteStatus.url) {
      remoteStatus.url = m[0]; remoteStatus.state = 'online'; remoteStatus.error = null;
      console.log(`[Remote] 🌍 Online link: ${FIXED_LINK || m[0]}  (→ ${m[0]})`);
      publish(m[0]);
    }
  };
  child.stdout?.on('data', onData);
  child.stderr?.on('data', onData);
  child.on('exit', () => {
    child = null; remoteStatus.url = null;
    if (stopping) return;
    remoteStatus.state = 'error'; remoteStatus.error = 'انقطع النفق، إعادة المحاولة…';
    setTimeout(() => startTunnel(port), 30_000);
  });
}

export function stopTunnel() {
  stopping = true;
  publish(null);
  try { child?.kill(); } catch { /* ignore */ }
}
