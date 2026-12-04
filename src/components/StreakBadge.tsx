import React, { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';

// "حماسة" — consecutive login days of the signed-in person (fetches its own data)
export default function StreakBadge() {
  const [data, setData] = useState<{ streak: number; history: any[] }>({ streak: 0, history: [] });
  useEffect(() => {
    const id = localStorage.getItem('studio_user_id');
    if (!id) return;
    fetch(`/api/login-streak/${id}`).then((r) => r.json()).then((d) => setData({ streak: d.streak || 0, history: d.history || [] })).catch(() => {});
  }, []);
  return <StreakWidget streakCount={data.streak} history={data.history} />;
}

export function StreakWidget({ streakCount, history }: { streakCount: number; history: any[] }) {
  const last7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const hasLogin = history.some((h: any) => h.login_date === dateStr);
    last7Days.push({ date: dateStr, active: hasLogin });
  }

  return (
    <div className="bg-gradient-to-r from-orange-500 to-red-500 px-5 py-3 rounded-xl text-white shadow-md flex items-center gap-4">
      <div className="flex items-center gap-2">
        <Flame className="w-7 h-7 text-yellow-200" />
        <div>
          <p className="text-2xl font-bold leading-none">{streakCount}</p>
          <p className="text-[11px] text-orange-100 mt-0.5">حماسة</p>
        </div>
      </div>
      <div className="border-r border-white/30 h-10 mx-1" />
      <div>
        <p className="text-[10px] text-orange-100 mb-1">أيام متتالية</p>
        <div className="flex gap-1">
          {last7Days.map((day, i) => (
            <div
              key={i}
              className={`w-3 h-3 rounded-full ${day.active ? 'bg-yellow-300' : 'bg-white/20'}`}
              title={day.date}
            />
          ))}
        </div>
      </div>
    </div>
  );
}