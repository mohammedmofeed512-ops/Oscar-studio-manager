import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, MapPin, Clock, StickyNote, Play, PackageCheck, CheckCircle2 } from 'lucide-react';
import { api, fmtDate, CREW_ROLES, WORK_STATUS, SEGMENTS } from '@/lib/weddings';

// "My work": the weddings this person is assigned to, with buttons to report progress
export default function MyWeddingWork({ alwaysShow = false }: { alwaysShow?: boolean }) {
  const me = localStorage.getItem('studio_user_id');
  const [rows, setRows] = useState<any[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [openNote, setOpenNote] = useState<number | null>(null);
  const load = () => { if (me) api(`/api/my/wedding-work/${me}`).then((r: any) => setRows(r)).catch(() => setRows([])); };
  useEffect(load, [me]);

  const setStatus = async (crewId: number, status: string) => {
    setBusy(crewId);
    try { await api(`/api/wedding-crew/${crewId}/work-status`, 'PUT', { status, actor_id: me }); load(); }
    finally { setBusy(null); }
  };

  if (!rows || (!rows.length && !alwaysShow)) return null;
  const actions = [
    { s: 'in_progress', label: 'بدأت العمل', icon: Play },
    { s: 'ready', label: 'جاهز للتسليم', icon: PackageCheck },
    { s: 'delivered', label: 'تم التسليم', icon: CheckCircle2 },
  ];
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
              <div className="flex flex-wrap gap-2 mt-3">
                {actions.map(({ s, label, icon: Icon }) => (
                  <button key={s} disabled={busy === r.crew_id || r.work_status === s} onClick={() => setStatus(r.crew_id, s)}
                    className={`flex items-center gap-1 text-xs rounded-lg px-3 py-1.5 border disabled:opacity-50 ${r.work_status === s ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 text-gray-700'}`}>
                    <Icon className="w-3.5 h-3.5" />{label}
                  </button>
                ))}
                <Link to={`/weddings/bookings/${r.booking_id}`} className="text-xs text-indigo-600 underline self-center mr-auto">تفاصيل الحجز</Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
