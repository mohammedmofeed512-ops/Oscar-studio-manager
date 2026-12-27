import React, { useEffect, useState } from 'react';
import { Landmark, Wallet, Banknote, Plus, ArrowLeftRight, History, X, Trash2, RefreshCw } from 'lucide-react';

// Bank / wallet / cash balances — shown to the three owners only (the server never sends these rows to anyone else)
export const isOwner = () => {
  const r = localStorage.getItem('oscar_role');
  return r ? r === 'owner' : localStorage.getItem('studio_role') === 'admin' && !localStorage.getItem('studio_admin_dept');
};

const KINDS: Record<string, { label: string; icon: any }> = {
  bank: { label: 'بنك', icon: Landmark }, wallet: { label: 'محفظة', icon: Wallet }, cash: { label: 'كاش', icon: Banknote },
};
const DEFAULT_ACCOUNTS = [{ name: 'البنك', kind: 'bank' }, { name: 'بال بي', kind: 'wallet' }, { name: 'جوال بي', kind: 'wallet' }];
const fmt = (n: number) => `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₪`;
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('ar', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white';

async function call(url: string, method = 'GET', body?: any) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'حدث خطأ');
  return d;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 space-y-3 max-h-[85vh] overflow-y-auto" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h3 className="font-bold text-gray-900">{title}</h3><button onClick={onClose} className="text-gray-400"><X className="w-5 h-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

