import React, { useState, useEffect } from 'react';
import { DollarSign, TrendingDown, TrendingUp, Wallet, RefreshCw, Download } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import BalancesPanel from '@/components/finance/BalancesPanel';
import ReimbursementsPanel from '@/components/finance/ReimbursementsPanel';

const CATEGORY_LABELS: Record<string, string> = {
  general: 'نثريات عامة',
  equipment: 'معدات',
  rent: 'إيجار',
  salaries: 'رواتب',
  marketing: 'تسويق',
  maintenance: 'صيانة',
  hospitality: 'ضيافة',
  'مكافآت': 'مكافآت',
  'تكلفة_مهمة': 'تكلفة تنفيذ مهمة',
  'إيرادات_مشروع': 'ميزانية مشروع',
  'إيرادات_مهمة': 'إيرادات قطعة / مهمة',
};

export default function Finance() {
  const { user } = useAuth();
  const [currentMonth, setCurrentMonth] = useState(new Date().toISOString().slice(0, 7));
  const [stats, setStats] = useState<{ revenue: number; expenses: number; profit: number } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSalariesModalOpen, setIsSalariesModalOpen] = useState(false);
  const [salaryMonth, setSalaryMonth] = useState(new Date().toISOString().slice(0, 7));
  const [isRecordingSalaries, setIsRecordingSalaries] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [incomeRecords, setIncomeRecords] = useState<any[]>([]);
  const [expenseRecords, setExpenseRecords] = useState<any[]>([]);

  const fetchStats = async (month: string) => {
    setIsLoading(true);
    try {
      const [statsRes, expensesRes] = await Promise.all([
        fetch(`/api/stats/${month}`),
        fetch('/api/expenses'),
      ]);
      if (!statsRes.ok) throw new Error('Failed to fetch stats');
      const data = await statsRes.json();
      setStats(data);

      const allExpenses = await expensesRes.json();
      const monthExpenses = allExpenses.filter((e: any) => e.date && e.date.startsWith(month));
      setIncomeRecords(monthExpenses.filter((e: any) => e.category === 'إيرادات_مشروع' || e.category === 'إيرادات_مهمة'));
      setExpenseRecords(monthExpenses.filter((e: any) => e.category !== 'إيرادات_مشروع' && e.category !== 'إيرادات_مهمة' && e.category !== 'مكافآت_مصروفة'));
    } catch (error) {
      console.error('Error fetching stats:', error);
      setToast({ message: 'حدث خطأ في تحميل البيانات المالية', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStats(currentMonth);
  }, [currentMonth]);

  const handleRecordSalaries = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsRecordingSalaries(true);
    try {
      const res = await fetch('/api/expenses/record-salaries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: salaryMonth, created_by: user })
      });
      if (!res.ok) throw new Error('Failed to record salaries');
      const data = await res.json();
      setToast({ message: `تم صرف الرواتب بنجاح. إجمالي: ${data.totalSalaries?.toLocaleString() || 0} ₪ لـ ${data.recordedCount || 0} موظف`, type: 'success' });
      setIsSalariesModalOpen(false);
      fetchStats(currentMonth);
    } catch (error) {
      console.error('Error recording salaries:', error);
      setToast({ message: 'حدث خطأ أثناء صرف الرواتب', type: 'error' });
    } finally {
      setIsRecordingSalaries(false);
    }
  };

  const getMonthName = (month: string) => {
    const date = new Date(month + '-01');
    return date.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  };

  if (isLoading && !stats) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <BalancesPanel />
      <ReimbursementsPanel />

      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900">المالية</h2>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={currentMonth}
            onChange={e => setCurrentMonth(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            onClick={() => fetchStats(currentMonth)}
            className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
          <button
            onClick={() => {
              const link = document.createElement('a');
              link.href = `/api/finance/export/${currentMonth}`;
              link.download = `finance_report_${currentMonth}.csv`;
              link.click();
            }}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Download className="w-4 h-4" />
            تصدير تقرير
          </button>
          <button
            onClick={() => setIsSalariesModalOpen(true)}
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 transition-colors"
          >
            <Wallet className="w-4 h-4" />
            صرف الرواتب
          </button>
        </div>
      </div>

      <div className="text-center text-lg font-medium text-gray-600">
        {getMonthName(currentMonth)}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-green-100 text-green-600 rounded-lg">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">الإيرادات</p>
              <p className="text-2xl font-bold text-gray-900">{(stats?.revenue || 0).toLocaleString()} ₪</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-red-100 text-red-600 rounded-lg">
              <TrendingDown className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">المصروفات</p>
              <p className="text-2xl font-bold text-gray-900">{(stats?.expenses || 0).toLocaleString()} ₪</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-lg ${(stats?.profit || 0) >= 0 ? 'bg-blue-100 text-blue-600' : 'bg-orange-100 text-orange-600'}`}>
              <DollarSign className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-500">صافي الربح</p>
              <p className={`text-2xl font-bold ${(stats?.profit || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {(stats?.profit || 0).toLocaleString()} ₪
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h3 className="text-lg font-bold text-gray-900 mb-4">ملخص الشهر</h3>
        <div className="space-y-4">
          <div className="flex justify-between items-center py-3 border-b border-gray-100">
            <span className="text-gray-600">الإيرادات</span>
            <span className="font-bold text-green-600">+{(stats?.revenue || 0).toLocaleString()} ₪</span>
          </div>
          <div className="flex justify-between items-center py-3 border-b border-gray-100">
            <span className="text-gray-600">المصروفات</span>
            <span className="font-bold text-red-600">-{(stats?.expenses || 0).toLocaleString()} ₪</span>
          </div>
          <div className="flex justify-between items-center py-3">
            <span className="text-gray-900 font-bold">صافي الربح</span>
            <span className={`text-xl font-bold ${(stats?.profit || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {(stats?.profit || 0).toLocaleString()} ₪
            </span>
          </div>
        </div>

        {stats && stats.revenue > 0 && (
          <div className="mt-6">
            <div className="flex justify-between text-sm text-gray-500 mb-2">
              <span>نسبة المصروفات من الإيرادات</span>
              <span>{Math.round((stats.expenses / stats.revenue) * 100)}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className={`h-3 rounded-full transition-all ${
                  (stats.expenses / stats.revenue) > 0.8 ? 'bg-red-500' :
                  (stats.expenses / stats.revenue) > 0.5 ? 'bg-yellow-500' : 'bg-green-500'
                }`}
                style={{ width: `${Math.min(100, Math.round((stats.expenses / stats.revenue) * 100))}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {incomeRecords.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-green-600" />
            سجل الإيرادات ({incomeRecords.length})
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {incomeRecords.map((r: any) => (
              <div key={r.id} className="flex justify-between items-center py-2.5 px-3 bg-green-50 rounded-lg border border-green-100">
                <div>
                  <p className="text-sm font-medium text-gray-800">{r.title?.replace(/\s*\[.*?\]\s*$/, '')}</p>
                  <p className="text-[11px] text-gray-500">{r.date} • {CATEGORY_LABELS[r.category] || r.category || 'عام'} • {r.created_by}</p>
                </div>
                <span className="text-sm font-bold text-green-600">+{Number(r.amount).toLocaleString()} ₪</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {expenseRecords.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <TrendingDown className="w-5 h-5 text-red-600" />
            سجل المصروفات ({expenseRecords.length})
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {expenseRecords.map((r: any) => (
              <div key={r.id} className="flex justify-between items-center py-2.5 px-3 bg-red-50 rounded-lg border border-red-100">
                <div>
                  <p className="text-sm font-medium text-gray-800">{r.title?.replace(/\s*\[.*?\]\s*$/, '')}</p>
                  <p className="text-[11px] text-gray-500">{r.date} • {CATEGORY_LABELS[r.category] || r.category || 'عام'} • {r.created_by}</p>
                </div>
                <span className="text-sm font-bold text-red-600">-{Number(r.amount).toLocaleString()} ₪</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {isSalariesModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold mb-4">صرف الرواتب</h3>
            <form onSubmit={handleRecordSalaries} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الشهر</label>
                <input
                  type="month"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-emerald-500"
                  value={salaryMonth}
                  onChange={e => setSalaryMonth(e.target.value)}
                />
                <p className="text-xs text-gray-500 mt-2">
                  سيتم احتساب رواتب العقود الثابتة، ورواتب القطعة بناءً على المهام المنجزة في هذا الشهر.
                </p>
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setIsSalariesModalOpen(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                  disabled={isRecordingSalaries}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isRecordingSalaries}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-2"
                >
                  {isRecordingSalaries ? 'جاري الصرف...' : 'صرف الرواتب'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}