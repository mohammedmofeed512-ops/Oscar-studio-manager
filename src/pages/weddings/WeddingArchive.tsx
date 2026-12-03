import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, HardDrive, Laptop, CheckCircle2, AlertTriangle } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { ARCHIVE_STATUS, STATUSES, api } from '@/lib/weddings';

export default function WeddingArchive() {
  const navigate = useNavigate();
  const [d, setD] = useState<any>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('problems');
  const [view, setView] = useState<'grooms' | 'devices'>('grooms');

  useEffect(() => { api('/api/archive-overview').then(setD).catch(() => setD({ rows: [], devices: [] })); }, []);

  const rows = useMemo(() => {
    if (!d) return [];
    let r = d.rows;
    if (filter === 'problems') r = r.filter((x: any) => x.archive_status !== 'complete');
    else if (filter === 'complete') r = r.filter((x: any) => x.archive_status === 'complete');
    const s = q.trim();
    if (s) r = d.rows.filter((x: any) => `${x.groom_name} ${x.folder_name} ${x.copies.map((c: any) => c.code + ' ' + (c.path || '')).join(' ')}`.toLowerCase().includes(s.toLowerCase()));
    return r;
  }, [d, q, filter]);

  if (!d) return <LoadingSpinner />;
  const problems = d.rows.filter((x: any) => x.archive_status !== 'complete').length;

  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">أرشيف ملفات العرسان</h1>
          <p className="text-sm text-gray-500">أين ملف كل عريس، وأين نسخته الاحتياطية، وما اسم مجلده.</p>
        </div>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          <button onClick={() => setView('grooms')} className={`px-3 py-1.5 rounded-md text-sm ${view === 'grooms' ? 'bg-white shadow font-bold' : 'text-gray-500'}`}>حسب العريس</button>
          <button onClick={() => setView('devices')} className={`px-3 py-1.5 rounded-md text-sm ${view === 'devices' ? 'bg-white shadow font-bold' : 'text-gray-500'}`}>حسب الهارد / الجهاز</button>
        </div>
      </div>

      {problems > 0 ? (
        <div className="wd-alert rounded-xl p-3 flex items-center gap-2 text-sm"><AlertTriangle className="w-4 h-4" />{problems} عريس ملفاته غير محمية بنسختين مؤكدتين على جهازين مختلفين.</div>
      ) : d.rows.length > 0 && (
        <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-3 flex items-center gap-2 text-sm"><CheckCircle2 className="w-4 h-4" />كل العرسان لديهم نسختان مؤكدتان.</div>
      )}

      {view === 'grooms' ? (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative">
              <Search className="w-4 h-4 absolute right-3 top-2.5 text-gray-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="وين ملفات فلان؟ ابحث بالاسم أو المجلد أو رمز الهارد" className="border border-gray-300 rounded-lg pr-9 pl-3 py-2 text-sm w-80" />
            </div>
            {[['problems', 'تحتاج متابعة'], ['complete', 'محمية'], ['all', 'الكل']].map(([k, v]) => (
              <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-full text-xs border ${filter === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-300'}`}>{v}</button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr><th className="text-right p-3">العريس</th><th className="text-right p-3">اسم المجلد</th><th className="text-right p-3">① الخام</th><th className="text-right p-3">② الجاهز للتسليم</th><th className="text-right p-3">الحماية</th></tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-gray-400">لا نتائج</td></tr>}
                {rows.map((r: any) => {
                  const cell = (group: string, st: string) => {
                    const cs = r.copies.filter((c: any) => c.content === group || c.content === 'all');
                    return (
                      <div className="space-y-1">
                        <span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${ARCHIVE_STATUS[st].color}`}>{ARCHIVE_STATUS[st].label}</span>
                        {cs.map((c: any) => (
                          <div key={c.id} className="text-xs">
                            {c.copy_type === 'backup' ? 'احتياطية' : 'أصلية'}: <b className="font-mono">{c.code}</b> {c.verified ? <span className="text-green-600">✓</span> : <span className="text-amber-600">({c.items_done}/{c.items_total})</span>}
                            {c.path && <span className="text-gray-400 font-mono mr-1" dir="ltr">{c.path}</span>}
                            {!c.verified && c.items_done > 0 && <div className="text-amber-700">ناقص: {c.items.filter((it: any) => !it.checked_at).map((it: any) => it.label).join('، ')}</div>}
                          </div>
                        ))}
                      </div>
                    );
                  };
                  return (
                    <tr key={r.id} onClick={() => navigate(`/weddings/bookings/${r.id}`)} className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer align-top">
                      <td className="p-3 font-medium">{r.groom_name}<div className="text-xs text-gray-400">{r.event_date} · {STATUSES[r.status]?.label}</div></td>
                      <td className="p-3 font-mono text-xs" dir="ltr">{r.folder_name}{!r.folder_saved && <div className="text-gray-400" dir="rtl">(مقترح)</div>}</td>
                      <td className="p-3">{cell('raw', r.archive_status_raw)}</td>
                      <td className="p-3">{cell('final', r.archive_status_final)}</td>
                      <td className="p-3"><span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${ARCHIVE_STATUS[r.archive_status].color}`}>{ARCHIVE_STATUS[r.archive_status].label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {d.devices.length === 0 && <p className="text-sm text-gray-400">أضف الهاردات والأجهزة من صفحة المعدات والتخزين.</p>}
          {d.devices.map((dev: any) => {
            const Icon = dev.kind === 'hard' ? HardDrive : Laptop;
            return (
              <div key={dev.id} className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2"><Icon className="w-5 h-5 text-indigo-600" /><b className="font-mono">{dev.code}</b><span className="text-sm text-gray-500">{dev.name}</span></div>
                  <span className="text-xs text-gray-500">{dev.grooms} عريس</span>
                </div>
                {dev.capacity_gb ? <div className="text-xs text-gray-400 mb-2">السعة {dev.capacity_gb >= 1000 ? `${dev.capacity_gb / 1000} TB` : `${dev.capacity_gb} GB`}</div> : null}
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {dev.list.length === 0 && <p className="text-xs text-gray-400">لا ملفات مسجلة عليه</p>}
                  {dev.list.map((x: any, i: number) => (
                    <button key={i} onClick={() => navigate(`/weddings/bookings/${x.booking_id}`)} className="w-full flex justify-between text-xs bg-gray-50 rounded-md px-2 py-1.5 hover:bg-gray-100">
                      <span>{x.groom_name} · {x.event_date}</span>
                      <span className={x.copy_type === 'backup' ? 'text-blue-700' : 'text-gray-600'}>{x.content === 'raw' ? 'خام' : x.content === 'final' ? 'جاهز' : ''} {x.copy_type === 'backup' ? 'احتياطية' : 'أصلية'} · {x.items_done}/{x.items_total}{x.verified ? ' ✓' : ''}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
