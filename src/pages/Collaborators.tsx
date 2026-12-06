import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Contact, Plus, Search, Phone, Star, X, Wallet, KeyRound, MessageCircle, Trash2 } from 'lucide-react';
import Toast from '@/components/Toast';
import { api, money, fmtDate, todayStr, ENGAGEMENTS, SPECIALTIES, CREW_ROLES, STATUSES, waLink } from '@/lib/weddings';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white';
const blank = { name: '', phone: '', specialty: 'مصور فوتو', engagement: 'freelance', piece_price: '', gear: '', rating: '', admin_notes: '' };

function Stars({ value, onChange }: { value: number; onChange?: (n: number) => void }) {
  return (
    <span className="inline-flex gap-0.5" dir="ltr">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} onClick={onChange ? () => onChange(n === value ? 0 : n) : undefined}
          className={`w-4 h-4 ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-gray-300'} ${onChange ? 'cursor-pointer' : ''}`} />
      ))}
    </span>
  );
}

// Card form used for adding and editing
function CardForm({ value, onSave, onCancel, title }: { value: any; onSave: (v: any) => void; onCancel: () => void; title: string }) {
  const [f, setF] = useState<any>(value);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(f); }} className="space-y-3">
      <h3 className="font-bold text-gray-900">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-sm">الاسم *<input required className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="text-sm">الهاتف / واتساب<input className={input} dir="ltr" placeholder="059xxxxxxx" value={f.phone || ''} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label className="text-sm">التخصص<select className={input} value={f.specialty || ''} onChange={(e) => setF({ ...f, specialty: e.target.value })}>
          {SPECIALTIES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="text-sm">نوع التعاون<select className={input} value={f.engagement} onChange={(e) => setF({ ...f, engagement: e.target.value })}>
          <option value="freelance">{ENGAGEMENTS.freelance.label} (نطلبه بشكل متكرر)</option>
          <option value="oncall">{ENGAGEMENTS.oncall.label} (حالات استثنائية)</option>
        </select></label>
        <label className="text-sm">سعر القطعة المعتاد (₪)<input type="number" min="0" className={input} value={f.piece_price ?? ''} onChange={(e) => setF({ ...f, piece_price: e.target.value })} /></label>
        <div className="text-sm">التقييم الداخلي<div className="mt-2"><Stars value={Number(f.rating || 0)} onChange={(n) => setF({ ...f, rating: n || '' })} /></div></div>
      </div>
      <label className="text-sm block">المعدات التي يملكها<input className={input} placeholder="مثال: Sony A7IV، عدسة 70-200، درون" value={f.gear || ''} onChange={(e) => setF({ ...f, gear: e.target.value })} /></label>
      <label className="text-sm block">ملاحظات الإدارة (لا يراها الفريق)<textarea rows={2} className={input} value={f.admin_notes || ''} onChange={(e) => setF({ ...f, admin_notes: e.target.value })} /></label>
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border border-gray-300 text-sm">إلغاء</button>
        <button className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm">حفظ</button>
      </div>
    </form>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start sm:items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl p-5 my-8 relative" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-3 left-3 p-1 text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button>
        {children}
      </div>
    </div>
  );
}

