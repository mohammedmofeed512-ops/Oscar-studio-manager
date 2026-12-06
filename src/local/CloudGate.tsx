import React, { useEffect, useState } from 'react';
import { boot, getSession, signIn, loadMe, cachedMe, syncNow, syncState, changePassword, signOutLocal, takeOver } from './engine';

const ROLE_MAP: Record<string, string> = { owner: 'admin', dept_manager: 'admin', member: 'team', trainee: 'trainee', partner: 'partner' };

// fills the old app's login state from the cloud account
async function applyIdentity(me: any) {
  let name = me.display_name; let id: any = me.team_id;
  if (me.team_id) {
    try { const r = await fetch(`/api/team/${me.team_id}`); if (r.ok) { const t = await r.json(); name = t.name || name; } } catch { /* offline */ }
  }
  localStorage.setItem('studio_user', name);
  localStorage.setItem('studio_role', ROLE_MAP[me.role] || 'team');
  if (id) localStorage.setItem('studio_user_id', String(id)); else localStorage.removeItem('studio_user_id');
  localStorage.setItem('oscar_role', me.role);
  localStorage.setItem('oscar_departments', JSON.stringify(me.departments || []));
  // count today's visit for the "حماسة" streak (once a day per person)
  if (id) {
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(`oscar_streak_${id}`) !== today) {
      fetch(`/api/login-streak/${id}`, { method: 'POST' }).then(() => localStorage.setItem(`oscar_streak_${id}`, today)).catch(() => {});
    }
  }
  const deps: string[] = me.departments || [];
  if (me.role === 'dept_manager' && deps.length === 1) localStorage.setItem('studio_department', deps[0]);
}

// studio identity: olive glass + gold
const box = 'min-h-screen flex items-center justify-center p-4 bg-[radial-gradient(1200px_700px_at_85%_-10%,rgba(255,204,35,0.22),transparent_60%),linear-gradient(135deg,#121a0d_0%,#2c3a22_35%,#46593c_70%,#6d6a2a_100%)]';
const card = 'w-full max-w-sm bg-[rgba(16,22,11,0.62)] backdrop-blur-xl border border-[rgba(255,204,35,0.25)] rounded-2xl p-7 text-white text-center shadow-2xl';
const input = 'w-full rounded-xl px-4 py-3 bg-white/95 text-gray-900 text-center mb-3 outline-none focus:ring-2 focus:ring-[#ffcc23]';
const btn = 'w-full rounded-xl py-3 bg-gradient-to-br from-[#ffd84d] to-[#e0a91a] text-[#1c2614] font-bold disabled:opacity-60';
const Logo = () => <img src={`${import.meta.env.BASE_URL}icons/icon-192x192.png`} alt="Oscar Studio" className="w-20 h-20 rounded-2xl mx-auto mb-4 shadow-lg ring-1 ring-[rgba(255,204,35,0.35)]" />;

