import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, Users, Wallet, AlertTriangle, Plus, Receipt } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import CourseForm from '@/components/academy/CourseForm';
import { api, money } from '@/lib/weddings';
import { COURSE_STATUSES } from '@/lib/academy';
import DepartmentFinance from '@/components/DepartmentFinance';
import StreakBadge from '@/components/StreakBadge';
import GoalProgress from '@/components/GoalProgress';

export default function AcademyDashboard() {
  const navigate = useNavigate();
  const [d, setD] = useState<any>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => { api('/api/academy/overview').then(setD).catch(() => setD({ courses: [], totals: {}, debtors: [] })); }, []);
  if (!d) return <LoadingSpinner />;
  const open = d.courses.filter((c: any) => c.status !== 'finished');
  const card = 'bg-white rounded-xl border border-gray-200 shadow-sm p-5';

  return (
    <div className="space-y-5" dir="rtl">
      {adding && <CourseForm onClose={() => setAdding(false)} onSaved={(id) => navigate(`/academy/courses/${id}`)} />}
      <div className="flex justify-end"><StreakBadge /></div>
      <GoalProgress />
      <DepartmentFinance dept="academy" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">أوسكار أكاديمي</h1>
        <button onClick={() => setAdding(true)} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"><Plus className="w-4 h-4" />فتح دورة جديدة</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { icon: BookOpen, label: 'دورات حالية', value: d.totals.open || 0, sub: `${d.totals.running || 0} جارية الآن` },
          { icon: Users, label: 'الطلاب المنتسبون', value: d.totals.students || 0 },
          { icon: Wallet, label: 'المُحصّل', value: money(d.totals.collected) },
          { icon: AlertTriangle, label: 'متبقي على الطلاب', value: money(d.totals.outstanding), danger: (d.totals.outstanding || 0) > 0 },
          { icon: Receipt, label: 'تكاليف الدورات', value: money(d.totals.costs) },
        ].map((s) => (
          <div key={s.label} className={`${card} !p-4`}>
            <div className="flex items-center justify-between"><span className="text-sm text-gray-500">{s.label}</span><s.icon className={`w-5 h-5 ${(s as any).danger ? 'text-red-500' : 'text-indigo-500'}`} /></div>
            <div className={`text-2xl font-bold mt-1 ${(s as any).danger ? 'text-red-600' : 'text-gray-900'}`}>{s.value}</div>
            {(s as any).sub && <div className="text-xs text-gray-400">{(s as any).sub}</div>}
          </div>
        ))}
      </div>

      <Link to="/academy/recorded" className={`${card} !p-4 flex flex-wrap items-center gap-x-6 gap-y-1 hover:shadow-md`}>
        <b className="text-gray-900">الدورات المسجلة</b>
        <span className="text-sm text-gray-600">{d.recorded?.courses || 0} دورة</span>
        <span className="text-sm text-gray-600">{d.recorded?.sales || 0} مبيعة</span>
        <span className="text-sm text-green-700">إيراد {money(d.recorded?.revenue)}</span>
        <span className="text-xs text-indigo-600 mr-auto">التفاصيل والقنوات ←</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className={card + ' lg:col-span-2'}>
          <h2 className="font-bold text-gray-900 mb-4">الدورات الحالية</h2>
          {open.length === 0 && <p className="text-sm text-gray-400">لا توجد دورات حالية</p>}
          <div className="space-y-2">
            {open.map((c: any) => (
              <button key={c.id} onClick={() => navigate(`/academy/courses/${c.id}`)} className="w-full text-right bg-gray-50 rounded-lg p-3 hover:bg-gray-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b>{c.name}</b>
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${COURSE_STATUSES[c.status]?.color}`}>{COURSE_STATUSES[c.status]?.label}</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 mt-1">
                  <span>{c.students_count} طالب{c.capacity_total ? ` من ${c.capacity_total} مقعد` : ''} · {c.sections_count} شعبة</span>
                  {c.sections_below_min > 0 && <span className="text-red-600">{c.sections_below_min} شعبة دون الحد الأدنى</span>}
                  {c.sections_full > 0 && <span className="text-indigo-600">{c.sections_full} ممتلئة</span>}
                  {c.total_hours > 0 && <span>{c.total_hours} ساعة</span>}
                  <span>{c.start_date || 'بدون تاريخ'}</span>
                  <span className="text-green-700">مُحصّل {money(c.collected)}</span>
                  {c.outstanding > 0 && <span className="text-red-600">متبقي {money(c.outstanding)}</span>}
                  <span className={c.marketing_done ? 'text-green-700' : 'text-amber-600'}>{c.marketing_done ? 'تم التسويق' : 'لم يُسوَّق'}{c.marketing_budget ? ` · ${money(c.marketing_spent)}/${money(c.marketing_budget)}` : ''}</span>
                </div>
              </button>
            ))}
          </div>
          <Link to="/academy/courses" className="inline-block mt-3 text-sm text-indigo-600 hover:underline">كل الدورات ←</Link>
        </div>

        <div className={card}>
          <h2 className="font-bold text-gray-900 mb-4">طلاب عليهم مبالغ</h2>
          {d.debtors.length === 0 && <p className="text-sm text-gray-400">لا توجد مبالغ متبقية</p>}
          <div className="space-y-2">
            {d.debtors.map((x: any) => (
              <button key={x.id} onClick={() => navigate(`/academy/courses/${x.course_id}`)} className="w-full flex justify-between text-sm bg-gray-50 rounded-lg px-3 py-2 hover:bg-gray-100">
                <span>{x.name} <span className="text-xs text-gray-500">· {x.course_name}</span></span>
                <span className="text-red-600">{money(x.remaining)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
