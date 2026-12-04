import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { Monitor, Laptop, Smartphone, Download, Copy, Check, Wifi, Globe, KeyRound, Instagram } from 'lucide-react';

// Public page: links + launchers for Mac, Windows, iPhone and Android
function CloudInstall() {
  const link = window.location.origin + import.meta.env.BASE_URL;
  const [qr, setQr] = useState('');
  useEffect(() => { QRCode.toDataURL(link, { width: 220, margin: 1 }).then(setQr).catch(() => {}); }, []);
  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  return (
    <div className="max-w-3xl mx-auto space-y-4" dir="rtl">
      <h1 className="text-2xl font-bold text-gray-900">تثبيت برنامج أوسكار</h1>
      <div className={`${card} flex flex-col sm:flex-row gap-5 items-center`}>
        {qr && <img src={qr} alt="QR" className="w-44 h-44 rounded-lg border border-gray-200 bg-white" />}
        <div className="flex-1 space-y-2">
          <div className="font-bold text-gray-800">رابط البرنامج</div>
          <div dir="ltr" className="font-mono text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 select-all">{link}</div>
          <p className="text-sm text-gray-600">يعمل من أي مكان. بعد أول دخول يعمل بدون إنترنت، ويزامن تلقائياً عند الاتصال.</p>
        </div>
      </div>
      <div className={card}>
        <div className="font-bold text-gray-800 mb-2">تثبيته كتطبيق</div>
        <ul className="text-sm text-gray-600 space-y-1 list-disc pr-5">
          <li><b>ماك / ويندوز (Chrome أو Edge):</b> أيقونة التثبيت في شريط العنوان، أو القائمة ← «تثبيت أوسكار».</li>
          <li><b>ماك (Safari):</b> ملف ← إضافة إلى Dock.</li>
          <li><b>آيفون:</b> Safari ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية».</li>
          <li><b>أندرويد:</b> Chrome ← القائمة ⋮ ← «تثبيت التطبيق».</li>
        </ul>
      </div>
      <VersionCard />
      <div className={`${card} flex items-center justify-between gap-3`}>
        <div>
          <div className="text-xs text-gray-500">تصميم وتطوير</div>
          <div className="font-bold text-gray-900">أ. محمد مفيد</div>
          <div className="text-xs text-gray-500">مدرب جرافيك وخبير وسائط متعددة</div>
        </div>
        <a href="https://www.instagram.com/motion_512" target="_blank" rel="noopener noreferrer" dir="ltr"
          className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold text-gray-800">
          <Instagram className="w-4 h-4" />@motion_512
        </a>
      </div>
    </div>
  );
}

declare const __APP_VERSION__: string;
function VersionCard() {
  const [latest, setLatest] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'checking' | 'updating'>('idle');
  const current = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '—';
  const check = async () => {
    setState('checking');
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
      const d = await r.json(); setLatest(d.version);
    } catch { setLatest(null); }
    setState('idle');
  };
  useEffect(() => { if (navigator.onLine) check(); }, []);
  const update = async () => {
    setState('updating');
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
      if (reg?.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      const keys = await (window as any).caches?.keys?.();
      // keep the service worker cache tidy; the new files are fetched on reload
      if (keys) for (const k of keys) if (!k.startsWith('workbox-precache')) await caches.delete(k);
    } catch { /* ignore */ }
    setTimeout(() => window.location.reload(), 1200);
  };
  const hasUpdate = latest && latest !== current;
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="text-xs text-gray-500">إصدار البرنامج</div>
        <div className="font-bold text-gray-900" dir="ltr">v{current}</div>
        <div className="text-xs mt-0.5">{!navigator.onLine ? <span className="text-gray-500">بدون إنترنت — لا يمكن التحقق من التحديثات</span>
          : hasUpdate ? <span className="text-amber-600">يوجد إصدار أحدث: <span dir="ltr">v{latest}</span></span>
          : latest ? <span className="text-green-700">أنت على آخر إصدار ✓</span> : null}</div>
      </div>
      {hasUpdate
        ? <button onClick={update} disabled={state === 'updating'} className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-60">{state === 'updating' ? 'جاري التحديث…' : 'تحديث الآن'}</button>
        : <button onClick={check} disabled={state !== 'idle' || !navigator.onLine} className="border border-gray-300 rounded-lg px-4 py-2 text-sm disabled:opacity-50">{state === 'checking' ? 'جاري التحقق…' : 'التحقق من التحديثات'}</button>}
    </div>
  );
}

export default function Install() {
  if (import.meta.env.VITE_CLOUD) return <CloudInstall />;
  return <InstallLocal />;
}

