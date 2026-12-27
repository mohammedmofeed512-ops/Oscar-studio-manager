import React, { useEffect, useState } from 'react';
import { HandCoins, Check } from 'lucide-react';
import { isOwner } from './BalancesPanel';

// Studio expenses a team member paid from their own pocket, still owed back to them
export default function ReimbursementsPanel() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [pick, setPick] = useState<Record<number, string>>({});
  const load = () => fetch('/api/reimbursements').then((r) => r.json()).then((d) => setRows(Array.isArray(d) ? d : [])).catch(() => setRows([]));
  useEffect(() => {
    load();
    if (isOwner()) fetch('/api/balances').then((r) => r.json()).then((d) => setAccounts(d.accounts || [])).catch(() => {});
  }, []);
  if (!rows || rows.length === 0) return null;

  const settle = async (id: number) => {
    await fetch(`/api/reimbursements/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ account_id: pick[id] || null }) });
    load();
  };
  const byPerson: Record<string, number> = {};
  for (const r of rows) byPerson[r.paid_by_name || '—'] = (byPerson[r.paid_by_name || '—'] || 0) + Number(r.amount);

  return (
    <div className="bg-white rounded-xl border border-amber-200 shadow-sm p-5">
      <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-1"><HandCoins className="w-5 h-5 text-amber-600" />مستحقات للفريق</h2>
      <p className="text-xs text-gray-500 mb-3">مصاريف دفعها أحد الفريق من جيبه ولم تُرجع له بعد · {Object.entries(byPerson).map(([n, v]) => `${n}: ${v} ₪`).join(' · ')}</p>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm bg-amber-50/50 border border-amber-100 rounded-lg px-3 py-2">
            <div><b>{r.paid_by_name || '—'}</b> · {r.title} <span className="text-xs text-gray-400">({r.date})</span></div>
            <div className="flex items-center gap-2">
              <b>{Number(r.amount)} ₪</b>
              {accounts.length > 0 && (
                <select className="text-xs border border-gray-300 rounded px-1 py-1 bg-white" value={pick[r.id] || ''} onChange={(e) => setPick({ ...pick, [r.id]: e.target.value })} title="من أي حساب انرجع المبلغ">
                  <option value="">بدون حساب</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>من {a.name}</option>)}
                </select>
              )}
              <button onClick={() => settle(r.id)} className="flex items-center gap-1 text-xs bg-green-600 text-white rounded-lg px-3 py-1.5"><Check className="w-3.5 h-3.5" />تم السداد</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
