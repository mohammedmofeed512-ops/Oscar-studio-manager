import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, AlertTriangle, Truck, MemoryStick, Wallet, Plus, Users, Camera, HardDrive } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import BookingForm from '@/components/weddings/BookingForm';
import { STATUSES, SEGMENTS, CREW_ROLES, CARD_STATES, DELIVERY_FLAGS, api, fmtDate, money, daysBetween, gb, estRange } from '@/lib/weddings';
import DepartmentFinance from '@/components/DepartmentFinance';
import StreakBadge from '@/components/StreakBadge';
import GoalProgress from '@/components/GoalProgress';
import MyWeddingWork from '@/components/weddings/MyWeddingWork';

export default function WeddingsDashboard() {
  const navigate = useNavigate();
  const [d, setD] = useState<any>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => { api('/api/weddings-overview').then(setD).catch(() => setD({ week: [], deliveries: [], cards: [], unpaid: [] })); }, []);
  if (!d) return <LoadingSpinner />;

  const late = d.deliveries.filter((b: any) => b.delivery_flag === 'late' || b.delivery_flag === 'overdue');
  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';

  return (
    <div className="space-y-5" dir="rtl">
      {adding && <BookingForm onClose={() => setAdding(false)} onSaved={(id) => navigate(`/weddings/bookings/${id}`)} />}
      <div className="flex justify-end"><StreakBadge /></div>
      <GoalProgress />
      <MyWeddingWork />
      <DepartmentFinance dept="weddings" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">أوسكار الأفراح</h1>
          <p className="text-sm text-gray-500">{fmtDate(d.today)}</p>
        </div>
        <button onClick={() => setAdding(true)} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"><Plus className="w-4 h-4" />حجز جديد</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { icon: CalendarDays, label: 'أفراح هذا الأسبوع', value: d.week.length, to: '/weddings/calendar' },
          { icon: Truck, label: 'بانتظار التسليم', value: d.deliveries.length, to: '/weddings/deliveries' },
          { icon: AlertTriangle, label: 'تسليم متأخر', value: late.length, to: '/weddings/deliveries', danger: late.length > 0 },
          { icon: MemoryStick, label: 'كروت عليها مادة', value: d.cards.length, to: '/equipment', danger: d.cards.some((c: any) => c.card_state === 'used') },
          { icon: HardDrive, label: 'بدون نسخة احتياطية', value: d.no_backup || 0, to: '/weddings/archive', danger: (d.no_backup || 0) > 0 },
        ].map((s) => (
          <Link key={s.label} to={s.to} className={`${card} !p-4 hover:shadow-md transition-shadow`}>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">{s.label}</span>
              <s.icon className={`w-5 h-5 ${s.danger ? 'text-red-500' : 'text-indigo-500'}`} />
            </div>
            <div className={`text-3xl font-bold mt-1 ${s.danger ? 'text-red-600' : 'text-gray-900'}`}>{s.value}</div>
          </Link>
        ))}
      </div>

      {/* This week */}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-bold text-gray-900 flex items-center gap-2"><CalendarDays className="w-5 h-5 text-indigo-600" />هذا الأسبوع: من يغطي وبأي معدات</h2>
          {d.week_est_max_gb > 0 && <span className="text-sm text-gray-600">💾 خام متوقع هذا الأسبوع حتى <b>{gb(d.week_est_max_gb)}</b></span>}
        </div>
        {(d.storage || []).filter((x: any) => x.pct >= 85).length > 0 && (
          <div className="wd-alert rounded-lg px-3 py-2 text-xs mb-3">هاردات قاربت على الامتلاء: {(d.storage || []).filter((x: any) => x.pct >= 85).map((x: any) => `${x.code} (فارغ ${gb(x.free_gb)})`).join('، ')}</div>
        )}
        {d.week.length === 0 && <p className="text-sm text-gray-400">لا توجد أفراح خلال الأيام السبعة القادمة</p>}
        <div className="space-y-3">
          {d.week.map((b: any) => (
            <div key={b.id} className="border border-gray-200 rounded-lg p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button onClick={() => navigate(`/weddings/bookings/${b.id}`)} className="font-bold hover:text-indigo-600">
                  فرح {b.groom_name} <span className="font-normal text-sm text-gray-500">— {fmtDate(b.event_date)}{b.start_time ? ` · ${b.start_time}` : ''}{b.venue ? ` · ${b.venue}` : ''}</span>
                </button>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${STATUSES[b.status]?.color}`}>{STATUSES[b.status]?.label}</span>
              </div>
              <div className="text-xs text-gray-500 mt-1">{b.segments.map((s: string) => SEGMENTS[s]).join('، ')}{b.est_max_gb > 0 && ` · 💾 ${estRange(b.est_min_gb, b.est_max_gb)}`}</div>
              {b.est_max_gb > 0 && b.equipment.some((e: any) => e.kind === 'memory') && b.cards_capacity_gb < b.est_max_gb && (
                <div className="text-xs text-red-600 mt-1">⚠ سعة الكروت {gb(b.cards_capacity_gb)} أقل من المتوقع {gb(b.est_max_gb)}</div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2 text-sm">
                <div className="flex items-start gap-2"><Users className="w-4 h-4 mt-0.5 text-gray-400" />
                  {b.crew.length ? b.crew.map((c: any) => `${c.name} (${CREW_ROLES[c.role]})`).join('، ') : <span className="text-red-500">لم يُحدد الطاقم!</span>}
                </div>
                <div className="flex items-start gap-2"><Camera className="w-4 h-4 mt-0.5 text-gray-400" />
                  {b.equipment.length ? b.equipment.map((e: any) => e.code + (e.capacity_gb ? ` (${e.capacity_gb}GB)` : '')).join('، ') : <span className="text-red-500">لم تُحجز معدات!</span>}
                </div>
              </div>
              {b.conflicts.map((c: any, i: number) => <div key={i} className="text-xs text-red-600 mt-1 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{c.message}</div>)}
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={card}>
          <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><Truck className="w-5 h-5 text-indigo-600" />التسليمات القادمة</h2>
          {d.deliveries.length === 0 && <p className="text-sm text-gray-400">لا شيء بانتظار التسليم</p>}
          <div className="space-y-2">
            {d.deliveries.slice(0, 8).map((b: any) => {
              const left = daysBetween(d.today, b.delivery_due);
              return (
                <button key={b.id} onClick={() => navigate(`/weddings/bookings/${b.id}`)} className="w-full flex justify-between text-sm bg-gray-50 rounded-lg px-3 py-2 hover:bg-gray-100">
                  <span>{b.groom_name} <span className="text-xs text-gray-500">· {STATUSES[b.status]?.label}</span></span>
                  <span className={DELIVERY_FLAGS[b.delivery_flag]?.color || 'text-gray-600'}>{left >= 0 ? `${left} يوم` : `متأخر ${-left}`}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={card}>
          <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><MemoryStick className="w-5 h-5 text-indigo-600" />كروت لم تُفرمت بعد</h2>
          {d.cards.length === 0 && <p className="text-sm text-gray-400">كل الكروت فارغة وجاهزة</p>}
          <div className="space-y-2">
            {d.cards.map((c: any) => (
              <button key={c.id} onClick={() => navigate(`/weddings/bookings/${c.booking_id}`)} className="w-full flex justify-between items-center text-sm bg-gray-50 rounded-lg px-3 py-2 hover:bg-gray-100">
                <span><b className="font-mono">{c.code}</b> · {c.groom_name}</span>
                <span className={`text-[11px] px-2 py-0.5 rounded-full ${CARD_STATES[c.card_state]?.color}`}>{CARD_STATES[c.card_state]?.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={card}>
          <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><Wallet className="w-5 h-5 text-indigo-600" />مبالغ متبقية</h2>
          {d.unpaid.length === 0 && <p className="text-sm text-gray-400">لا توجد مبالغ متبقية</p>}
          <div className="space-y-2">
            {d.unpaid.slice(0, 8).map((u: any) => (
              <button key={u.id} onClick={() => navigate(`/weddings/bookings/${u.id}`)} className="w-full flex justify-between text-sm bg-gray-50 rounded-lg px-3 py-2 hover:bg-gray-100">
                <span>{u.groom_name} <span className="text-xs text-gray-500">· {u.event_date}</span></span>
                <span className="text-red-600">{money(u.remaining)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