function InstallLocal() {
  const [info, setInfo] = useState<any>(null);
  const [url, setUrl] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [remote, setRemote] = useState<any>(null);
  const [pw, setPw] = useState({ current: '', password: '' });
  const [pwMsg, setPwMsg] = useState('');
  const loadRemote = () => fetch('/api/remote/status').then((r) => r.json()).then(setRemote).catch(() => {});
  useEffect(() => { loadRemote(); const t = setInterval(loadRemote, 10000); return () => clearInterval(t); }, []);
  const savePw = async () => {
    setPwMsg('');
    const r = await fetch('/api/remote/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pw) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { setPwMsg('✓ تم حفظ كلمة السر'); setPw({ current: '', password: '' }); loadRemote(); } else setPwMsg(d.error || 'خطأ');
  };
  const stateLabel: Record<string, string> = { off: 'متوقف', downloading: 'جاري تجهيز أداة الاتصال…', starting: 'جاري الاتصال…', online: 'متصل ✓', error: 'غير متصل' };

  useEffect(() => {
    fetch('/api/network-info').then((r) => r.json()).then((d) => {
      setInfo(d);
      // if opened from another device, the address it used is already the right one
      const here = window.location.origin;
      const isLocal = /localhost|127\.0\.0\.1/.test(here);
      setUrl(isLocal ? d.primary : here);
    }).catch(() => setUrl(window.location.origin));
  }, []);

  useEffect(() => { if (url) QRCode.toDataURL(url, { width: 220, margin: 1 }).then(setQr).catch(() => setQr('')); }, [url]);

  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } };
  const q = encodeURIComponent(url);
  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  const ua = navigator.userAgent;
  const device = /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : '';

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8" dir="rtl">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">تثبيت برنامج أوسكار</h1>
            <p className="text-sm text-gray-500">نسخة للماك، للويندوز، وللجوال. كلها تعمل على نفس البيانات من جهاز الاستوديو.</p>
          </div>
          <Link to="/" className="text-sm text-indigo-600 underline">دخول البرنامج</Link>
        </div>

        <div className={`${card} flex flex-col sm:flex-row gap-5 items-center`}>
          {qr && <img src={qr} alt="QR" className="w-44 h-44 rounded-lg border border-gray-200 bg-white" />}
          <div className="flex-1 space-y-3 w-full">
            <div className="flex items-center gap-2 text-gray-700 font-bold"><Wifi className="w-5 h-5 text-indigo-600" />رابط البرنامج للفريق</div>
            <div className="flex gap-2">
              <input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 font-mono text-sm" />
              <button onClick={copy} className="border border-gray-300 rounded-lg px-3">{copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}</button>
            </div>
            {info && info.urls.length > 1 && (
              <div className="flex flex-wrap gap-2 text-xs">{info.urls.map((u: string) => <button key={u} dir="ltr" onClick={() => setUrl(u)} className={`px-2 py-1 rounded border ${u === url ? 'border-indigo-500 text-indigo-700' : 'border-gray-300 text-gray-600'}`}>{u}</button>)}</div>
            )}
            {info?.bonjour && <p className="text-xs text-gray-500">رابط بديل لا يتغير إذا تغيّر عنوان الماك: <span dir="ltr" className="font-mono">{info.bonjour}</span> (يعمل على الماك والآيفون، وغالباً على ويندوز 10/11)</p>}
            <p className="text-xs text-gray-500">امسح الرمز بكاميرا الجوال وأنت على نفس شبكة الواي فاي في الاستوديو.</p>
          </div>
        </div>

        {remote?.fixedLink && (
          <div className={`${card} space-y-3`}>
            <div className="flex items-center gap-2 text-gray-700 font-bold"><Globe className="w-5 h-5 text-indigo-600" />الرابط من أي مكان (داخل الاستوديو وخارجه)
              <span className={`text-xs font-normal mr-2 ${remote.state === 'online' ? 'text-green-600' : 'text-amber-600'}`}>{stateLabel[remote.state] || remote.state}{remote.error && remote.state !== 'online' ? ` — ${remote.error}` : ''}</span></div>
            <div className="flex gap-2">
              <input dir="ltr" readOnly value={remote.fixedLink} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 font-mono text-xs" />
              <button onClick={() => setUrl(remote.fixedLink)} className="border border-gray-300 rounded-lg px-3 text-sm">QR</button>
              <button onClick={() => navigator.clipboard?.writeText(remote.fixedLink)} className="border border-gray-300 rounded-lg px-3"><Copy className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-gray-500">هذا الرابط ثابت لا يتغير. ابعثه للفريق مرة واحدة، ويعمل طالما ماك الاستوديو شغّال ومتصل بالإنترنت. من خارج الاستوديو يُطلب «كلمة سر الفريق» مرة على كل جهاز (وبعد كل إعادة تشغيل للماك).</p>
            <div className="border-t pt-3">
              <div className="flex items-center gap-2 text-sm font-bold text-gray-700 mb-2"><KeyRound className="w-4 h-4" />كلمة سر الفريق {remote.passwordSet ? <span className="text-green-600 font-normal">(محددة)</span> : <span className="text-red-600 font-normal">(غير محددة — الرابط الخارجي مقفل حتى تحددها)</span>}</div>
              <div className="flex flex-wrap gap-2">
                {remote.passwordSet && <input type="password" placeholder="كلمة السر الحالية" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />}
                <input type="password" placeholder="كلمة سر جديدة (6 أحرف على الأقل)" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                <button onClick={savePw} className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm">حفظ</button>
                {pwMsg && <span className="text-sm self-center">{pwMsg}</span>}
              </div>
              <p className="text-[11px] text-gray-400 mt-1">تُغيَّر من داخل الاستوديو فقط. تغييرها يطلب الدخول من جديد على كل الأجهزة الخارجية.</p>
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div className={`${card} ${device === 'mac' ? 'ring-2 ring-indigo-400' : ''}`}>
            <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-2"><Laptop className="w-5 h-5" />ماك (بدون تحميل أي ملف)</h2>
            <div className="text-sm text-gray-700 font-medium">من Safari:</div>
            <ol className="text-sm text-gray-600 space-y-1 list-decimal pr-5 mb-2">
              <li>افتح الرابط أعلاه في Safari.</li>
              <li>من شريط القوائم: ملف (File) ← إضافة إلى Dock (Add to Dock).</li>
              <li>تظهر أيقونة أوسكار في الـDock وتفتح كتطبيق مستقل.</li>
            </ol>
            <div className="text-sm text-gray-700 font-medium">أو من Chrome:</div>
            <ol className="text-sm text-gray-600 space-y-1 list-decimal pr-5">
              <li>افتح الرابط في Chrome، ثم القائمة ⋮ ← «إرسال وحفظ ومشاركة» (Cast, save and share).</li>
              <li>اختر «تثبيت الصفحة كتطبيق» أو «إنشاء اختصار» وفعّل «فتح كنافذة».</li>
            </ol>
            <details className="text-xs text-gray-400 mt-2"><summary className="cursor-pointer">طريقة بديلة: ملف تشغيل</summary>
              <a href={`/download/oscar-mac.command?url=${q}`} className="inline-flex items-center gap-1 underline mt-1"><Download className="w-3 h-3" />تحميل Oscar-Mac</a>
              <div className="mt-1">ثم في Terminal: <code dir="ltr">xattr -c ~/Downloads/Oscar-Mac.command; chmod +x ~/Downloads/Oscar-Mac.command</code></div>
            </details>
          </div>

          <div className={`${card} ${device === 'windows' ? 'ring-2 ring-indigo-400' : ''}`}>
            <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-2"><Monitor className="w-5 h-5" />ويندوز (بدون تحميل أي ملف)</h2>
            <ol className="text-sm text-gray-600 space-y-1 list-decimal pr-5">
              <li>افتح الرابط في Chrome أو Edge.</li>
              <li>Chrome: القائمة ⋮ ← «إرسال وحفظ ومشاركة» ← «إنشاء اختصار» وفعّل «فتح كنافذة».</li>
              <li>Edge: القائمة … ← المزيد من الأدوات ← «تثبيت الصفحة كتطبيق» / «Pin to taskbar».</li>
              <li>تظهر أيقونة أوسكار على سطح المكتب وشريط المهام.</li>
            </ol>
            <details className="text-xs text-gray-400 mt-2"><summary className="cursor-pointer">طريقة بديلة: ملف تشغيل</summary>
              <a href={`/download/oscar-windows.cmd?url=${q}`} className="inline-flex items-center gap-1 underline mt-1"><Download className="w-3 h-3" />تحميل Oscar-Windows</a>
            </details>
          </div>

          <div className={`${card} ${device === 'ios' ? 'ring-2 ring-indigo-400' : ''}`}>
            <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-2"><Smartphone className="w-5 h-5" />آيفون / آيباد</h2>
            <ol className="text-sm text-gray-600 space-y-1 list-decimal pr-5">
              <li>افتح الرابط في Safari (امسح رمز QR بالكاميرا).</li>
              <li>اضغط زر المشاركة ⬆︎ ثم «إضافة إلى الشاشة الرئيسية».</li>
              <li>تظهر أيقونة أوسكار وتفتح كتطبيق بملء الشاشة.</li>
            </ol>
          </div>

          <div className={`${card} ${device === 'android' ? 'ring-2 ring-indigo-400' : ''}`}>
            <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-2"><Smartphone className="w-5 h-5" />أندرويد</h2>
            <ol className="text-sm text-gray-600 space-y-1 list-decimal pr-5">
              <li>افتح الرابط في Chrome.</li>
              <li>القائمة ⋮ ← «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».</li>
              <li>تظهر أيقونة أوسكار بين تطبيقاتك.</li>
            </ol>
          </div>
        </div>

        <div className={`${card} text-sm text-gray-600 space-y-1`}>
          <div className="font-bold text-gray-800">ملاحظات</div>
          <p>• كل النسخ تحتاج أن يكون ماك الاستوديو شغّالاً وعليه start-oscar. داخل الاستوديو استعمل رابط الواي فاي (يعمل حتى لو انقطع الإنترنت)، ومن الخارج استعمل الرابط الثابت.</p>
          <p>• البيانات واحدة للجميع؛ أي تعديل من الجوال يظهر فوراً على الماك والويندوز.</p>
                  </div>
      </div>
    </div>
  );
}
