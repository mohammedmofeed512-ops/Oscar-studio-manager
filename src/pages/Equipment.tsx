import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Trash2, X, Camera, MemoryStick, HardDrive, Laptop } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import { EQUIPMENT_KINDS, EQUIPMENT_STATUS, CARD_STATES, api, gb } from '@/lib/weddings';

const ICONS: Record<string, any> = { camera: Camera, memory: MemoryStick, hard: HardDrive, laptop: Laptop };
const EMPTY = { kind: 'camera', code: '', name: '', alias: '', model: '', capacity_gb: '', reserved_gb: '', status: 'active', notes: '' };

export default function Equipment() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [tab, setTab] = useState('camera');
  const [form, setForm] = useState<any>(null);
  const [q, setQ] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const load = () => api('/api/equipment').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const openNew = async () => {
    const { code } = await api(`/api/equipment/next-code/${tab}`).catch(() => ({ code: '' }));
    setForm({ ...EMPTY, kind: tab, code });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (form.id) await api(`/api/equipment/${form.id}`, 'PUT', form);
      else await api('/api/equipment', 'POST', form);
      setForm(null);
      setToast({ message: 'تم الحفظ', type: 'success' });
      load();
    } catch (err: any) { setToast({ message: err.message, type: 'error' }); }
  };

  const remove = async (r: any) => {
    if (!window.confirm(`حذف ${r.code}؟`)) return;
    try { await api(`/api/equipment/${r.id}`, 'DELETE'); load(); }
    catch (err: any) { setToast({ message: err.message, type: 'error' }); }
  };

  if (!rows) return <LoadingSpinner />;
  const list = (rows.filter((r) => r.kind === tab)).filter((r: any) => !q.trim() || `${r.code} ${r.name || ''} ${r.alias || ''} ${r.model || ''} ${r.notes || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const showCapacity = tab === 'memory' || tab === 'hard' || tab === 'laptop';
  const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none';

  return (
    <div className="space-y-5" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">المعدات والتخزين</h1>
          <p className="text-sm text-gray-500">مشتركة بين كل إدارات الاستوديو. ألصق الرمز على كل قطعة ليسهل تتبعها.</p>
        </div>
        <button onClick={openNew} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700">
          <Plus className="w-4 h-4" />إضافة {EQUIPMENT_KINDS[tab].label}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {Object.entries(EQUIPMENT_KINDS).map(([k, v]) => {
          const Icon = ICONS[k];
          return (
            <button key={k} onClick={() => setTab(k)} className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm ${tab === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white border-gray-300 text-gray-700'}`}>
              <Icon className="w-4 h-4" />{v.plural}<span className="text-xs opacity-70">({rows.filter((r) => r.kind === k).length})</span>
            </button>
          );
        })}
      </div>

      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالرمز أو الاسم أو الاسم المتداول (مثلاً: هارد إسلام، الأصفر)" className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-full sm:w-96" />

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="text-right p-3">الرمز</th><th className="text-right p-3">الاسم / النوع</th>
              {showCapacity && <th className="text-right p-3">السعة</th>}
              <th className="text-right p-3">الحالة</th>
              <th className="text-right p-3">{tab === 'memory' ? 'وضع الكرت الآن' : tab === 'camera' ? 'آخر استخدام' : 'الأرشيف'}</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr><td colSpan={6} className="p-8 text-center text-gray-400">لا يوجد {EQUIPMENT_KINDS[tab].plural} بعد. الرمز المقترح: {EQUIPMENT_KINDS[tab].hint}</td></tr>
            )}
            {list.map((r) => (
              <tr key={r.id} className="border-t border-gray-100">
                <td className="p-3 font-mono font-bold">{r.code}</td>
                <td className="p-3">{r.alias && <div className="font-bold text-indigo-700">«{r.alias}»</div>}{r.name || '—'}{r.model ? <span className="text-gray-500 text-xs"> · {r.model}</span> : ''}{r.notes ? <div className="text-xs text-gray-400">{r.notes}</div> : null}</td>
                {showCapacity && <td className="p-3">{r.capacity_gb ? (r.capacity_gb >= 1000 ? `${(r.capacity_gb / 1000).toFixed(r.capacity_gb % 1000 ? 1 : 0)} TB` : `${r.capacity_gb} GB`) : '—'}</td>}
                <td className="p-3"><span className={`text-xs px-2 py-0.5 rounded-full ${r.status === 'active' ? 'bg-green-100 text-green-700' : r.status === 'maintenance' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>{EQUIPMENT_STATUS[r.status]}</span></td>
                <td className="p-3 text-xs">
                  {(r.kind === 'hard' || r.kind === 'laptop') ? (
                    <Link to="/weddings/archive" className="hover:text-indigo-600 block min-w-[160px]">
                      {r.stored_grooms ? `عليه ملفات ${r.stored_grooms} عريس` : 'لا ملفات مسجلة'}
                      {r.usage?.capacity_gb ? (
                        <>
                          <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden mt-1"><div className="wd-chip h-full" style={{ width: `${r.usage.pct}%`, ['--chip' as any]: r.usage.pct >= 85 ? '#ef4444' : r.usage.pct >= 65 ? '#f59e0b' : '#22c55e' }} /></div>
                          <div className={r.usage.pct >= 85 ? 'text-red-600 font-bold' : 'text-gray-500'}>فارغ {gb(r.usage.free_gb)} ({100 - r.usage.pct}%)</div>
                        </>
                      ) : null}
                    </Link>
                  ) : r.last_use ? (
                    <Link to={`/weddings/bookings/${r.last_use.booking_id}`} className="hover:text-indigo-600">
                      {tab === 'memory' && <span className={`px-2 py-0.5 rounded-full ml-1 ${CARD_STATES[r.last_use.card_state]?.color}`}>{CARD_STATES[r.last_use.card_state]?.label}</span>}
                      فرح {r.last_use.groom_name} · {r.last_use.event_date}
                    </Link>
                  ) : <span className="text-gray-400">{tab === 'memory' ? 'فارغ' : '—'}</span>}
                </td>
                <td className="p-3 whitespace-nowrap text-left">
                  <button onClick={() => setForm({ ...r, capacity_gb: r.capacity_gb ?? '', reserved_gb: r.reserved_gb ?? '' })} className="p-1.5 text-gray-400 hover:text-indigo-600"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => remove(r)} className="p-1.5 text-gray-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 text-sm text-indigo-900 space-y-1">
        <b>نظام الترميز المقترح:</b>
        <div>كاميرات: <code>CAM-01</code>، <code>CAM-02</code>… · كروت الميموري: <code>MC-01</code>… (السعة تُكتب في خانتها) · هاردات: <code>HDD-01</code> للعادي و<code>SSD-01</code> للسريع · أجهزة: <code>LAP-01</code> للابتوب و<code>PC-01</code> للمكتبي.</div>
        <div>تقدر تغيّر أي رمز ليطابق الملصق الموجود فعلاً على القطعة.</div>
      </div>

      {form && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setForm(null)}>
          <form onSubmit={save} className="bg-white rounded-2xl shadow-2xl w-full max-w-md" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b">
              <h3 className="text-lg font-bold">{form.id ? `تعديل ${form.code}` : `إضافة ${EQUIPMENT_KINDS[form.kind].label}`}</h3>
              <button type="button" onClick={() => setForm(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الرمز (الملصق) *</label>
                <input className={input + ' font-mono'} dir="ltr" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
                <p className="text-xs text-gray-400 mt-1">{EQUIPMENT_KINDS[form.kind].hint}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{form.kind === 'memory' ? 'النوع / الماركة' : 'الاسم'}</label>
                <input className={input} value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={form.kind === 'camera' ? 'مثال: Sony A7 III' : form.kind === 'memory' ? 'مثال: SanDisk Extreme Pro' : form.kind === 'hard' ? 'مثال: هارد الأرشيف الأسود' : 'مثال: ماك بوك المونتاج'} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الاسم المتداول (اختياري)</label>
                <input className={input} value={form.alias || ''} onChange={(e) => setForm({ ...form, alias: e.target.value })} placeholder="مثال: هارد إسلام 05، الهارد الأصفر" />
                <p className="text-[11px] text-gray-400 mt-0.5">الاسم اللي بيستعمله الفريق بالكلام وبالجروبات</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الموديل / الرقم التسلسلي</label>
                <input className={input} dir="ltr" value={form.model || ''} onChange={(e) => setForm({ ...form, model: e.target.value })} />
              </div>
              {form.kind !== 'camera' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">السعة (GB)</label>
                  <input type="number" min="0" className={input} value={form.capacity_gb} onChange={(e) => setForm({ ...form, capacity_gb: e.target.value })} placeholder="مثال: 128 — أو 2000 لهارد 2 تيرا" />
                </div>
              )}
              {(form.kind === 'hard' || form.kind === 'laptop') && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">مساحة مشغولة بملفات أخرى (GB)</label>
                  <input type="number" min="0" className={input} value={form.reserved_gb ?? ''} onChange={(e) => setForm({ ...form, reserved_gb: e.target.value })} placeholder="مثال: 300 — برامج وملفات ليست لعرسان" />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الحالة</label>
                <select className={input} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {Object.entries(EQUIPMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ملاحظات</label>
                <input className={input} value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="مثال: مكانه في الخزانة الثانية" />
              </div>
            </div>
            <div className="flex justify-end gap-2 p-5 border-t">
              <button type="button" onClick={() => setForm(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button>
              <button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm hover:bg-indigo-700">حفظ</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
