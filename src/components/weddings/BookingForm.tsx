import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SEGMENTS, STATUSES, api, estRange } from '@/lib/weddings';

type Props = {
  initial?: any;
  defaultDate?: string;
  onClose: () => void;
  onSaved: (id: number) => void;
};

export default function BookingForm({ initial, defaultDate, onClose, onSaved }: Props) {
  const [f, setF] = useState({
    groom_name: initial?.groom_name || '',
    phone: initial?.phone || '',
    event_date: initial?.event_date || defaultDate || '',
    start_time: initial?.start_time || '',
    end_time: initial?.end_time || '',
    venue: initial?.venue || '',
    shoot_spot: initial?.shoot_spot || '',
    shoot_time: initial?.shoot_time || '',
    segments: (initial?.segments || []) as string[],
    package_notes: initial?.package_notes || '',
    total_price: initial?.total_price ?? '',
    delivery_due: initial?.delivery_due || '',
    notes: initial?.notes || '',
    status: initial?.status || 'tentative',
  });
  const [saving, setSaving] = useState(false);
  const [est, setEst] = useState<Record<string, [number, number]>>({});
  useEffect(() => { api('/api/wedding-estimates').then((r: any) => setEst(r.estimates || {})).catch(() => {}); }, []);
  const estMin = f.segments.reduce((n, sg) => n + Number(est[sg]?.[0] || 0), 0);
  const estMax = f.segments.reduce((n, sg) => n + Number(est[sg]?.[1] || 0), 0);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));
  const toggleSeg = (s: string) => set('segments', f.segments.includes(s) ? f.segments.filter((x) => x !== s) : [...f.segments, s]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      if (initial?.id) {
        await api(`/api/weddings/${initial.id}`, 'PUT', f);
        onSaved(initial.id);
      } else {
        const r = await api<{ id: number }>('/api/weddings', 'POST', f);
        onSaved(r.id);
      }
    } catch (err: any) { setError(err.message); } finally { setSaving(false); }
  };

  const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500';
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto" dir="rtl">
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white z-10">
          <h3 className="text-lg font-bold text-gray-900">{initial?.id ? 'تعديل الحجز' : 'حجز فرح جديد'}</h3>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">اسم العريس *</label>
              <input className={input} value={f.groom_name} onChange={(e) => set('groom_name', e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">رقم الهاتف</label>
              <input className={input} dir="ltr" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">تاريخ الفرح *</label>
              <input type="date" className={input} value={f.event_date} onChange={(e) => set('event_date', e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">الصالة</label>
              <input className={input} value={f.venue} onChange={(e) => set('venue', e.target.value)} placeholder="اسم الصالة ومكانها" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">زاوية التصوير (مكان جلسة التصوير)</label>
              <input className={input} value={f.shoot_spot} onChange={(e) => set('shoot_spot', e.target.value)} placeholder="مثال: حديقة الفندق، شاطئ…" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">وقت جلسة التصوير</label>
              <input type="time" className={input} value={f.shoot_time} onChange={(e) => set('shoot_time', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">من الساعة</label>
              <input type="time" className={input} value={f.start_time} onChange={(e) => set('start_time', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">إلى الساعة</label>
              <input type="time" className={input} value={f.end_time} onChange={(e) => set('end_time', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">ما الذي سيتم تغطيته؟ (هو نفسه ما يُسلَّم للعريس)</label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(SEGMENTS).map(([k, v]) => (
                <button type="button" key={k} onClick={() => toggleSeg(k)}
                  className={`px-3 py-1.5 rounded-full border text-sm transition-colors ${f.segments.includes(k) ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-700 border-gray-300 hover:border-indigo-400'}`}>
                  {v}{est[k] ? <span className="opacity-60 text-[11px] mr-1">({est[k][0] === est[k][1] ? est[k][1] : `${est[k][0]}–${est[k][1]}`}GB)</span> : null}
                </button>
              ))}
            </div>
            {f.segments.length > 0 && <p className="text-xs text-gray-500 mt-2">المساحة المتوقعة للمادة الخام: <b>{estRange(estMin, estMax)}</b> — جهّز كروت وهارد بهذا الحجم.</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">السعر الإجمالي المتفق عليه</label>
              <input type="number" min="0" className={input} value={f.total_price} onChange={(e) => set('total_price', e.target.value)} />
            </div>
            {!initial?.id && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">حالة الحجز</label>
                <select className={input} value={f.status} onChange={(e) => set('status', e.target.value)}>
                  <option value="tentative">{STATUSES.tentative.label}</option>
                  <option value="confirmed">{STATUSES.confirmed.label}</option>
                </select>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">موعد التسليم (اختياري)</label>
              <input type="date" className={input} value={f.delivery_due} onChange={(e) => set('delivery_due', e.target.value)} />
              <p className="text-xs text-gray-400 mt-1">إذا تُرك فارغاً: بعد 5 أيام من الفرح (الحد الأقصى 7)</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">تفاصيل الباقة / العرض</label>
            <textarea rows={2} className={input} value={f.package_notes} onChange={(e) => set('package_notes', e.target.value)} placeholder="مثال: كاميرتين + مصورين، عرض الشتاء" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">ملاحظات وتوصيات (من العريس أو للفريق)</label>
            <textarea rows={3} className={input} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="تظهر للفريق المكلّف بهذا الفرح" />
          </div>
          {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3">{error}</div>}
        </div>
        <div className="flex justify-end gap-2 p-5 border-t sticky bottom-0 bg-white">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button>
          <button disabled={saving} className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm hover:bg-indigo-700 disabled:opacity-50">
            {saving ? 'جاري الحفظ...' : 'حفظ'}
          </button>
        </div>
      </form>
    </div>
  );
}