export default function CloudGate({ children }: { children: React.ReactNode }) {
  const [stage, setStage] = useState<'boot' | 'login' | 'password' | 'loading' | 'ready' | 'stuck' | 'othertab' | 'taken'>('boot');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [u, setU] = useState(''); const [p, setP] = useState('');
  const [np, setNp] = useState(''); const [np2, setNp2] = useState('');

  const enter = async (fresh: boolean) => {
    // already signed in on this device: open straight away from the local copy,
    // and check the account + sync in the background (a weak internet never delays the app)
    const cached = cachedMe();
    if (!fresh && cached && !cached.must_change_password) {
      await applyIdentity(cached);
      setStage('ready');
      if (navigator.onLine) {
        loadMe().then(async (me) => {
          const changed = me.role !== cached.role || JSON.stringify(me.departments) !== JSON.stringify(cached.departments) || me.team_id !== cached.team_id;
          await syncNow();
          if (changed || me.must_change_password) { await applyIdentity(me); window.location.reload(); }
        }).catch(() => { /* offline or slow: keep working locally */ });
      }
      return;
    }
    setStage('loading'); setErr('');
    try {
      let me = cachedMe();
      if (navigator.onLine || fresh) {
        try { me = await loadMe(); } catch (e: any) { if (fresh || !me) throw e; }
      }
      if (!me) throw new Error('يلزم اتصال بالإنترنت لأول دخول');
      if (me.must_change_password && navigator.onLine) { setStage('password'); return; }
      if (navigator.onLine) await syncNow();
      if (syncState.error && fresh) throw new Error(syncState.error);
      await applyIdentity(me);
      setStage('ready');
    } catch (e: any) {
      setErr(e?.message || 'خطأ'); setStage('login');
    }
  };

  useEffect(() => {
    // if starting takes unusually long, tell the user instead of spinning forever
    const slow = setTimeout(() => setStage((st) => (st === 'boot' ? 'stuck' : st)), 25000);
    const start = () => boot().finally(() => clearTimeout(slow)).then(() => (getSession() ? enter(false) : setStage('login'))).catch((e) => {
      if (e?.name === 'OtherTabError') { setStage('othertab'); return; }
      setErr('تعذّر تشغيل قاعدة البيانات على هذا الجهاز: ' + (e?.message || e)); setStage('login');
    });
    (window as any).__oscarStart = start;
    start();
    const taken = () => setStage('taken');
    window.addEventListener('oscar-tab-taken', taken);
    const expired = () => { signOutLocal(); setStage('login'); setErr('انتهت الجلسة، سجّل الدخول من جديد'); };
    window.addEventListener('oscar-auth-expired', expired);
    return () => window.removeEventListener('oscar-auth-expired', expired);
  }, []);

  if (stage === 'ready') return <>{children}<SyncBadge /></>;

  if (stage === 'othertab' || stage === 'taken') {
    return (
      <div className={box} dir="rtl"><div className={card}>
        <Logo />
        <h1 className="text-xl font-bold mb-2">{stage === 'taken' ? 'انتقل البرنامج إلى نافذة أخرى' : 'البرنامج مفتوح في نافذة أخرى'}</h1>
        <p className="text-sm opacity-90 mb-4">يعمل البرنامج في نافذة واحدة على هذا الجهاز حتى لا تتعارض البيانات. تقدر تكمل هناك، أو تستخدمه هنا.</p>
        <button className={btn} onClick={async () => {
          if (stage === 'taken') { sessionStorage.setItem('oscar_take_over', '1'); window.location.reload(); return; }
          setStage('boot'); await takeOver(); (window as any).__oscarStart?.();
        }}>استخدمه هنا</button>
      </div></div>
    );
  }

  if (stage === 'stuck') {
    return (
      <div className={box} dir="rtl"><div className={card}>
        <h1 className="text-xl font-bold mb-2">البرنامج يأخذ وقتاً أطول من المعتاد</h1>
        <p className="text-sm opacity-90 mb-4">غالباً يكون السبب تحديثاً جديداً يُنزَّل الآن، أو أن البرنامج مفتوح في نافذة أخرى عالقة. أغلق النوافذ الأخرى للبرنامج ثم اضغط إعادة المحاولة.</p>
        <button className={btn} onClick={() => window.location.reload()}>إعادة المحاولة</button>
        <button className="w-full mt-3 text-xs underline opacity-80" onClick={async () => {
          if (!window.confirm('سيتم حذف نسخة البيانات المحفوظة على هذا الجهاز فقط، ثم تُنزَّل من جديد من السحابة. أي تعديل لم يُزامَن بعد من هذا الجهاز سيضيع. متابعة؟')) return;
          try { await new Promise((res) => { const r = indexedDB.deleteDatabase('/pglite/oscar-studio'); r.onsuccess = r.onerror = r.onblocked = () => res(null); }); } catch { /* ignore */ }
          localStorage.removeItem('oscar_me');
          window.location.reload();
        }}>ما زال لا يعمل؟ إعادة تجهيز نسخة هذا الجهاز</button>
      </div></div>
    );
  }

  if (stage === 'boot' || stage === 'loading') {
    return (
      <div className={box} dir="rtl"><div className={card}>
        <Logo /><h1 className="text-2xl font-bold mb-2 text-[#ffcc23]">Oscar Studio</h1>
        <div className="animate-pulse opacity-90">{stage === 'boot' ? 'تجهيز البرنامج…' : 'مزامنة البيانات… (أول مرة قد تأخذ دقيقة)'}</div>
      </div></div>
    );
  }

  if (stage === 'password') {
    const save = async () => {
      if (np.length < 6) return setErr('كلمة السر 6 أحرف على الأقل');
      if (np !== np2) return setErr('كلمتا السر غير متطابقتين');
      setBusy(true); setErr('');
      try { await changePassword(np); await enter(true); } catch (e: any) { setErr(e?.message || 'خطأ'); } finally { setBusy(false); }
    };
    return (
      <div className={box} dir="rtl"><div className={card}>
        <h1 className="text-xl font-bold mb-1">اختر كلمة سر جديدة</h1>
        <p className="text-sm opacity-80 mb-4">أول دخول لك. كلمة السر هذه خاصة بك ولا يعرفها أحد غيرك.</p>
        <input type="password" className={input} placeholder="كلمة السر الجديدة" value={np} onChange={(e) => setNp(e.target.value)} />
        <input type="password" className={input} placeholder="تأكيد كلمة السر" value={np2} onChange={(e) => setNp2(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <button className={btn} disabled={busy} onClick={save}>حفظ والدخول</button>
        {err && <div className="text-red-200 text-sm mt-3">{err}</div>}
      </div></div>
    );
  }

  const login = async () => {
    if (!u || !p) return;
    if (!navigator.onLine) return setErr('أول دخول على هذا الجهاز يحتاج إنترنت');
    setBusy(true); setErr('');
    try { await signIn(u, p); await enter(true); } catch (e: any) { setErr(e?.message || 'خطأ'); setStage('login'); } finally { setBusy(false); }
  };
  return (
    <div className={box} dir="rtl"><div className={card}>
      <Logo /><h1 className="text-2xl font-bold mb-1 text-[#ffcc23]">Oscar Studio</h1>
      <p className="text-sm opacity-80 mb-5">تسجيل الدخول</p>
      <input className={input} dir="ltr" autoCapitalize="none" autoComplete="username" placeholder="اسم المستخدم" value={u} onChange={(e) => setU(e.target.value)} />
      <input type="password" className={input} autoComplete="current-password" placeholder="كلمة السر" value={p} onChange={(e) => setP(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && login()} />
      <button className={btn} disabled={busy} onClick={login}>{busy ? '…' : 'دخول'}</button>
      {err && <div className="text-red-200 text-sm mt-3">{err}</div>}
      <p className="text-[11px] opacity-70 mt-5">بعد أول دخول يعمل البرنامج بدون إنترنت، ويزامن تلقائياً عند الاتصال.</p>
    </div></div>
  );
}

// small floating status: synced / waiting for internet / pending changes
export function SyncBadge() {
  const [, force] = useState(0);
  useEffect(() => {
    let off: any;
    import('./engine').then((e) => { off = e.onSyncChange(() => force((x) => x + 1)); });
    const t = setInterval(() => force((x) => x + 1), 15000);
    return () => { off?.(); clearInterval(t); };
  }, []);
  const s = syncState;
  const label = !s.online ? `بدون إنترنت${s.pending ? ` · ${s.pending} تغيير بانتظار المزامنة` : ' · يعمل محلياً'}`
    : s.syncing ? 'جاري المزامنة…'
    : s.error ? 'تعذّرت المزامنة، ستُعاد المحاولة'
    : s.pending ? `${s.pending} تغيير بانتظار المزامنة` : 'متزامن ✓';
  const color = !s.online ? 'bg-amber-500' : s.error ? 'bg-red-500' : s.pending || s.syncing ? 'bg-blue-500' : 'bg-green-600';
  return (
    <button onClick={() => syncNow()} title={s.lastSync ? `آخر مزامنة: ${new Date(s.lastSync).toLocaleString('ar')}` : ''}
      className={`fixed bottom-3 left-3 z-[60] text-white text-xs px-3 py-1.5 rounded-full shadow-lg ${color} print:hidden`} dir="rtl">
      {label}
    </button>
  );
}
