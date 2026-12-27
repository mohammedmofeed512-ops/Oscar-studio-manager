import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, HardDrive, Laptop, CheckCircle2, AlertTriangle, Settings2 } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { ARCHIVE_STATUS, STATUSES, SEGMENTS, api, gb, estRange } from '@/lib/weddings';

export default function WeddingArchive() {
  const navigate = useNavigate();
  const [d, setD] = useState<any>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('problems');
  const [view, setView] = useState<'grooms' | 'devices'>('grooms');

  const [editEst, setEditEst] = useState<Record<string, [number, number]> | null>(null);
  const load = () => api('/api/archive-overview').then(setD).catch(() => setD({ rows: [], devices: [], upcoming: [], estimates: {}, segments: {} }));
  useEffect(() => { load(); }, []);
  const saveEst = async () => { await api('/api/wedding-estimates', 'PUT', editEst).catch(() => {}); setEditEst(null); load(); };
  const setRemoved = async (copyId: number, removed: boolean) => {
    if (removed && !window.confirm('تسجيل أن هذه الملفات حُذفت من الجهاز لتفريغ المساحة؟')) return;
    try { await api(`/api/wedding-archives/${copyId}/removed`, 'PUT', { removed }); }
    catch (e: any) { if (e.data?.needs_force && window.confirm(`${e.message}\n\nهل أنت متأكد؟`)) await api(`/api/wedding-archives/${copyId}/removed`, 'PUT', { removed, force: true }).catch(() => {}); }
    load();
  };

  const rows = useMemo(() => {
    if (!d) return [];
    let r = d.rows;
    if (filter === 'problems') r = r.filter((x: any) => x.archive_status !== 'complete');
    else if (filter === 'complete') r = r.filter((x: any) => x.archive_status === 'complete');
    const s = q.trim();
    if (s) r = d.rows.filter((x: any) => `${x.groom_name} ${x.folder_name} ${x.copies.map((c: any) => c.code + ' ' + (c.alias || '') + ' ' + (c.path || '')).join(' ')}`.toLowerCase().includes(s.toLowerCase()));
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

      {d.to_delete?.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
          <h2 className="font-bold text-gray-900 mb-1">🗑 جاهز للحذف</h2>
          <p className="text-xs text-gray-500 mb-3">أفراح انسلّمت وملفاتها لسا على الأجهزة. الأفراح المعلّمة "احتفظ بالملفات" ما بتظهر هان.</p>
          <div className="space-y-1">
            {d.to_delete.map((t: any) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-sm bg-gray-50 rounded-lg px-3 py-2">
                <button onClick={() => navigate(`/weddings/bookings/${t.id}`)} className="font-medium hover:text-indigo-600">{t.groom_name} <span className="text-xs text-gray-400">· {t.event_date}</span></button>
                <div className="flex flex-wrap gap-1">
                  {t.copies.map((c: any) => (
                    <button key={c.id} onClick={() => setRemoved(c.id, true)} className="text-xs border border-gray-300 rounded-lg px-2 py-1 hover:border-red-400 hover:text-red-600" title="سجّل إنها انحذفت من هالجهاز">
                      🗑 {c.code}{c.alias ? ` (${c.alias})` : ''}{c.path ? ` ${c.path}` : ''}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Storage forecast */}
      {(() => {
        const upMax = (d.upcoming || []).reduce((n: number, u: any) => n + u.est_max_gb, 0);
        const free = d.devices.filter((x: any) => x.free_gb != null).reduce((n: number, x: any) => n + x.free_gb, 0);
        const full = d.devices.filter((x: any) => x.pct != null && x.pct >= 85);
        return (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-gray-900">💾 مراقبة المساحة</h2>
              <button onClick={() => setEditEst(editEst ? null : { ...d.estimates })} className="flex items-center gap-1 text-xs text-gray-500 hover:text-indigo-600"><Settings2 className="w-4 h-4" />تقديرات الحجم</button>
            </div>
            <div className="text-sm">
              أفراح الأيام السبعة القادمة ({(d.upcoming || []).length}) تحتاج للخام حتى <b>{gb(upMax)}</b>
              {free ? <> — والمساحة الفارغة على كل الهاردات والأجهزة <b>{gb(free)}</b> {upMax * 2 > free ? <span className="text-red-600 font-bold">⚠ لا تكفي لنسختين!</span> : <span className="text-green-700">✓</span>}</> : <span className="text-gray-400"> — أدخل سعة الهاردات لحساب المساحة الفارغة</span>}
            </div>
            {(d.upcoming || []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {d.upcoming.map((u: any) => <span key={u.id} className="text-xs bg-gray-100 rounded-full px-2 py-0.5">{u.groom_name} · {u.event_date.slice(5)} · {estRange(u.est_min_gb, u.est_max_gb)}</span>)}
              </div>
            )}
            {full.length > 0 && <div className="wd-alert rounded-lg px-3 py-2 text-xs">قارب على الامتلاء: {full.map((x: any) => `${x.code} (${x.pct}%)`).join('، ')}</div>}
            {editEst && (
              <div className="border-t pt-3 mt-2">
                <p className="text-xs text-gray-500 mb-2">الحجم المتوقع للمادة الخام لكل جزء (GB): من — إلى</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {Object.entries(d.segments || SEGMENTS).map(([k, label]: any) => (
                    <div key={k} className="flex items-center gap-2 text-sm">
                      <span className="w-36">{label}</span>
                      <input type="number" min="0" className="w-16 border border-gray-300 rounded px-2 py-1" value={editEst[k]?.[0] ?? 0} onChange={(e) => setEditEst({ ...editEst, [k]: [Number(e.target.value), editEst[k]?.[1] ?? 0] })} />
                      <span>—</span>
                      <input type="number" min="0" className="w-16 border border-gray-300 rounded px-2 py-1" value={editEst[k]?.[1] ?? 0} onChange={(e) => setEditEst({ ...editEst, [k]: [editEst[k]?.[0] ?? 0, Number(e.target.value)] })} />
                    </div>
                  ))}
                </div>
                <button onClick={saveEst} className="mt-3 px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-sm">حفظ التقديرات</button>
              </div>
            )}
          </div>
        );
      })()}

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
                    const cs = r.copies.filter((c: any) => (c.content === group || c.content === 'all') && !c.removed_at);
                    return (
                      <div className="space-y-1">
                        <span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${ARCHIVE_STATUS[st].color}`}>{ARCHIVE_STATUS[st].label}</span>
                        {cs.map((c: any) => (
                          <div key={c.id} className="text-xs">
                            {c.copy_type === 'backup' ? 'احتياطية' : 'أصلية'}: <b className="font-mono">{c.code}</b>{c.alias ? <span className="text-gray-500"> ({c.alias})</span> : null} {c.verified ? <span className="text-green-600">✓</span> : <span className="text-amber-600">({c.items_done}/{c.items_total})</span>}
                            {c.path && <span className="text-gray-400 font-mono mr-1" dir="ltr">{c.path}</span>}
                            {!c.verified && c.items_done > 0 && <div className="text-amber-700">ناقص: {c.items.filter((it: any) => !it.checked_at).map((it: any) => it.label).join('، ')}</div>}
                          </div>
                        ))}
                      </div>
                    );
                  };
                  return (
                    <tr key={r.id} onClick={() => navigate(`/weddings/bookings/${r.id}`)} className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer align-top">
                      <td className="p-3 font-medium">{r.groom_name}{r.keep_files && <span className="mr-1 text-[10px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-800" title={r.keep_reason || ''}>🗂️ لا تُحذف</span>}<div className="text-xs text-gray-400">{r.event_date} · {STATUSES[r.status]?.label}</div>{r.est_max_gb > 0 && <div className="text-xs text-gray-400">💾 {estRange(r.est_min_gb, r.est_max_gb)}</div>}</td>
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
                  <div className="flex items-center gap-2"><Icon className="w-5 h-5 text-indigo-600" /><b className="font-mono">{dev.code}</b><span className="text-sm text-gray-500">{dev.alias ? `«${dev.alias}» ` : ''}{dev.name}</span></div>
                  <span className="text-xs text-gray-500">{dev.grooms} عريس</span>
                </div>
                {dev.capacity_gb ? (
                  <div className="mb-3">
                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                      <span>مستخدم {gb(dev.used_gb)} من {gb(dev.capacity_gb)}</span>
                      <span className={dev.pct >= 85 ? 'text-red-600 font-bold' : ''}>فارغ {gb(dev.free_gb)}</span>
                    </div>
                    <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div className="wd-chip h-full" style={{ width: `${dev.pct}%`, ['--chip' as any]: dev.pct >= 85 ? '#ef4444' : dev.pct >= 65 ? '#f59e0b' : '#22c55e' }} />
                    </div>
                    {(dev.reserved_gb > 0 || dev.estimated_part_gb > 0) && <div className="text-[11px] text-gray-400 mt-1">{dev.reserved_gb > 0 ? `ملفات أخرى ${gb(dev.reserved_gb)}` : ''}{dev.estimated_part_gb > 0 ? ` · منها ${gb(dev.estimated_part_gb)} تقديري (لم يُدخل الحجم الفعلي)` : ''}</div>}
                  </div>
                ) : <div className="text-xs text-amber-600 mb-2">أدخل سعة هذا الجهاز من صفحة المعدات لمراقبة المساحة</div>}
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {dev.list.length === 0 && <p className="text-xs text-gray-400">لا ملفات مسجلة عليه</p>}
                  {dev.list.map((x: any, i: number) => (
                    <div key={i} className={`w-full flex items-center justify-between gap-1 text-xs bg-gray-50 rounded-md px-2 py-1.5 ${x.removed_at ? 'opacity-50 line-through' : ''}`}>
                      <button onClick={() => navigate(`/weddings/bookings/${x.booking_id}`)} className="hover:text-indigo-600 text-right">{x.keep_files ? '🗂️ ' : ''}{x.groom_name} · {x.event_date}{x.size_gb != null ? ` · ${gb(x.size_gb)}` : ''}</button>
                      <span className={x.copy_type === 'backup' ? 'text-blue-700' : 'text-gray-600'}>{x.content === 'raw' ? 'خام' : x.content === 'final' ? 'جاهز' : ''} {x.copy_type === 'backup' ? 'احتياطية' : 'أصلية'} · {x.items_done}/{x.items_total}{x.verified ? ' ✓' : ''}</span>
                      <button onClick={() => setRemoved(x.id, !x.removed_at)} title={x.removed_at ? 'تراجع' : 'حُذفت من هذا الجهاز'} className="no-underline text-gray-400 hover:text-red-600 px-1">{x.removed_at ? '↺' : '🗑'}</button>
                    </div>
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
