import React, { useEffect, useState } from 'react';
import { ChevronRight, ChevronLeft, ShieldCheck, AlertTriangle, Wallet } from 'lucide-react';
import { api, money } from '@/lib/weddings';

const thisMonth = () => new Date().toLocaleDateString('en-CA').slice(0, 7);
const shift = (m: string, d: number) => { const [y, mo] = m.split('-').map(Number); const t = new Date(y, mo - 1 + d, 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; };
const label = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('ar', { month: 'long', year: 'numeric' });
const COLORS: Record<string, string> = { weddings: '#ec4899', academy: '#3b82f6', production: '#f59e0b', general: '#64748b' };

// Income / expenses / net per activity. dept = one department (compact strip) or 'all' (main dashboard)
export default function DepartmentFinance({ dept = 'all' }: { dept?: string }) {
  const [month, setMonth] = useState(thisMonth());
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [d, setD] = useState<any>(null);
  const [audit, setAudit] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = period === 'year' ? `year=${month.slice(0, 4)}` : `month=${month}`;
    api(`/api/finance/departments?${q}`).then(setD).catch(() => setD(null));
  }, [month, period]);

  const runAudit = async () => { setBusy(true); try { setAudit(await api('/api/finance/audit')); } finally { setBusy(false); } };
  const repair = async () => {
    if (!window.confirm('إعادة بناء قيود الأقسام في المالية من سجلات الأفراح والأكاديمي والإنتاج؟ (لا يمس المصروفات اليدوية)')) return;
    setBusy(true);
    try { const r: any = await api('/api/finance/audit/repair', 'POST'); setAudit(r.audit); const q = period === 'year' ? `year=${month.slice(0, 4)}` : `month=${month}`; setD(await api(`/api/finance/departments?${q}`)); }
    finally { setBusy(false); }
  };

  if (!d) return null;
  const periodLabel = period === 'year' ? `سنة ${month.slice(0, 4)}` : label(month);
  const nav = (
    <div className="flex items-center gap-1 text-sm">
      <button onClick={() => setMonth(shift(month, period === 'year' ? -12 : -1))} className="p-1.5 border border-gray-300 rounded-lg"><ChevronRight className="w-4 h-4" /></button>
      <span className="font-bold w-32 text-center">{periodLabel}</span>
      <button onClick={() => setMonth(shift(month, period === 'year' ? 12 : 1))} className="p-1.5 border border-gray-300 rounded-lg"><ChevronLeft className="w-4 h-4" /></button>
      <button onClick={() => setPeriod(period === 'month' ? 'year' : 'month')} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 mr-1">{period === 'month' ? 'عرض السنة' : 'عرض الشهر'}</button>
    </div>
  );

  if (dept !== 'all') {
    const x = d.departments.find((r: any) => r.key === dept);
    if (!x) return null;
    return (
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="flex items-center gap-2 font-bold text-gray-900"><Wallet className="w-4 h-4 text-indigo-500" />حسابات {x.label}</span>
        <span className="text-sm">الدخل <b className="text-green-700">{money(x.income)}</b></span>
        <span className="text-sm">المصروفات <b className="text-red-600">{money(x.expenses)}</b></span>
        <span className="text-sm">الصافي <b className={x.net >= 0 ? 'text-green-700' : 'text-red-600'}>{money(x.net)}</b></span>
        <div className="mr-auto">{nav}</div>
      </div>
    );
  }

  const max = Math.max(1, ...d.departments.map((r: any) => Math.max(r.income, r.expenses)));
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Wallet className="w-5 h-5 text-indigo-600" />الحسابات حسب النشاط</h2>
        {nav}
      </div>
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="bg-gray-50 rounded-lg p-3"><div className="text-xs text-gray-500">إجمالي الدخل</div><div className="text-xl font-bold text-green-700">{money(d.total.income)}</div></div>
        <div className="bg-gray-50 rounded-lg p-3"><div className="text-xs text-gray-500">إجمالي المصروفات</div><div className="text-xl font-bold text-red-600">{money(d.total.expenses)}</div></div>
        <div className="bg-gray-50 rounded-lg p-3"><div className="text-xs text-gray-500">الصافي</div><div className={`text-xl font-bold ${d.total.net >= 0 ? 'text-green-700' : 'text-red-600'}`}>{money(d.total.net)}</div></div>
      </div>
      <table className="w-full text-sm">
        <thead className="text-gray-500 text-xs"><tr><th className="text-right pb-2">النشاط</th><th className="text-right pb-2">الدخل</th><th className="text-right pb-2">المصروفات</th><th className="text-right pb-2">الصافي</th><th className="text-right pb-2 w-1/3">نسبة من الدخل</th></tr></thead>
        <tbody>
          {d.departments.map((r: any) => (
            <tr key={r.key} className="border-t border-gray-100">
              <td className="py-2.5 font-medium"><span className="inline-block w-2.5 h-2.5 rounded-full ml-2" style={{ background: COLORS[r.key] }} />{r.label}</td>
              <td className="py-2.5 text-green-700">{money(r.income)}</td>
              <td className="py-2.5 text-red-600">{money(r.expenses)}</td>
              <td className={`py-2.5 font-bold ${r.net >= 0 ? 'text-green-700' : 'text-red-600'}`}>{money(r.net)}</td>
              <td className="py-2.5">
                <div className="h-2 bg-gray-200 rounded-full overflow-hidden"><div className="wd-chip h-full" style={{ width: `${Math.round((r.income / max) * 100)}%`, ['--chip' as any]: COLORS[r.key] }} /></div>
                <div className="text-[11px] text-gray-400">{d.total.income ? Math.round((r.income / d.total.income) * 100) : 0}%</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-gray-400 mt-2">"عام / مشترك": الرواتب، الإيجار، المكافآت والمصروفات اليدوية غير المخصصة لقسم. تقدر تحدد القسم لأي مصروف يدوي من صفحة الفواتير والنثريات.</p>

      <div className="border-t mt-4 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={runAudit} disabled={busy} className="flex items-center gap-1 text-sm border border-gray-300 rounded-lg px-3 py-1.5 disabled:opacity-50"><ShieldCheck className="w-4 h-4" />فحص دقة الحسابات</button>
          {audit && (audit.ok
            ? <span className="text-sm text-green-700">✓ كل القيود مطابقة لسجلات الأقسام ({audit.expected_count} قيد)</span>
            : <span className="text-sm text-red-600 flex items-center gap-1"><AlertTriangle className="w-4 h-4" />{audit.issues.length} اختلاف <button onClick={repair} disabled={busy} className="underline mr-2">إصلاح تلقائي</button></span>)}
        </div>
        {audit && (
          <div className="mt-2 text-xs text-gray-600 space-y-1">
            {audit.checks.map((c: any) => (
              <div key={c.dept}>{c.ok ? '✓' : '✗'} {c.label}: دخل السجلات {money(c.module_income)} = المالية {money(c.ledger_income)} · مصروفات {money(c.module_expenses)} = {money(c.ledger_expenses)}</div>
            ))}
            {audit.issues.slice(0, 8).map((i: any, n: number) => <div key={n} className="text-red-600">• {i.type === 'missing' ? 'ناقص في المالية' : i.type === 'orphan' ? 'قيد بلا مصدر' : i.type === 'duplicate' ? 'مكرر' : 'قيمة مختلفة'}: {i.source}</div>)}
            {audit.notes?.map((n: string, k: number) => <div key={k} className="text-gray-500">ℹ {n}</div>)}
          </div>
        )}
      </div>
    </div>
  );
}
