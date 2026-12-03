import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowRight, Pencil, Trash2, AlertTriangle, Users, Camera, CreditCard, Plus, X, Phone, MapPin, Clock, CalendarDays, HardDrive, Copy, CheckCircle2, Circle } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import BookingForm from '@/components/weddings/BookingForm';
import {
  STATUSES, STATUS_FLOW, SEGMENTS, CREW_ROLES, PAY_TYPES, PAYMENT_KINDS, EQUIPMENT_KINDS,
  CARD_STATES, CARD_FLOW, DELIVERY_FLAGS, ARCHIVE_STATUS, COPY_TYPES, api, fmtDate, money, todayStr,
} from '@/lib/weddings';

export default function WeddingDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [b, setB] = useState<any>(null);
  const [team, setTeam] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [crewForm, setCrewForm] = useState({ member_id: '', role: 'photo', pay_type: 'piece', pay_amount: '' });
  const [eqPick, setEqPick] = useState('');
  const [payForm, setPayForm] = useState({ amount: '', kind: 'installment', date: todayStr(), note: '' });
  const [arcForm, setArcForm] = useState({ copy_type: 'primary', equipment_id: '', path: '', verified: false });
  const [folder, setFolder] = useState<string | null>(null);

  const load = async () => {
    try { const d: any = await api(`/api/weddings/${id}`); setB(d); setFolder(d.folder_name || d.folder_suggestion); } catch { setB(false); }
  };
  useEffect(() => {
    load();
    api('/api/team').then((t: any[]) => setTeam(t.filter((m) => m.type !== 'partner'))).catch(() => {});
    api('/api/equipment').then(setEquipment).catch(() => {});
  }, [id]);

  const err = (e: any) => setToast({ message: e.message || 'حدث خطأ', type: 'error' });
  const ok = (m: string) => setToast({ message: m, type: 'success' });

  if (b === null) return <LoadingSpinner />;
  if (b === false) return <div className="p-8 text-center text-gray-500">الحجز غير موجود</div>;

  const setStatus = async (status: string) => {
    try { await api(`/api/weddings/${id}/status`, 'PUT', { status }); ok('تم تحديث الحالة'); load(); } catch (e) { err(e); }
  };

  const addCrew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crewForm.member_id) return;
    try {
      const r: any = await api(`/api/weddings/${id}/crew`, 'POST', crewForm);
      if (r.conflicts?.length) setToast({ message: `تنبيه: ${r.conflicts[0].message}`, type: 'error' });
      else ok('أُضيف للتغطية');
      setCrewForm({ member_id: '', role: 'photo', pay_type: 'piece', pay_amount: '' });
      load();
    } catch (e2) { err(e2); }
  };

  const addEquipment = async (eqId: string) => {
    if (!eqId) return;
    try {
      const r: any = await api(`/api/weddings/${id}/equipment`, 'POST', { equipment_id: Number(eqId) });
      if (r.conflicts?.length) setToast({ message: `تنبيه: ${r.conflicts[0].message}`, type: 'error' });
      else ok('أُضيفت للفرح');
      setEqPick('');
      load();
    } catch (e) { err(e); }
  };

  const setCardState = async (rowId: number, card_state: string) => {
    try {
      await api(`/api/wedding-equipment/${rowId}`, 'PUT', { card_state });
      load();
    } catch (e: any) {
      if (e.data?.needs_force && window.confirm(`${e.message}\n\nهل أنت متأكد أنك تريد تسجيل الكرت كمفرمت رغم ذلك؟`)) {
        await api(`/api/wedding-equipment/${rowId}`, 'PUT', { card_state, force: true }).catch(err);
        load();
      } else if (!e.data?.needs_force) err(e);
    }
  };

  const addPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api(`/api/weddings/${id}/payments`, 'POST', payForm);
      setPayForm({ amount: '', kind: 'installment', date: todayStr(), note: '' });
      ok('سُجلت الدفعة وأُضيفت للمالية');
      load();
    } catch (e2) { err(e2); }
  };

  const saveFolder = async () => {
    try { await api(`/api/weddings/${id}/folder`, 'PUT', { folder_name: folder }); ok('حُفظ اسم المجلد'); load(); } catch (e) { err(e); }
  };
  const addArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!b.folder_name) await api(`/api/weddings/${id}/folder`, 'PUT', { folder_name: folder });
      await api(`/api/weddings/${id}/archives`, 'POST', arcForm);
      setArcForm({ copy_type: arcForm.copy_type === 'primary' ? 'backup' : 'primary', equipment_id: '', path: '', verified: false });
      ok('سُجّل مكان النسخة');
      load();
    } catch (e2) { err(e2); }
  };
  const checkFile = async (archiveId: number, itemId: number | 'all', done: boolean) => {
    try { await api(`/api/wedding-archives/${archiveId}/check`, 'PUT', { item_id: itemId, done }); load(); } catch (e) { err(e); }
  };

  const remove = async () => {
    if (!window.confirm(`حذف حجز فرح ${b.groom_name} نهائياً؟ سيتم حذف الدفعات والطاقم المرتبطين به.`)) return;
    await api(`/api/weddings/${id}`, 'DELETE').catch(err);
    navigate('/weddings/bookings');
  };

  const st = STATUSES[b.status] || STATUSES.tentative;
  const storageDevices = equipment.filter((e) => ['hard', 'laptop'].includes(e.kind) && e.status !== 'retired');
  const ast = ARCHIVE_STATUS[b.archive_status] || ARCHIVE_STATUS.none;
  const usedEq = new Set(b.equipment.map((x: any) => x.equipment_id));
  const availableEq = equipment.filter((e) => ['camera', 'memory'].includes(e.kind) && e.status === 'active' && !usedEq.has(e.id));
  const flag = b.delivery_flag ? DELIVERY_FLAGS[b.delivery_flag] : null;
  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  const input = 'border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none';

  return (
    <div className="space-y-5 max-w-5xl mx-auto" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      {editing && <BookingForm initial={b} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); ok('تم الحفظ'); load(); }} />}

      <Link to="/weddings/bookings" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-indigo-600">
        <ArrowRight className="w-4 h-4" /> كل الحجوزات
      </Link>

      {/* Header */}
      <div className={card}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-2xl font-bold text-gray-900">فرح {b.groom_name}</h1>
              <span className={`text-xs px-2.5 py-1 rounded-full border ${st.color}`}>{st.label}</span>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-600">
              <span className="flex items-center gap-1"><CalendarDays className="w-4 h-4" />{fmtDate(b.event_date)}</span>
              {b.start_time && <span className="flex items-center gap-1"><Clock className="w-4 h-4" />{b.start_time}{b.end_time ? ` – ${b.end_time}` : ''}</span>}
              {b.venue && <span className="flex items-center gap-1"><MapPin className="w-4 h-4" />{b.venue}</span>}
              {b.phone && <span className="flex items-center gap-1" dir="ltr"><Phone className="w-4 h-4" />{b.phone}</span>}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3">
              {b.segments.length === 0 && <span className="text-xs text-gray-400">لم تُحدد التغطية</span>}
              {b.segments.map((s: string) => <span key={s} className="text-xs bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full">{SEGMENTS[s]}</span>)}
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setEditing(true)} className="flex items-center gap-1 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"><Pencil className="w-4 h-4" />تعديل</button>
            <button onClick={remove} className="flex items-center gap-1 px-3 py-2 border border-red-200 text-red-600 rounded-lg text-sm hover:bg-red-50"><Trash2 className="w-4 h-4" />حذف</button>
          </div>
        </div>

        {/* Status stepper */}
        <div className="mt-5 flex flex-wrap gap-2">
          {STATUS_FLOW.map((s) => (
            <button key={s} onClick={() => setStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-xs border transition-all ${b.status === s ? STATUSES[s].color + ' font-bold ring-2 ring-offset-1 ring-gray-300' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'}`}>
              {STATUSES[s].label}
            </button>
          ))}
          <button onClick={() => window.confirm('إلغاء هذا الحجز؟') && setStatus('cancelled')} className="px-3 py-1.5 rounded-lg text-xs border border-red-200 text-red-600 hover:bg-red-50">إلغاء الحجز</button>
        </div>

        {/* Delivery */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="bg-gray-50 rounded-lg p-3"><div className="text-gray-500 text-xs">موعد التسليم المستهدف</div><div className="font-bold">{fmtDate(b.delivery_due)}</div></div>
          <div className="bg-gray-50 rounded-lg p-3"><div className="text-gray-500 text-xs">الحد الأقصى (7 أيام)</div><div className="font-bold">{fmtDate(b.delivery_max)}</div></div>
          <div className="bg-gray-50 rounded-lg p-3"><div className="text-gray-500 text-xs">وضع التسليم</div>
            <div className={`font-bold ${flag?.color || 'text-gray-700'}`}>{b.status === 'delivered' ? `سُلّم ${fmtDate(b.delivered_at)}` : flag?.label || 'لم يحن بعد'}</div>
          </div>
        </div>
      </div>

      {b.conflicts.length > 0 && (
        <div className="wd-alert bg-red-50 border border-red-200 rounded-xl p-4 space-y-1">
          {b.conflicts.map((c: any, i: number) => (
            <div key={i} className="flex items-center gap-2 text-sm text-red-700"><AlertTriangle className="w-4 h-4 shrink-0" />{c.message}</div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Crew */}
        <div className={card}>
          <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-4"><Users className="w-5 h-5 text-indigo-600" />فريق التغطية</h2>
          <div className="space-y-2 mb-4">
            {b.crew.length === 0 && <p className="text-sm text-gray-400">لم يُحدد أحد بعد</p>}
            {b.crew.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 text-sm">
                <div>
                  <span className="font-medium">{c.name}</span>
                  <span className="text-gray-500"> — {CREW_ROLES[c.role] || c.role}</span>
                  <div className="text-xs text-gray-500">{PAY_TYPES[c.pay_type]}{c.pay_type === 'piece' ? ` · ${money(c.pay_amount)}` : ''}</div>
                </div>
                <button onClick={async () => { await api(`/api/wedding-crew/${c.id}`, 'DELETE').catch(err); load(); }} className="p-1 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
          <form onSubmit={addCrew} className="grid grid-cols-2 gap-2">
            <select className={input + ' col-span-2'} value={crewForm.member_id} onChange={(e) => {
              const m = team.find((t) => String(t.id) === e.target.value);
              setCrewForm({ ...crewForm, member_id: e.target.value, pay_type: m?.contract_type === 'contract' ? 'employee' : 'piece' });
            }}>
              <option value="">اختر من الفريق...</option>
              {team.map((m) => <option key={m.id} value={m.id}>{m.name}{m.department === 'weddings' ? ' ★' : ''}</option>)}
            </select>
            <select className={input} value={crewForm.role} onChange={(e) => setCrewForm({ ...crewForm, role: e.target.value })}>
              {Object.entries(CREW_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select className={input} value={crewForm.pay_type} onChange={(e) => setCrewForm({ ...crewForm, pay_type: e.target.value })}>
              {Object.entries(PAY_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {crewForm.pay_type === 'piece' && (
              <input type="number" min="0" placeholder="أجره عن هذا الفرح" className={input + ' col-span-2'} value={crewForm.pay_amount} onChange={(e) => setCrewForm({ ...crewForm, pay_amount: e.target.value })} />
            )}
            <button className="col-span-2 flex items-center justify-center gap-1 bg-indigo-600 text-white rounded-lg py-2 text-sm hover:bg-indigo-700"><Plus className="w-4 h-4" />إضافة للتغطية</button>
          </form>
          <p className="text-xs text-gray-400 mt-2">أجر القطعة يُسجَّل تلقائياً في المصروفات بعد وضع الفرح على "تم التصوير". ★ = من فريق الأفراح</p>
        </div>

        {/* Equipment & memory */}
        <div className={card}>
          <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-4"><Camera className="w-5 h-5 text-indigo-600" />الكاميرات والميموري</h2>
          <div className="space-y-2 mb-4">
            {b.equipment.length === 0 && <p className="text-sm text-gray-400">لم تُحجز معدات بعد</p>}
            {b.equipment.map((e: any) => (
              <div key={e.id} className="bg-gray-50 rounded-lg px-3 py-2 text-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold">{e.code}</span>
                    <span className="text-gray-500"> — {EQUIPMENT_KINDS[e.kind]?.label}{e.name ? ` · ${e.name}` : ''}{e.capacity_gb ? ` · ${e.capacity_gb}GB` : ''}</span>
                  </div>
                  <button onClick={async () => { await api(`/api/wedding-equipment/${e.id}`, 'DELETE').catch(err); load(); }} className="p-1 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                </div>
                {e.kind === 'memory' && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {CARD_FLOW.map((s) => (
                      <button key={s} onClick={() => setCardState(e.id, s)}
                        className={`text-[11px] px-2 py-0.5 rounded-full border ${e.card_state === s ? CARD_STATES[s].color + ' border-transparent font-bold' : 'border-gray-200 text-gray-400 hover:text-gray-700'}`}>
                        {CARD_STATES[s].label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <select className={input + ' w-full'} value={eqPick} onChange={(e) => addEquipment(e.target.value)}>
            <option value="">+ إضافة كاميرا أو كرت ميموري...</option>
            {['camera', 'memory'].map((k) => (
              <optgroup key={k} label={EQUIPMENT_KINDS[k].plural}>
                {availableEq.filter((e) => e.kind === k).map((e) => (
                  <option key={e.id} value={e.id}>{e.code}{e.name ? ` — ${e.name}` : ''}{e.capacity_gb ? ` (${e.capacity_gb}GB)` : ''}</option>
                ))}
              </optgroup>
            ))}
          </select>
          {equipment.length === 0 && <p className="text-xs text-gray-400 mt-2">أضف معداتك أولاً من صفحة <Link to="/equipment" className="text-indigo-600 underline">المعدات والتخزين</Link></p>}
          <p className="text-xs text-gray-400 mt-2">دورة الكرت: عليه مادة ← فُرّغ ← نسخة احتياطية ← فُرمت. لا تُفرمت قبل النسخة الاحتياطية.</p>
        </div>
      </div>


      {/* Archive */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-bold text-gray-900 flex items-center gap-2"><HardDrive className="w-5 h-5 text-indigo-600" />الأرشيف: أين ملفات العريس؟</h2>
          <span className={`text-xs px-2.5 py-1 rounded-full ${ast.color}`}>{ast.label}</span>
        </div>
        <label className="block text-sm font-medium text-gray-700 mb-1">اسم مجلد العريس (نفس الاسم على كل الأجهزة)</label>
        <div className="flex gap-2 mb-1">
          <input dir="auto" className={input + ' flex-1 font-mono'} value={folder || ''} onChange={(e) => setFolder(e.target.value)} />
          <button type="button" title="نسخ الاسم" onClick={() => { navigator.clipboard?.writeText(folder || ''); ok('نُسخ اسم المجلد'); }} className="px-3 border border-gray-300 rounded-lg hover:bg-gray-50"><Copy className="w-4 h-4" /></button>
          {folder !== (b.folder_name || '') && <button type="button" onClick={saveFolder} className="px-3 bg-indigo-600 text-white rounded-lg text-sm">حفظ</button>}
        </div>
        <p className="text-xs text-gray-400 mb-4">الصيغة المقترحة: تاريخ الفرح_اسم العريس_رقم الحجز — مثل {b.folder_suggestion}. انسخه والصقه كاسم للمجلد على الهارد.</p>

        {/* Files that must reach the archive */}
        <div className="mb-4">
          <div className="text-sm font-medium text-gray-700 mb-2">الملفات المطلوب أرشفتها لهذا العريس</div>
          <div className="flex flex-wrap gap-1.5">
            {b.archive_items.map((it: any) => (
              <span key={it.id} className="group inline-flex items-center gap-1 text-xs bg-gray-100 text-gray-700 rounded-full px-2.5 py-1">
                {it.label}
                <button title="إزالة من القائمة" onClick={async () => { if (window.confirm(`إزالة "${it.label}" من قائمة الملفات؟`)) { await api(`/api/wedding-archive-items/${it.id}`, 'DELETE').catch(err); load(); } }} className="opacity-40 group-hover:opacity-100 hover:text-red-600"><X className="w-3 h-3" /></button>
              </span>
            ))}
            <button onClick={async () => { const label = window.prompt('اسم الملف (مثال: الصور المعدلة، ريلز، ألبوم):'); if (label) { await api(`/api/weddings/${id}/archive-items`, 'POST', { label }).catch(err); load(); } }}
              className="inline-flex items-center gap-1 text-xs border border-dashed border-gray-300 text-gray-500 rounded-full px-2.5 py-1 hover:border-indigo-400 hover:text-indigo-600"><Plus className="w-3 h-3" />ملف آخر</button>
          </div>
          <p className="text-xs text-gray-400 mt-1">تُنشأ تلقائياً من التغطية (خام + مونتاج لكل جزء). عدّلها حسب ما سُلّم فعلاً.</p>
        </div>

        <div className="space-y-3 mb-4">
          {b.archives.length === 0 && <p className="text-sm text-gray-400">لم يُسجَّل مكان الملفات بعد</p>}
          {b.archives.map((a: any) => (
            <div key={a.id} className="bg-gray-50 rounded-lg px-3 py-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ml-1 ${a.copy_type === 'backup' ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-700'}`}>{a.copy_type === 'backup' ? 'احتياطية' : 'أصلية'}</span>
                  <b className="font-mono">{a.code}</b>{a.name ? ` — ${a.name}` : ''}
                  {a.path && <span className="text-xs text-gray-500 font-mono mr-2" dir="ltr">{a.path}</span>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-xs font-bold ${a.verified ? 'text-green-700' : a.items_done ? 'text-amber-600' : 'text-gray-500'}`}>
                    {a.items_done}/{a.items_total} {a.verified ? '✓ مكتمل' : 'ملفات'}
                  </span>
                  <button onClick={async () => { if (window.confirm('حذف هذا السجل؟ (لا يحذف الملفات من الهارد)')) { await api(`/api/wedding-archives/${a.id}`, 'DELETE').catch(err); load(); } }} className="p-1 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
                </div>
              </div>
              <div className="h-1.5 bg-gray-200 rounded-full mt-2 overflow-hidden">
                <div className="wd-chip h-full" style={{ width: `${a.items_total ? (a.items_done / a.items_total) * 100 : 0}%`, ['--chip' as any]: a.verified ? '#22c55e' : '#f59e0b' }} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-2">
                {a.items.map((it: any) => (
                  <label key={it.id} className={`flex items-center gap-2 text-xs rounded-md px-2 py-1.5 cursor-pointer border ${it.checked_at ? 'bg-green-50 border-green-200 text-green-800' : 'bg-white border-gray-200 text-gray-700'}`}>
                    <input type="checkbox" checked={!!it.checked_at} onChange={() => checkFile(a.id, it.id, !it.checked_at)} className="w-4 h-4 accent-green-600" />
                    <span className="flex-1">{it.label}</span>
                    {it.checked_at && <span className="text-[10px] opacity-70">{it.checked_at}</span>}
                  </label>
                ))}
              </div>
              {!a.verified && a.items_total > 0 && (
                <button onClick={() => window.confirm('تأكيد أن كل الملفات وصلت لهذه النسخة؟') && checkFile(a.id, 'all', true)} className="mt-2 text-xs text-indigo-600 hover:underline">تأكيد كل الملفات دفعة واحدة</button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={addArchive} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select className={input} value={arcForm.copy_type} onChange={(e) => setArcForm({ ...arcForm, copy_type: e.target.value })}>
            {Object.entries(COPY_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className={input} required value={arcForm.equipment_id} onChange={(e) => setArcForm({ ...arcForm, equipment_id: e.target.value })}>
            <option value="">على أي هارد / جهاز؟</option>
            {storageDevices.map((e) => <option key={e.id} value={e.id}>{e.code}{e.name ? ` — ${e.name}` : ''}</option>)}
          </select>
          <input dir="ltr" className={input + ' font-mono'} placeholder="المسار (اختياري) مثل Weddings/2026-12" value={arcForm.path} onChange={(e) => setArcForm({ ...arcForm, path: e.target.value })} />
          <button className="flex items-center justify-center gap-1 bg-indigo-600 text-white rounded-lg py-2 text-sm hover:bg-indigo-700"><Plus className="w-4 h-4" />تسجيل المكان</button>
        </form>
        {storageDevices.length === 0 && <p className="text-xs text-gray-400 mt-2">أضف الهاردات والأجهزة أولاً من <Link to="/equipment" className="text-indigo-600 underline">المعدات والتخزين</Link></p>}
        <p className="text-xs text-gray-400 mt-2">يُعتبر العريس محمياً فقط عندما تصل كل ملفاته إلى نسختين على جهازين مختلفين (✓ على كل ملف في النسختين). بعدها فقط يُسمح بتسجيل كرت الميموري كـ"نسخة احتياطية مؤكدة".</p>
      </div>

      {/* Payments */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-bold text-gray-900 flex items-center gap-2"><CreditCard className="w-5 h-5 text-indigo-600" />الدفعات</h2>
          <div className="flex gap-4 text-sm">
            <span>الإجمالي: <b>{money(b.total_price)}</b></span>
            <span className="text-green-700">المدفوع: <b>{money(b.paid)}</b></span>
            <span className={b.remaining > 0 ? 'text-red-600' : 'text-green-700'}>المتبقي: <b>{money(b.remaining)}</b></span>
          </div>
        </div>
        {b.remaining > 0 && <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2 mb-3">لا يمكن تسجيل "تم التسليم" قبل سداد المبلغ كاملاً.</p>}
        <div className="space-y-1 mb-4">
          {b.payments.map((p: any) => (
            <div key={p.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2 text-sm">
              <span>{PAYMENT_KINDS[p.kind]} — <b>{money(p.amount)}</b> <span className="text-gray-500">· {p.date}{p.note ? ` · ${p.note}` : ''}</span></span>
              <button onClick={async () => { if (window.confirm('حذف هذه الدفعة؟')) { await api(`/api/wedding-payments/${p.id}`, 'DELETE').catch(err); load(); } }} className="p-1 text-gray-400 hover:text-red-600"><X className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
        <form onSubmit={addPayment} className="flex flex-wrap gap-2">
          <input type="number" min="1" required placeholder="المبلغ" className={input + ' w-32'} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
          <select className={input} value={payForm.kind} onChange={(e) => setPayForm({ ...payForm, kind: e.target.value })}>
            {Object.entries(PAYMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input type="date" className={input} value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} />
          <input placeholder="ملاحظة" className={input + ' flex-1 min-w-[120px]'} value={payForm.note} onChange={(e) => setPayForm({ ...payForm, note: e.target.value })} />
          <button className="flex items-center gap-1 bg-green-600 text-white rounded-lg px-4 py-2 text-sm hover:bg-green-700"><Plus className="w-4 h-4" />تسجيل دفعة</button>
        </form>
      </div>

      {(b.package_notes || b.notes) && (
        <div className={card + ' text-sm space-y-2'}>
          {b.package_notes && <div><b>الباقة / العرض:</b> {b.package_notes}</div>}
          {b.notes && <div><b>ملاحظات:</b> {b.notes}</div>}
        </div>
      )}
    </div>
  );
}