export default function Collaborators() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<any>(null);
  const [editing, setEditing] = useState(false);
  const [pay, setPay] = useState({ amount: '', date: todayStr(), note: '' });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const err = (e: any) => setToast({ message: e.message || 'حدث خطأ', type: 'error' });

  const load = () => api('/api/collaborators').then(setRows).catch(err);
  const openCard = (id: number) => api(`/api/collaborators/${id}`).then((d) => { setOpen(d); setEditing(false); }).catch(err);
  useEffect(() => { load(); }, []);

  const shown = rows.filter((r) => (filter === 'all' || r.engagement === filter)
    && (!q || `${r.name} ${r.phone || ''} ${r.specialty || ''} ${r.gear || ''}`.includes(q)));
  const totalDue = rows.reduce((s, r) => s + Math.max(0, r.balance), 0);

  const add = async (f: any) => {
    try { const r: any = await api('/api/collaborators', 'POST', f); setAdding(false); await load(); setToast({ message: 'أُضيفت البطاقة', type: 'success' }); openCard(r.id); } catch (e) { err(e); }
  };
  const save = async (f: any) => {
    try { await api(`/api/collaborators/${open.id}`, 'PUT', f); await load(); openCard(open.id); setToast({ message: 'تم الحفظ', type: 'success' }); } catch (e) { err(e); }
  };
  const addPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`/api/collaborators/${open.id}/payouts`, 'POST', pay); setPay({ amount: '', date: todayStr(), note: '' }); load(); openCard(open.id); } catch (e2) { err(e2); }
  };
  const makeStaff = async () => {
    if (!window.confirm(`تحويل ${open.name} إلى موظف دائم وإنشاء حساب دخول له؟`)) return;
    try { await api(`/api/collaborators/${open.id}`, 'PUT', { engagement: 'staff' }); navigate(`/accounts?team=${open.id}`); } catch (e) { err(e); }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Contact className="w-7 h-7 text-indigo-600" />المتعاونون ومقدمو الخدمات</h1>
          <p className="text-sm text-gray-500 mt-1">مصورون وممنتجون بالقطعة: بطاقات عند الإدارة بدون حساب دخول. الموظفون الدائمون في صفحة "الفريق".</p>
        </div>
        <button onClick={() => setAdding(true)} className="flex items-center gap-1 bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm"><Plus className="w-4 h-4" />بطاقة جديدة</button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-4"><div className="text-xs text-gray-500">متعاونون متكررون</div><div className="text-2xl font-bold">{rows.filter((r) => r.engagement === 'freelance').length}</div></div>
        <div className="bg-white rounded-xl border border-gray-200 p-4"><div className="text-xs text-gray-500">خدمات طوارئ</div><div className="text-2xl font-bold">{rows.filter((r) => r.engagement === 'oncall').length}</div></div>
        <div className="bg-white rounded-xl border border-gray-200 p-4"><div className="text-xs text-gray-500">مستحقات لم تُدفع</div><div className="text-2xl font-bold text-red-600">{money(totalDue)}</div></div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute right-3 top-2.5 text-gray-400" />
          <input className={input + ' pr-9'} placeholder="بحث بالاسم أو الهاتف أو التخصص أو المعدات" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {[['all', 'الكل'], ['freelance', ENGAGEMENTS.freelance.label], ['oncall', ENGAGEMENTS.oncall.label]].map(([k, v]) => (
          <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-full text-sm border ${filter === k ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-600'}`}>{v}</button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {shown.length === 0 && <p className="text-sm text-gray-400 col-span-full text-center py-10">لا توجد بطاقات بعد — أضف أول مصور أو مونتير تتعاون معه</p>}
        {shown.map((r) => (
          <button key={r.id} onClick={() => openCard(r.id)} className="text-right bg-white rounded-xl border border-gray-200 shadow-sm p-4 hover:border-indigo-300">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-gray-900">{r.name}</div>
                <div className="text-sm text-gray-500">{r.specialty || r.role || '—'}</div>
              </div>
              <span className={`text-[11px] px-2 py-0.5 rounded-full border ${ENGAGEMENTS[r.engagement]?.color}`}>{ENGAGEMENTS[r.engagement]?.short}</span>
            </div>
            <div className="flex items-center justify-between mt-3 text-xs text-gray-500">
              <span dir="ltr" className="flex items-center gap-1">{r.phone && <><Phone className="w-3.5 h-3.5" />{r.phone}</>}</span>
              {r.rating ? <Stars value={Number(r.rating)} /> : null}
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100 text-xs">
              <span className="text-gray-500">{r.jobs} مهمة{r.last_job ? ` · آخرها ${fmtDate(r.last_job)}` : ''}</span>
              {r.balance > 0 ? <span className="font-bold text-red-600">له {money(r.balance)}</span> : <span className="text-green-600">لا مستحقات</span>}
            </div>
          </button>
        ))}
      </div>

      {adding && <Modal onClose={() => setAdding(false)}><CardForm title="بطاقة متعاون جديدة" value={blank} onSave={add} onCancel={() => setAdding(false)} /></Modal>}

      {open && (
        <Modal onClose={() => setOpen(null)}>
          {editing ? (
            <CardForm title={`تعديل بطاقة ${open.name}`} value={{ ...blank, ...open, engagement: open.engagement === 'staff' ? 'freelance' : open.engagement }} onSave={save} onCancel={() => setEditing(false)} />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pl-8">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">{open.name}</h3>
                  <div className="text-sm text-gray-500 mt-0.5">{open.specialty || open.role || ''} · <span className={`text-[11px] px-2 py-0.5 rounded-full border ${ENGAGEMENTS[open.engagement || 'staff']?.color}`}>{ENGAGEMENTS[open.engagement || 'staff']?.label}</span></div>
                  {open.rating ? <div className="mt-1"><Stars value={Number(open.rating)} /></div> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {open.phone && <a href={`tel:${open.phone}`} className="flex items-center gap-1 text-xs border border-gray-300 rounded-lg px-3 py-1.5"><Phone className="w-3.5 h-3.5" />اتصال</a>}
                  {open.phone && <a href={waLink(open.phone, `السلام عليكم ${open.name}`)} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs border border-green-300 text-green-700 rounded-lg px-3 py-1.5"><MessageCircle className="w-3.5 h-3.5" />واتساب</a>}
                  <button onClick={() => setEditing(true)} className="text-xs border border-gray-300 rounded-lg px-3 py-1.5">تعديل البطاقة</button>
                  {open.engagement !== 'staff' && <button onClick={makeStaff} className="flex items-center gap-1 text-xs border border-indigo-300 text-indigo-700 rounded-lg px-3 py-1.5"><KeyRound className="w-3.5 h-3.5" />تحويل لموظف دائم مع حساب</button>}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="bg-gray-50 rounded-lg p-3"><div className="text-xs text-gray-500">الهاتف</div><div dir="ltr" className="text-right">{open.phone || '—'}</div></div>
                <div className="bg-gray-50 rounded-lg p-3"><div className="text-xs text-gray-500">سعر القطعة المعتاد</div><div>{open.piece_price ? money(open.piece_price) : '—'}</div></div>
                <div className="bg-gray-50 rounded-lg p-3 sm:col-span-2"><div className="text-xs text-gray-500">المعدات</div><div>{open.gear || '—'}</div></div>
                {open.admin_notes && <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 sm:col-span-2 whitespace-pre-wrap"><div className="text-xs text-amber-700">ملاحظات الإدارة</div>{open.admin_notes}</div>}
              </div>

              <div>
                <h4 className="font-bold text-gray-900 flex items-center gap-2 mb-2"><Wallet className="w-4 h-4 text-indigo-600" />المستحقات</h4>
                <div className="grid grid-cols-3 gap-2 text-center text-sm mb-3">
                  <div className="bg-gray-50 rounded-lg p-2"><div className="text-xs text-gray-500">استحق</div><b>{money(open.earned)}</b></div>
                  <div className="bg-gray-50 rounded-lg p-2"><div className="text-xs text-gray-500">انصرف</div><b>{money(open.paid)}</b></div>
                  <div className="bg-gray-50 rounded-lg p-2"><div className="text-xs text-gray-500">الباقي له</div><b className={open.balance > 0 ? 'text-red-600' : 'text-green-600'}>{money(open.balance)}</b></div>
                </div>
                <form onSubmit={addPayout} className="flex flex-wrap gap-2">
                  <input type="number" min="1" required placeholder="المبلغ المدفوع" className={input + ' w-32'} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                  <input type="date" className={input + ' w-40'} value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} />
                  <input placeholder="ملاحظة (اختياري)" className={input + ' flex-1 min-w-[120px]'} value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} />
                  <button className="bg-green-600 text-white rounded-lg px-4 text-sm">تم الدفع</button>
                </form>
                <p className="text-[11px] text-gray-400 mt-1">الأجر يُسجَّل في مصروفات الأفراح تلقائياً عند "تم التصوير"؛ هنا نسجّل فقط ما سُلّم له فعلاً.</p>
                {open.payouts.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {open.payouts.map((p: any) => (
                      <div key={p.id} className="flex items-center justify-between text-xs bg-gray-50 rounded px-3 py-1.5">
                        <span>{fmtDate(p.date)}{p.note ? ` · ${p.note}` : ''}</span>
                        <span className="flex items-center gap-2"><b>{money(p.amount)}</b>
                          <button onClick={async () => { if (window.confirm('حذف هذه الدفعة؟')) { await api(`/api/crew-payouts/${p.id}`, 'DELETE').catch(err); load(); openCard(open.id); } }} className="text-gray-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-bold text-gray-900 mb-2">سجل المهمات ({open.jobs.length})</h4>
                {open.jobs.length === 0 && <p className="text-sm text-gray-400">لم يُستدعَ لأي مهمة بعد</p>}
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {open.jobs.map((j: any) => (
                    <Link key={j.crew_id} to={`/weddings/bookings/${j.booking_id}`} className="flex items-center justify-between text-sm bg-gray-50 rounded px-3 py-2 hover:bg-indigo-50">
                      <span>فرح {j.groom_name} <span className="text-gray-500 text-xs">· {fmtDate(j.event_date)} · {CREW_ROLES[j.role] || j.role}</span></span>
                      <span className="text-xs text-gray-500">{j.pay_type === 'piece' ? money(j.pay_amount) : ''} · {STATUSES[j.status]?.label || j.status}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