export default function BalancesPanel() {
  const me = localStorage.getItem('studio_user') || '';
  const [d, setD] = useState<{ accounts: any[]; total: number } | null>(null);
  const [mode, setMode] = useState<null | 'update' | 'transfer' | 'account'>(null);
  const [hist, setHist] = useState<{ acc: any; rows: any[] } | null>(null);
  const [f, setF] = useState<any>({});
  const [err, setErr] = useState('');
  const load = () => call('/api/balances').then(setD).catch(() => setD({ accounts: [], total: 0 }));
  useEffect(() => { load(); }, []);
  if (!isOwner() || !d) return null;

  const open = (m: any, init: any = {}) => { setErr(''); setF(init); setMode(m); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    try {
      if (mode === 'update') await call('/api/balances/update', 'POST', { ...f, by_name: me });
      if (mode === 'transfer') await call('/api/balances/transfer', 'POST', { ...f, by_name: me });
      if (mode === 'account') await call('/api/balances/accounts', 'POST', f);
      setMode(null); load();
    } catch (x: any) { setErr(x.message); }
  };
  const addDefaults = async () => { for (const a of DEFAULT_ACCOUNTS) await call('/api/balances/accounts', 'POST', a).catch(() => {}); load(); };
  const showHist = async (acc: any) => setHist({ acc, rows: await call(`/api/balances/${acc.id}/history`).catch(() => []) });
  const delRow = async (r: any) => {
    if (!window.confirm('حذف هذه الحركة؟')) return;
    await call(`/api/balances/${r.type}/${r.id}`, 'DELETE').catch(() => {});
    showHist(hist!.acc); load();
  };
  const latest = d.accounts.map((a) => a.snapshot_at).filter(Boolean).sort().pop();

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-bold text-gray-900 flex items-center gap-2"><Landmark className="w-5 h-5 text-indigo-600" />الأرصدة</h2>
          <p className="text-xs text-gray-500 mt-0.5">تظهر للمالكين الثلاثة فقط · آخر تحديث {when(latest)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {d.accounts.length > 0 && <>
            <button onClick={() => open('update', { account_id: d.accounts[0].id })} className="flex items-center gap-1 text-xs bg-indigo-600 text-white rounded-lg px-3 py-1.5"><RefreshCw className="w-3.5 h-3.5" />تحديث رصيد</button>
            {d.accounts.length > 1 && <button onClick={() => open('transfer', { from_account: d.accounts[0].id, to_account: d.accounts[1].id, date: new Date().toLocaleDateString('en-CA') })} className="flex items-center gap-1 text-xs border border-gray-300 rounded-lg px-3 py-1.5"><ArrowLeftRight className="w-3.5 h-3.5" />تحويل بين حسابين</button>}
          </>}
          <button onClick={() => open('account', { kind: 'wallet' })} className="flex items-center gap-1 text-xs border border-gray-300 rounded-lg px-3 py-1.5"><Plus className="w-3.5 h-3.5" />حساب</button>
        </div>
      </div>

      {d.accounts.length === 0 ? (
        <div className="text-center py-6">
          <p className="text-sm text-gray-500 mb-3">لا توجد حسابات بعد</p>
          <button onClick={addDefaults} className="text-sm bg-indigo-600 text-white rounded-lg px-4 py-2">إضافة البنك وبال بي وجوال بي</button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {d.accounts.map((a) => {
            const Icon = KINDS[a.kind]?.icon || Wallet;
            return (
              <button key={a.id} onClick={() => showHist(a)} className="text-right rounded-xl border border-gray-200 p-3 hover:border-indigo-300">
                <div className="flex items-center gap-1.5 text-xs text-gray-500"><Icon className="w-3.5 h-3.5" />{a.name}</div>
                <div className="text-xl font-bold text-gray-900 mt-1">{fmt(a.balance)}</div>
                <div className="text-[11px] text-gray-400 mt-1">{a.snapshot_at ? `آخر تحديث ${when(a.snapshot_at)}` : 'لم يُسجّل رصيد بعد'}{a.moved ? ` · حركات بعده ${a.moved > 0 ? '+' : ''}${fmt(a.moved)}` : ''}</div>
              </button>
            );
          })}
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3">
            <div className="text-xs text-indigo-700">المجموع</div>
            <div className="text-xl font-bold text-indigo-900 mt-1">{fmt(d.total)}</div>
          </div>
        </div>
      )}

      {mode && (
        <Modal title={mode === 'update' ? 'تحديث رصيد حساب' : mode === 'transfer' ? 'تحويل بين حسابين' : 'حساب جديد'} onClose={() => setMode(null)}>
          <form onSubmit={submit} className="space-y-3 text-sm">
            {mode === 'update' && <>
              <label className="block">الحساب<select className={input} value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })}>{d.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <label className="block">الرصيد الحالي فيه (₪)<input type="number" step="0.01" required className={input} value={f.amount ?? ''} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
              <p className="text-xs text-gray-500">هذا يصير الرصيد الرسمي للحساب من الآن، وأي حركة بعده تُحسب عليه.</p>
            </>}
            {mode === 'transfer' && <>
              <div className="grid grid-cols-2 gap-2">
                <label>من<select className={input} value={f.from_account} onChange={(e) => setF({ ...f, from_account: e.target.value })}>{d.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
                <label>إلى<select className={input} value={f.to_account} onChange={(e) => setF({ ...f, to_account: e.target.value })}>{d.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label>المبلغ (₪)<input type="number" step="0.01" min="0.01" required className={input} value={f.amount ?? ''} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
                <label>التاريخ<input type="date" className={input} value={f.date || ''} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
              </div>
              <p className="text-xs text-gray-500">التحويل ينقل المال فقط، ولا يُحسب دخلاً ولا مصروفاً.</p>
            </>}
            {mode === 'account' && <>
              <label className="block">اسم الحساب<input required className={input} value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="مثلاً: كاش الاستوديو" /></label>
              <label className="block">النوع<select className={input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            </>}
            {mode !== 'account' && <label className="block">ملاحظة<input className={input} value={f.note || ''} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>}
            {err && <p className="text-xs text-red-600">{err}</p>}
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setMode(null)} className="border border-gray-300 rounded-lg px-4 py-2">إلغاء</button><button className="bg-indigo-600 text-white rounded-lg px-4 py-2">حفظ</button></div>
          </form>
        </Modal>
      )}

      {hist && (
        <Modal title={`سجل ${hist.acc.name}`} onClose={() => setHist(null)}>
          <div className="text-sm"><b>{fmt(hist.acc.balance)}</b> <span className="text-gray-500">الرصيد الحالي</span></div>
          {hist.rows.length === 0 && <p className="text-sm text-gray-400">لا حركات بعد</p>}
          <div className="space-y-1">
            {hist.rows.map((r) => (
              <div key={`${r.type}${r.id}`} className="flex items-center justify-between gap-2 text-xs bg-gray-50 rounded-lg px-3 py-2">
                <div>
                  <div className="font-medium text-gray-800">{r.label}</div>
                  <div className="text-gray-400">{when(r.at)}{r.by_name ? ` · ${r.by_name}` : ''}{r.note ? ` · ${r.note}` : ''}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <b className={r.type === 'update' ? 'text-indigo-700' : r.amount < 0 ? 'text-red-600' : 'text-green-600'}>{r.type === 'update' ? `= ${fmt(r.amount)}` : `${r.amount > 0 ? '+' : ''}${fmt(r.amount)}`}</b>
                  {(r.type === 'update' || r.type === 'transfer') && <button onClick={() => delRow(r)} className="text-gray-300 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>}
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
