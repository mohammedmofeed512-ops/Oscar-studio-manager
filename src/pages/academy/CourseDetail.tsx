import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Pencil, Trash2, Plus, X, Users, Layers, Clock, Megaphone, Wallet, Receipt, Award, Search, Package, AlertTriangle } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import CourseForm from '@/components/academy/CourseForm';
import { api, money, todayStr } from '@/lib/weddings';
import { COURSE_STATUSES, COURSE_FLOW, COST_CATEGORIES, PAY_STATUS, STUDENT_PAYMENT_KINDS, SALES_CHANNELS, SECTION_STATE } from '@/lib/academy';

const EMPTY_STUDENT = { name: '', phone: '', email: '', address: '', guardian_phone: '', source: '', section_id: '', fee: '', discount: '', discount_reason: '', status: 'active', certificate: false, notes: '', addon_ids: [] as number[] };

export default function CourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [c, setC] = useState<any>(null);
  const [tab, setTab] = useState<'students' | 'overview' | 'costs'>('students');
  const [editing, setEditing] = useState(false);
  const [student, setStudent] = useState<any>(null);
  const [payFor, setPayFor] = useState<any>(null);
  const [payForm, setPayForm] = useState({ amount: '', kind: 'installment', date: todayStr(), note: '' });
  const [costForm, setCostForm] = useState({ category: 'internet', title: '', amount: '', date: todayStr() });
  const [secForm, setSecForm] = useState({ name: '', schedule: '', location: '', min_students: '', capacity: '' });
  const [secEdit, setSecEdit] = useState<any>(null);
  const [addonForm, setAddonForm] = useState({ name: '', price: '' });
  const [q, setQ] = useState('');
  const [payFilter, setPayFilter] = useState('all');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const load = () => api(`/api/academy/courses/${id}`).then(setC).catch(() => setC(false));
  useEffect(() => { load(); }, [id]);
  const err = (e: any) => setToast({ message: e.message || 'حدث خطأ', type: 'error' });
  const ok = (m: string) => setToast({ message: m, type: 'success' });

  if (c === null) return <LoadingSpinner />;
  if (c === false) return <div className="p-8 text-center text-gray-500">الدورة غير موجودة</div>;

  const setStatus = async (status: string) => { await api(`/api/academy/courses/${id}`, 'PUT', { ...c, status }).catch(err); load(); };

  const saveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const send = (force = false) => student.id
        ? api(`/api/academy/students/${student.id}`, 'PUT', { ...student, force })
        : api(`/api/academy/courses/${id}/students`, 'POST', { ...student, force });
      try { await send(); }
      catch (e3: any) {
        if (e3.data?.needs_force && window.confirm(`${e3.message}\n\nتسجيل الطالب فيها رغم ذلك (فوق الحد الأقصى)؟`)) await send(true);
        else throw e3;
      }
      setStudent(null); ok('تم الحفظ'); load();
    } catch (e2: any) { if (e2.message) err(e2); }
  };
  const removeStudent = async (s: any) => {
    if (!window.confirm(`حذف الطالب ${s.name}؟`)) return;
    try { await api(`/api/academy/students/${s.id}`, 'DELETE'); load(); }
    catch (e: any) {
      if (e.data?.needs_force && window.confirm(`${e.message}\n\nحذف مع دفعاته رغم ذلك؟`)) { await api(`/api/academy/students/${s.id}?force=1`, 'DELETE').catch(err); load(); }
      else if (!e.data?.needs_force) err(e);
    }
  };
  const savePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api(`/api/academy/students/${payFor.id}/payments`, 'POST', payForm);
      setPayFor(null); setPayForm({ amount: '', kind: 'installment', date: todayStr(), note: '' });
      ok('سُجلت الدفعة وأُضيفت للمالية'); load();
    } catch (e2) { err(e2); }
  };
  const addCost = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/academy/courses/${id}/costs`, 'POST', costForm); setCostForm({ ...costForm, title: '', amount: '' }); ok('سُجلت التكلفة وأُضيفت للمصروفات'); load(); }
    catch (e2) { err(e2); }
  };
  const addSection = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/academy/courses/${id}/sections`, 'POST', secForm); setSecForm({ name: '', schedule: '', location: '', min_students: '', capacity: '' }); load(); } catch (e2) { err(e2); }
  };
  const saveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/academy/sections/${secEdit.id}`, 'PUT', secEdit); setSecEdit(null); load(); } catch (e2) { err(e2); }
  };
  const addAddon = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/academy/courses/${id}/addons`, 'POST', addonForm); setAddonForm({ name: '', price: '' }); load(); } catch (e2) { err(e2); }
  };
  const removeCourse = async () => {
    if (!window.confirm(`حذف دورة "${c.name}" نهائياً مع طلابها ودفعاتها وتكاليفها؟`)) return;
    await api(`/api/academy/courses/${id}`, 'DELETE').catch(err); navigate('/academy/courses');
  };

  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  const input = 'border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none';
  const secName = (sid: number) => c.sections.find((s: any) => s.id === sid)?.name || '—';
  const students = c.students.filter((s: any) => (payFilter === 'all' || s.pay_status === payFilter) && (!q.trim() || `${s.name} ${s.phone || ''}`.includes(q.trim())));
  const mkPct = c.marketing_budget ? Math.min(100, Math.round((c.marketing_spent / c.marketing_budget) * 100)) : 0;

  return (
    <div className="space-y-5 max-w-6xl mx-auto" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      {editing && <CourseForm initial={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); ok('تم الحفظ'); load(); }} />}

      <Link to="/academy/courses" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-indigo-600"><ArrowRight className="w-4 h-4" /> كل الدورات</Link>

      <div className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold text-gray-900">{c.name}</h1>
              <span className={`text-xs px-2.5 py-1 rounded-full border ${COURSE_STATUSES[c.status]?.color}`}>{COURSE_STATUSES[c.status]?.label}</span>
            </div>
            <div className="text-sm text-gray-600">{c.trainer ? `المدرب: ${c.trainer} · ` : ''}{c.start_date || 'بدون تاريخ بداية'}{c.end_date ? ` ← ${c.end_date}` : ''}</div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setEditing(true)} className="flex items-center gap-1 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"><Pencil className="w-4 h-4" />تعديل</button>
            <button onClick={removeCourse} className="flex items-center gap-1 px-3 py-2 border border-red-200 text-red-600 rounded-lg text-sm hover:bg-red-50"><Trash2 className="w-4 h-4" />حذف</button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {COURSE_FLOW.map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={`px-3 py-1.5 rounded-lg text-xs border ${c.status === s ? COURSE_STATUSES[s].color + ' font-bold ring-2 ring-offset-1 ring-gray-300' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'}`}>{COURSE_STATUSES[s].label}</button>
          ))}
          <button onClick={() => window.confirm('إلغاء الدورة؟') && setStatus('cancelled')} className="px-3 py-1.5 rounded-lg text-xs border border-red-200 text-red-600">إلغاء الدورة</button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 mt-5">
          {[
            { icon: Users, label: 'الطلاب', value: c.students_count, sub: c.withdrawn_count ? `+ ${c.withdrawn_count} منسحب` : '' },
            { icon: Layers, label: 'الشعب', value: c.sections_count },
            { icon: Clock, label: 'المدة الإجمالية', value: c.total_hours ? `${c.total_hours} س` : '—', sub: c.sessions_count ? `${c.sessions_count} لقاء × ${c.session_hours} س` : '' },
            { icon: Wallet, label: 'رسوم الاشتراك', value: money(c.fee) },
            { icon: Wallet, label: 'المُحصّل', value: money(c.collected), sub: `من ${money(c.expected)}` },
            { icon: Receipt, label: 'صافي الدورة', value: money(c.profit), sub: `التكاليف ${money(c.costs_total)}`, danger: c.profit < 0 },
          ].map((s) => (
            <div key={s.label} className="bg-gray-50 rounded-lg p-3">
              <div className="flex items-center gap-1 text-xs text-gray-500"><s.icon className="w-3.5 h-3.5" />{s.label}</div>
              <div className={`text-lg font-bold ${(s as any).danger ? 'text-red-600' : 'text-gray-900'}`}>{s.value}</div>
              {s.sub && <div className="text-[11px] text-gray-400">{s.sub}</div>}
            </div>
          ))}
        </div>
      </div>

      {c.sections.length > 0 && (
        <div className={`${c.sections_below_min ? 'wd-alert' : 'bg-green-50 border border-green-200 text-green-800'} rounded-xl px-4 py-3 text-sm flex flex-wrap items-center gap-x-4 gap-y-1`}>
          {c.sections_below_min ? <AlertTriangle className="w-4 h-4" /> : null}
          <b>{c.sections_below_min ? `${c.sections_below_min} من ${c.sections_count} شعب دون الحد الأدنى` : 'كل الشعب حققت الحد الأدنى ✓'}</b>
          {c.sections.map((x: any) => (
            <span key={x.id}>{x.name}: {x.students}{x.capacity ? `/${x.capacity}` : ''}{x.state === 'full' ? ' (ممتلئة)' : x.missing_to_min ? ` (ينقص ${x.missing_to_min})` : ''}</span>
          ))}
          {c.capacity_total > 0 && <span className="text-xs opacity-80">الإشغال الكلي {c.students_count}/{c.capacity_total}</span>}
        </div>
      )}

      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
        {[['students', `الطلاب والدفعات (${c.students_count})`], ['overview', 'الشعب والملحقات والتسويق'], ['costs', `التكاليف (${money(c.costs_total)})`]].map(([k, v]) => (
          <button key={k} onClick={() => setTab(k as any)} className={`px-4 py-2 rounded-md text-sm ${tab === k ? 'bg-white shadow font-bold' : 'text-gray-500'}`}>{v}</button>
        ))}
      </div>

      {tab === 'students' && (
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap gap-2 text-xs">
              {[['all', `الكل (${c.students.length})`], ['full', `أغلق الحساب (${c.paid_full})`], ['partial', `أقساط / جزئي (${c.paid_partial})`], ['unpaid', `لم يدفع (${c.unpaid})`], ['withdrawn', `منسحب (${c.withdrawn_count})`]].map(([k, v]) => (
                <button key={k} onClick={() => setPayFilter(k)} className={`px-3 py-1.5 rounded-full border ${payFilter === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-300'}`}>{v}</button>
              ))}
            </div>
            <div className="flex gap-2">
              <div className="relative"><Search className="w-4 h-4 absolute right-3 top-2.5 text-gray-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث" className={input + ' pr-9 w-40'} /></div>
              <button onClick={() => setStudent({ ...EMPTY_STUDENT })} className="flex items-center gap-1 bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm hover:bg-indigo-700"><Plus className="w-4 h-4" />تسجيل طالب</button>
            </div>
          </div>
          <div className="text-sm text-gray-600 mb-3 flex flex-wrap gap-4">
            <span>المتوقع: <b>{money(c.expected)}</b></span>
            <span className="text-green-700">المُحصّل: <b>{money(c.collected)}</b></span>
            <span className="text-red-600">المتبقي: <b>{money(c.outstanding)}</b></span>
            {c.discounts > 0 && <span className="text-amber-700">الخصومات: <b>{money(c.discounts)}</b></span>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr><th className="text-right p-2">الطالب</th><th className="text-right p-2">الشعبة</th><th className="text-right p-2">المستحق</th><th className="text-right p-2">المدفوع</th><th className="text-right p-2">المتبقي</th><th className="text-right p-2">الحالة</th><th className="p-2"></th></tr>
              </thead>
              <tbody>
                {students.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-gray-400">لا يوجد طلاب</td></tr>}
                {students.map((s: any) => (
                  <tr key={s.id} className="border-t border-gray-100 align-top">
                    <td className="p-2 font-medium">{s.name}{s.certificate ? <Award className="w-3.5 h-3.5 inline text-amber-500 mr-1" /> : null}
                      <div className="text-xs text-gray-400"><span dir="ltr">{s.phone}</span>{s.source ? ` · ${SALES_CHANNELS[s.source] || s.source}` : ''}</div>
                      {s.addon_ids.length > 0 && <div className="text-[11px] text-indigo-600">+ {c.addons.filter((a: any) => s.addon_ids.includes(a.id)).map((a: any) => a.name).join('، ')}</div>}</td>
                    <td className="p-2 text-xs">{s.section_id ? secName(s.section_id) : <span className="text-amber-600">بلا شعبة</span>}</td>
                    <td className="p-2">{money(s.due)}{Number(s.discount) > 0 && <div className="text-[11px] text-amber-700">خصم {money(s.discount)}{s.discount_reason ? ` (${s.discount_reason})` : ''}</div>}</td>
                    <td className="p-2 text-green-700">{money(s.paid)}{s.payments.length > 0 && <div className="text-[11px] text-gray-400">{s.payments.length} دفعة</div>}</td>
                    <td className={`p-2 ${s.remaining > 0 ? 'text-red-600' : 'text-gray-400'}`}>{money(s.remaining)}</td>
                    <td className="p-2"><span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${PAY_STATUS[s.pay_status].color}`}>{PAY_STATUS[s.pay_status].label}</span></td>
                    <td className="p-2 whitespace-nowrap text-left">
                      {s.remaining > 0 && <button onClick={() => { setPayFor(s); setPayForm({ amount: String(s.remaining), kind: s.paid ? 'installment' : 'deposit', date: todayStr(), note: '' }); }} className="text-xs bg-green-600 text-white rounded-md px-2 py-1 ml-1">+ دفعة</button>}
                      <button onClick={() => setStudent({ ...s, section_id: s.section_id ?? '', fee: s.fee ?? '', discount: s.discount || '', addon_ids: s.addon_ids || [] })} className="p-1 text-gray-400 hover:text-indigo-600"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => removeStudent(s)} className="p-1 text-gray-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className={card}>
            <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-4"><Layers className="w-5 h-5 text-indigo-600" />الشعب</h2>
            <div className="space-y-2 mb-4">
              {c.sections.length === 0 && <p className="text-sm text-gray-400">لا توجد شعب</p>}
              {c.sections.map((s: any) => {
                const stt = SECTION_STATE[s.state] || SECTION_STATE.ok;
                const pct = s.capacity ? Math.min(100, Math.round((s.students / s.capacity) * 100)) : 0;
                return (
                  <div key={s.id} className="bg-gray-50 rounded-lg px-3 py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div><b>{s.name}</b> — <b>{s.students}</b>{s.capacity ? ` / ${s.capacity}` : ''} طالب
                        <span className={`text-[11px] px-2 py-0.5 rounded-full mr-2 ${stt.color}`}>{stt.label}</span>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={() => setSecEdit({ ...s, min_students: s.min_students ?? '', capacity: s.capacity ?? '' })} className="p-1 text-gray-400 hover:text-indigo-600"><Pencil className="w-4 h-4" /></button>
                        <button onClick={async () => { if (window.confirm(`حذف ${s.name}؟ (يبقى طلابها بلا شعبة)`)) { await api(`/api/academy/sections/${s.id}`, 'DELETE').catch(err); load(); } }} className="p-1 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                      </div>
                    </div>
                    {s.capacity ? <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden mt-2"><div className="wd-chip h-full" style={{ width: `${pct}%`, ['--chip' as any]: stt.bar }} /></div> : null}
                    <div className="text-xs text-gray-500 mt-1">
                      الحد الأدنى {s.min_students || '—'} · الأقصى {s.capacity || '—'}
                      {s.seats_left != null && s.state !== 'full' ? ` · متبقي ${s.seats_left} مقعد` : ''}
                      {s.missing_to_min ? ` · ينقص ${s.missing_to_min} للحد الأدنى` : ''}
                      {s.schedule ? ` · ${s.schedule}` : ''}{s.location ? ` · ${s.location}` : ''}
                    </div>
                  </div>
                );
              })}
              {c.unassigned > 0 && <p className="text-xs text-amber-600">{c.unassigned} طالب بلا شعبة</p>}
            </div>
            <form onSubmit={addSection} className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input required className={input + ' col-span-2'} placeholder="اسم الشعبة (مثال: بنات)" value={secForm.name} onChange={(e) => setSecForm({ ...secForm, name: e.target.value })} />
              <input type="number" min="0" className={input} placeholder={`أدنى ${c.section_min || ''}`} value={secForm.min_students} onChange={(e) => setSecForm({ ...secForm, min_students: e.target.value })} />
              <input type="number" min="0" className={input} placeholder={`أقصى ${c.section_max || ''}`} value={secForm.capacity} onChange={(e) => setSecForm({ ...secForm, capacity: e.target.value })} />
              <button className="flex items-center justify-center gap-1 bg-indigo-600 text-white rounded-lg py-2 text-sm"><Plus className="w-4 h-4" />شعبة</button>
            </form>
          </div>

          <div className={card}>
            <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-1"><Package className="w-5 h-5 text-indigo-600" />ملحقات الدورة</h2>
            <p className="text-xs text-gray-500 mb-3">إضافات يختارها الطالب (حقيبة تدريبية، كتاب، جلسة إضافية...) وتُضاف قيمتها لمستحقاته.</p>
            <div className="space-y-2 mb-3">
              {c.addons.length === 0 && <p className="text-sm text-gray-400">لا توجد ملحقات</p>}
              {c.addons.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 text-sm">
                  <span><b>{a.name}</b> — {money(a.price)} <span className="text-xs text-gray-500">· اشترك {a.subscribers} طالب ({money(a.subscribers * a.price)})</span></span>
                  <button onClick={async () => { if (window.confirm(`حذف الملحق "${a.name}"؟`)) { await api(`/api/academy/addons/${a.id}`, 'DELETE').catch(err); load(); } }} className="p-1 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
            <form onSubmit={addAddon} className="grid grid-cols-3 gap-2">
              <input required className={input} placeholder="اسم الملحق" value={addonForm.name} onChange={(e) => setAddonForm({ ...addonForm, name: e.target.value })} />
              <input type="number" min="0" className={input} placeholder="السعر" value={addonForm.price} onChange={(e) => setAddonForm({ ...addonForm, price: e.target.value })} />
              <button className="flex items-center justify-center gap-1 bg-indigo-600 text-white rounded-lg py-2 text-sm"><Plus className="w-4 h-4" />إضافة</button>
            </form>
          </div>

          <div className={card}>
            <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-4"><Megaphone className="w-5 h-5 text-indigo-600" />التسويق</h2>
            <div className={`text-sm font-bold mb-3 ${c.marketing_done ? 'text-green-700' : 'text-amber-600'}`}>{c.marketing_done ? '✓ تم التسويق للدورة' : 'لم يتم التسويق بعد'}</div>
            {c.marketing_notes && <p className="text-sm text-gray-600 mb-3">{c.marketing_notes}</p>}
            <div className="flex justify-between text-sm mb-1"><span>المصروف {money(c.marketing_spent)}</span><span>الميزانية {money(c.marketing_budget)}</span></div>
            <div className="h-2 bg-gray-200 rounded-full overflow-hidden"><div className="wd-chip h-full" style={{ width: `${mkPct}%`, ['--chip' as any]: c.marketing_remaining < 0 ? '#ef4444' : '#6366f1' }} /></div>
            <p className={`text-xs mt-2 ${c.marketing_remaining < 0 ? 'text-red-600 font-bold' : 'text-gray-500'}`}>{c.marketing_remaining < 0 ? `تجاوز الميزانية بـ ${money(-c.marketing_remaining)}` : `المتبقي من الميزانية ${money(c.marketing_remaining)}`}</p>
            {c.students_count > 0 && c.marketing_spent > 0 && <p className="text-xs text-gray-500 mt-1">تكلفة التسويق لكل طالب: {money(Math.round(c.marketing_spent / c.students_count))}</p>}
            <button onClick={() => { setTab('costs'); setCostForm({ ...costForm, category: 'marketing' }); }} className="mt-3 text-sm text-indigo-600 hover:underline">+ تسجيل مصروف تسويق</button>
          </div>
        </div>
      )}

      {tab === 'costs' && (
        <div className={card}>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2 mb-4">
            {Object.entries(c.costs_by_category).map(([k, v]: any) => (
              <div key={k} className="bg-gray-50 rounded-lg p-2.5 text-sm"><div className="text-xs text-gray-500">{COST_CATEGORIES[k] || k}</div><b>{money(v)}</b></div>
            ))}
            {c.discounts > 0 && <div className="bg-amber-50 rounded-lg p-2.5 text-sm"><div className="text-xs text-amber-700">الخصومات (تقلل الإيراد)</div><b>{money(c.discounts)}</b></div>}
          </div>
          <div className="space-y-1 mb-4">
            {c.costs.length === 0 && <p className="text-sm text-gray-400">لا توجد تكاليف مسجلة</p>}
            {c.costs.map((k: any) => (
              <div key={k.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 text-sm">
                <span>{COST_CATEGORIES[k.category]}{k.title ? ` — ${k.title}` : ''} <span className="text-gray-500">· {k.date}</span></span>
                <span className="flex items-center gap-2"><b>{money(k.amount)}</b>
                  <button onClick={async () => { if (window.confirm('حذف هذه التكلفة؟')) { await api(`/api/academy/costs/${k.id}`, 'DELETE').catch(err); load(); } }} className="p-1 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                </span>
              </div>
            ))}
          </div>
          <form onSubmit={addCost} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select className={input} value={costForm.category} onChange={(e) => setCostForm({ ...costForm, category: e.target.value })}>
              {Object.entries(COST_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input className={input + ' sm:col-span-2'} placeholder="تفاصيل (اختياري)" value={costForm.title} onChange={(e) => setCostForm({ ...costForm, title: e.target.value })} />
            <input type="number" min="1" required className={input} placeholder="المبلغ" value={costForm.amount} onChange={(e) => setCostForm({ ...costForm, amount: e.target.value })} />
            <button className="flex items-center justify-center gap-1 bg-indigo-600 text-white rounded-lg py-2 text-sm"><Plus className="w-4 h-4" />تسجيل تكلفة</button>
          </form>
          <p className="text-xs text-gray-400 mt-2">كل تكلفة تُضاف تلقائياً لمصروفات الاستوديو في المالية.</p>
        </div>
      )}

      {student && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setStudent(null)}>
          <form onSubmit={saveStudent} className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">{student.id ? 'تعديل بيانات الطالب' : 'تسجيل طالب'}</h3><button type="button" onClick={() => setStudent(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 grid grid-cols-2 gap-3">
              <input required className={input + ' col-span-2'} placeholder="اسم الطالب *" value={student.name} onChange={(e) => setStudent({ ...student, name: e.target.value })} />
              <input className={input} dir="ltr" placeholder="رقم الهاتف" value={student.phone || ''} onChange={(e) => setStudent({ ...student, phone: e.target.value })} />
              <input className={input} dir="ltr" placeholder="هاتف ولي الأمر" value={student.guardian_phone || ''} onChange={(e) => setStudent({ ...student, guardian_phone: e.target.value })} />
              <input className={input} dir="ltr" placeholder="البريد الإلكتروني" value={student.email || ''} onChange={(e) => setStudent({ ...student, email: e.target.value })} />
              <input className={input} placeholder="العنوان / المدينة" value={student.address || ''} onChange={(e) => setStudent({ ...student, address: e.target.value })} />
              <select className={input} value={student.section_id} onChange={(e) => setStudent({ ...student, section_id: e.target.value })}>
                <option value="">بلا شعبة</option>
                {c.sections.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.students}{s.capacity ? `/${s.capacity}` : ''}){s.state === 'full' ? ' — ممتلئة' : ''}</option>)}
              </select>
              <select className={input} value={student.source || ''} onChange={(e) => setStudent({ ...student, source: e.target.value })}>
                <option value="">من أين عرف بالدورة؟</option>
                {Object.entries(SALES_CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input type="number" min="0" className={input} placeholder={`الرسوم (افتراضي ${c.fee})`} value={student.fee} onChange={(e) => setStudent({ ...student, fee: e.target.value })} />
              <input type="number" min="0" className={input} placeholder="خصم" value={student.discount} onChange={(e) => setStudent({ ...student, discount: e.target.value })} />
              <input className={input + ' col-span-2'} placeholder="سبب الخصم (اختياري)" value={student.discount_reason || ''} onChange={(e) => setStudent({ ...student, discount_reason: e.target.value })} />
              <select className={input} value={student.status} onChange={(e) => setStudent({ ...student, status: e.target.value })}>
                <option value="active">منتسب</option><option value="completed">أنهى الدورة</option><option value="withdrawn">منسحب</option>
              </select>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!student.certificate} onChange={(e) => setStudent({ ...student, certificate: e.target.checked })} />استلم الشهادة</label>
              {c.addons.length > 0 && (
                <div className="col-span-2 border-t pt-3">
                  <div className="text-sm font-medium text-gray-700 mb-2">الملحقات</div>
                  <div className="flex flex-wrap gap-2">
                    {c.addons.map((a: any) => {
                      const on = (student.addon_ids || []).includes(a.id);
                      return (
                        <label key={a.id} className={`flex items-center gap-1.5 text-xs border rounded-full px-3 py-1 cursor-pointer ${on ? 'bg-indigo-50 border-indigo-300 text-indigo-800' : 'border-gray-300'}`}>
                          <input type="checkbox" checked={on} onChange={() => setStudent({ ...student, addon_ids: on ? student.addon_ids.filter((x: number) => x !== a.id) : [...(student.addon_ids || []), a.id] })} />
                          {a.name} ({money(a.price)})
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
              <textarea rows={2} className={input + ' col-span-2'} placeholder="ملاحظات" value={student.notes || ''} onChange={(e) => setStudent({ ...student, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 p-5 border-t"><button type="button" onClick={() => setStudent(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button></div>
          </form>
        </div>
      )}

      {secEdit && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setSecEdit(null)}>
          <form onSubmit={saveSection} className="bg-white rounded-2xl shadow-2xl w-full max-w-sm" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">تعديل الشعبة</h3><button type="button" onClick={() => setSecEdit(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 grid grid-cols-2 gap-3">
              <input required className={input + ' col-span-2'} placeholder="اسم الشعبة" value={secEdit.name} onChange={(e) => setSecEdit({ ...secEdit, name: e.target.value })} />
              <label className="text-xs text-gray-600">الحد الأدنى<input type="number" min="0" className={input + ' w-full mt-1'} value={secEdit.min_students} onChange={(e) => setSecEdit({ ...secEdit, min_students: e.target.value })} /></label>
              <label className="text-xs text-gray-600">الحد الأقصى<input type="number" min="0" className={input + ' w-full mt-1'} value={secEdit.capacity} onChange={(e) => setSecEdit({ ...secEdit, capacity: e.target.value })} /></label>
              <input className={input + ' col-span-2'} placeholder="الموعد (مثال: السبت والثلاثاء 4-6م)" value={secEdit.schedule || ''} onChange={(e) => setSecEdit({ ...secEdit, schedule: e.target.value })} />
              <input className={input + ' col-span-2'} placeholder="المكان / القاعة" value={secEdit.location || ''} onChange={(e) => setSecEdit({ ...secEdit, location: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 p-5 border-t"><button type="button" onClick={() => setSecEdit(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button></div>
          </form>
        </div>
      )}

      {payFor && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setPayFor(null)}>
          <form onSubmit={savePayment} className="bg-white rounded-2xl shadow-2xl w-full max-w-sm" dir="rtl">
            <div className="flex items-center justify-between p-5 border-b"><h3 className="text-lg font-bold">دفعة — {payFor.name}</h3><button type="button" onClick={() => setPayFor(null)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button></div>
            <div className="p-5 space-y-3">
              <p className="text-sm text-gray-600">المستحق {money(payFor.due)} · دفع {money(payFor.paid)} · المتبقي <b className="text-red-600">{money(payFor.remaining)}</b></p>
              {payFor.payments.length > 0 && (
                <div className="space-y-1">
                  {payFor.payments.map((p: any) => (
                    <div key={p.id} className="flex justify-between text-xs bg-gray-50 rounded px-2 py-1">
                      <span>{STUDENT_PAYMENT_KINDS[p.kind]} · {p.date}</span>
                      <span className="flex items-center gap-1">{money(p.amount)}<button type="button" onClick={async () => { if (window.confirm('حذف الدفعة؟')) { await api(`/api/academy/payments/${p.id}`, 'DELETE').catch(err); setPayFor(null); load(); } }} className="text-gray-400 hover:text-red-600"><X className="w-3 h-3" /></button></span>
                    </div>
                  ))}
                </div>
              )}
              <input type="number" min="1" required className={input + ' w-full'} placeholder="المبلغ" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
              <select className={input + ' w-full'} value={payForm.kind} onChange={(e) => setPayForm({ ...payForm, kind: e.target.value })}>
                {Object.entries(STUDENT_PAYMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input type="date" className={input + ' w-full'} value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 p-5 border-t"><button type="button" onClick={() => setPayFor(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button><button className="px-5 py-2 rounded-lg bg-green-600 text-white text-sm">تسجيل الدفعة</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
