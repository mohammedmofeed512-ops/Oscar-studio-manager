import React, { useEffect, useState } from 'react';
import { Target, Eye, EyeOff } from 'lucide-react';

const monthName = (m?: string) => (m ? new Date(`${m}-15T12:00:00`).toLocaleDateString('ar', { month: 'long' }) : '');

function Bar({ label, pct }: { label: string; pct: number | null }) {
  if (pct == null) return null;
  const w = Math.max(0, Math.min(100, pct));
  return (
    <div className="flex-1 min-w-[180px]">
      <div className="flex justify-between text-sm mb-1"><span className="text-gray-600">{label}</span><b className="text-gray-900">{pct}%</b></div>
      <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden"><div className="wd-chip h-full" style={{ width: `${w}%`, ['--chip' as any]: w >= 100 ? '#16a34a' : '#e0a91a' }} /></div>
    </div>
  );
}

// Motivation card for everyone: how far the studio is towards its goal (percentage only)
export default function GoalProgress() {
  const [g, setG] = useState<any>(null);
  useEffect(() => { fetch('/api/goal-progress').then((r) => r.json()).then(setG).catch(() => {}); }, []);
  if (!g?.enabled || (g.month_pct == null && g.year_pct == null)) return null;
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-5 py-4">
      <div className="flex items-center gap-2 font-bold text-gray-900 mb-3"><Target className="w-5 h-5 text-amber-500" />هدف الاستوديو — نمشي سوا 💪</div>
      <div className="flex flex-wrap gap-6">
        {g.show !== 'year' && <Bar label={`هدف شهر ${monthName(g.month)}`} pct={g.month_pct} />}
        {g.show !== 'month' && <Bar label={`هدف سنة ${g.year}`} pct={g.year_pct} />}
      </div>
    </div>
  );
}

// For the owners: keep the shared percentages up to date and choose whether the team sees them
export function GoalProgressControl() {
  const [g, setG] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const refresh = async (patch: any = {}) => {
    setBusy(true);
    try { const r = await fetch('/api/goal-progress/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }); setG(await r.json()); }
    finally { setBusy(false); }
  };
  useEffect(() => { refresh(); }, []);
  if (!g) return null;
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-5 py-4 flex flex-wrap items-center gap-4">
      <div className="flex items-center gap-2 font-bold text-gray-900"><Target className="w-5 h-5 text-amber-500" />نسبة إنجاز الهدف للفريق</div>
      <div className="text-sm text-gray-600">
        الشهر: <b>{g.month_pct ?? '—'}{g.month_pct != null && '%'}</b> · السنة: <b>{g.year_pct ?? '—'}{g.year_pct != null && '%'}</b>
        {g.month_pct == null && <span className="text-xs text-gray-400 mr-2">(حدّد الهدف الشهري من صفحة «الهدف المالي»)</span>}
      </div>
      <select value={g.show} disabled={busy} onChange={(e) => refresh({ show: e.target.value })} className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm">
        <option value="both">الشهر والسنة</option><option value="month">الشهر فقط</option><option value="year">السنة فقط</option>
      </select>
      <button onClick={() => refresh({ enabled: !g.enabled })} disabled={busy}
        className={`mr-auto flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold ${g.enabled ? 'bg-indigo-600 text-white' : 'border border-gray-300 text-gray-700'}`}>
        {g.enabled ? <><Eye className="w-4 h-4" />ظاهرة للفريق</> : <><EyeOff className="w-4 h-4" />مخفية عن الفريق</>}
      </button>
      <p className="w-full text-[11px] text-gray-400">يرى الفريق النسبة المئوية فقط كحافز، بدون أي مبالغ.</p>
    </div>
  );
}
