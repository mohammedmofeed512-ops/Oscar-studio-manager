import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Plus, X, Trash2, Pencil, Search } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import { api, money, todayStr } from '@/lib/weddings';

export default function RecordedDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [c, setC] = useState<any>(null);
  const [sale, setSale] = useState<any>(null);
  const [mk, setMk] = useState({ channel: 'instagram', title: '', amount: '', date: todayStr() });
  const [edit, setEdit] = useState<any>(null);
  const [q, setQ] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const load = () => api(`/api/academy/recorded/${id}`).then(setC).catch(() => setC(false));
  useEffect(() => { load(); }, [id]);
  const err = (e: any) => setToast({ message: e.message || 'حدث خطأ', type: 'error' });
  if (c === null) return <LoadingSpinner />;
  if (c === false) return <div className="p-8 text-center text-gray-500">الدورة غير موجودة</div>;

  const saveSale = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (sale.id) await api(`/api/academy/recorded-sales/${sale.id}`, 'PUT', sale);
      else await api(`/api/academy/recorded/${id}/sales`, 'POST', sale);
      setSale(null); setToast({ message: 'تم الحفظ وأُضيف للإيرادات', type: 'success' }); load();
    } catch (e2) { err(e2); }
  };
  const addMk = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/academy/recorded/${id}/marketing`, 'POST', mk); setMk({ ...mk, title: '', amount: '' }); load(); } catch (e2) { err(e2); }
  };
  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/academy/recorded/${id}`, 'PUT', edit); setEdit(null); load(); } catch (e2) { err(e2); }
  };

  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  const input = 'border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none';
  const sales = c.sales.filter((x: any) => !q.trim() || `${x.buyer_name} ${x.phone || ''} ${x.email || ''}`.includes(q.trim()));
  const mkPct = c.marketing_budget ? Math.min(100, Math.round((c.marketing_spent / c.marketing_budget) * 100)) : 0;

  return (
    <div className="space-y-5 max-w-6xl mx-auto" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <Link to="/academy/recorded" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-indigo-600"><ArrowRight className="w-4 h-4" /> الدورات المسجلة</Link>

      <div className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{c.name}</h1>
            <div className="text-sm text-gray-600">{c.trainer ? `المدرب: ${c.trainer} · ` : ''}سعر البيع {money(c.price)}{c.platform ? ` · على ${c.platform}` : ''}{c.hours ? ` · ${c.hours} ساعة` : ''}</div>
            {c.link && <a href={c.link} target="_blank" rel="noreferrer" className="text-xs text-indigo-600 underline" dir="ltr">{c.link}</a>}
          </div>
          <div className="flex gap-2">
            <button onClick={() => setEdit({ ...c })} className="flex items-center gap-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"><Pencil className="w-4 h-4" />تعديل</button>
            <button onClick={async () => { if (window.confirm(`حذف "${c.name}" مع مبيعاتها؟`)) { await api(`/api/academy/recorded/${id}`, 'DELETE').catch(err); navigate('/academy/recorded'); } }} className="flex items-center gap-1 px-3 py-2 border border-red-200 text-red-600 rounded-lg text-sm"><Trash2 className="w-4 h-4" />حذف</button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4">
          {[['المبيعات', c.sales_count], ['الإيراد', money(c.revenue)], ['متبقي على المشترين', money(c.owed)], ['مصروف التسويق', money(c.marketing_spent)], ['الصافي', money(c.profit)]].map(([l, v]) => (
            <div key={l as string} className="bg-gray-50 rounded-lg p-3"><div className="text-xs text-gray-500">{l}</div><div className="text-lg font-bold">{v}</div></div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={card + ' lg:col-span-2'}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-bold text-gray-900">المشترون ({c.sales_count})</h2>
            <div className="flex gap-2">
              <div className="relative"><Search className="w-4 h-4 absolute right-3 top-2.5 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث" className={input + ' pr-9 w-36'} /></div>
              <button onClick={() => setSale({ buyer_name: '', phone: '', email: '', channel: 'instagram', price: String(c.price || ''), paid: String(c.price || ''), date: todayStr(), note: '' })} className="flex items-center gap-1 bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm"><Plus className="w-4 h-4" />تسجيل بيع</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600"><tr><th className="text-right p-2">المشتري</th><th className="text-right p-2">القناة</th><th className="text-right p-2">السعر</th><th className="text-right p-2">المدفوع</th><th className="text-right p-2">التاريخ</th><th className="p-2"></th></tr></thead>
              <tbody>
                {sales.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-gray-400">لا توجد مبيعات</td></tr>}
                {sales.map((x: any) => (
                  <tr key={x.id} className="border-t border-gray-100">
                    <td className="p-2 font-medium">{x.buyer_name}<div className="text-xs text-gray-400" dir="ltr">{x.phone}{x.email ? ` · ${x.email}` : ''}</div></td>
                    <td className="p-2 text-xs">{c.channels[x.channel] || x.channel}</td>
                    <td className="p-2">{money(x.price)}</td>
                    <td className={`p-2 ${Number(x.paid) < Number(x.price) ? 'text-red-600' : 'text-green-700'}`}>{money(x.paid)}{Number(x.paid) < Number(x.price) && <div className="text-[11px]">متبقي {money(x.price - x.paid)}</div>}</td>
                    <td className="p-2 text-xs">{x.date}</td>
                    <td className="p-2 whitespace-nowrap text-left">
                      <button onClick={() => setSale({ ...x })} className="p-1 text-gray-400 hover:text-indigo-600"><Pencil className="w-4 h-4" /></button>
                      <button onClick={async () => { if (window.confirm('حذف هذا البيع؟')) { await api(`/api/academy/recorded-sales/${x.id}`, 'DELETE').catch(err); load(); } }} className="p-1 text-gray-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-5">
          <div className={card}>
            <h2 className="font-bold text-gray-900 mb-3">حسب قناة البيع</h2>
            {Object.keys(c.by_channel).length === 0 && <p className="text-sm text-gray-400">لا بيانات</p>}
            {Object.entries(c.by_channel as Record<string, any>).sort((a, b) => b[1].sales - a[1].sales).map(([k, v]) => (
              <div key={k} className="flex justify-between text-sm border-t border-gray-100 py-1.5">
                <span>{c.channels[k] || k}</span><span>{v.sales} بيع · <span className="text-green-700">{money(v.revenue)}</span>{v.marketing ? <span className="text-xs text-gray-500"> · تسويق {money(v.marketing)}</span> : null}</span>
              </div>
            ))}
          </div>
          <div className={card}>
            <h2 className="font-bold text-gray-900 mb-2">التسويق</h2>
            <div className="flex justify-between text-sm mb-1"><span>المصروف {money(c.marketing_spent)}</span><span>الميزانية {money(c.marketing_budget)}</span></div>
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden mb-1"><div className="wd-chip h-full" style={{ width: `${mkPct}%`, ['--chip' as any]: c.marketing_remaining < 0 ? '#ef4444' : '#6366f1' }} /></div>
            <p className={`text-xs mb-3 ${c.marketing_remaining < 0 ? 'text-red-600 font-bold' : 'text-gray-500'}`}>{c.marketing_remaining < 0 ? `تجاوز الميزانية بـ ${money(-c.marketing_remaining)}` : `متبقي ${money(c.marketing_remaining)}`}</p>
            <div className="space-y-1 mb-3">
              {c.marketing.map((m: any) => (
                <div key={m.id} className="flex justify-between text-xs bg-gray-50 rounded px-2 py-1.5">
                  <span>{c.channels[m.channel]}{m.title ? ` — ${m.title}` : ''} · {m.date}</span>
                  <span className="flex items-center gap-1">{money(m.amount)}<button onClick={async () => { if (window.confirm('حذف؟')) { await api(`/api/academy/recorded-marketing/${m.id}`, 'DELETE').catch(err); load(); } }} className="text-gray-400 hover:text-red-600"><X className="w-3 h-3" /></button></span>
                </div>
              ))}
            </div>
            <form onSubmit={addMk} className="grid grid-cols-2 gap-2">
              <select className={input} value={mk.channel} onChange={(e) => setMk({ ...mk, channel: e.target.value })}>{Object.entries(c.channels).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select>
              <input type="number" min="1" required className={input} placeholder="المبلغ" value={mk.amount} onChange={(e) => setMk({ ...mk, amount: e.target.value })} />
              <input className={input + ' col-span-2'} placeholder="تفاصيل (مثال: إعلان ممول أسبوع)" value={mk.title} onChange={(e) => setMk({ ...mk, title: e.target.value })} />
              <button className="col-span-2 flex items-center justify-center gap-1 bg-indigo-600 text-white rounded-lg py-2 text-sm"><Plus className="w-4 h-4" />تسجيل مصروف تسويق</button>
            </form>
          </div>
        </div>
      </div>

      {sale && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setSale(null)}>
          <form onSubmit={saveSale} className="bg-white rounded-2xl shadow-2xl w-full max-w-md" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">{sale.id ? 'تعديل البيع' : 'تسجيل بيع'}</h3><button type="button" onClick={() => setSale(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 grid grid-cols-2 gap-3">
              <input required className={input + ' col-span-2'} placeholder="اسم المشتري *" value={sale.buyer_name} onChange={(e) => setSale({ ...sale, buyer_name: e.target.value })} />
              <input className={input} dir="ltr" placeholder="رقم الهاتف" value={sale.phone || ''} onChange={(e) => setSale({ ...sale, phone: e.target.value })} />
              <input className={input} dir="ltr" placeholder="البريد" value={sale.email || ''} onChange={(e) => setSale({ ...sale, email: e.target.value })} />
              <label className="text-xs text-gray-600 col-span-2">قناة البيع
                <select className={input + ' w-full mt-1'} value={sale.channel} onChange={(e) => setSale({ ...sale, channel: e.target.value })}>{Object.entries(c.channels).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select>
              </label>
              <label className="text-xs text-gray-600">السعر<input type="number" min="0" className={input + ' w-full mt-1'} value={sale.price} onChange={(e) => setSale({ ...sale, price: e.target.value })} /></label>
              <label className="text-xs text-gray-600">المدفوع<input type="number" min="0" className={input + ' w-full mt-1'} value={sale.paid} onChange={(e) => setSale({ ...sale, paid: e.target.value })} /></label>
              <input type="date" className={input} value={sale.date} onChange={(e) => setSale({ ...sale, date: e.target.value })} />
              <input className={input} placeholder="ملاحظة" value={sale.note || ''} onChange={(e) => setSale({ ...sale, note: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 p-5 border-t"><button type="button" onClick={() => setSale(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button></div>
          </form>
        </div>
      )}

      {edit && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setEdit(null)}>
          <form onSubmit={saveEdit} className="bg-white rounded-2xl shadow-2xl w-full max-w-md" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">تعديل الدورة المسجلة</h3><button type="button" onClick={() => setEdit(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 grid grid-cols-2 gap-3">
              <input required className={input + ' col-span-2'} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
              <input className={input} placeholder="المدرب" value={edit.trainer || ''} onChange={(e) => setEdit({ ...edit, trainer: e.target.value })} />
              <label className="text-xs text-gray-600">السعر<input type="number" min="0" className={input + ' w-full mt-1'} value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></label>
              <input className={input} placeholder="مكان العرض" value={edit.platform || ''} onChange={(e) => setEdit({ ...edit, platform: e.target.value })} />
              <label className="text-xs text-gray-600">ميزانية التسويق<input type="number" min="0" className={input + ' w-full mt-1'} value={edit.marketing_budget} onChange={(e) => setEdit({ ...edit, marketing_budget: e.target.value })} /></label>
              <input className={input + ' col-span-2'} dir="ltr" placeholder="الرابط" value={edit.link || ''} onChange={(e) => setEdit({ ...edit, link: e.target.value })} />
              <select className={input + ' col-span-2'} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option value="active">معروضة للبيع</option><option value="paused">متوقفة</option></select>
            </div>
            <div className="flex justify-end gap-2 p-5 border-t"><button type="button" onClick={() => setEdit(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
