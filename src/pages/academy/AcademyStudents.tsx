import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { api, money } from '@/lib/weddings';
import { SALES_CHANNELS } from '@/lib/academy';

// Every student of a live course and every buyer of a recorded course in one searchable list
export default function AcademyStudents() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[] | null>(null);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const [owing, setOwing] = useState(false);
  useEffect(() => { api('/api/academy/students').then(setRows).catch(() => setRows([])); }, []);

  const list = useMemo(() => (rows || []).filter((r) =>
    (kind === 'all' || r.kind === kind) && (!owing || r.remaining > 0) &&
    (!q.trim() || `${r.name} ${r.phone || ''} ${r.email || ''} ${r.course_name}`.includes(q.trim()))), [rows, q, kind, owing]);
  if (!rows) return <LoadingSpinner />;

  const people = new Set(rows.map((r) => (r.phone || r.name).trim())).size;
  const totalPaid = list.reduce((n, r) => n + r.paid, 0);
  const totalOwed = list.reduce((n, r) => n + r.remaining, 0);

  return (
    <div className="space-y-5" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">سجل الطلاب والمشترين</h1>
        <p className="text-sm text-gray-500">{people} شخص · {rows.filter((r) => r.kind === 'live').length} اشتراك في دورات حضورية · {rows.filter((r) => r.kind === 'recorded').length} شراء لدورات مسجلة</p>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative"><Search className="w-4 h-4 absolute right-3 top-2.5 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم أو الرقم أو الدورة" className="border border-gray-300 rounded-lg pr-9 pl-3 py-2 text-sm w-72" /></div>
        {[['all', 'الكل'], ['live', 'دورات حضورية'], ['recorded', 'دورات مسجلة']].map(([k, v]) => (
          <button key={k} onClick={() => setKind(k)} className={`px-3 py-1.5 rounded-full text-xs border ${kind === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-300'}`}>{v}</button>
        ))}
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={owing} onChange={(e) => setOwing(e.target.checked)} />عليهم مبالغ فقط</label>
        <span className="text-sm text-gray-600 mr-auto">المدفوع <b className="text-green-700">{money(totalPaid)}</b> · المتبقي <b className="text-red-600">{money(totalOwed)}</b></span>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr><th className="text-right p-3">الاسم</th><th className="text-right p-3">التواصل</th><th className="text-right p-3">الدورة</th><th className="text-right p-3">المصدر</th><th className="text-right p-3">المستحق</th><th className="text-right p-3">المدفوع</th><th className="text-right p-3">المتبقي</th></tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-gray-400">لا نتائج</td></tr>}
            {list.map((r) => (
              <tr key={`${r.kind}-${r.id}`} onClick={() => navigate(r.kind === 'live' ? `/academy/courses/${r.course_id}` : `/academy/recorded/${r.course_id}`)} className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer">
                <td className="p-3 font-medium">{r.name}{r.status === 'withdrawn' && <span className="text-xs text-gray-400"> (منسحب)</span>}</td>
                <td className="p-3 text-xs"><div dir="ltr" className="text-right">{r.phone}</div>{r.guardian_phone && <div className="text-gray-400">ولي الأمر: <span dir="ltr">{r.guardian_phone}</span></div>}{r.email && <div className="text-gray-400" dir="ltr">{r.email}</div>}</td>
                <td className="p-3 text-xs">{r.course_name}<div className="text-gray-400">{r.kind === 'live' ? `حضورية${r.section_name ? ` · ${r.section_name}` : ''}` : 'مسجلة'}</div></td>
                <td className="p-3 text-xs">{SALES_CHANNELS[r.source] || r.source || '—'}</td>
                <td className="p-3">{money(r.due)}</td>
                <td className="p-3 text-green-700">{money(r.paid)}</td>
                <td className={`p-3 ${r.remaining > 0 ? 'text-red-600' : 'text-gray-400'}`}>{money(r.remaining)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
