import React, { useEffect, useState } from 'react';
import { ShieldCheck, Plus, KeyRound, Power } from 'lucide-react';

const ROLES: Record<string, string> = { owner: 'مالك (إدارة كاملة)', dept_manager: 'مدير قسم', member: 'عضو فريق', trainee: 'متدرب', partner: 'شريك' };
const DEPTS: Record<string, string> = { weddings: 'الأفراح', academy: 'الأكاديمي', production: 'الإنتاج' };

async function rpc(fn: string, args: any) {
  const eng = await import('../local/engine');
  return eng.rpc(fn, args);
}
const tempPassword = () => Array.from({ length: 8 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');

export default function Accounts() {
  const myRole = localStorage.getItem('oscar_role');
  const myDepts: string[] = JSON.parse(localStorage.getItem('oscar_departments') || '[]');
  const [list, setList] = useState<any[]>([]);
  const [team, setTeam] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState<any>(null);

  const load = async () => {
    setErr('');
    try { const r = await rpc('oscar_members', {}); setList(Array.isArray(r) ? r : []); } catch (e: any) { setErr(navigator.onLine ? e.message : 'إدارة الحسابات تحتاج اتصال بالإنترنت'); }
    try {
      const t = await (await fetch('/api/team')).json(); setTeam(t);
      // opened from a collaborator card: start the new-account form linked to that person
      const want = new URLSearchParams(window.location.hash.split('?')[1] || '').get('team');
      const p = want && t.find((x: any) => String(x.id) === want);
      if (p) setForm((f: any) => f || { username: '', display_name: p.name, role: 'member', departments: ['weddings'], team_id: String(p.id), password: '' });
    } catch { /* ignore */ }
  };
  useEffect(() => { load(); }, []);

  const allowedRoles = myRole === 'owner' ? Object.keys(ROLES) : ['member', 'trainee'];
  const allowedDepts = myRole === 'owner' ? Object.keys(DEPTS) : myDepts;

  const create = async () => {
    setErr(''); setMsg('');
    try {
      const pw = form.password || tempPassword();
      await rpc('oscar_create_member', { p_username: form.username, p_display_name: form.display_name, p_password: pw, p_role: form.role, p_departments: form.departments, p_team_id: form.team_id ? Number(form.team_id) : null });
      setMsg(`تم إنشاء الحساب. اسم المستخدم: ${form.username.toLowerCase()} — كلمة السر المؤقتة: ${pw} (يغيّرها عند أول دخول)`);
      setForm(null); load();
    } catch (e: any) { setErr(e.message); }
  };
  const update = async (m: any, patch: any) => {
    setErr(''); setMsg('');
    try { await rpc('oscar_update_member', { p_user_id: m.user_id, ...patch }); load(); } catch (e: any) { setErr(e.message); }
  };
  const reset = async (m: any) => {
    const pw = tempPassword();
    if (!window.confirm(`إعادة تعيين كلمة سر ${m.display_name}؟`)) return;
    try { await rpc('oscar_reset_password', { p_user_id: m.user_id, p_password: pw }); setMsg(`كلمة السر المؤقتة الجديدة لـ ${m.display_name}: ${pw}`); }
    catch (e: any) { setErr(e.message); }
  };

  const input = 'border border-gray-300 rounded-lg px-3 py-2 text-sm w-full';
  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><ShieldCheck className="w-6 h-6 text-indigo-600" />حسابات الدخول</h1>
        <button onClick={() => setForm({ username: '', display_name: '', role: allowedRoles.includes('member') ? 'member' : allowedRoles[0], departments: myRole === 'owner' ? [] : [...myDepts], team_id: '', password: '' })}
          className="flex items-center gap-1 bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm"><Plus className="w-4 h-4" />حساب جديد</button>
      </div>
      <p className="text-sm text-gray-500">كل شخص يدخل باسم مستخدم وكلمة سر خاصة به. اربط الحساب بعضو من الفريق ليظهر بنفس اسمه ومهامه.</p>
      {err && <div className="wd-alert rounded-lg p-3 text-sm">{err}</div>}
      {msg && <div className="bg-green-50 text-green-800 border border-green-200 rounded-lg p-3 text-sm select-all">{msg}</div>}

      {form && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 grid sm:grid-cols-2 gap-3">
          <label className="text-sm">اسم المستخدم (إنجليزي)<input dir="ltr" className={input} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.replace(/[^a-zA-Z0-9_.-]/g, '') })} /></label>
          <label className="text-sm">الاسم الظاهر<input className={input} value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></label>
          <label className="text-sm">الدور<select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{allowedRoles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</select></label>
          <label className="text-sm">ربط بعضو من الفريق<select className={input} value={form.team_id} onChange={(e) => { const t = team.find((x) => String(x.id) === e.target.value); setForm({ ...form, team_id: e.target.value, display_name: form.display_name || t?.name || '' }); }}>
            <option value="">— بدون —</option>{team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          {form.role !== 'owner' && (
            <div className="text-sm sm:col-span-2">الأقسام {form.role === 'dept_manager' ? '(يدير)' : '(يعمل فيها — اتركها فارغة لكل الأقسام)'}
              <div className="flex gap-3 mt-1">{allowedDepts.map((d) => (
                <label key={d} className="flex items-center gap-1"><input type="checkbox" checked={form.departments.includes(d)} onChange={(e) => setForm({ ...form, departments: e.target.checked ? [...form.departments, d] : form.departments.filter((x: string) => x !== d) })} />{DEPTS[d]}</label>))}</div>
            </div>
          )}
          <label className="text-sm">كلمة سر مؤقتة (اتركها فارغة لتوليد واحدة)<input dir="ltr" className={input} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          <div className="flex items-end gap-2">
            <button onClick={create} disabled={!form.username || !form.display_name} className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm disabled:opacity-50">إنشاء</button>
            <button onClick={() => setForm(null)} className="border border-gray-300 rounded-lg px-4 py-2 text-sm">إلغاء</button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-gray-500 text-xs bg-gray-50"><tr><th className="text-right p-3">الاسم</th><th className="text-right p-3">اسم المستخدم</th><th className="text-right p-3">الدور</th><th className="text-right p-3">الأقسام</th><th className="text-right p-3">الحالة</th><th className="p-3"></th></tr></thead>
          <tbody>
            {list.map((m) => {
              const canManage = myRole === 'owner' || (myRole === 'dept_manager' && ['member', 'trainee'].includes(m.role) && m.departments.length > 0 && m.departments.every((d: string) => myDepts.includes(d)));
              return (
                <tr key={m.user_id} className="border-t border-gray-100">
                  <td className="p-3 font-medium">{m.display_name}</td>
                  <td className="p-3 font-mono text-xs" dir="ltr">{m.username}</td>
                  <td className="p-3">{canManage && myRole === 'owner'
                    ? <select className="border border-gray-200 rounded px-2 py-1 text-xs" value={m.role} onChange={(e) => update(m, { p_role: e.target.value })}>{Object.keys(ROLES).map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</select>
                    : ROLES[m.role]}</td>
                  <td className="p-3 text-xs">{m.role === 'owner' ? 'الكل' : (m.departments.map((d: string) => DEPTS[d]).join('، ') || 'الكل')}</td>
                  <td className="p-3">{m.active ? <span className="text-green-700">فعّال</span> : <span className="text-gray-400">موقوف</span>}</td>
                  <td className="p-3">{canManage && (
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => reset(m)} title="كلمة سر جديدة" className="p-1.5 border border-gray-200 rounded"><KeyRound className="w-4 h-4" /></button>
                      <button onClick={() => update(m, { p_active: !m.active })} title={m.active ? 'إيقاف' : 'تفعيل'} className="p-1.5 border border-gray-200 rounded"><Power className="w-4 h-4" /></button>
                    </div>)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {myRole === 'owner' && <p className="text-xs text-gray-400">تعديل أقسام مدير قسم: غيّر دوره إلى عضو ثم أعده، أو أنشئ له حساباً جديداً. لا يمكن إيقاف آخر مالك.</p>}
    </div>
  );
}
