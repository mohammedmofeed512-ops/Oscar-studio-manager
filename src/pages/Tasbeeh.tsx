import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Trophy, Award, Star, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';

interface TasbeehRecord {
  id: number;
  user_id: number;
  date: string;
  count: number;
  completed: number;
  points_earned: number;
}

interface LeaderboardEntry {
  user_id: number;
  name: string;
  total_points: number;
  total_completions: number;
}

export default function Tasbeeh() {
  const { userId } = useAuth();
  const [record, setRecord] = useState<TasbeehRecord | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isTapping, setIsTapping] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const fetchData = useCallback(async () => {
    if (!userId) return;
    try {
      const [todayRes, leaderboardRes] = await Promise.all([
        fetch(`/api/tasbeeh/today/${userId}`),
        fetch('/api/tasbeeh/leaderboard'),
      ]);

      if (todayRes.ok) {
        const data = await todayRes.json();
        setRecord(data);
      }

      if (leaderboardRes.ok) {
        const data = await leaderboardRes.json();
        setLeaderboard(data);
      }
    } catch (err) {
      console.error('Error fetching tasbeeh data:', err);
      setToast({ message: 'حدث خطأ في تحميل البيانات', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleTap = async () => {
    if (!userId || isTapping || (record && record.completed === 1)) return;
    setIsTapping(true);

    try {
      const res = await fetch(`/api/tasbeeh/tap/${userId}`, { method: 'POST' });
      if (res.ok) {
        const updated = await res.json();
        setRecord(updated);

        if (updated.completed === 1 && record && record.completed === 0) {
          setShowCelebration(true);
          setToast({ message: '🎉 مبارك! أتممت ١٠٠ تسبيحة وحصلت على ١٠ نقاط', type: 'success' });
          setTimeout(() => setShowCelebration(false), 3000);
          const lbRes = await fetch('/api/tasbeeh/leaderboard');
          if (lbRes.ok) {
            setLeaderboard(await lbRes.json());
          }
        }
      }
    } catch (err) {
      console.error('Error tapping:', err);
      setToast({ message: 'حدث خطأ', type: 'error' });
    } finally {
      setIsTapping(false);
    }
  };

  if (isLoading) return <LoadingSpinner />;

  const count = record?.count || 0;
  const completed = record?.completed === 1;
  const progress = (count / 100) * 100;
  const circumference = 2 * Math.PI * 90;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  const getMedalColor = (rank: number) => {
    if (rank === 1) return 'text-yellow-500';
    if (rank === 2) return 'text-gray-400';
    if (rank === 3) return 'text-amber-600';
    return 'text-gray-300';
  };

  const getMedalBg = (rank: number) => {
    if (rank === 1) return 'bg-yellow-50 border-yellow-200';
    if (rank === 2) return 'bg-gray-50 border-gray-200';
    if (rank === 3) return 'bg-amber-50 border-amber-200';
    return 'bg-white border-gray-100';
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto" dir="rtl">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 p-8 rounded-2xl text-white shadow-xl relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-4 right-4 w-32 h-32 border border-white/30 rounded-full" />
          <div className="absolute bottom-4 left-4 w-24 h-24 border border-white/30 rounded-full" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 border border-white/20 rounded-full" />
        </div>
        <div className="relative text-center">
          <p className="text-2xl md:text-3xl leading-relaxed font-bold" style={{ fontFamily: 'inherit' }}>
            وَقُلْتُ اسْتَغْفِرُوا رَبَّكُمْ إِنَّهُ كَانَ غَفَّارًا يُرْسِلِ السَّمَاءَ عَلَيْكُم مِّدْرَارًا وَيُمْدِدْكُم بِأَمْوَالٍ وَبَنِينَ وَيَجْعَل لَّكُمْ جَنَّاتٍ وَيَجْعَل لَّكُمْ أَنْهَارًا
          </p>
          <p className="mt-4 text-emerald-100 text-sm">سورة نوح - الآيات ١٠-١٢</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8">
        <div className="flex flex-col items-center">
          <div className="relative mb-6">
            <div
              onClick={handleTap}
              className={cn(
                "relative w-52 h-52 rounded-full flex items-center justify-center cursor-pointer select-none transition-all duration-200",
                completed
                  ? "bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-lg shadow-emerald-200"
                  : "bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg shadow-teal-200 hover:scale-105 active:scale-95",
                showCelebration && "animate-bounce"
              )}
            >
              <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 200 200">
                <circle
                  cx="100"
                  cy="100"
                  r="90"
                  fill="none"
                  stroke="rgba(255,255,255,0.2)"
                  strokeWidth="8"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="90"
                  fill="none"
                  stroke="white"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300"
                />
              </svg>

              <div className="text-center z-10">
                <span className="text-5xl font-bold text-white">{count}</span>
                <span className="text-white/70 text-lg block mt-1">/ ١٠٠</span>
              </div>
            </div>

            {showCelebration && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="absolute animate-ping w-52 h-52 rounded-full bg-emerald-400/30" />
                <div className="absolute animate-ping w-64 h-64 rounded-full bg-emerald-400/20 delay-100" />
              </div>
            )}
          </div>

          {completed ? (
            <div className="text-center">
              <div className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 px-6 py-3 rounded-full border border-emerald-200 text-lg font-bold">
                <Star className="w-6 h-6 fill-current" />
                أتممت تسبيحات اليوم! +١٠ نقاط
              </div>
            </div>
          ) : (
            <p className="text-gray-500 text-center">
              اضغط على الدائرة للتسبيح - أكمل ١٠٠ تسبيحة للحصول على ١٠ نقاط
            </p>
          )}

          <div className="flex items-center gap-6 mt-6">
            <div className="text-center bg-teal-50 px-6 py-3 rounded-xl border border-teal-100">
              <p className="text-xs text-teal-600 mb-1">نقاط اليوم</p>
              <p className="text-2xl font-bold text-teal-700">{record?.points_earned || 0}</p>
            </div>
            <div className="text-center bg-purple-50 px-6 py-3 rounded-xl border border-purple-100">
              <p className="text-xs text-purple-600 mb-1">الحالة</p>
              <p className="text-2xl font-bold text-purple-700">{completed ? '✅' : '⏳'}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Trophy className="w-6 h-6 text-yellow-500" />
            لوحة المتصدرين
          </h2>
          <button
            onClick={fetchData}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-600"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-gray-50">
          {leaderboard.length > 0 ? (
            leaderboard.map((entry, index) => {
              const rank = index + 1;
              return (
                <div
                  key={entry.user_id}
                  className={cn(
                    "flex items-center justify-between p-4 transition-colors hover:bg-gray-50",
                    getMedalBg(rank),
                    entry.user_id === Number(userId) && "bg-teal-50/50 border-r-4 border-r-teal-500"
                  )}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
                      {rank <= 3 ? (
                        <Award className={cn("w-6 h-6", getMedalColor(rank))} />
                      ) : (
                        <span className="text-sm font-bold text-gray-400">{rank}</span>
                      )}
                    </div>
                    <div>
                      <p className={cn(
                        "font-bold",
                        rank === 1 ? "text-yellow-700" : "text-gray-900"
                      )}>
                        {entry.name}
                      </p>
                      <p className="text-xs text-gray-400">
                        {entry.total_completions} إتمام
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Star className="w-4 h-4 text-yellow-400 fill-current" />
                    <span className="font-bold text-gray-700">{entry.total_points}</span>
                    <span className="text-xs text-gray-400">نقطة</span>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center text-gray-500">
              لا توجد بيانات بعد - كن أول من يسبّح!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}