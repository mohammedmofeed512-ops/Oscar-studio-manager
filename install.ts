import os from 'os';
import type { Express } from 'express';

// Team links + downloadable launchers for Mac / Windows (they just open the server URL as an app window)
function lanAddresses(): string[] {
  const out: string[] = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      if (/^(utun|awdl|llw|bridge|docker|veth|vmnet|vboxnet)/i.test(name)) continue;
      out.push(a.address);
    }
  }
  // home/office networks first
  return out.sort((a, b) => Number(!/^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)) - Number(!/^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(b)));
}

export function networkInfo(port: number) {
  const ips = lanAddresses();
  let host = os.hostname().replace(/\.local$/i, '');
  const urls = ips.map((ip) => `http://${ip}:${port}`);
  const local = /^[a-z0-9-]+$/i.test(host) ? `http://${host}.local:${port}` : null;
  return { port, ips, urls, primary: urls[0] || `http://localhost:${port}`, bonjour: local, hostname: host };
}

const safe = (u: string) => u.replace(/[^a-zA-Z0-9:/.\-]/g, '');

export function registerInstallRoutes(app: Express, port: number) {
  app.get('/api/network-info', (_req, res) => res.json(networkInfo(port)));

  app.get('/download/oscar-mac.command', (req, res) => {
    const url = safe(String(req.query.url || networkInfo(port).primary));
    const script = `#!/bin/bash
# Oscar Team Manager — يفتح البرنامج كنافذة تطبيق على الماك
URL="${url}"
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL" --window-size=1400,900
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$URL" --window-size=1400,900
else
  open "$URL"
fi
`;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="Oscar-Mac.command"');
    res.send(script);
  });

  app.get('/download/oscar-windows.cmd', (req, res) => {
    const url = safe(String(req.query.url || networkInfo(port).primary));
    const script = [
      '@echo off',
      'rem Oscar Team Manager - opens the app in its own window',
      `set URL=${url}`,
      'where msedge >nul 2>nul && (start "" msedge --app=%URL% & exit /b)',
      'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%URL% & exit /b)',
      'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=%URL% & exit /b)',
      'start "" %URL%',
      '',
    ].join('\r\n');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="Oscar-Windows.cmd"');
    res.send(script);
  });
}
