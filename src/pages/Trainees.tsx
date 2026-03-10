import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, RefreshCw, GraduationCap, ArrowUpCircle, Star, ClipboardCheck } from 'lucide-react';
import ConfirmationModal from '@/components/ConfirmationModal';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import Avatar from '@/components/Avatar';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';

export default function Trainees() {
  const { userId } = useAuth();
  const [trainees, setTrainees] = useState<any[]>([]);
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'evaluations'>('list');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTrainee, setEditingTrainee] = useState<any>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteWarning, setDeleteWarning] = useState<{ tasks: number; projects: number; supervised: number } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isEvaluationModalOpen, setIsEvaluationModalOpen] = useState(false);
  const [evaluatingTrainee, setEvaluatingTrainee] = useState<any>(null);
  const [evaluationData, setEvaluationData] = useState({
    month: new Date().toISOString().slice(0, 7),
    discipline_score: 0,
    punctuality_score: 0,
    technical_score: 0,
    productivity_score: 0,
    teamwork_score: 0,
    belonging_score: 0,
    notes: ''
  });

  const [isRewardModalOpen, setIsRewardModalOpen] = useState(false);
  const [rewardingTrainee, setRewardingTrainee] = useState<any>(null);
  const [rewardAmount, setRewardAmount] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    role: '',
    phone: '',
    type: 'trainee_3',
    password: '',
    description: '',
    reward: ''
  });

  const fetchTrainees = async () => {
    try {
      const res = await fetch('/api/team');
      const data = await res.json();
      const members = data.filter((m: any) => m.type && m.type.startsWith('trainee_'));
      setTrainees(members);
    } catch (error) {
      console.error('Error fetching trainees:', error);
    }
  };

  const fetchEvaluations = async () => {
    try {
      const res = await fetch('/api/trainee-evaluations');
      const data = await res.json();
      setEvaluations(data);
    } catch (error) {
      console.error('Error fetching evaluations:', error);
    }
  };

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      await Promise.all([fetchTrainees(), fetchEvaluations()]);
      setIsLoading(false);
    };
    load();
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchTrainees(), fetchEvaluations()]);
    setIsRefreshing(false);
  };

  const handleOpenModal = (trainee?: any) => {
    if (trainee) {
      setEditingTrainee(trainee);
      setFormData({
        name: trainee.name,
        role: trainee.role || '',
        phone: trainee.phone || '',
        type: trainee.type || 'trainee_3',
        password: trainee.password || '',
        description: trainee.description || '',
        reward: trainee.reward || ''
      });
    } else {
      setEditingTrainee(null);
      setFormData({ name: '', role: '', phone: '', type: 'trainee_3', password: '', description: '', reward: '' });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTrainee) {
        await fetch(`/api/team/${editingTrainee.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData)
        });
      } else {
        await fetch('/api/team', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...formData, password: formData.password || '123456' })
        });
      }
      setToast({
        message: editingTrainee ? 'تم تحديث بيانات المتدرب بنجاح' : 'تم إضافة المتدرب بنجاح',
        type: 'success'
      });
      setIsModalOpen(false);
      setFormData({ name: '', role: '', phone: '', type: 'trainee_3', password: '', description: '', reward: '' });
      setEditingTrainee(null);
      await fetchTrainees();
    } catch (error) {
      console.error('Error saving trainee:', error);
      setToast({ message: 'حدث خطأ أثناء حفظ البيانات', type: 'error' });
    }
  };

  const handleDelete = async (id: string) => {
    setDeleteId(id);
    setDeleteWarning(null);
    try {
      const res = await fetch(`/api/team/${id}/dependencies`);
      const deps = await res.json();
      if (deps.hasActiveWork) {
        setDeleteWarning({ tasks: deps.activeTasks, projects: deps.activeProjects, supervised: deps.supervisedTasks });
      }
    } catch (e) {
      console.error('Error checking dependencies:', e);
    }
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (deleteId) {
      try {
        const res = await fetch(`/api/team/${deleteId}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Delete failed');
        setToast({ message: 'تم حذف المتدرب بنجاح', type: 'success' });
        await fetchTrainees();
      } catch (error) {
        console.error('Error deleting trainee:', error);
        setToast({ message: 'حدث خطأ أثناء حذف المتدرب', type: 'error' });
      } finally {
        setIsDeleteModalOpen(false);
        setDeleteId(null);
      }
    }
  };

  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [promotingTrainee, setPromotingTrainee] = useState<any>(null);

  const handlePromoteClick = (trainee: any) => {
    setPromotingTrainee(trainee);
    setIsPromoteModalOpen(true);
  };

  const confirmPromotion = async () => {
    if (!promotingTrainee) return;
    const trainee = promotingTrainee;

    let nextType = '';
    let successMessage = '';

    if (trainee.type === 'trainee_3') {
      nextType = 'trainee_2';
      successMessage = 'تمت ترقية المتدرب إلى المستوى الثاني';
    } else if (trainee.type === 'trainee_2') {
      nextType = 'trainee_1';
      successMessage = 'تمت ترقية المتدرب إلى المستوى الأول';
    } else if (trainee.type === 'trainee_1') {
      nextType = 'member';
      successMessage = 'تمت ترقية المتدرب إلى موظف بنجاح!';
    } else {
      return;
    }

    try {
      const res = await fetch(`/api/team/${trainee.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: nextType })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'فشل في الترقية');
      }
      setToast({ message: successMessage, type: 'success' });
      setIsPromoteModalOpen(false);
      setPromotingTrainee(null);
      await fetchTrainees();
    } catch (error: any) {
      console.error('Error promoting trainee:', error);
      setToast({ message: error.message || 'حدث خطأ أثناء ترقية المتدرب', type: 'error' });
    }
  };

  const handleOpenRewardModal = (trainee: any) => {
    setRewardingTrainee(trainee);
    setRewardAmount('');
    setIsRewardModalOpen(true);
  };

  const handleRewardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewardingTrainee || !rewardAmount) return;

    try {
      const res = await fetch(`/api/team/${rewardingTrainee.id}/reward`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: parseFloat(rewardAmount) })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'فشل في إضافة المكافأة');
      }
      setToast({ message: `تم إضافة مكافأة ${rewardAmount} شيكل لـ ${rewardingTrainee.name}`, type: 'success' });
      setIsRewardModalOpen(false);
      setRewardingTrainee(null);
      setRewardAmount('');
      await fetchTrainees();
    } catch (error: any) {
      console.error('Error adding reward:', error);
      setToast({ message: error.message || 'حدث خطأ أثناء إضافة المكافأة', type: 'error' });
    }
  };

  const handleOpenEvaluationModal = (trainee: any) => {
    setEvaluatingTrainee(trainee);
    setEvaluationData({
      month: new Date().toISOString().slice(0, 7),
      discipline_score: 0,
      punctuality_score: 0,
      technical_score: 0,
      productivity_score: 0,
      teamwork_score: 0,
      belonging_score: 0,
      notes: ''
    });
    setIsEvaluationModalOpen(true);
  };

  const handleEvaluationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluatingTrainee) return;

    try {
      await fetch('/api/trainee-evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trainee_id: evaluatingTrainee.id,
          evaluator_id: userId,
          ...evaluationData
        })
      });
      setToast({ message: 'تم حفظ التقييم بنجاح', type: 'success' });
      setIsEvaluationModalOpen(false);
      setEvaluatingTrainee(null);
      await fetchEvaluations();
    } catch (error) {
      console.error('Error saving evaluation:', error);
      setToast({ message: 'حدث خطأ أثناء حفظ التقييم', type: 'error' });
    }
  };

  const getLevelLabel = (type: string) => {
    switch (type) {
      case 'trainee_3': return 'مستوى ثالث';
      case 'trainee_2': return 'مستوى ثاني';
      case 'trainee_1': return 'مستوى أول';
      default: return 'متدرب';
    }
  };

  const getLevelColor = (type: string) => {
    switch (type) {
      case 'trainee_3': return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'trainee_2': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'trainee_1': return 'bg-indigo-100 text-indigo-700 border-indigo-200';
      case 'member': return 'bg-green-100 text-green-700 border-green-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  if (isLoading && !isRefreshing) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <GraduationCap className="w-6 h-6 text-indigo-600" />
          المتدربين
        </h2>
        <div className="flex gap-2">
          <div className="bg-gray-100 p-1 rounded-lg flex gap-1 ml-4">
            <button
              onClick={() => setViewMode('list')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${viewMode === 'list' ? 'bg-white shadow text-indigo-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              القائمة
            </button>
            <button
              onClick={() => setViewMode('evaluations')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${viewMode === 'evaluations' ? 'bg-white shadow text-indigo-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              التقييمات
            </button>
          </div>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-gray-100 rounded-lg transition-all disabled:opacity-50"
            title="تحديث القائمة"
          >
            <RefreshCw className={cn("w-5 h-5", isRefreshing && "animate-spin")} />
          </button>
          <button
            onClick={() => handleOpenModal()}
            className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            إضافة متدرب
          </button>
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {trainees.map((trainee: any) => {
            const traineeEvals = evaluations.filter((ev: any) => ev.trainee_id === trainee.id);
            const latestEval = traineeEvals.length > 0 ? traineeEvals[0] : null;
            let latestScore = 0;
            if (latestEval) {
              latestScore = (
                latestEval.discipline_score +
                latestEval.punctuality_score +
                latestEval.technical_score +
                latestEval.productivity_score +
                latestEval.teamwork_score +
                latestEval.belonging_score
              ) / 6;
            }

            return (
              <div key={trainee.id} className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex items-center gap-4 relative overflow-hidden hover:border-indigo-200 transition-colors">
                <Avatar
                  icon={trainee.avatar_icon}
                  color={trainee.avatar}
                  size="lg"
                />
                <div className="flex-1">
                  <h3 className="font-bold text-gray-900 flex items-center gap-2">
                    {trainee.name}
                    <span className={cn("px-2 py-0.5 text-[10px] rounded-full border", getLevelColor(trainee.type))}>
                      {getLevelLabel(trainee.type)}
                    </span>
                  </h3>
                  <p className="text-sm text-indigo-600 mt-1">{trainee.role || 'متدرب'}</p>
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-xs text-gray-500">{trainee.phone}</p>
                    {latestEval && (
                      <div className="flex items-center gap-1 bg-yellow-50 px-2 py-0.5 rounded-full border border-yellow-100">
                        <Star className="w-3 h-3 text-yellow-500 fill-current" />
                        <span className="text-xs font-bold text-yellow-700">{latestScore.toFixed(1)}</span>
                      </div>
                    )}
                  </div>

                  {trainee.reward > 0 && (
                    <div className="mt-2 p-2 bg-yellow-50 rounded-lg border border-yellow-100">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] text-yellow-600 font-medium uppercase tracking-wider">المكافآت</span>
                        <span className="text-sm font-bold text-yellow-700">{trainee.reward} ₪</span>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex gap-2">
                    <button
                      onClick={() => handleOpenRewardModal(trainee)}
                      className="flex-1 flex items-center justify-center gap-1 bg-yellow-50 text-yellow-700 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-yellow-100 transition-colors"
                    >
                      <Star className="w-3.5 h-3.5" />
                      مكافأة
                    </button>
                    <button
                      onClick={() => handlePromoteClick(trainee)}
                      className="flex-1 flex items-center justify-center gap-1 bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-indigo-100 transition-colors"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      {trainee.type === 'trainee_1' ? 'ترقية لموظف' : 'ترقية للمستوى التالي'}
                    </button>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <button
                    onClick={() => handleOpenEvaluationModal(trainee)}
                    className="p-1.5 text-green-600 bg-green-50 hover:bg-green-100 rounded-md transition-colors"
                    title="تقييم"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleOpenModal(trainee)}
                    className="p-1.5 text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors"
                    title="تعديل"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(trainee.id)}
                    className="p-1.5 text-red-500 bg-red-50 hover:bg-red-100 rounded-md transition-colors"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
          {trainees.length === 0 && (
            <div className="col-span-full p-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <p className="text-gray-500 text-sm">لا يوجد متدربين حالياً</p>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          {evaluations.length > 0 ? (
            <div className="divide-y divide-gray-100">
              {evaluations.map((ev: any) => {
                const avgScore = (
                  ev.discipline_score +
                  ev.punctuality_score +
                  ev.technical_score +
                  ev.productivity_score +
                  ev.teamwork_score +
                  ev.belonging_score
                ) / 6;

                return (
                  <div key={ev.id} className="p-6">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 className="font-bold text-gray-900">{ev.trainee_name}</h3>
                          <span className="text-sm font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                            {ev.month}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 mt-1">
                          المُقيِّم: {ev.evaluator_name} • تاريخ التقييم: {new Date(ev.created_at).toLocaleDateString('ar-SA')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 bg-yellow-50 px-3 py-1 rounded-full border border-yellow-100">
                        <Star className="w-4 h-4 text-yellow-500 fill-current" />
                        <span className="font-bold text-yellow-700">{avgScore.toFixed(1)} / 5.0</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2 bg-gray-50 p-4 rounded-xl border border-gray-100">
                      <ScoreItem label="مستوى الانضباط الإداري" score={ev.discipline_score} />
                      <ScoreItem label="الالتزام بالمواعيد" score={ev.punctuality_score} />
                      <ScoreItem label="تطور المعرفة التقنية" score={ev.technical_score} />
                      <ScoreItem label="زيادة الإنتاجية" score={ev.productivity_score} />
                      <ScoreItem label="العمل الجماعي" score={ev.teamwork_score} />
                      <ScoreItem label="الانتماء للفريق" score={ev.belonging_score} />
                    </div>

                    {ev.notes && (
                      <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-100 italic text-sm text-gray-600">
                        " {ev.notes} "
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-12 text-center text-gray-500">
              <Star className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-lg font-medium text-gray-900 mb-1">لا توجد تقييمات</p>
              <p>لم يتم تسجيل أي تقييمات للمتدربين حتى الآن</p>
            </div>
          )}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold mb-4">
              {editingTrainee ? 'تعديل بيانات المتدرب' : 'إضافة متدرب جديد'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الاسم</label>
                <input
                  type="text"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الدور الوظيفي / التخصص</label>
                <input
                  type="text"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  value={formData.role}
                  onChange={e => setFormData({...formData, role: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">رقم الهاتف</label>
                <input
                  type="text"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  value={formData.phone}
                  onChange={e => setFormData({...formData, phone: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">المستوى</label>
                <select
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  value={formData.type}
                  onChange={e => setFormData({...formData, type: e.target.value})}
                >
                  <option value="trainee_3">مستوى ثالث</option>
                  <option value="trainee_2">مستوى ثاني</option>
                  <option value="trainee_1">مستوى أول</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">كلمة المرور</label>
                <input
                  type="text"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  value={formData.password}
                  onChange={e => setFormData({...formData, password: e.target.value})}
                  placeholder="اتركها فارغة لتعيين الافتراضي (123456)"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">المكافأة (شيكل)</label>
                <input
                  type="number"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  value={formData.reward}
                  onChange={e => setFormData({...formData, reward: e.target.value})}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ملاحظات</label>
                <textarea
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  rows={3}
                  value={formData.description}
                  onChange={e => setFormData({...formData, description: e.target.value})}
                />
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  حفظ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDeleteModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 mb-2">حذف المتدرب</h3>
            {deleteWarning ? (
              <div className="mb-4">
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3">
                  <p className="text-amber-800 font-medium text-sm mb-2">⚠️ تحذير: هذا المتدرب مرتبط بأعمال نشطة</p>
                  <ul className="text-amber-700 text-sm space-y-1 list-disc list-inside">
                    {deleteWarning.tasks > 0 && <li>{deleteWarning.tasks} مهمة لم تنجز بعد</li>}
                    {deleteWarning.projects > 0 && <li>{deleteWarning.projects} مشروع نشط</li>}
                    {deleteWarning.supervised > 0 && <li>{deleteWarning.supervised} مهمة يشرف عليها</li>}
                  </ul>
                </div>
                <p className="text-gray-600 text-sm">سيتم إلغاء تعيين المهام والمشاريع المرتبطة. هل تريد المتابعة؟</p>
              </div>
            ) : (
              <p className="text-gray-600 mb-6">هل أنت متأكد من حذف هذا المتدرب؟ لا يمكن التراجع عن هذا الإجراء.</p>
            )}
            <div className="flex justify-end gap-3">
              <button onClick={() => { setIsDeleteModalOpen(false); setDeleteId(null); setDeleteWarning(null); }} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                تراجع
              </button>
              <button onClick={() => { confirmDelete(); setDeleteWarning(null); }} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors">
                حذف على كل حال
              </button>
            </div>
          </div>
        </div>
      )}

      {isPromoteModalOpen && promotingTrainee && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl">
            <div className="text-center mb-4">
              <div className="w-14 h-14 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <ArrowUpCircle className="w-7 h-7 text-indigo-600" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">ترقية المتدرب</h3>
            </div>
            <p className="text-gray-600 text-center mb-2">
              هل تريد ترقية <span className="font-bold text-gray-900">{promotingTrainee.name}</span>؟
            </p>
            <div className="flex items-center justify-center gap-2 mb-6">
              <span className={cn("px-3 py-1 text-xs rounded-full border font-bold", getLevelColor(promotingTrainee.type))}>
                {getLevelLabel(promotingTrainee.type)}
              </span>
              <span className="text-gray-400">←</span>
              <span className={cn("px-3 py-1 text-xs rounded-full border font-bold",
                getLevelColor(
                  promotingTrainee.type === 'trainee_3' ? 'trainee_2' :
                  promotingTrainee.type === 'trainee_2' ? 'trainee_1' : 'member'
                )
              )}>
                {promotingTrainee.type === 'trainee_3' ? 'مستوى ثاني' :
                 promotingTrainee.type === 'trainee_2' ? 'مستوى أول' : 'موظف'}
              </span>
            </div>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => { setIsPromoteModalOpen(false); setPromotingTrainee(null); }}
                className="px-5 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                إلغاء
              </button>
              <button
                onClick={confirmPromotion}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
              >
                تأكيد الترقية
              </button>
            </div>
          </div>
        </div>
      )}

      {isRewardModalOpen && rewardingTrainee && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl">
            <div className="text-center mb-4">
              <div className="w-14 h-14 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <Star className="w-7 h-7 text-yellow-600" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">إضافة مكافأة</h3>
              <p className="text-sm text-gray-500 mt-1">{rewardingTrainee.name}</p>
            </div>
            {rewardingTrainee.reward > 0 && (
              <div className="mb-4 p-3 bg-yellow-50 rounded-lg border border-yellow-100 text-center">
                <span className="text-xs text-yellow-600">الرصيد الحالي</span>
                <p className="text-lg font-bold text-yellow-700">{rewardingTrainee.reward} ₪</p>
              </div>
            )}
            <form onSubmit={handleRewardSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">قيمة المكافأة (شيكل)</label>
                <input
                  type="number"
                  required
                  min="1"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-yellow-500 text-center text-lg font-bold"
                  value={rewardAmount}
                  onChange={e => setRewardAmount(e.target.value)}
                  placeholder="أدخل المبلغ"
                  autoFocus
                />
              </div>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => { setIsRewardModalOpen(false); setRewardingTrainee(null); }}
                  className="px-5 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={!rewardAmount || parseFloat(rewardAmount) <= 0}
                  className="px-5 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition-colors disabled:opacity-50"
                >
                  إضافة المكافأة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isEvaluationModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold mb-4">تقييم المتدرب - {evaluatingTrainee?.name}</h3>
            <form onSubmit={handleEvaluationSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الشهر</label>
                <input
                  type="month"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  value={evaluationData.month}
                  onChange={e => setEvaluationData({...evaluationData, month: e.target.value})}
                />
              </div>

              {[
                { key: 'discipline_score', label: 'مستوى الانضباط الإداري' },
                { key: 'punctuality_score', label: 'الالتزام بالمواعيد' },
                { key: 'technical_score', label: 'تطور المعرفة التقنية' },
                { key: 'productivity_score', label: 'زيادة الإنتاجية' },
                { key: 'teamwork_score', label: 'العمل الجماعي' },
                { key: 'belonging_score', label: 'الانتماء للفريق' },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {label} ({(evaluationData as any)[key]}/5)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="5"
                    step="0.5"
                    className="w-full"
                    value={(evaluationData as any)[key]}
                    onChange={e => setEvaluationData({...evaluationData, [key]: parseFloat(e.target.value)})}
                  />
                  <div className="flex justify-between text-xs text-gray-400">
                    <span>0</span>
                    <span>5</span>
                  </div>
                </div>
              ))}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ملاحظات</label>
                <textarea
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none"
                  rows={3}
                  value={evaluationData.notes}
                  onChange={e => setEvaluationData({...evaluationData, notes: e.target.value})}
                />
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setIsEvaluationModalOpen(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                >
                  حفظ التقييم
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function ScoreItem({ label, score }: { label: string; score: number }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-sm text-gray-600">{label}</span>
      <div className="flex items-center gap-2">
        <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-indigo-500 rounded-full"
            style={{ width: `${(score / 5) * 100}%` }}
          />
        </div>
        <span className="text-xs font-bold text-gray-700 w-8 text-left">{score}/5</span>
      </div>
    </div>
  );
}
