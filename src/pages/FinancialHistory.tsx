import React, { useState, useEffect } from 'react';
import { FileText, TrendingUp, TrendingDown, DollarSign, Target, BarChart3 } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner';
import Toast from '../components/Toast';

interface HistoryRecord {
  id: number;
  month: string;
  revenue_target: number;
  target_wedding: number;
  target_content: number;
  target_commercial: number;
  target_charity: number;
  actual_revenue?: number;
  actual_expenses?: number;
  actual_profit?: number;
}

export default function FinancialHistory() {
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/goals-history');
      if (!res.ok) throw new Error('فشل في تحميل البيانات');
      const data = await res.json();
      const sorted = data.sort((a: HistoryRecord, b: HistoryRecord) => b.month.localeCompare(a.month));
      setHistory(sorted);
    } catch (error) {
      setToast({ message: 'فشل في تحميل السجل المالي', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const formatMonth = (month: string) => {
    const [year, m] = month.split('-');
    const monthNames = [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
    ];
    const monthIndex = parseInt(m, 10) - 1;
    return `${monthNames[monthIndex]} ${year}`;
  };

  const getAchievementPercent = (actual: number | undefined, target: number) => {
    if (!target || target === 0) return 0;
    return Math.round(((actual || 0) / target) * 100);
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <div className="flex items-center gap-3">
        <div className="p-2 bg-indigo-100 rounded-lg">
          <BarChart3 className="w-6 h-6 text-indigo-600" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900">سجل النتائج المالية</h2>
      </div>

      {history.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {history.map((record) => {
            const revPercent = getAchievementPercent(record.actual_revenue, record.revenue_target);
            return (
              <div key={record.id} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex justify-between items-center mb-4 pb-4 border-b border-gray-100">
                  <span className="font-bold text-lg text-gray-900">
                    {formatMonth(record.month)}
                  </span>
                  <span className="text-xs bg-gray-100 text-gray-600 px-3 py-1 rounded-full font-mono">
                    {record.month}
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-100">
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-indigo-100 rounded-md text-indigo-600">
                          <DollarSign className="w-4 h-4" />
                        </div>
                        <span className="text-sm text-gray-600">الإيرادات</span>
                      </div>
                      <span className="font-bold text-indigo-700">{(record.actual_revenue || 0).toLocaleString()} ₪</span>
                    </div>
                    <div className="flex justify-between items-center text-xs text-gray-500 mt-2">
                      <div className="flex items-center gap-1">
                        <Target className="w-3 h-3" />
                        <span>الهدف: {(record.revenue_target || 0).toLocaleString()} ₪</span>
                      </div>
                      <span className={`font-semibold ${revPercent >= 100 ? 'text-green-600' : revPercent >= 70 ? 'text-yellow-600' : 'text-red-600'}`}>
                        {revPercent}%
                      </span>
                    </div>
                    {record.revenue_target > 0 && (
                      <div className="w-full bg-indigo-100 rounded-full h-1.5 mt-2">
                        <div
                          className={`h-1.5 rounded-full ${revPercent >= 100 ? 'bg-green-500' : revPercent >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                          style={{ width: `${Math.min(revPercent, 100)}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between items-center p-3 bg-red-50 rounded-lg border border-red-100">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-red-100 rounded-md text-red-600">
                        <TrendingDown className="w-4 h-4" />
                      </div>
                      <span className="text-sm text-gray-600">المصاريف</span>
                    </div>
                    <span className="font-bold text-red-700">{(record.actual_expenses || 0).toLocaleString()} ₪</span>
                  </div>

                  <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg border border-green-100">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-green-100 rounded-md text-green-600">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                      <span className="text-sm text-gray-600">الأرباح</span>
                    </div>
                    <span className={`font-bold ${(record.actual_profit || 0) >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                      {(record.actual_profit || 0).toLocaleString()} ₪
                    </span>
                  </div>

                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <p className="text-xs text-gray-400 mb-2">أهداف حسب النوع</p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="flex justify-between bg-gray-50 rounded p-2">
                        <span className="text-gray-500">أعراس</span>
                        <span className="font-semibold text-gray-700">{(record.target_wedding || 0).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between bg-gray-50 rounded p-2">
                        <span className="text-gray-500">محتوى</span>
                        <span className="font-semibold text-gray-700">{(record.target_content || 0).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between bg-gray-50 rounded p-2">
                        <span className="text-gray-500">تجاري</span>
                        <span className="font-semibold text-gray-700">{(record.target_commercial || 0).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between bg-gray-50 rounded p-2">
                        <span className="text-gray-500">خيري</span>
                        <span className="font-semibold text-gray-700">{(record.target_charity || 0).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
          <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-500">لا توجد سجلات مالية محفوظة حتى الآن</p>
        </div>
      )}
    </div>
  );
}
