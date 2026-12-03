import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '@/lib/weddings';
import { COURSE_STATUSES } from '@/lib/academy';

type Props = { initial?: any; onClose: () => void; onSaved: (id: number) => void };

export default function CourseForm({ initial, onClose, onSaved }: Props) {
  const [f, setF] = useState({
    name: initial?.name || '',
    description: initial?.description || '',
    trainer: initial?.trainer || '',
    status: initial?.status || 'planned',
    start_date: initial?.start_date || '',
    end_date: initial?.end_date || '',
    sessions_count: initial?.sessions_count ?? '',
    session_hours: initial?.session_hours ?? '',
    fee: initial?.fee ?? '',
    marketing_done: !!initial?.marketing_done,
    marketing_budget: initial?.marketing_budget ?? '',
    marketing_notes: initial?.marketing_notes || '',
    notes: initial?.notes || '',
    sections_count: 1,
    section_min: initial?.section_min ?? '',
    section_max: initial?.section_max ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));
  const totalHours = (Number(f.sessions_count) || 0) * (Number(f.session_hours) || 0);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      if (initial?.id) { await api(`/api/academy/courses/${initial.id}`, 'PUT', f); onSaved(initial.id); }
      else { const r = await api<{ id: number }>('/api/academy/courses', 'POST', f); onSaved(r.id); }
    } catch (err: any) { setError(err.message); } finally { setSaving(false); }
  };

  const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500';
  const L = ({ children }: any) => <label className="block text-sm font-medium text-gray-700 mb-1">{children}</label>;
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto" dir="rtl">
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white z-10">
          <h3 className="text-lg font-bold text-gray-900">{initial?.id ? 'تعديل الدورة' : 'فتح دورة جديدة'}</h3>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2"><L>اسم الدورة *</L><input className={input} required value={f.name} onChange={(e) => set('name', e.target.value)} /></div>
            <div><L>المدرب</L><input className={input} value={f.trainer} onChange={(e) => set('trainer', e.target.value)} /></div>
            <div><L>حالة الدورة</L>
              <select className={input} value={f.status} onChange={(e) => set('status', e.target.value)}>
                {Object.entries(COURSE_STATUSES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            {!initial?.id && (
              <div><L>عدد الشعب</L><input type="number" min="0" max="20" className={input} value={f.sections_count} onChange={(e) => set('sections_count', e.target.value)} />
                <p className="text-xs text-gray-400 mt-1">تُنشأ تلقائياً (شعبة أ، ب...) وتقدر تعدّل أسماءها لاحقاً</p></div>
            )}
            <div><L>الحد الأدنى لكل شعبة</L><input type="number" min="0" className={input} value={f.section_min} onChange={(e) => set('section_min', e.target.value)} placeholder="أقل عدد لتنجح الشعبة" /></div>
            <div><L>الحد الأقصى لكل شعبة</L><input type="number" min="0" className={input} value={f.section_max} onChange={(e) => set('section_max', e.target.value)} placeholder="عدد المقاعد" /></div>
            <div><L>رسوم الاشتراك للطالب</L><input type="number" min="0" className={input} value={f.fee} onChange={(e) => set('fee', e.target.value)} /></div>
          </div>

          <fieldset className="border border-gray-200 rounded-xl p-4">
            <legend className="px-2 text-sm font-bold text-gray-700">المدة الزمنية</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div><L>تاريخ البداية</L><input type="date" className={input} value={f.start_date} onChange={(e) => set('start_date', e.target.value)} /></div>
              <div><L>تاريخ النهاية</L><input type="date" className={input} value={f.end_date} onChange={(e) => set('end_date', e.target.value)} /></div>
              <div><L>عدد اللقاءات</L><input type="number" min="0" className={input} value={f.sessions_count} onChange={(e) => set('sessions_count', e.target.value)} /></div>
              <div><L>ساعات كل لقاء</L><input type="number" min="0" step="0.5" className={input} value={f.session_hours} onChange={(e) => set('session_hours', e.target.value)} /></div>
            </div>
            {totalHours > 0 && <p className="text-sm text-gray-600 mt-2">المدة الإجمالية: <b>{totalHours} ساعة</b> تدريبية</p>}
          </fieldset>

          <fieldset className="border border-gray-200 rounded-xl p-4">
            <legend className="px-2 text-sm font-bold text-gray-700">التسويق</legend>
            <label className="flex items-center gap-2 text-sm mb-3 cursor-pointer">
              <input type="checkbox" className="w-4 h-4" checked={f.marketing_done} onChange={(e) => set('marketing_done', e.target.checked)} />
              تم التسويق للدورة
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><L>الميزانية المرصودة للتسويق</L><input type="number" min="0" className={input} value={f.marketing_budget} onChange={(e) => set('marketing_budget', e.target.value)} /></div>
              <div><L>أين تم التسويق؟</L><input className={input} value={f.marketing_notes} onChange={(e) => set('marketing_notes', e.target.value)} placeholder="مثال: إعلان ممول إنستغرام + بوست فيسبوك" /></div>
            </div>
            <p className="text-xs text-gray-400 mt-2">المصروف الفعلي على التسويق يُسجَّل من قسم التكاليف داخل الدورة ويُقارن بالميزانية.</p>
          </fieldset>

          <div><L>وصف الدورة / ملاحظات</L><textarea rows={2} className={input} value={f.description} onChange={(e) => set('description', e.target.value)} /></div>
          {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3">{error}</div>}
        </div>
        <div className="flex justify-end gap-2 p-5 border-t sticky bottom-0 bg-white">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button>
          <button disabled={saving} className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm hover:bg-indigo-700 disabled:opacity-50">{saving ? 'جاري الحفظ...' : 'حفظ'}</button>
        </div>
      </form>
    </div>
  );
}
