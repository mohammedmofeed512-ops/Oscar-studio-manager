import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Star, MessageSquare, Users, TrendingUp, Building2, ChevronDown, ChevronUp } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';

function StarRating({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-gray-600">{label}</span>
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map(s => (
          <Star key={s} className={`w-4 h-4 ${s <= value ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />
        ))}
      </div>
    </div>
  );
}

export default function CompanyStatus() {
  const { role } = useAuth();
  const [adminEvals, setAdminEvals] = useState<any[]>([]);
  const [companyFeedback, setCompanyFeedback] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [expandedAdmin, setExpandedAdmin] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [evalsRes, feedbackRes] = await Promise.all([
        fetch('/api/admin-evaluations'),
        fetch('/api/company-feedback')
      ]);
      setAdminEvals(await evalsRes.json());
      setCompanyFeedback(await feedbackRes.json());
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) return <LoadingSpinner />;

  const adminGroups: Record<string, any[]> = {};
  adminEvals.forEach(e => {
    if (!adminGroups[e.admin_name]) adminGroups[e.admin_name] = [];
    adminGroups[e.admin_name].push(e);
  });

  const filteredFeedback = selectedMonth
    ? companyFeedback.filter(f => f.month === selectedMonth)
    : companyFeedback;

  const months = [...new Set(companyFeedback.map(f => f.month))].sort().reverse();

  const avgOverall = companyFeedback.length > 0
    ? (companyFeedback.reduce((s, f) => s + f.overall_rating, 0) / companyFeedback.length).toFixed(1)
    : '0';
  const avgEnvironment = companyFeedback.length > 0
    ? (companyFeedback.reduce((s, f) => s + f.environment_rating, 0) / companyFeedback.length).toFixed(1)
    : '0';
  const avgGrowth = companyFeedback.length > 0
    ? (companyFeedback.reduce((s, f) => s + f.growth_rating, 0) / companyFeedback.length).toFixed(1)
    : '0';

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center gap-3 mb-2">
        <Building2 className="w-7 h-7 text-indigo-600" />
        <h1 className="text-2xl font-bold text-gray-900">حالة الشركة</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-xl p-5 text-white">
          <div className="flex items-center gap-2 mb-2">
            <Star className="w-5 h-5 text-indigo-200" />
            <span className="text-indigo-100 text-sm">التقييم العام</span>
          </div>
          <p className="text-3xl font-bold">{avgOverall}<span className="text-lg text-indigo-200">/5</span></p>
        </div>
        <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-5 text-white">
          <div className="flex items-center gap-2 mb-2">
            <Building2 className="w-5 h-5 text-green-200" />
            <span className="text-green-100 text-sm">بيئة العمل</span>
          </div>
          <p className="text-3xl font-bold">{avgEnvironment}<span className="text-lg text-green-200">/5</span></p>
        </div>
        <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl p-5 text-white">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-5 h-5 text-purple-200" />
            <span className="text-purple-100 text-sm">فرص النمو</span>
          </div>
          <p className="text-3xl font-bold">{avgGrowth}<span className="text-lg text-purple-200">/5</span></p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border p-6">
        <div className="flex items-center gap-2 mb-5">
          <Users className="w-5 h-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-gray-900">تقييم الإدارة</h2>
          <span className="text-sm text-gray-400 mr-auto">({adminEvals.length} تقييم)</span>
        </div>

        {Object.keys(adminGroups).length === 0 ? (
          <p className="text-gray-400 text-center py-8">لا توجد تقييمات بعد</p>
        ) : (
          <div className="space-y-3">
            {Object.entries(adminGroups).map(([adminName, evals]) => {
              const isExpanded = expandedAdmin === evals[0].admin_id;
              const avgComm = (evals.reduce((s: number, e: any) => s + e.communication_score, 0) / evals.length).toFixed(1);
              const avgSupport = (evals.reduce((s: number, e: any) => s + e.support_score, 0) / evals.length).toFixed(1);
              const avgFair = (evals.reduce((s: number, e: any) => s + e.fairness_score, 0) / evals.length).toFixed(1);
              const avgLead = (evals.reduce((s: number, e: any) => s + e.leadership_score, 0) / evals.length).toFixed(1);
              const avgOrg = (evals.reduce((s: number, e: any) => s + e.organization_score, 0) / evals.length).toFixed(1);
              const totalAvg = ((parseFloat(avgComm) + parseFloat(avgSupport) + parseFloat(avgFair) + parseFloat(avgLead) + parseFloat(avgOrg)) / 5).toFixed(1);

              return (
                <div key={adminName} className="border rounded-xl overflow-hidden">
                  <button
                    onClick={() => setExpandedAdmin(isExpanded ? null : evals[0].admin_id)}
                    className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center">
                        <span className="text-indigo-600 font-bold text-sm">{adminName.charAt(0)}</span>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-gray-900">{adminName}</p>
                        <p className="text-xs text-gray-400">{evals.length} تقييم</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1">
                        <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                        <span className="font-bold text-gray-900">{totalAvg}</span>
                      </div>
                      {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t bg-gray-50 p-4 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <StarRating value={Math.round(parseFloat(avgComm))} label="التواصل" />
                        <StarRating value={Math.round(parseFloat(avgSupport))} label="الدعم والمساندة" />
                        <StarRating value={Math.round(parseFloat(avgFair))} label="العدالة" />
                        <StarRating value={Math.round(parseFloat(avgLead))} label="القيادة" />
                        <StarRating value={Math.round(parseFloat(avgOrg))} label="التنظيم" />
                      </div>

                      <div className="space-y-2 mt-3">
                        <p className="text-sm font-medium text-gray-700">آخر الملاحظات:</p>
                        {evals.slice(0, 5).map((ev: any) => (
                          ev.notes && (
                            <div key={ev.id} className="bg-white rounded-lg p-3 border text-sm">
                              <div className="flex justify-between items-center mb-1">
                                <span className="text-gray-500 text-xs">{ev.evaluator_name} ({ev.evaluator_type === 'member' ? 'عضو' : 'متدرب'})</span>
                                <span className="text-gray-400 text-xs">{ev.month}</span>
                              </div>
                              <p className="text-gray-700">{ev.notes}</p>
                            </div>
                          )
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-green-600" />
            <h2 className="text-lg font-bold text-gray-900">آراء ومقترحات الفريق</h2>
            <span className="text-sm text-gray-400">({companyFeedback.length} رأي)</span>
          </div>
          {months.length > 0 && (
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="text-sm border rounded-lg px-3 py-1.5"
            >
              <option value="">كل الأشهر</option>
              {months.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
        </div>

        {filteredFeedback.length === 0 ? (
          <p className="text-gray-400 text-center py-8">لا توجد آراء أو مقترحات بعد</p>
        ) : (
          <div className="space-y-3">
            {filteredFeedback.map(fb => (
              <div key={fb.id} className="border rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                      <span className="text-green-600 font-bold text-xs">{fb.user_name?.charAt(0)}</span>
                    </div>
                    <div>
                      <p className="font-medium text-gray-900 text-sm">{fb.user_name}</p>
                      <p className="text-xs text-gray-400">{fb.user_role} - {fb.user_type === 'member' ? 'عضو' : 'متدرب'}</p>
                    </div>
                  </div>
                  <span className="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded-lg">{fb.month}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="text-center bg-indigo-50 rounded-lg p-2">
                    <p className="text-xs text-indigo-600">العام</p>
                    <div className="flex justify-center gap-0.5 mt-1">
                      {[1,2,3,4,5].map(s => <Star key={s} className={`w-3 h-3 ${s <= fb.overall_rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />)}
                    </div>
                  </div>
                  <div className="text-center bg-green-50 rounded-lg p-2">
                    <p className="text-xs text-green-600">البيئة</p>
                    <div className="flex justify-center gap-0.5 mt-1">
                      {[1,2,3,4,5].map(s => <Star key={s} className={`w-3 h-3 ${s <= fb.environment_rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />)}
                    </div>
                  </div>
                  <div className="text-center bg-purple-50 rounded-lg p-2">
                    <p className="text-xs text-purple-600">النمو</p>
                    <div className="flex justify-center gap-0.5 mt-1">
                      {[1,2,3,4,5].map(s => <Star key={s} className={`w-3 h-3 ${s <= fb.growth_rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />)}
                    </div>
                  </div>
                </div>
                {fb.suggestions && (
                  <div className="bg-amber-50 border border-amber-100 rounded-lg p-3 mb-2">
                    <p className="text-xs text-amber-600 font-medium mb-1">💡 مقترح</p>
                    <p className="text-sm text-gray-700">{fb.suggestions}</p>
                  </div>
                )}
                {fb.notes && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500 font-medium mb-1">ملاحظة</p>
                    <p className="text-sm text-gray-700">{fb.notes}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}