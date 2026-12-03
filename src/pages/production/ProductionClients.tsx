import React, { useEffect, useState } from 'react';
import { Plus, X, Pencil, Trash2, Globe, MapPin, ChevronLeft } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import { useProductionMeta } from '@/components/production/AccountForms';
import { api, money, todayStr } from '@/lib/weddings';
import { JOB_STATUSES, JOB_FLOW, CURRENCIES, curMoney } from '@/lib/production';

const EMPTY_CLIENT = { name: '', kind: 'local', country: '', phone: '', email: '', channel: 'direct', notes: '' };
const EMPTY_JOB = { client_id: '', title: '', service: 'shooting', status: 'new', price: '', currency: 'ILS', rate: '', start_date: '', due_date: '', assignee_id: '', notes: '' };

export default function ProductionClients() {
  const meta = useProductionMeta();
  const [clients, setClients] = useState<any[] | null>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [team, setTeam] = useState<any[]>([]);
  const [kind, setKind] = useState('all');
  const [service, setService] = useState('all');
  const [clientForm, setClientForm] = useState<any>(null);
  const [jobForm, setJobForm] = useState<any>(null);
  const [payJob, setPayJob] = useState<any>(null);
  const [pay, setPay] = useState({ amount: '', date: todayStr(), note: '' });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const load = async () => {
    const [c, j] = await Promise.all([api('/api/production/clients'), api('/api/production/jobs')]).catch(() => [[], []]);
    setClients(c as any[]); setJobs(j as any[]);
  };
  useEffect(() => { load(); api('/api/team').then((t: any[]) => setTeam(t.filter((m) => m.type !== 'partner'))).catch(() => {}); }, []);
  const err = (e: any) => setToast({ message: e.message || 'حدث خطأ', type: 'error' });
  if (!clients) return <LoadingSpinner />;

  const saveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try { clientForm.id ? await api(`/api/production/clients/${clientForm.id}`, 'PUT', clientForm) : await api('/api/production/clients', 'POST', clientForm); setClientForm(null); load(); } catch (e2) { err(e2); }
  };
  const saveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    try { jobForm.id ? await api(`/api/production/jobs/${jobForm.id}`, 'PUT', jobForm) : await api('/api/production/jobs', 'POST', jobForm); setJobForm(null); load(); } catch (e2) { err(e2); }
  };
  const savePay = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/production/jobs/${payJob.id}/payments`, 'POST', pay); setPayJob(null); setPay({ amount: '', date: todayStr(), note: '' }); setToast({ message: 'سُجلت الدفعة وأُضيفت للإيرادات', type: 'success' }); load(); } catch (e2) { err(e2); }
  };
  const advance = async (j: any) => {
    const next = JOB_FLOW[JOB_FLOW.indexOf(j.status) + 1];
    if (next) { await api(`/api/production/jobs/${j.id}/status`, 'PUT', { status: next }).catch(err); load(); }
  };

  const visibleClients = clients.filter((c) => kind === 'all' || c.kind === kind);
  const visibleJobs = jobs.filter((j) => (kind === 'all' || j.client_kind === kind) && (service === 'all' || j.service === service));
  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none';
  const totalOpen = visibleJobs.filter((j) => !['closed', 'cancelled'].includes(j.status));

  return (
    <div className="space-y-5" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">العملاء والخدمات</h1>
        <div className="flex gap-2">
          <button onClick={() => setClientForm({ ...EMPTY_CLIENT })} className="flex items-center gap-1 border border-gray-300 px-3 py-2 rounded-lg text-sm"><Plus className="w-4 h-4" />عميل</button>
          <button onClick={() => setJobForm({ ...EMPTY_JOB, client_id: clients[0]?.id || '' })} disabled={!clients.length} className="flex items-center gap-1 bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm disabled:opacity-40"><Plus className="w-4 h-4" />عمل / طلب جديد</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {[['all', 'الكل'], ['local', 'عملاء محليون'], ['external', 'خارجي / فريلانس']].map(([k, v]) => (
          <button key={k} onClick={() => setKind(k)} className={`px-3 py-1.5 rounded-full text-xs border ${kind === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-300'}`}>{v}</button>
        ))}
        <span className="mx-2 text-gray-300">|</span>
        {[['all', 'كل الخدمات'], ...Object.entries(meta.services)].map(([k, v]: any) => (
          <button key={k} onClick={() => setService(k)} className={`px-3 py-1.5 rounded-full text-xs border ${service === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300'}`}>{v}</button>
        ))}
      </div>

      <div className="text-sm text-gray-600">أعمال مفتوحة: <b>{totalOpen.length}</b> · متأخرة: <b className="text-red-600">{totalOpen.filter((j) => j.overdue).length}</b> · متبقي على العملاء: <b className="text-red-600">{money(Math.round(visibleJobs.reduce((n, j) => n + j.remaining * (Number(j.rate) || 1), 0)))}</b></div>

      {/* Jobs board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
        {JOB_FLOW.map((st) => {
          const items = visibleJobs.filter((j) => j.status === st);
          return (
            <div key={st} className="bg-gray-50 rounded-xl border border-gray-200 p-3 min-h-[140px]">
              <div className="flex justify-between items-center mb-2"><span className={`text-xs px-2 py-0.5 rounded-full ${JOB_STATUSES[st].color}`}>{JOB_STATUSES[st].label}</span><span className="text-xs text-gray-500">{items.length}</span></div>
              <div className="space-y-2">
                {items.map((j) => (
                  <div key={j.id} className="bg-white rounded-lg border border-gray-200 p-2.5 text-sm shadow-sm">
                    <div className="flex justify-between gap-1">
                      <b className="leading-tight">{j.title}</b>
                      <button onClick={() => setJobForm({ ...j, assignee_id: j.assignee_id ?? '', rate: j.rate ?? '' })} className="text-gray-400 hover:text-indigo-600 shrink-0"><Pencil className="w-3.5 h-3.5" /></button>
                    </div>
                    <div className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">{j.client_kind === 'external' ? <Globe className="w-3 h-3" /> : <MapPin className="w-3 h-3" />}{j.client_name} · {meta.services[j.service]}</div>
                    {j.assignee_name && <div className="text-xs text-gray-500">المنفذ: {j.assignee_name}</div>}
                    {j.due_date && <div className={`text-xs ${j.overdue ? 'text-red-600 font-bold' : 'text-gray-500'}`}>التسليم {j.due_date}{j.overdue ? ' — متأخر' : ''}</div>}
                    <div className="text-xs mt-1">{curMoney(j.price, j.currency)} · <span className={j.remaining > 0 ? 'text-red-600' : 'text-green-700'}>{j.remaining > 0 ? `متبقي ${curMoney(j.remaining, j.currency)}` : 'مدفوع'}</span></div>
                    <div className="flex gap-1 mt-2">
                      {j.remaining > 0 && <button onClick={() => { setPayJob(j); setPay({ amount: String(j.remaining), date: todayStr(), note: '' }); }} className="text-[11px] bg-green-600 text-white rounded px-2 py-0.5">+ دفعة</button>}
                      {st !== 'closed' && <button onClick={() => advance(j)} className="text-[11px] border border-gray-300 rounded px-2 py-0.5 flex items-center">{JOB_STATUSES[JOB_FLOW[JOB_FLOW.indexOf(st) + 1]].label}<ChevronLeft className="w-3 h-3" /></button>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Clients */}
      <div className={card}>
        <h2 className="font-bold text-gray-900 mb-3">العملاء ({visibleClients.length})</h2>
        {visibleClients.length === 0 && <p className="text-sm text-gray-400">لا يوجد عملاء بعد</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600"><tr><th className="text-right p-2">العميل</th><th className="text-right p-2">النوع</th><th className="text-right p-2">المصدر</th><th className="text-right p-2">الأعمال</th><th className="text-right p-2">القيمة (₪)</th><th className="text-right p-2">المدفوع (₪)</th><th className="p-2"></th></tr></thead>
            <tbody>
              {visibleClients.map((c) => (
                <tr key={c.id} className="border-t border-gray-100">
                  <td className="p-2 font-medium">{c.name}<div className="text-xs text-gray-400" dir="ltr">{c.phone}{c.email ? ` · ${c.email}` : ''}</div></td>
                  <td className="p-2 text-xs">{c.kind === 'external' ? `خارجي${c.country ? ` — ${c.country}` : ''}` : 'محلي'}</td>
                  <td className="p-2 text-xs">{meta.channels[c.channel]}</td>
                  <td className="p-2">{c.jobs_count}{c.open_jobs ? <span className="text-xs text-blue-700"> ({c.open_jobs} مفتوح)</span> : ''}</td>
                  <td className="p-2">{money(Math.round(c.total_ils))}</td>
                  <td className="p-2 text-green-700">{money(Math.round(c.paid_ils))}</td>
                  <td className="p-2 whitespace-nowrap text-left">
                    <button onClick={() => setJobForm({ ...EMPTY_JOB, client_id: c.id, currency: c.kind === 'external' ? 'USD' : 'ILS' })} className="text-xs text-indigo-600 ml-2">+ عمل</button>
                    <button onClick={() => setClientForm({ ...c })} className="p-1 text-gray-400 hover:text-indigo-600"><Pencil className="w-4 h-4" /></button>
                    <button onClick={async () => { if (window.confirm(`حذف ${c.name}؟`)) { await api(`/api/production/clients/${c.id}`, 'DELETE').catch(err); load(); } }} className="p-1 text-gray-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {clientForm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setClientForm(null)}>
          <form onSubmit={saveClient} className="bg-white rounded-2xl shadow-2xl w-full max-w-md" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">{clientForm.id ? 'تعديل العميل' : 'عميل جديد'}</h3><button type="button" onClick={() => setClientForm(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 grid grid-cols-2 gap-3">
              <input required className={input + ' col-span-2'} placeholder="اسم العميل / الشركة *" value={clientForm.name} onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })} />
              <select className={input} value={clientForm.kind} onChange={(e) => setClientForm({ ...clientForm, kind: e.target.value })}><option value="local">محلي</option><option value="external">خارجي / فريلانس</option></select>
              <input className={input} placeholder="الدولة (للخارجي)" value={clientForm.country || ''} onChange={(e) => setClientForm({ ...clientForm, country: e.target.value })} />
              <input className={input} dir="ltr" placeholder="الهاتف" value={clientForm.phone || ''} onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })} />
              <input className={input} dir="ltr" placeholder="البريد" value={clientForm.email || ''} onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })} />
              <label className="text-xs text-gray-600 col-span-2">من أين جاء العميل؟<select className={input + ' mt-1'} value={clientForm.channel} onChange={(e) => setClientForm({ ...clientForm, channel: e.target.value })}>{Object.entries(meta.channels).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></label>
              <textarea rows={2} className={input + ' col-span-2'} placeholder="ملاحظات" value={clientForm.notes || ''} onChange={(e) => setClientForm({ ...clientForm, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 p-5 border-t"><button type="button" onClick={() => setClientForm(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button></div>
          </form>
        </div>
      )}

      {jobForm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setJobForm(null)}>
          <form onSubmit={saveJob} className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">{jobForm.id ? 'تعديل العمل' : 'عمل / طلب جديد'}</h3><button type="button" onClick={() => setJobForm(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 grid grid-cols-2 gap-3">
              <label className="text-xs text-gray-600 col-span-2">العميل<select required className={input + ' mt-1'} value={jobForm.client_id} onChange={(e) => setJobForm({ ...jobForm, client_id: e.target.value })}>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.kind === 'external' ? ' (خارجي)' : ''}</option>)}</select></label>
              <input required className={input + ' col-span-2'} placeholder="عنوان العمل * (مثال: تصميم 10 بوستات)" value={jobForm.title} onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })} />
              <label className="text-xs text-gray-600">نوع الخدمة<select className={input + ' mt-1'} value={jobForm.service} onChange={(e) => setJobForm({ ...jobForm, service: e.target.value })}>{Object.entries(meta.services).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="text-xs text-gray-600">الحالة<select className={input + ' mt-1'} value={jobForm.status} onChange={(e) => setJobForm({ ...jobForm, status: e.target.value })}>{Object.entries(JOB_STATUSES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
              <label className="text-xs text-gray-600">السعر<input type="number" min="0" className={input + ' mt-1'} value={jobForm.price} onChange={(e) => setJobForm({ ...jobForm, price: e.target.value })} /></label>
              <label className="text-xs text-gray-600">العملة<select className={input + ' mt-1'} value={jobForm.currency} onChange={(e) => setJobForm({ ...jobForm, currency: e.target.value })}>{Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              {jobForm.currency !== 'ILS' && (
                <label className="text-xs text-gray-600 col-span-2">سعر الصرف إلى الشيكل (1 {jobForm.currency} = ؟ ₪)<input type="number" min="0" step="0.01" required className={input + ' mt-1'} value={jobForm.rate} onChange={(e) => setJobForm({ ...jobForm, rate: e.target.value })} /></label>
              )}
              <label className="text-xs text-gray-600">تاريخ البدء<input type="date" className={input + ' mt-1'} value={jobForm.start_date || ''} onChange={(e) => setJobForm({ ...jobForm, start_date: e.target.value })} /></label>
              <label className="text-xs text-gray-600">موعد التسليم<input type="date" className={input + ' mt-1'} value={jobForm.due_date || ''} onChange={(e) => setJobForm({ ...jobForm, due_date: e.target.value })} /></label>
              <label className="text-xs text-gray-600 col-span-2">المنفذ من الفريق<select className={input + ' mt-1'} value={jobForm.assignee_id} onChange={(e) => setJobForm({ ...jobForm, assignee_id: e.target.value })}><option value="">—</option>{team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
              <textarea rows={2} className={input + ' col-span-2'} placeholder="تفاصيل" value={jobForm.notes || ''} onChange={(e) => setJobForm({ ...jobForm, notes: e.target.value })} />
            </div>
            <div className="flex justify-between gap-2 p-5 border-t">
              {jobForm.id ? <button type="button" onClick={async () => { if (window.confirm('حذف هذا العمل ودفعاته؟')) { await api(`/api/production/jobs/${jobForm.id}`, 'DELETE').catch(err); setJobForm(null); load(); } }} className="text-sm text-red-600">حذف</button> : <span />}
              <div className="flex gap-2"><button type="button" onClick={() => setJobForm(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button></div>
            </div>
          </form>
        </div>
      )}

      {payJob && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setPayJob(null)}>
          <form onSubmit={savePay} className="bg-white rounded-2xl shadow-2xl w-full max-w-sm" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">دفعة — {payJob.title}</h3><button type="button" onClick={() => setPayJob(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 space-y-3">
              <p className="text-sm text-gray-600">السعر {curMoney(payJob.price, payJob.currency)} · مدفوع {curMoney(payJob.paid, payJob.currency)}</p>
              {payJob.payments?.map((p: any) => (
                <div key={p.id} className="flex justify-between text-xs bg-gray-50 rounded px-2 py-1"><span>{p.date}{p.note ? ` · ${p.note}` : ''}</span><span className="flex items-center gap-1">{curMoney(p.amount, payJob.currency)}<button type="button" onClick={async () => { if (window.confirm('حذف الدفعة؟')) { await api(`/api/production/job-payments/${p.id}`, 'DELETE').catch(err); setPayJob(null); load(); } }} className="text-gray-400 hover:text-red-600"><X className="w-3 h-3" /></button></span></div>
              ))}
              <input type="number" min="0" step="0.01" required className={input} placeholder={`المبلغ (${payJob.currency})`} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
              <input type="date" className={input} value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} />
              <input className={input} placeholder="ملاحظة (مثال: عبر Payoneer)" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} />
              {payJob.currency !== 'ILS' && <p className="text-xs text-gray-500">تُسجَّل في المالية بالشيكل حسب سعر الصرف {payJob.rate}</p>}
            </div>
            <div className="flex justify-end gap-2 p-5 border-t"><button type="button" onClick={() => setPayJob(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-green-600 text-white text-sm">تسجيل الدفعة</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
