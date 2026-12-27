import React, { useState, useEffect } from 'react';
import { Plus, Search, Filter, Trash2, Edit2, FileText, Calendar, ArrowDownRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/LoadingSpinner';
import { useAuth } from '@/context/AuthContext';
import { isOwner } from '@/components/finance/BalancesPanel';

const INCOME_CATEGORIES = ['إيرادات_مشروع', 'إيرادات_مهمة'];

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
};

const initialForm = {
  title: '',
  amount: '',
  category: 'general',
  date: new Date().toISOString().split('T')[0],
  project_id: '',
  department: 'general',
  paid_by: '',
  from_account: '',
};

const DEPARTMENT_LABELS: Record<string, string> = { general: 'عام / مشترك', weddings: 'الأفراح', academy: 'الأكاديمي', production: 'الإنتاج' };

export default function Expenses() {
  const { user } = useAuth();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [formData, setFormData] = useState(initialForm);
  // who paid (team member out of pocket) and from which money account (accounts are visible to owners only)
  const [people, setPeople] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  useEffect(() => {
    fetch('/api/team').then((r) => r.json()).then((t) => setPeople((t || []).filter((m: any) => m.type !== 'partner' && (m.engagement || 'staff') === 'staff'))).catch(() => {});
    if (isOwner()) fetch('/api/balances').then((r) => r.json()).then((d) => setAccounts(d.accounts || [])).catch(() => {});
  }, []);

  const fetchExpenses = async () => {
    try {
      const res = await fetch('/api/expenses');
      if (res.ok) {
        const data = await res.json();
        setExpenses(data);
      }
    } catch (err) {
      console.error('Error fetching expenses:', err);
    }
  };

  const fetchProjects = async () => {
    try {
      const res = await fetch('/api/projects');
      if (res.ok) {
        const data = await res.json();
        setProjects(data);
      }
    } catch (err) {
      console.error('Error fetching projects:', err);
    }
  };

  useEffect(() => {
    Promise.all([fetchExpenses(), fetchProjects()]).finally(() => setIsLoading(false));
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setFormData(initialForm);
    setShowModal(true);
  };

  const openEdit = (expense: any) => {
    setEditingId(expense.id);
    setFormData({
      title: expense.title || '',
      amount: String(expense.amount || ''),
      category: expense.category || 'general',
      date: expense.date || new Date().toISOString().split('T')[0],
      project_id: expense.project_id ? String(expense.project_id) : '',
      department: expense.department || expense.dept_effective || 'general',
      paid_by: expense.paid_by ? String(expense.paid_by) : '',
      from_account: expense.from_account ? String(expense.from_account) : '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        title: formData.title,
        amount: parseFloat(formData.amount),
        category: formData.category,
        date: formData.date,
        project_id: formData.project_id ? parseInt(formData.project_id) : null,
        created_by: user || 'Admin',
        department: formData.department,
        paid_by: (formData as any).paid_by || null,
        from_account: (formData as any).paid_by ? null : ((formData as any).from_account || null),
      };

      if (editingId) {
        await fetch(`/api/expenses/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        await fetch('/api/expenses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      setShowModal(false);
      setEditingId(null);
      setFormData(initialForm);
      await fetchExpenses();
    } catch (error) {
      console.error('Error saving expense:', error);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('هل أنت متأكد من حذف هذا السجل؟')) return;
    try {
      await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
      await fetchExpenses();
    } catch (error) {
      console.error('Error deleting expense:', error);
    }
  };

  // reward payouts are cash movements of rewards already counted as expenses
  const actualExpenses = expenses.filter(e => !INCOME_CATEGORIES.includes(e.category) && e.category !== 'مكافآت_مصروفة');

  const filteredExpenses = actualExpenses.filter(expense => {
    const matchesSearch = (expense.title || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = filterCategory === 'all' || expense.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  if (isLoading) return <LoadingSpinner />;

  const totalExpenses = filteredExpenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const thisMonthTotal = filteredExpenses
    .filter(e => (e.date || '').startsWith(currentMonth))
    .reduce((sum, e) => sum + (e.amount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">الفواتير والنثريات</h1>
          <p className="text-gray-500">إدارة مصروفات وفواتير الاستوديو</p>
        </div>
        <button
          onClick={openAdd}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          تسجيل مصروف جديد
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-red-50 rounded-lg">
              <ArrowDownRight className="w-6 h-6 text-red-600" />
            </div>
          </div>
          <h3 className="text-gray-500 text-sm font-medium">إجمالي المصروفات</h3>
          <p className="text-2xl font-bold text-gray-900 mt-1">{totalExpenses.toLocaleString()} ₪</p>
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-blue-50 rounded-lg">
              <FileText className="w-6 h-6 text-blue-600" />
            </div>
          </div>
          <h3 className="text-gray-500 text-sm font-medium">عدد الفواتير</h3>
          <p className="text-2xl font-bold text-gray-900 mt-1">{filteredExpenses.length}</p>
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-purple-50 rounded-lg">
              <Calendar className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <h3 className="text-gray-500 text-sm font-medium">هذا الشهر</h3>
          <p className="text-2xl font-bold text-gray-900 mt-1">{thisMonthTotal.toLocaleString()} ₪</p>
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex flex-wrap gap-4 items-center justify-between">
        <div className="flex items-center gap-4 flex-1 min-w-[300px]">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="بحث في الفواتير..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pr-10 pl-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="text-gray-400 w-5 h-5" />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="border border-gray-300 rounded-lg py-2 px-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            >
              <option value="all">جميع التصنيفات</option>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <table className="w-full text-right">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">البند</th>
              <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">التصنيف</th>
              <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">المبلغ</th>
              <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">التاريخ</th>
              <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">المشروع المرتبط</th>
              <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">بواسطة</th>
              <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredExpenses.length > 0 ? (
              filteredExpenses.map((expense) => (
                <tr key={expense.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">{expense.title?.replace(/\s*\[.*?\]\s*$/, '')}
                    {expense.paid_by && <span className={`mr-2 text-[11px] px-2 py-0.5 rounded-full ${expense.reimbursed_at ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>
                      من جيب {people.find((m) => m.id === Number(expense.paid_by))?.name || 'أحد الفريق'}{expense.reimbursed_at ? ' · انرجعله' : ' · مستحق'}</span>}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    <span className={cn(
                      "px-2 py-1 rounded-full text-xs font-medium",
                      expense.category === 'salaries' ? "bg-green-100 text-green-800" :
                      expense.category === 'equipment' ? "bg-blue-100 text-blue-800" :
                      expense.category === 'marketing' ? "bg-purple-100 text-purple-800" :
                      expense.category === 'مكافآت' ? "bg-yellow-100 text-yellow-800" :
                      expense.category === 'تكلفة_مهمة' ? "bg-orange-100 text-orange-800" :
                      "bg-gray-100 text-gray-800"
                    )}>
                      {CATEGORY_LABELS[expense.category] || expense.category}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-gray-900">{(expense.amount || 0).toLocaleString()} ₪</td>
                  <td className="px-6 py-4 text-sm text-gray-500">{expense.date}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {projects.find(p => p.id === expense.project_id)?.title || '-'}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">{expense.created_by || '-'}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEdit(expense)}
                        className="text-indigo-600 hover:text-indigo-900 p-1 hover:bg-indigo-50 rounded"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(expense.id)}
                        className="text-red-600 hover:text-red-900 p-1 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                  لا توجد سجلات
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center bg-gray-50">
              <h3 className="font-bold text-lg">{editingId ? 'تعديل مصروف' : 'تسجيل مصروف جديد'}</h3>
              <button onClick={() => { setShowModal(false); setEditingId(null); }} className="text-gray-400 hover:text-gray-600">
                <span className="text-2xl">&times;</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">عنوان المصروف</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({...formData, title: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  placeholder="مثال: شراء قرطاسية"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">المبلغ (₪)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={formData.amount}
                    onChange={(e) => setFormData({...formData, amount: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">التاريخ</label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({...formData, date: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">النشاط (لأي قسم يُحسب)</label>
                <select
                  value={(formData as any).department}
                  onChange={(e) => setFormData({...formData, department: e.target.value} as any)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                >
                  {Object.entries(DEPARTMENT_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">مدفوع من</label>
                  <select value={(formData as any).paid_by} onChange={(e) => setFormData({ ...formData, paid_by: e.target.value } as any)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500">
                    <option value="">حساب الاستوديو</option>
                    {people.map((m) => <option key={m.id} value={m.id}>من جيب {m.name}</option>)}
                  </select>
                </div>
                {accounts.length > 0 && !(formData as any).paid_by ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">من أي حساب (اختياري)</label>
                    <select value={(formData as any).from_account} onChange={(e) => setFormData({ ...formData, from_account: e.target.value } as any)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500">
                      <option value="">— بدون —</option>
                      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </div>
                ) : (formData as any).paid_by ? <p className="text-xs text-amber-700 self-end pb-2">بيصير المبلغ مستحق إله لحد ما ينرجعله من صفحة المالية</p> : <div />}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">التصنيف</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({...formData, category: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                >
                  {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ربط بمشروع (اختياري)</label>
                <select
                  value={formData.project_id}
                  onChange={(e) => setFormData({...formData, project_id: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">بدون مشروع</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); setEditingId(null); }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  {editingId ? 'تحديث' : 'حفظ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
