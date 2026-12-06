import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock, MapPin, Users, StickyNote, Truck } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import { WorkActions } from '@/components/weddings/MyWeddingWork';
import { api, fmtDate, CREW_ROLES, SEGMENTS, WORK_STATUS } from '@/lib/weddings';

// A crew member's view of a booking: the brief the management wrote, read-only.
// The only thing they can change is the state of their own work.
export default function MyBooking() {
  const { crewId } = useParams();
  const me = localStorage.getItem('studio_user_id');
  const [b, setB] = useState<any>(null);
  const load = () => api(`/api/my/booking/${crewId}?member=${me || ''}`).then(setB).catch(() => setB(false));
  useEffect(() => { load(); }, [crewId]);

  if (b === null) return <LoadingSpinner />;
  if (b === false) return <div className="p-8 text-center text-gray-500">هذا الحجز غير متاح لك</div>;
  let segs: string[] = []; try { segs = JSON.parse(b.segments || '[]'); } catch { /* ignore */ }
  const st = WORK_STATUS[b.work_status] || WORK_STATUS.pending;
  const box = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';
  const row = (Icon: any, label: string, value: React.ReactNode) => value ? (
    <div className="flex items-start gap-3 py-2 border-b border-gray-100 last:border-0">
      <Icon className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
      <div className="text-sm"><div className="text-xs text-gray-500">{label}</div><div className="font-medium text-gray-900">{value}</div></div>
    </div>
  ) : null;

  return (
    <div className="space-y-5 max-w-3xl" dir="rtl">
      <Link to="/team-dashboard" className="flex items-center gap-1 text-sm text-gray-500"><ArrowRight className="w-4 h-4" />لوحتي</Link>
      <div className={box}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">فرح {b.groom_name}</h1>
            <p className="text-sm text-gray-500 mt-1">دورك: <b>{CREW_ROLES[b.my_role] || b.my_role}</b></p>
          </div>
          <span className={`text-xs px-2 py-1 rounded-full border ${st.color}`}>{st.label}</span>
        </div>
        <div className="mt-4">
          {row(CalendarDays, 'التاريخ', fmtDate(b.event_date))}
          {row(Clock, 'الوقت', b.start_time ? `${b.start_time}${b.end_time ? ` – ${b.end_time}` : ''}` : '')}
          {row(MapPin, 'الصالة', b.venue)}
          {row(MapPin, 'زاوية التصوير', b.shoot_spot ? `${b.shoot_spot}${b.shoot_time ? ` (${b.shoot_time})` : ''}` : '')}
          {row(Users, 'التغطية', segs.map((s) => SEGMENTS[s]).join('، '))}
          {row(Truck, 'موعد التسليم', b.delivery_due ? fmtDate(b.delivery_due) : '')}
        </div>
      </div>

      {b.notes && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-center gap-2 font-bold text-amber-800 mb-1"><StickyNote className="w-4 h-4" />ملاحظات وتوصيات الإدارة</div>
          <p className="text-sm whitespace-pre-wrap text-gray-800">{b.notes}</p>
        </div>
      )}

      <div className={box}>
        <h2 className="font-bold text-gray-900 mb-3">فريق التغطية</h2>
        <div className="flex flex-wrap gap-2">
          {b.crew.map((c: any, i: number) => <span key={i} className="text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-1">{c.name} — {CREW_ROLES[c.role] || c.role}</span>)}
        </div>
      </div>

      <div className={box}>
        <h2 className="font-bold text-gray-900 mb-3">حالة شغلي</h2>
        {b.work_status === 'issue' && b.work_note && <p className="text-sm text-red-700 mb-2">📝 {b.work_note}</p>}
        <WorkActions crewId={b.crew_id} status={b.work_status} onDone={load} />
        <p className="text-xs text-gray-400 mt-2">أي تحديث بيوصل إشعار للإدارة مباشرة.</p>
      </div>
    </div>
  );
}
