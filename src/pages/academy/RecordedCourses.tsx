import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, X, PlayCircle } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import { api, money } from '@/lib/weddings';

const EMPTY = { name: '', trainer: '', price: '', platform: '', link: '', hours: '', status: 'active', marketing_budget: '', description: '' };

export default function RecordedCourses() {
  const navigate = useNavigate();
  const [d, setD] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const load = () => api('/api/academy/recorded').then(setD).catch(() => setD({ courses: [], totals: {}, by_channel: {}, channels: {} }));
  useEffect(() => { load(); }, []);
  if (!d) return <LoadingSpinner />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try { const r: any = await api('/api/academy/recorded', 'POST', form); navigate(`/academy/recorded/${r.id}`); }
    catch (err: any) { setToast({ message: err.message, type: 'error' }); }
  };
  const t = d.totals;
  const channels = Object.entries(d.by_channel as Record<string, any>).sort((a, b) => b[1].revenue - a[1].revenue);
  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none';

  return (
    <div className="space-y-5" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">الدورات المسجلة</h1>
        <button onClick={() => setForm({ ...EMPTY })} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"><Plus className="w-4 h-4" />إضافة دورة مسجلة</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'عدد الدورات المسجلة', value: t.courses || 0, sub: `${t.active || 0} معروضة للبيع` },
          { label: 'عدد المبيعات', value: t.sales || 0 },
          { label: 'إيراد المبيعات', value: money(t.revenue) },
          { label: 'متبقي على المشترين', value: money(t.owed), danger: (t.owed || 0) > 0 },
          { label: 'التسويق: المصروف / الميزانية', value: `${money(t.marketing_spent)}`, sub: `من ${money(t.marketing_budget)}` },
        ].map((s) => (
          <div key={s.label} className={`${card} !p-4`}>
            <div className="text-sm text-gray-500">{s.label}</div>
            <div className={`text-2xl font-bold mt-1 ${(s as any).danger ? 'text-red-600' : 'text-gray-900'}`}>{s.value}</div>
            {(s as any).sub && <div className="text-xs text-gray-400">{(s as any).sub}</div>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={card + ' lg:col-span-2'}>
          <h2 className="font-bold text-gray-900 mb-3">الدورات</h2>
          {d.courses.length === 0 && <p className="text-sm text-gray-400">لا توجد دورات مسجلة بعد</p>}
          <div className="space-y-2">
            {d.courses.map((c: any) => (
              <button key={c.id} onClick={() => navigate(`/academy/recorded/${c.id}`)} className="w-full text-right bg-gray-50 rounded-lg p-3 hover:bg-gray-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2"><PlayCircle className="w-4 h-4 text-indigo-500" /><b>{c.name}</b>{c.status !== 'active' && <span className="text-xs text-gray-400">(متوقفة)</span>}</span>
                  <span className="text-sm">{money(c.price)}</span>
                </div>
                <div className="flex flex-wrap gap-x-4 text-xs text-gray-600 mt-1">
                  <span>{c.sales_count} مبيعة</span>
                  <span className="text-green-700">إيراد {money(c.revenue)}</span>
                  {c.owed > 0 && <span className="text-red-600">متبقي {money(c.owed)}</span>}
                  <span>تسويق {money(c.marketing_spent)}{c.marketing_budget ? ` / ${money(c.marketing_budget)}` : ''}</span>
                  <span className={c.profit >= 0 ? 'text-green-700' : 'text-red-600'}>الصافي {money(c.profit)}</span>
                  {c.platform && <span>على {c.platform}</span>}
                </div>
              </button>
            ))}
          </div>
        </div>
        <div className={card}>
          <h2 className="font-bold text-gray-900 mb-3">المبيعات حسب القناة</h2>
          {channels.length === 0 && <p className="text-sm text-gray-400">لا توجد مبيعات</p>}
          <table className="w-full text-sm">
            <tbody>
              {channels.map(([k, v]) => (
                <tr key={k} className="border-t border-gray-100">
                  <td className="py-2">{d.channels[k] || k}</td>
                  <td className="py-2 text-center text-xs">{v.sales} مبيعة</td>
                  <td className="py-2 text-green-700">{money(v.revenue)}</td>
                  <td className="py-2 text-xs text-gray-500">{v.marketing ? `تسويق ${money(v.marketing)}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {form && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setForm(null)}>
          <form onSubmit={save} className="bg-white rounded-2xl shadow-2xl w-full max-w-md" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">دورة مسجلة جديدة</h3><button type="button" onClick={() => setForm(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 grid grid-cols-2 gap-3">
              <input required className={input + ' col-span-2'} placeholder="اسم الدورة *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className={input} placeholder="المدرب" value={form.trainer} onChange={(e) => setForm({ ...form, trainer: e.target.value })} />
              <input type="number" min="0" className={input} placeholder="سعر البيع" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              <input className={input} placeholder="مكان العرض (منصة / موقع)" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} />
              <input type="number" min="0" step="0.5" className={input} placeholder="مدتها بالساعات" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
              <input className={input + ' col-span-2'} dir="ltr" placeholder="الرابط" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
              <input type="number" min="0" className={input + ' col-span-2'} placeholder="ميزانية التسويق المرصودة" value={form.marketing_budget} onChange={(e) => setForm({ ...form, marketing_budget: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 p-5 border-t"><button type="button" onClick={() => setForm(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
