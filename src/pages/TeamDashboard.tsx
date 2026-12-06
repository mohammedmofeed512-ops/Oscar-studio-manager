import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { CheckCircle, Clock, AlertCircle, Calendar, Briefcase, CheckSquare, Star, GraduationCap, Flame, Crown, Trophy, ShieldCheck, Footprints, Zap, Target, Heart, Sparkles, Sun, Coins, Gem, Rocket, MessageSquare, Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import { getBadgeById } from '@/lib/badges';
import GoalProgress from '@/components/GoalProgress';
import MyWeddingWork from '@/components/weddings/MyWeddingWork';

export default function TeamDashboard() {
  const { user, userId, role } = useAuth();
  const [tasks, setTasks] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [streakData, setStreakData] = useState<{ streak_count: number; history: any[] }>({ streak_count: 0, history: [] });
  const [selectedBadges, setSelectedBadges] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [isAdminEvalOpen, setIsAdminEvalOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [adminEvalData, setAdminEvalData] = useState({
    admin_id: '',
    month: new Date().toISOString().slice(0, 7),
    communication_score: 0,
    support_score: 0,
    fairness_score: 0,
    leadership_score: 0,
    organization_score: 0,
    notes: ''
  });
  const [feedbackData, setFeedbackData] = useState({
    month: new Date().toISOString().slice(0, 7),
    overall_rating: 0,
    environment_rating: 0,
    growth_rating: 0,
    suggestions: '',
    notes: ''
  });

  useEffect(() => {
    if (userId) {
      fetchAll();
      fetch(`/api/login-streak/${userId}`)
        .then(res => res.json())
        .then(data => setStreakData({ streak_count: data.streak || 0, history: data.history || [] }))
        .catch(() => {});
      fetch(`/api/badges/${userId}/selected`)
        .then(res => res.json())
        .then(data => setSelectedBadges(Array.isArray(data) ? data : []))
        .catch(() => {});
      fetch('/api/team')
        .then(res => res.json())
        .then(data => setAdmins(data.filter((m: any) => m.type === 'admin')))
        .catch(() => {});
    }
  }, [userId, role]);

  const handleAdminEvalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminEvalData.admin_id) {
      setToast({ message: 'اختر المدير للتقييم', type: 'error' });
      return;
    }
    try {
      const res = await fetch('/api/admin-evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...adminEvalData,
          evaluator_id: userId,
          evaluator_type: role === 'trainee' ? 'trainee' : 'member'
        })
      });
      if (!res.ok) throw new Error();
      setToast({ message: 'تم إرسال تقييم الإدارة بنجاح', type: 'success' });
      setIsAdminEvalOpen(false);
      setAdminEvalData({ admin_id: '', month: new Date().toISOString().slice(0, 7), communication_score: 0, support_score: 0, fairness_score: 0, leadership_score: 0, organization_score: 0, notes: '' });
    } catch {
      setToast({ message: 'حدث خطأ أثناء إرسال التقييم', type: 'error' });
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/company-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...feedbackData,
          user_id: userId,
          user_type: role === 'trainee' ? 'trainee' : 'member'
        })
      });
      if (!res.ok) throw new Error();
      setToast({ message: 'تم إرسال رأيك بنجاح، شكراً لك!', type: 'success' });
      setIsFeedbackOpen(false);
      setFeedbackData({ month: new Date().toISOString().slice(0, 7), overall_rating: 0, environment_rating: 0, growth_rating: 0, suggestions: '', notes: '' });
    } catch {
      setToast({ message: 'حدث خطأ أثناء إرسال الرأي', type: 'error' });
    }
  };

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [profileRes, tasksRes, projectsRes] = await Promise.all([
        fetch(`/api/team/${userId}`),
        fetch('/api/tasks'),
        fetch('/api/projects'),
      ]);

      if (profileRes.ok) {
        const profileData = await profileRes.json();
        setProfile(profileData);
      }

      if (tasksRes.ok) {
        const allTasks = await tasksRes.json();
        const numericUserId = Number(userId);
        const myTasks = allTasks.filter((t: any) => {
          if (Number(t.assigned_to) === numericUserId) return true;
          try {
            if (t.participating_trainees) {
              const trainees = JSON.parse(t.participating_trainees);
              if (Array.isArray(trainees) && trainees.map(Number).includes(numericUserId)) {
                return true;
              }
            }
          } catch (e) {}
          return false;
        });
        setTasks(myTasks);
      }

      if (projectsRes.ok) {
        const allProjects = await projectsRes.json();
        setProjects(allProjects);
      }

      await fetchEvaluations();
    } catch (err) {
      console.error('Error fetching data:', err);
      setToast({ message: 'حدث خطأ في تحميل البيانات', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  const fetchEvaluations = async () => {
    if (!userId) return;
    try {
      const isTrainee = role === 'trainee';
      const url = isTrainee
        ? `/api/trainee-evaluations/${userId}`
        : `/api/evaluations/${userId}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setEvaluations(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching evaluations:', err);
    }
  };

  const toggleTaskStatus = async (task: any) => {
    let newStatus = 'done';
    if (task.status === 'done') newStatus = 'failed';
    else if (task.status === 'failed') newStatus = 'deferred';
    else if (task.status === 'deferred') newStatus = 'todo';

    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...task, status: newStatus }),
      });
      if (res.ok) {
        setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: newStatus } : t));
        setToast({ message: 'تم تحديث حالة المهمة', type: 'success' });
      }
    } catch (error) {
      console.error('Error updating task:', error);
      setToast({ message: 'حدث خطأ في تحديث المهمة', type: 'error' });
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-600 bg-red-50';
      case 'medium': return 'text-yellow-600 bg-yellow-50';
      case 'low': return 'text-blue-600 bg-blue-50';
      default: return 'text-gray-600 bg-gray-50';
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

  if (isLoading) return <LoadingSpinner />;

  const myProjectIds = new Set(tasks.map((t: any) => t.project_id).filter(Boolean));
  const myProjects = projects.filter((p: any) => myProjectIds.has(p.id));
  const pendingTasks = tasks.filter((t: any) => t.status !== 'done').length;
  const completedTasks = tasks.filter((t: any) => t.status === 'done').length;

  return (
    <div className="space-y-8">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <GoalProgress />
      <MyWeddingWork />

      {profile && profile.reward > 0 && role !== 'trainee' && (
        <div className="bg-gradient-to-r from-yellow-500 to-amber-600 p-6 rounded-xl text-white shadow-lg flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 rounded-full backdrop-blur-sm">
              <Star className="w-8 h-8 text-white fill-current" />
            </div>
            <div>
              <h3 className="text-xl font-bold">مكافأة مستحقة!</h3>
              <p className="text-yellow-100 mt-1">لقد حصلت على مكافأة لجهودك المتميزة.</p>
            </div>
          </div>
          <div className="text-3xl font-bold">{profile.reward} ₪</div>
        </div>
      )}

      {role === 'trainee' && profile && (
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-6 rounded-xl text-white shadow-lg">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 rounded-full backdrop-blur-sm">
              <GraduationCap className="w-8 h-8 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold">مستواك التدريبي الحالي</h2>
              <div className="flex items-center gap-2 mt-1">
                <span className="bg-white text-indigo-600 px-3 py-1 rounded-full text-sm font-bold">
                  {getLevelLabel(profile.type)}
                </span>
                <span className="text-indigo-100 text-sm">
                  {profile.type === 'trainee_1' ? 'أنت على وشك الترقية لموظف!' : 'استمر في التميز للوصول للمستوى التالي'}
                </span>
              </div>
            </div>
          </div>

          {profile.description && (
            <div className="mt-4 p-3 bg-white/10 rounded-lg border border-white/20 text-sm italic">
              <p className="text-indigo-100 text-xs mb-1 font-bold uppercase tracking-wider">ملاحظات الإدارة:</p>
              &quot; {profile.description} &quot;
            </div>
          )}

          {profile.reward > 0 && (
            <div className="mt-4 p-4 bg-yellow-500/20 rounded-lg border border-yellow-400/30 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Star className="w-5 h-5 text-yellow-300" />
                <span className="font-bold text-yellow-100">المكافآت المستحقة:</span>
              </div>
              <span className="text-xl font-bold text-yellow-300">{profile.reward} ₪</span>
            </div>
          )}
        </div>
      )}

      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-2xl font-bold text-gray-900">مرحباً، {user} 👋</h1>
          <div className="flex items-center gap-3">
            <SelectedBadges badges={selectedBadges} />
            <StreakWidget streakCount={streakData.streak_count} history={streakData.history} />
          </div>
        </div>
        <p className="text-gray-500">إليك نظرة عامة على مهامك ومشاريعك الحالية</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <div className="bg-indigo-50 p-4 rounded-lg border border-indigo-100">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-white rounded-full text-indigo-600">
                <CheckSquare className="w-5 h-5" />
              </div>
              <span className="font-medium text-indigo-900">المهام المتبقية</span>
            </div>
            <p className="text-2xl font-bold text-indigo-700">{pendingTasks}</p>
          </div>

          <div className="bg-green-50 p-4 rounded-lg border border-green-100">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-white rounded-full text-green-600">
                <CheckCircle className="w-5 h-5" />
              </div>
              <span className="font-medium text-green-900">المهام المنجزة</span>
            </div>
            <p className="text-2xl font-bold text-green-700">{completedTasks}</p>
          </div>

          <div className="bg-purple-50 p-4 rounded-lg border border-purple-100">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-white rounded-full text-purple-600">
                <Briefcase className="w-5 h-5" />
              </div>
              <span className="font-medium text-purple-900">المشاريع النشطة</span>
            </div>
            <p className="text-2xl font-bold text-purple-700">{myProjects.length}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-indigo-600" />
            مهامي
          </h2>
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="divide-y divide-gray-100">
              {tasks.length > 0 ? (
                tasks.map((task: any) => (
                  <div key={task.id} className="p-4 hover:bg-gray-50 transition-colors">
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => toggleTaskStatus(task)}
                        className={cn(
                          "mt-1 flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors",
                          task.status === 'done' ? "bg-green-500 border-green-500 text-white" :
                          task.status === 'failed' ? "bg-red-500 border-red-500 text-white" :
                          task.status === 'deferred' ? "bg-orange-500 border-orange-500 text-white" :
                          "border-gray-300 text-transparent hover:border-indigo-500"
                        )}
                      >
                        <CheckCircle className="w-3 h-3" />
                      </button>

                      <div className="flex-1">
                        <div className="flex justify-between items-start">
                          <h3 className={cn(
                            "font-medium text-gray-900",
                            task.status === 'done' && "line-through text-gray-400"
                          )}>
                            {task.title}
                          </h3>
                          <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-medium", getPriorityColor(task.priority))}>
                            {task.priority === 'high' ? 'عالي' : task.priority === 'medium' ? 'متوسط' : 'منخفض'}
                          </span>
                        </div>

                        <p className="text-sm text-gray-500 mt-1">{task.description}</p>

                        <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                          {task.project_title && (
                            <span className="bg-gray-100 px-2 py-0.5 rounded text-gray-600">
                              {task.project_title}
                            </span>
                          )}
                          {task.due_date && (
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {task.due_date}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-gray-500">
                  لا توجد مهام مسندة إليك حالياً
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-8">
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Star className="w-5 h-5 text-yellow-500" />
              تقييمات الأداء
            </h2>
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              {evaluations.length > 0 ? (
                <div className="divide-y divide-gray-100">
                  {evaluations.map((ev: any) => {
                    const isTrainee = role === 'trainee';
                    const avgScore = isTrainee ? (
                      (ev.discipline_score || 0) +
                      (ev.punctuality_score || 0) +
                      (ev.technical_score || 0) +
                      (ev.productivity_score || 0) +
                      (ev.teamwork_score || 0) +
                      (ev.belonging_score || 0)
                    ) / 6 : (
                      (ev.attendance_score || 0) +
                      (ev.deadline_score || 0) +
                      (ev.policy_score || 0) +
                      (ev.teamwork_score || 0) +
                      (ev.development_score || 0) +
                      (ev.property_score || 0)
                    ) / 6;

                    return (
                      <div key={ev.id} className="p-6">
                        <div className="flex justify-between items-center mb-4">
                          <div>
                            <span className="text-sm font-bold text-gray-900">{ev.month}</span>
                            {ev.created_at && (
                              <p className="text-xs text-gray-400 mt-1">
                                تاريخ التقييم: {new Date(ev.created_at).toLocaleDateString('en-CA')}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 bg-yellow-50 px-3 py-1 rounded-full border border-yellow-100">
                            <Star className="w-4 h-4 text-yellow-500 fill-current" />
                            <span className="font-bold text-yellow-700">{avgScore.toFixed(1)} / 5.0</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                          {isTrainee ? (
                            <>
                              <ScoreItem label="مستوى الانضباط الإداري" score={ev.discipline_score} />
                              <ScoreItem label="الالتزام بالمواعيد" score={ev.punctuality_score} />
                              <ScoreItem label="تطور المعرفة التقنية" score={ev.technical_score} />
                              <ScoreItem label="زيادة الإنتاجية" score={ev.productivity_score} />
                              <ScoreItem label="العمل الجماعي" score={ev.teamwork_score} />
                              <ScoreItem label="الانتماء للفريق" score={ev.belonging_score} />
                            </>
                          ) : (
                            <>
                              <ScoreItem label="الالتزام بالحضور" score={ev.attendance_score} />
                              <ScoreItem label="إنجاز المشاريع" score={ev.deadline_score} />
                              <ScoreItem label="احترام اللوائح" score={ev.policy_score} />
                              <ScoreItem label="العمل الجماعي" score={ev.teamwork_score} />
                              <ScoreItem label="التطوير" score={ev.development_score} />
                              <ScoreItem label="الحفاظ على الممتلكات" score={ev.property_score} />
                            </>
                          )}
                        </div>

                        {ev.notes && (
                          <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-100 italic text-sm text-gray-600">
                            &quot; {ev.notes} &quot;
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center text-gray-500">
                  لم يتم تسجيل أي تقييمات لك بعد
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => setIsAdminEvalOpen(true)}
              className="bg-gradient-to-br from-indigo-500 to-indigo-600 text-white rounded-xl p-5 text-right hover:from-indigo-600 hover:to-indigo-700 transition-all shadow-sm"
            >
              <div className="flex items-center gap-3 mb-2">
                <Star className="w-6 h-6 text-indigo-200" />
                <span className="font-bold text-lg">تقييم الإدارة</span>
              </div>
              <p className="text-indigo-100 text-sm">قيّم أداء المدراء بسرية تامة</p>
            </button>
            <button
              onClick={() => setIsFeedbackOpen(true)}
              className="bg-gradient-to-br from-green-500 to-green-600 text-white rounded-xl p-5 text-right hover:from-green-600 hover:to-green-700 transition-all shadow-sm"
            >
              <div className="flex items-center gap-3 mb-2">
                <MessageSquare className="w-6 h-6 text-green-200" />
                <span className="font-bold text-lg">رأيك يهمنا</span>
              </div>
              <p className="text-green-100 text-sm">شاركنا مقترحاتك وملاحظاتك عن الشركة</p>
            </button>
          </div>

          <div className="space-y-4">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-indigo-600" />
              مشاريعي
            </h2>
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="divide-y divide-gray-100">
                {myProjects.length > 0 ? (
                  myProjects.map((project: any) => (
                    <div key={project.id} className="p-4 hover:bg-gray-50 transition-colors">
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="font-bold text-gray-900">{project.title}</h3>
                        <span className={cn(
                          "text-xs font-medium px-2 py-1 rounded",
                          project.status === 'completed' ? "bg-green-50 text-green-700" :
                          project.status === 'in_progress' ? "bg-blue-50 text-blue-700" :
                          "bg-yellow-50 text-yellow-700"
                        )}>
                          {project.status === 'completed' ? 'مكتمل' :
                           project.status === 'in_progress' ? 'جاري العمل' : 'قيد الانتظار'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mb-3">{project.client}</p>
                      <div className="flex items-center gap-2 text-xs text-gray-400">
                        <Calendar className="w-3 h-3" />
                        <span>{project.date}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center text-gray-500">
                    لست مشاركاً في أي مشاريع حالياً
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {isAdminEvalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center gap-2 mb-5">
              <Star className="w-5 h-5 text-indigo-600" />
              <h3 className="text-lg font-bold">تقييم الإدارة</h3>
            </div>
            <p className="text-sm text-gray-500 mb-4">تقييمك سري ويساعد في تحسين بيئة العمل</p>
            <form onSubmit={handleAdminEvalSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">اختر المدير</label>
                <select
                  value={adminEvalData.admin_id}
                  onChange={e => setAdminEvalData({ ...adminEvalData, admin_id: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2"
                  required
                >
                  <option value="">اختر...</option>
                  {admins.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الشهر</label>
                <input type="month" value={adminEvalData.month} onChange={e => setAdminEvalData({ ...adminEvalData, month: e.target.value })} className="w-full border rounded-lg px-3 py-2" />
              </div>
              {[
                { key: 'communication_score', label: 'التواصل والوضوح' },
                { key: 'support_score', label: 'الدعم والمساندة' },
                { key: 'fairness_score', label: 'العدالة والإنصاف' },
                { key: 'leadership_score', label: 'القيادة والتوجيه' },
                { key: 'organization_score', label: 'التنظيم والإدارة' },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map(s => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setAdminEvalData({ ...adminEvalData, [key]: s })}
                        className="p-1"
                      >
                        <Star className={`w-7 h-7 transition-colors ${s <= (adminEvalData as any)[key] ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200 hover:text-yellow-200'}`} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ملاحظات (اختياري)</label>
                <textarea value={adminEvalData.notes} onChange={e => setAdminEvalData({ ...adminEvalData, notes: e.target.value })} className="w-full border rounded-lg px-3 py-2 h-20" placeholder="أي ملاحظات تود مشاركتها..." />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setIsAdminEvalOpen(false)} className="flex-1 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">إلغاء</button>
                <button type="submit" className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">إرسال التقييم</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isFeedbackOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center gap-2 mb-5">
              <Building2 className="w-5 h-5 text-green-600" />
              <h3 className="text-lg font-bold">رأيك في الشركة</h3>
            </div>
            <p className="text-sm text-gray-500 mb-4">شاركنا رأيك ومقترحاتك لتحسين بيئة العمل</p>
            <form onSubmit={handleFeedbackSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الشهر</label>
                <input type="month" value={feedbackData.month} onChange={e => setFeedbackData({ ...feedbackData, month: e.target.value })} className="w-full border rounded-lg px-3 py-2" />
              </div>
              {[
                { key: 'overall_rating', label: 'التقييم العام للشركة' },
                { key: 'environment_rating', label: 'بيئة العمل' },
                { key: 'growth_rating', label: 'فرص النمو والتطور' },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map(s => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setFeedbackData({ ...feedbackData, [key]: s })}
                        className="p-1"
                      >
                        <Star className={`w-7 h-7 transition-colors ${s <= (feedbackData as any)[key] ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200 hover:text-yellow-200'}`} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">مقترحاتك</label>
                <textarea value={feedbackData.suggestions} onChange={e => setFeedbackData({ ...feedbackData, suggestions: e.target.value })} className="w-full border rounded-lg px-3 py-2 h-20" placeholder="ما هي مقترحاتك لتحسين العمل؟" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ملاحظات إضافية</label>
                <textarea value={feedbackData.notes} onChange={e => setFeedbackData({ ...feedbackData, notes: e.target.value })} className="w-full border rounded-lg px-3 py-2 h-20" placeholder="أي ملاحظات أخرى..." />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setIsFeedbackOpen(false)} className="flex-1 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">إلغاء</button>
                <button type="submit" className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">إرسال رأيك</button>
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
    <div className="flex justify-between items-center py-1">
      <span className="text-xs text-gray-500">{label}</span>
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((s) => (
          <div
            key={s}
            className={cn(
              "w-2 h-2 rounded-full",
              (score || 0) >= s ? "bg-yellow-400" : "bg-gray-200"
            )}
          />
        ))}
      </div>
    </div>
  );
}

const ICON_MAP: Record<string, any> = {
  Star, Crown, Trophy, ShieldCheck, Footprints, CheckCircle, Zap, Target, Flame, Heart, Sparkles, Sun, Coins, Gem, Rocket,
};

const COLOR_MAP: Record<string, string> = {
  amber: 'bg-amber-100 text-amber-700 border-amber-200',
  yellow: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  orange: 'bg-orange-100 text-orange-700 border-orange-200',
  green: 'bg-green-100 text-green-700 border-green-200',
  emerald: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  blue: 'bg-blue-100 text-blue-700 border-blue-200',
  indigo: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  red: 'bg-red-100 text-red-700 border-red-200',
  rose: 'bg-rose-100 text-rose-700 border-rose-200',
  purple: 'bg-purple-100 text-purple-700 border-purple-200',
  violet: 'bg-violet-100 text-violet-700 border-violet-200',
  lime: 'bg-lime-100 text-lime-700 border-lime-200',
  cyan: 'bg-cyan-100 text-cyan-700 border-cyan-200',
  sky: 'bg-sky-100 text-sky-700 border-sky-200',
};

function SelectedBadges({ badges }: { badges: any[] }) {
  if (!badges || badges.length === 0) return null;

  return (
    <div className="flex items-center gap-2">
      {badges.map((b: any) => {
        const def = getBadgeById(b.badge_id);
        if (!def) return null;
        const IconComp = ICON_MAP[def.icon];
        const colorClass = COLOR_MAP[def.color] || COLOR_MAP.amber;
        return (
          <div
            key={b.badge_id}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium ${colorClass}`}
            title={def.description}
          >
            {IconComp && <IconComp className="w-3.5 h-3.5" />}
            <span>{def.name}</span>
          </div>
        );
      })}
    </div>
  );
}

function StreakWidget({ streakCount, history }: { streakCount: number; history: any[] }) {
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
