import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Trash2, Settings2 } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { AccountForm, StatsForm, useProductionMeta } from '@/components/production/AccountForms';
import { api } from '@/lib/weddings';
import { ACCOUNT_STATUS, fmtNum, monthLabel } from '@/lib/production';

// Last 6 months of one account against its targets
export default function AccountHistory() {
  const { id } = useParams();
  const navigate = useNavigate();
  const meta = useProductionMeta();
  const [d, setD] = useState<any>(null);
  const [edit, setEdit] = useState(false);
  const [statsMonth, setStatsMonth] = useState<any>(null);
  const load = () => api(`/api/production/accounts/${id}/history`).then(setD).catch(() => setD(false));
  useEffect(() => { load(); }, [id]);
  if (d === null) return <LoadingSpinner />;
  if (d === false) return <div className="p-8 text-center text-gray-500">الحساب غير موجود</div>;
  const a = d.account;
  const keys = Object.keys(meta.metrics);

  return (
    <div className="space-y-5 max-w-6xl mx-auto" dir="rtl">
      {edit && <AccountForm initial={a} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); load(); }} />}
      {statsMonth && <StatsForm account={{ ...a, stats: statsMonth.stats }} month={statsMonth.month} onClose={() => setStatsMonth(null)} onSaved={() => { setStatsMonth(null); load(); }} />}
      <Link to="/production" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-indigo-600"><ArrowRight className="w-4 h-4" /> كل الحسابات</Link>
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{a.name}</h1>
          <div className="text-sm text-gray-500">{meta.platforms[a.platform]} · {meta.pages[a.page]}{a.handle ? <span dir="ltr"> · {a.handle}</span> : ''}{a.url && <> · <a className="text-indigo-600 underline" href={a.url} target="_blank" rel="noreferrer">فتح الحساب</a></>}</div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setEdit(true)} className="flex items-center gap-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"><Settings2 className="w-4 h-4" />الحساب والتارجت</button>
          <button onClick={async () => { if (window.confirm(`حذف حساب ${a.name} مع كل أرقامه؟`)) { await api(`/api/production/accounts/${id}`, 'DELETE'); navigate('/production'); } }} className="flex items-center gap-1 px-3 py-2 border border-red-200 text-red-600 rounded-lg text-sm"><Trash2 className="w-4 h-4" />حذف</button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="text-right p-3">الشهر</th>
              {keys.map((k) => <th key={k} className="text-right p-3 whitespace-nowrap">{meta.metrics[k]}{Number(a[`target_${k}`]) ? <div className="text-[10px] font-normal text-gray-400">التارجت {fmtNum(a[`target_${k}`])}</div> : null}</th>)}
              <th className="text-right p-3">النتيجة</th><th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {[...d.months].reverse().map((m: any) => (
              <tr key={m.month} className="border-t border-gray-100">
                <td className="p-3 whitespace-nowrap">{monthLabel(m.month)}</td>
                {keys.map((k) => {
                  const mm = m.metrics.find((x: any) => x.key === k);
                  return <td key={k} className={`p-3 ${!m.stats ? 'text-gray-300' : mm?.target && mm.actual >= mm.target ? 'text-green-700 font-bold' : mm?.behind ? 'text-red-600' : ''}`}>{m.stats ? fmtNum(m.stats[k]) : '—'}</td>;
                })}
                <td className="p-3"><span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${ACCOUNT_STATUS[m.status]?.color}`}>{ACCOUNT_STATUS[m.status]?.label}{m.score != null && m.stats ? ` · ${m.score}%` : ''}</span></td>
                <td className="p-3"><button onClick={() => setStatsMonth(m)} className="text-xs text-indigo-600 hover:underline whitespace-nowrap">{m.stats ? 'تعديل' : 'إدخال'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-400">الأخضر = حقق التارجت، الأحمر = دون التارجت (أو دون المتوقع حتى اليوم في الشهر الحالي).</p>
    </div>
  );
}
