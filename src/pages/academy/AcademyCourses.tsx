import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Users, Clock, Layers } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import CourseForm from '@/components/academy/CourseForm';
import { api, money } from '@/lib/weddings';
import { COURSE_STATUSES } from '@/lib/academy';

export default function AcademyCourses() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('open');
  useEffect(() => { api('/api/academy/courses').then(setRows).catch(() => setRows([])); }, []);
  if (!rows) return <LoadingSpinner />;

  const list = rows.filter((c) => filter === 'all' ? true : filter === 'open' ? !['finished', 'cancelled'].includes(c.status) : c.status === filter);

  return (
    <div className="space-y-5" dir="rtl">
      {adding && <CourseForm onClose={() => setAdding(false)} onSaved={(id) => navigate(`/academy/courses/${id}`)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">الدورات</h1>
        <button onClick={() => setAdding(true)} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"><Plus className="w-4 h-4" />فتح دورة جديدة</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {[['open', 'الحالية'], ['all', 'الكل'], ...Object.entries(COURSE_STATUSES).map(([k, v]) => [k, v.label])].map(([k, v]) => (
          <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-full text-xs border ${filter === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-300'}`}>{v}</button>
        ))}
      </div>
      {list.length === 0 && <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-400">لا توجد دورات. اضغط "فتح دورة جديدة" للبدء.</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((c) => {
          const pct = c.expected ? Math.round((c.collected / c.expected) * 100) : 0;
          return (
            <button key={c.id} onClick={() => navigate(`/academy/courses/${c.id}`)} className="text-right bg-white rounded-xl border border-gray-200 shadow-sm p-5 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between gap-2 mb-2">
                <h3 className="font-bold text-lg text-gray-900">{c.name}</h3>
                <span className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${COURSE_STATUSES[c.status]?.color}`}>{COURSE_STATUSES[c.status]?.label}</span>
              </div>
              <div className="text-xs text-gray-500 mb-3">{c.trainer ? `المدرب: ${c.trainer} · ` : ''}{c.start_date || 'بدون تاريخ'}{c.end_date ? ` ← ${c.end_date}` : ''}</div>
              <div className="flex flex-wrap gap-3 text-sm text-gray-700 mb-3">
                <span className="flex items-center gap-1"><Users className="w-4 h-4 text-gray-400" />{c.students_count} طالب</span>
                <span className="flex items-center gap-1"><Layers className="w-4 h-4 text-gray-400" />{c.sections_count} شعبة</span>
                {c.sections_below_min > 0 && <span className="text-red-600 text-xs">{c.sections_below_min} دون الحد الأدنى</span>}
                {c.sections_full > 0 && <span className="text-indigo-600 text-xs">{c.sections_full} ممتلئة</span>}
                {c.total_hours > 0 && <span className="flex items-center gap-1"><Clock className="w-4 h-4 text-gray-400" />{c.total_hours} ساعة</span>}
              </div>
              <div className="flex justify-between text-xs text-gray-500 mb-1"><span>المُحصّل {money(c.collected)} من {money(c.expected)}</span><span>{pct}%</span></div>
              <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden"><div className="wd-chip h-full" style={{ width: `${Math.min(100, pct)}%`, ['--chip' as any]: '#22c55e' }} /></div>
              <div className="flex justify-between text-xs mt-2">
                <span className="text-red-600">متبقي على الطلاب {money(c.outstanding)}</span>
                <span className={c.profit >= 0 ? 'text-green-700' : 'text-red-600'}>الصافي {money(c.profit)}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
