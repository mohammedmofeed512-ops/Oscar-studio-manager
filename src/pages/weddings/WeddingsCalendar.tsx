import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ChevronLeft, Plus } from 'lucide-react';
import BookingForm from '@/components/weddings/BookingForm';
import { STATUSES, api, todayStr } from '@/lib/weddings';

const WEEKDAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const pad = (n: number) => String(n).padStart(2, '0');

export default function WeddingsCalendar() {
  const navigate = useNavigate();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [rows, setRows] = useState<any[]>([]);
  const [newDate, setNewDate] = useState<string | null>(null);

  const first = new Date(ym.y, ym.m, 1);
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate();
  const lead = (first.getDay() + 1) % 7; // week starts Saturday
  const from = `${ym.y}-${pad(ym.m + 1)}-01`;
  const to = `${ym.y}-${pad(ym.m + 1)}-${pad(daysInMonth)}`;

  useEffect(() => { api(`/api/weddings?from=${from}&to=${to}`).then(setRows).catch(() => setRows([])); }, [from, to]);

  const shift = (d: number) => setYm(({ y, m }) => { const t = new Date(y, m + d, 1); return { y: t.getFullYear(), m: t.getMonth() }; });
  const t = todayStr();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const active = rows.filter((r) => r.status !== 'cancelled');

  return (
    <div className="space-y-4" dir="rtl">
      {newDate && <BookingForm defaultDate={newDate} onClose={() => setNewDate(null)} onSaved={(id) => navigate(`/weddings/bookings/${id}`)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">تقويم الأفراح</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => shift(-1)} className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50"><ChevronRight className="w-4 h-4" /></button>
          <div className="font-bold w-40 text-center">{first.toLocaleDateString('ar', { month: 'long', year: 'numeric' })}</div>
          <button onClick={() => shift(1)} className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50"><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() })} className="px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">اليوم</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs">
        {Object.entries(STATUSES).filter(([k]) => k !== 'cancelled').map(([k, v]) => (
          <span key={k} className="flex items-center gap-1"><span className="w-3 h-3 rounded-full" style={{ background: v.dot }} />{v.label}</span>
        ))}
        <span className="text-gray-500">· مجموع الشهر: <b>{active.length}</b> فرح</span>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="grid grid-cols-7 bg-gray-50 text-xs font-bold text-gray-600">
          {WEEKDAYS.map((d) => <div key={d} className="p-2 text-center">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => {
            if (!day) return <div key={i} className="min-h-[110px] border-t border-l border-gray-100 bg-gray-50/50" />;
            const date = `${ym.y}-${pad(ym.m + 1)}-${pad(day)}`;
            const items = active.filter((r) => r.event_date === date);
            return (
              <div key={i} className={`group min-h-[110px] border-t border-l border-gray-100 p-1.5 ${date === t ? 'bg-indigo-50/60' : ''}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs ${date === t ? 'bg-indigo-600 text-white rounded-full w-6 h-6 flex items-center justify-center font-bold' : 'text-gray-500'}`}>{day}</span>
                  <button onClick={() => setNewDate(date)} title="حجز في هذا اليوم" className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-400 hover:text-indigo-600"><Plus className="w-3.5 h-3.5" /></button>
                </div>
                <div className="space-y-1">
                  {items.map((b) => (
                    <div role="button" key={b.id} onClick={() => navigate(`/weddings/bookings/${b.id}`)}
                      className="wd-chip cursor-pointer w-full text-right text-[11px] leading-tight rounded px-1.5 py-1 text-white truncate hover:opacity-90"
                      style={{ ['--chip' as any]: STATUSES[b.status]?.dot }}>
                      {b.start_time ? `${b.start_time} ` : ''}{b.groom_name}
                      {Number(b.crew_count) === 0 && ' ⚠'}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-gray-400">⚠ = لم يُحدد فريق التغطية بعد. اضغط + داخل أي يوم لإضافة حجز في ذلك التاريخ.</p>
    </div>
  );
}
