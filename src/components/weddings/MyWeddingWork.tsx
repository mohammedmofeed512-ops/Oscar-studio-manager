import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, MapPin, Clock, StickyNote, Play, PackageCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api, fmtDate, CREW_ROLES, WORK_STATUS, SEGMENTS } from '@/lib/weddings';

// The buttons a crew member uses to report progress, plus "there is a problem" with a note
export function WorkActions({ crewId, status, onDone }: { crewId: number; status: string; onDone: () => void }) {
  const me = localStorage.getItem('studio_user_id');
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  const [error, setError] = useState('');
  const send = async (s: string, note?: string) => {
    setBusy(true); setError('');
    try { await api(`/api/wedding-crew/${crewId}/work-status`, 'PUT', { status: s, actor_id: me, note }); setIssue(null); onDone(); }
    catch (e: any) { setError(e.message || 'حدث خطأ'); }
    finally { setBusy(false); }
  };
  const actions = [
    { s: 'in_progress', label: 'بدأت العمل', icon: Play },
    { s: 'ready', label: 'جاهز للتسليم', icon: PackageCheck },
    { s: 'delivered', label: 'تم التسليم', icon: CheckCircle2 },
  ];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {actions.map(({ s, label, icon: Icon }) => (
          <button key={s} disabled={busy || status === s} onClick={() => send(s)}
            className={`flex items-center gap-1 text-xs rounded-lg px-3 py-1.5 border disabled:opacity-60 ${status === s ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 text-gray-700'}`}>
            <Icon className="w-3.5 h-3.5" />{label}
          </button>
        ))}
        <button disabled={busy} onClick={() => setIssue(issue === null ? '' : null)}
          className={`flex items-center gap-1 text-xs rounded-lg px-3 py-1.5 border ${status === 'issue' ? 'bg-red-600 text-white border-red-600' : 'border-red-300 text-red-600'}`}>
          <AlertTriangle className="w-3.5 h-3.5" />يوجد خلل
        </button>
      </div>
      {issue !== null && (
        <div className="flex flex-wrap gap-2">
          <input autoFocus className="flex-1 min-w-[180px] border border-red-200 rounded-lg px-3 py-1.5 text-sm bg-white" placeholder="اكتب الخلل باختصار (مثلاً: كرت الميموري تالف، ناقص ملفات الفيديو…)"
            value={issue} onChange={(e) => setIssue(e.target.value)} />
          <button disabled={busy || !issue.trim()} onClick={() => send('issue', issue)} className="text-xs bg-red-600 text-white rounded-lg px-3 py-1.5 disabled:opacity-50">إرسال للإدارة</button>
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

// "My work": the weddings this person is assigned to, with buttons to report progress
export default function MyWeddingWork({ alwaysShow = false }: { alwaysShow?: boolean }) {
  const me = localStorage.getItem('studio_user_id');
  const [rows, setRows] = useState<any[] | null>(null);
  const isAdmin = localStorage.getItem('studio_role') === 'admin';
  const [openNote, setOpenNote] = useState<number | null>(null);
  const load = () => { if (me) api(`/api/my/wedding-work/${me}`).then((r: any) => setRows(r)).catch(() => setRows([])); };
  useEffect(load, [me]);


  if (!rows || (!rows.length && !alwaysShow)) return null;
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <h2 className="font-bold text-gray-900 flex items-center gap-2 mb-4"><Briefcase className="w-5 h-5 text-indigo-600" />أعمالي في الأفراح</h2>
      {rows.length === 0 && <p className="text-sm text-gray-400">لا يوجد أفراح مكلّف بها حالياً</p>}
      <div className="space-y-3">
        {rows.map((r) => {
          const st = WORK_STATUS[r.work_status || 'pending'];
          let segs: string[] = []; try { segs = JSON.parse(r.segments || '[]'); } catch { /* ignore */ }
          return (
            <div key={r.crew_id} className="border border-gray-200 rounded-lg p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-gray-900">فرح {r.groom_name} <span className="text-sm font-normal text-gray-500">— {CREW_ROLES[r.role] || r.role}</span></div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 mt-1">
                    <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{fmtDate(r.event_date)}{r.start_time ? ` · ${r.start_time}${r.end_time ? `–${r.end_time}` : ''}` : ''}</span>
                    {r.venue && <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />الصالة: {r.venue}</span>}
                    {r.shoot_spot && <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-amber-500" />زاوية التصوير: {r.shoot_spot}{r.shoot_time ? ` (${r.shoot_time})` : ''}</span>}
                    {r.delivery_due && <span>التسليم: {fmtDate(r.delivery_due)}</span>}
                  </div>
                  {segs.length > 0 && <div className="text-xs text-gray-500 mt-1">التغطية: {segs.map((s) => SEGMENTS[s]).join('، ')}</div>}
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${st.color}`}>{st.label}</span>
              </div>
              {r.notes && (
                <button onClick={() => setOpenNote(openNote === r.crew_id ? null : r.crew_id)} className="mt-2 flex items-center gap-1 text-xs text-amber-700">
                  <StickyNote className="w-3.5 h-3.5" />{openNote === r.crew_id ? 'إخفاء الملاحظات' : 'ملاحظات وتوصيات'}
                </button>
              )}
              {openNote === r.crew_id && <p className="mt-1 text-sm bg-amber-50 border border-amber-200 rounded-lg p-2 whitespace-pre-wrap">{r.notes}</p>}
              {r.work_status === 'issue' && r.work_note && <p className="mt-2 text-xs text-red-700">📝 {r.work_note}</p>}
              <div className="mt-3"><WorkActions crewId={r.crew_id} status={r.work_status || 'pending'} onDone={load} /></div>
              <Link to={isAdmin ? `/weddings/bookings/${r.booking_id}` : `/my/booking/${r.crew_id}`} className="inline-block mt-2 text-xs text-indigo-600 underline">تفاصيل الحجز</Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
