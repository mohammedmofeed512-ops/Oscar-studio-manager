import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '@/lib/weddings';
import { monthLabel } from '@/lib/production';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none';

let metaCache: any = null;
export function useProductionMeta() {
  const [meta, setMeta] = useState<any>(metaCache);
  useEffect(() => { if (!metaCache) api('/api/production/meta').then((m) => { metaCache = m; setMeta(m); }).catch(() => {}); }, []);
  return meta || { platforms: {}, pages: {}, metrics: {}, services: {}, channels: {} };
}

// Account details + monthly targets
export function AccountForm({ initial, onClose, onSaved }: { initial?: any; onClose: () => void; onSaved: () => void }) {
  const meta = useProductionMeta();
  const [f, setF] = useState<any>({ name: '', platform: 'instagram', page: 'weddings', handle: '', url: '', active: 1, notes: '', ...initial });
  const [error, setError] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (f.id) await api(`/api/production/accounts/${f.id}`, 'PUT', f); else await api('/api/production/accounts', 'POST', f);
      onSaved();
    } catch (err: any) { setError(err.message); }
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto" dir="rtl">
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white"><h3 className="text-lg font-bold">{f.id ? 'تعديل الحساب والتارجت' : 'إضافة حساب'}</h3><button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <input required className={input + ' col-span-2'} placeholder="اسم الحساب *" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <label className="text-xs text-gray-600">المنصة<select className={input + ' mt-1'} value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value })}>{Object.entries(meta.platforms).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="text-xs text-gray-600">تابع لـ<select className={input + ' mt-1'} value={f.page} onChange={(e) => setF({ ...f, page: e.target.value })}>{Object.entries(meta.pages).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></label>
            <input className={input} dir="ltr" placeholder="@handle" value={f.handle || ''} onChange={(e) => setF({ ...f, handle: e.target.value })} />
            <input className={input} dir="ltr" placeholder="الرابط" value={f.url || ''} onChange={(e) => setF({ ...f, url: e.target.value })} />
          </div>
          <fieldset className="border border-gray-200 rounded-xl p-4">
            <legend className="px-2 text-sm font-bold text-gray-700">التارجت الشهري</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(meta.metrics).map(([k, v]: any) => (
                <label key={k} className="text-xs text-gray-600">{v}<input type="number" min="0" className={input + ' mt-1'} value={f[`target_${k}`] ?? ''} onChange={(e) => setF({ ...f, [`target_${k}`]: e.target.value })} /></label>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-2">اترك 0 لأي مؤشر لا تريد مراقبته لهذا الحساب.</p>
          </fieldset>
          {f.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked ? 1 : 0 })} />الحساب نشط (يظهر في المتابعة)</label>}
          {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3">{error}</div>}
        </div>
        <div className="flex justify-end gap-2 p-5 border-t sticky bottom-0 bg-white"><button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button></div>
      </form>
    </div>
  );
}

const STAT_FIELDS: [string, string][] = [
  ['reach', 'الوصول'], ['views', 'المشاهدات'], ['engagement', 'التفاعل'], ['contacts', 'التواصل / الرسائل'],
  ['followers', 'عدد المتابعين الآن'], ['followers_gain', 'متابعون جدد'],
  ['posts', 'منشورات (بوست)'], ['reels', 'ريلز / فيديو'], ['stories', 'ستوري'], ['ads', 'إعلانات ممولة'], ['ads_spend', 'صرف الإعلانات (₪)'],
];

// Numbers of one account for one month (copied from the platform insights)
export function StatsForm({ account, month, onClose, onSaved }: { account: any; month: string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<any>({ ...(account.stats || {}) });
  const [error, setError] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/production/accounts/${account.id}/stats/${month}`, 'PUT', f); onSaved(); } catch (err: any) { setError(err.message); }
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto" dir="rtl">
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white">
          <div><h3 className="text-lg font-bold">أرقام {account.name}</h3><p className="text-xs text-gray-500">{monthLabel(month)} — من إحصائيات المنصة حتى اليوم</p></div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 grid grid-cols-2 gap-3">
          {STAT_FIELDS.map(([k, label]) => {
            const target = Number(account[`target_${k}`] || 0);
            return (
              <label key={k} className="text-xs text-gray-600">{label}{target ? <span className="text-gray-400"> (التارجت {target.toLocaleString('en')})</span> : ''}
                <input type="number" min="0" className={input + ' mt-1'} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
              </label>
            );
          })}
          <textarea rows={2} className={input + ' col-span-2'} placeholder="ملاحظات (مثال: ريل فلان جاب أعلى وصول)" value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          {error && <div className="col-span-2 bg-red-50 text-red-700 text-sm rounded-lg p-3">{error}</div>}
        </div>
        <div className="flex justify-end gap-2 p-5 border-t sticky bottom-0 bg-white"><button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ الأرقام</button></div>
      </form>
    </div>
  );
}
