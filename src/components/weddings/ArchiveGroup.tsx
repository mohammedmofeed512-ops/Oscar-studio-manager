import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ARCHIVE_STATUS, COPY_TYPES, api, gb } from '@/lib/weddings';

type Props = {
  bookingId: string | number;
  group: 'raw' | 'final';
  title: string;
  hint: string;
  status: string;
  estimate: number;
  items: any[];
  copies: any[];
  devices: any[];
  onChange: () => void;
  onError: (e: any) => void;
  ensureFolder: () => Promise<void>;
};

const input = 'border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none';

// One independent archive block: either the raw footage or the files ready for delivery
export default function ArchiveGroup({ bookingId, group, title, hint, status, estimate, items, copies, devices, onChange, onError, ensureFolder }: Props) {
  const [form, setForm] = useState({ copy_type: 'primary', equipment_id: '', path: '', size_gb: estimate ? String(estimate) : '' });
  const [devQ, setDevQ] = useState('');
  const devList = devices.filter((e: any) => !devQ.trim() || `${e.code} ${e.name || ''} ${e.alias || ''} ${e.model || ''}`.toLowerCase().includes(devQ.trim().toLowerCase()));
  const st = ARCHIVE_STATUS[status] || ARCHIVE_STATUS.none;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ensureFolder();
      await api(`/api/weddings/${bookingId}/archives`, 'POST', { ...form, content: group });
      setForm({ copy_type: form.copy_type === 'primary' ? 'backup' : 'primary', equipment_id: '', path: '', size_gb: form.size_gb });
      onChange();
    } catch (err) { onError(err); }
  };
  const setRemoved = async (a: any, removed: boolean) => {
    if (removed && !window.confirm(`تسجيل أن هذه الملفات حُذفت من ${a.code} لتفريغ المساحة؟`)) return;
    try { await api(`/api/wedding-archives/${a.id}/removed`, 'PUT', { removed }); onChange(); }
    catch (e: any) {
      if (e.data?.needs_force && window.confirm(`${e.message}\n\nهل أنت متأكد؟`)) { await api(`/api/wedding-archives/${a.id}/removed`, 'PUT', { removed, force: true }).catch(onError); onChange(); }
      else if (!e.data?.needs_force) onError(e);
    }
  };
  const setSize = async (a: any) => {
    const v = window.prompt(`الحجم الفعلي لهذه الملفات على ${a.code} (GB):`, a.size_gb ?? '');
    if (v === null) return;
    try { await api(`/api/wedding-archives/${a.id}`, 'PUT', { size_gb: v.trim() }); onChange(); } catch (e) { onError(e); }
  };
  const check = async (archiveId: number, itemId: number | 'all', done: boolean) => {
    try { await api(`/api/wedding-archives/${archiveId}/check`, 'PUT', { item_id: itemId, done }); onChange(); } catch (e) { onError(e); }
  };

  return (
    <div className="border border-gray-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <h3 className="font-bold text-gray-900">{title}</h3>
        <span className={`text-xs px-2.5 py-1 rounded-full ${st.color}`}>{st.label}</span>
      </div>
      <p className="text-xs text-gray-500 mb-3">{hint}</p>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {items.map((it) => (
          <span key={it.id} className="group inline-flex items-center gap-1 text-xs bg-gray-100 text-gray-700 rounded-full px-2.5 py-1">
            {it.label}
            <button title="إزالة من القائمة" onClick={async () => { if (window.confirm(`إزالة "${it.label}" من القائمة؟`)) { await api(`/api/wedding-archive-items/${it.id}`, 'DELETE').catch(onError); onChange(); } }} className="opacity-40 group-hover:opacity-100 hover:text-red-600"><X className="w-3 h-3" /></button>
          </span>
        ))}
        <button onClick={async () => {
          const label = window.prompt(group === 'raw' ? 'اسم ملف خام إضافي (مثال: صور خام، تصوير درون):' : 'اسم ملف جاهز إضافي (مثال: الصور المعدلة، ريلز، ألبوم):');
          if (label) { await api(`/api/weddings/${bookingId}/archive-items`, 'POST', { label, category: group }).catch(onError); onChange(); }
        }} className="inline-flex items-center gap-1 text-xs border border-dashed border-gray-300 text-gray-500 rounded-full px-2.5 py-1 hover:border-indigo-400 hover:text-indigo-600"><Plus className="w-3 h-3" />ملف آخر</button>
      </div>

      <div className="space-y-3 mb-3">
        {copies.length === 0 && <p className="text-sm text-gray-400">لم يُسجَّل مكان {group === 'raw' ? 'الخام' : 'الملفات الجاهزة'} بعد</p>}
        {copies.map((a) => (
          <div key={a.id} className={`bg-gray-50 rounded-lg px-3 py-2.5 text-sm ${a.removed_at ? 'opacity-50' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className={`text-[11px] px-2 py-0.5 rounded-full ml-1 ${a.copy_type === 'backup' ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-700'}`}>{a.copy_type === 'backup' ? 'احتياطية' : 'أصلية'}</span>
                <b className="font-mono">{a.code}</b>{a.name ? ` — ${a.name}` : ''}
                {a.path && <span className="text-xs text-gray-500 font-mono mr-2" dir="ltr">{a.path}</span>}
                <button onClick={() => setSize(a)} className="text-xs text-gray-500 hover:text-indigo-600 mr-2 underline decoration-dotted">{a.size_gb != null ? gb(a.size_gb) : 'الحجم؟'}</button>
                {a.removed_at && <div className="text-xs text-red-600">حُذفت من هذا الجهاز {a.removed_at}</div>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs font-bold ${a.verified ? 'text-green-700' : a.items_done ? 'text-amber-600' : 'text-gray-500'}`}>{a.items_done}/{a.items_total} {a.verified ? '✓ مكتمل' : ''}</span>
                <button onClick={() => setRemoved(a, !a.removed_at)} className="text-[11px] border border-gray-300 rounded-md px-1.5 py-0.5 text-gray-600 hover:border-red-300 hover:text-red-600">{a.removed_at ? 'تراجع' : 'حُذفت من الجهاز'}</button>
                <button onClick={async () => { if (window.confirm('حذف هذا السجل؟ (لا يحذف الملفات من الهارد)')) { await api(`/api/wedding-archives/${a.id}`, 'DELETE').catch(onError); onChange(); } }} className="p-1 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="h-1.5 bg-gray-200 rounded-full mt-2 overflow-hidden">
              <div className="wd-chip h-full" style={{ width: `${a.items_total ? (a.items_done / a.items_total) * 100 : 0}%`, ['--chip' as any]: a.verified ? '#22c55e' : '#f59e0b' }} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-2">
              {a.items.map((it: any) => (
                <label key={it.id} className={`flex items-center gap-2 text-xs rounded-md px-2 py-1.5 cursor-pointer border ${it.checked_at ? 'bg-green-50 border-green-200 text-green-800' : 'bg-white border-gray-200 text-gray-700'}`}>
                  <input type="checkbox" checked={!!it.checked_at} onChange={() => check(a.id, it.id, !it.checked_at)} className="w-4 h-4 accent-green-600" />
                  <span className="flex-1">{it.label}</span>
                  {it.checked_at && <span className="text-[10px] opacity-70">{it.checked_at}</span>}
                </label>
              ))}
            </div>
            {!a.verified && a.items_total > 0 && (
              <button onClick={() => window.confirm('تأكيد أن كل الملفات وصلت لهذه النسخة؟') && check(a.id, 'all', true)} className="mt-2 text-xs text-indigo-600 hover:underline">تأكيد الكل دفعة واحدة</button>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <select className={input} value={form.copy_type} onChange={(e) => setForm({ ...form, copy_type: e.target.value })}>
          {Object.entries(COPY_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="flex flex-col gap-1">
          {devices.length > 4 && <input className={input + ' text-xs py-1'} placeholder="ابحث: هارد إسلام، الأصفر، HD-05…" value={devQ} onChange={(e) => {
            setDevQ(e.target.value);
            const m = devices.filter((x: any) => `${x.code} ${x.name || ''} ${x.alias || ''} ${x.model || ''}`.toLowerCase().includes(e.target.value.trim().toLowerCase()));
            if (m.length === 1) setForm({ ...form, equipment_id: String(m[0].id) });
          }} />}
          <select className={input} required value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value })}>
            <option value="">على أي هارد / جهاز؟</option>
            {devList.map((e: any) => <option key={e.id} value={e.id}>{e.code}{e.alias ? ` — ${e.alias}` : ''}{e.name ? ` (${e.name})` : ''}</option>)}
          </select>
        </div>
        <div className="flex gap-1">
          <input dir="ltr" className={input + ' font-mono flex-1 min-w-0'} placeholder="المسار (اختياري)" value={form.path} onChange={(e) => setForm({ ...form, path: e.target.value })} />
          <input type="number" min="0" className={input + ' w-20'} placeholder="GB" title="الحجم بالجيجا" value={form.size_gb} onChange={(e) => setForm({ ...form, size_gb: e.target.value })} />
        </div>
        <button className="flex items-center justify-center gap-1 bg-indigo-600 text-white rounded-lg py-2 text-sm hover:bg-indigo-700"><Plus className="w-4 h-4" />تسجيل المكان</button>
      </form>
    </div>
  );
}
