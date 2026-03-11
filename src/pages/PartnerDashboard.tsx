import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import {
  Briefcase, Calendar, CheckCircle, XCircle, AlertTriangle,
  Plus, ChevronRight, ChevronLeft, Video, Megaphone, FileText,
  Clock, Eye, X, ListChecks, Pencil, User, Info, Target, Trash2
} from 'lucide-react';

type CalendarItem = {
  id: number;
  type: 'task' | 'ad' | 'reel';
  title: string;
  date: string;
  projectId: number;
  projectTitle: string;
  client_approval: string;
};

const APPROVAL_OPTIONS = [
  { value: 'approved', label: 'تمت الموافقة', icon: CheckCircle, cls: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200' },
  { value: 'needs_edit', label: 'يحتاج تعديل', icon: AlertTriangle, cls: 'bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-200' },
  { value: 'rejected', label: 'مرفوض', icon: XCircle, cls: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200' },
];

const APPROVAL_BADGES: Record<string, { label: string; cls: string }> = {
  pending: { label: 'بانتظار الموافقة', cls: 'bg-gray-100 text-gray-600' },
  approved: { label: 'تمت الموافقة', cls: 'bg-green-100 text-green-700' },
  needs_edit: { label: 'يحتاج تعديل', cls: 'bg-yellow-100 text-yellow-700' },
  rejected: { label: 'مرفوض', cls: 'bg-red-100 text-red-700' },
};

export default function PartnerDashboard() {
  const { userId, role } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [ads, setAds] = useState<any[]>([]);
  const [reels, setReels] = useState<any[]>([]);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [activeTab, setActiveTab] = useState<'calendar' | 'content' | 'ads' | 'reels' | 'info'>('calendar');
  const [strategies, setStrategies] = useState<any[]>([]);
  const [partnerInfo, setPartnerInfo] = useState<any>(null);
  const [accountManager, setAccountManager] = useState<any>(null);
  const [newStrategy, setNewStrategy] = useState({ title: '', content: '' });
  const [showAddStrategy, setShowAddStrategy] = useState(false);
  const [editingStrategy, setEditingStrategy] = useState<any>(null);
  const [editStrategyForm, setEditStrategyForm] = useState({ title: '', content: '' });

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [showAddTask, setShowAddTask] = useState(false);
  const [showAddAd, setShowAddAd] = useState(false);
  const [showAddReel, setShowAddReel] = useState(false);
  const [selectedDetailItem, setSelectedDetailItem] = useState<any>(null);
  const [detailType, setDetailType] = useState<'task' | 'ad' | 'reel'>('task');

  const [editingItem, setEditingItem] = useState<any>(null);
  const [editType, setEditType] = useState<'task' | 'ad' | 'reel'>('task');

  const [taskForm, setTaskForm] = useState({ title: '', project_id: '', due_date: '', description: '', content_type: '', caption: '', hashtags: '', assigned_to: '', supervisor_id: '', participating_trainees: [] as number[], service_name: '', service_price: '' });
  const [adForm, setAdForm] = useState({ project_id: '', platform: '', budget: '', start_date: '', end_date: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] as number[] });
  const [reelForm, setReelForm] = useState({ project_id: '', title: '', shoot_date: '', publish_date: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] as number[] });

  const [editTaskForm, setEditTaskForm] = useState({ title: '', due_date: '', description: '', content_type: '', caption: '', hashtags: '', assigned_to: '', supervisor_id: '', participating_trainees: [] as number[], service_name: '', service_price: '' });
  const [editAdForm, setEditAdForm] = useState({ platform: '', budget: '', start_date: '', end_date: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] as number[] });
  const [editReelForm, setEditReelForm] = useState({ title: '', shoot_date: '', publish_date: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] as number[] });

  const fetchData = async () => {
    try {
      const [projRes, teamRes] = await Promise.all([
        fetch('/api/projects'),
        fetch('/api/team'),
      ]);
      const allProjects = await projRes.json();
      const allTeam = await teamRes.json();
      setTeamMembers(allTeam.filter((m: any) => m.type !== 'partner'));
      const isAdmin = role === 'admin';
      const myProjects = isAdmin
        ? allProjects.filter((p: any) => p.partner_id != null)
        : allProjects.filter((p: any) => p.partner_id != null && Number(p.partner_id) === Number(userId));
      setProjects(myProjects);

      if (myProjects.length === 0) {
        setTasks([]);
        setAds([]);
        setReels([]);
        setStrategies([]);
        setAccountManager(null);
        setPartnerInfo(null);
        setIsLoading(false);
        return;
      }

      const partner = isAdmin ? null : allTeam.find((m: any) => m.id == userId);
      setPartnerInfo(partner || null);

      const allTasks: any[] = [];
      const allAds: any[] = [];
      const allReels: any[] = [];
      const allStrategies: any[] = [];

      const tasksRes = await fetch('/api/tasks');
      const allTasksData = await tasksRes.json();

      for (const proj of myProjects) {
        const projectTasks = allTasksData.filter((t: any) => t.project_id === proj.id);
        projectTasks.forEach((t: any) => { t._projectTitle = proj.title; });
        allTasks.push(...projectTasks);

        const [adsRes, reelsRes, stratRes] = await Promise.all([
          fetch(`/api/projects/${proj.id}/sponsored-ads`),
          fetch(`/api/projects/${proj.id}/reels-schedule`),
          fetch(`/api/projects/${proj.id}/marketing-strategies`),
        ]);
        const adsData = await adsRes.json();
        const reelsData = await reelsRes.json();
        const stratData = await stratRes.json();
        adsData.forEach((a: any) => { a._projectTitle = proj.title; a._projectId = proj.id; });
        reelsData.forEach((r: any) => { r._projectTitle = proj.title; r._projectId = proj.id; });
        stratData.forEach((s: any) => { s._projectTitle = proj.title; s._projectId = proj.id; });
        allAds.push(...adsData);
        allReels.push(...reelsData);
        allStrategies.push(...stratData);

        if (proj.account_manager_id) {
          const mgr = allTeam.find((m: any) => Number(m.id) === Number(proj.account_manager_id));
          if (mgr) setAccountManager(mgr);
        }
      }

      setTasks(allTasks);
      setAds(allAds);
      setReels(allReels);
      setStrategies(allStrategies);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [userId]);

  const calendarItems = useMemo(() => {
    const items: CalendarItem[] = [];
    tasks.forEach(t => {
      if (t.due_date) items.push({ id: t.id, type: 'task', title: t.title, date: t.due_date, projectId: t.project_id, projectTitle: t._projectTitle || '', client_approval: t.client_approval || 'pending' });
    });
    ads.forEach(a => {
      if (a.start_date) items.push({ id: a.id, type: 'ad', title: a.platform || 'إعلان ممول', date: a.start_date, projectId: a._projectId, projectTitle: a._projectTitle || '', client_approval: a.client_approval || 'pending' });
    });
    reels.forEach(r => {
      if (r.publish_date) items.push({ id: r.id, type: 'reel', title: r.title, date: r.publish_date, projectId: r._projectId || r.project_id, projectTitle: r._projectTitle || '', client_approval: r.client_approval || 'pending' });
    });
    return items;
  }, [tasks, ads, reels]);

  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startPad = (firstDay.getDay() + 1) % 7;
    const days: (number | null)[] = [];
    for (let i = 0; i < startPad; i++) days.push(null);
    for (let d = 1; d <= lastDay.getDate(); d++) days.push(d);
    return days;
  }, [currentMonth]);

  const getItemsForDay = (day: number) => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return calendarItems.filter(item => item.date === dateStr);
  };

  const getSelectedDateItems = () => {
    if (!selectedDate) return [];
    return calendarItems.filter(item => item.date === selectedDate);
  };

  const updateApproval = async (type: 'task' | 'ad' | 'reel', id: number, approval: string) => {
    try {
      let url = '';
      if (type === 'task') url = `/api/tasks/${id}`;
      else if (type === 'ad') url = `/api/sponsored-ads/${id}`;
      else url = `/api/reels-schedule/${id}`;

      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_approval: approval })
      });
      if (!res.ok) throw new Error('Failed');
      setToast({ message: 'تم تحديث حالة الموافقة', type: 'success' });
      await fetchData();
    } catch {
      setToast({ message: 'حدث خطأ أثناء التحديث', type: 'error' });
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...taskForm,
          project_id: parseInt(taskForm.project_id),
          assigned_to: taskForm.assigned_to ? parseInt(taskForm.assigned_to) : undefined,
          supervisor_id: taskForm.supervisor_id ? parseInt(taskForm.supervisor_id) : undefined,
          participating_trainees: taskForm.participating_trainees.length > 0 ? taskForm.participating_trainees : undefined,
          created_by: `partner_${userId}`
        })
      });
      if (!res.ok) throw new Error('Failed');
      setToast({ message: 'تمت إضافة المهمة بنجاح', type: 'success' });
      setShowAddTask(false);
      setTaskForm({ title: '', project_id: '', due_date: '', description: '', content_type: '', caption: '', hashtags: '', assigned_to: '', supervisor_id: '', participating_trainees: [], service_name: '', service_price: '' });
      await fetchData();
    } catch {
      setToast({ message: 'حدث خطأ أثناء إضافة المهمة', type: 'error' });
    }
  };

  const handleAddAd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/projects/${adForm.project_id}/sponsored-ads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: adForm.platform, budget: parseFloat(adForm.budget), start_date: adForm.start_date, end_date: adForm.end_date, notes: adForm.notes, assigned_to: adForm.assigned_to ? parseInt(adForm.assigned_to) : null, supervisor_id: adForm.supervisor_id ? parseInt(adForm.supervisor_id) : null, participating_trainees: adForm.participating_trainees })
      });
      if (!res.ok) throw new Error('Failed');
      setToast({ message: 'تمت إضافة الإعلان بنجاح', type: 'success' });
      setShowAddAd(false);
      setAdForm({ project_id: '', platform: '', budget: '', start_date: '', end_date: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] });
      await fetchData();
    } catch {
      setToast({ message: 'حدث خطأ أثناء إضافة الإعلان', type: 'error' });
    }
  };

  const handleAddReel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/projects/${reelForm.project_id}/reels-schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: reelForm.title, shoot_date: reelForm.shoot_date, publish_date: reelForm.publish_date, notes: reelForm.notes, assigned_to: reelForm.assigned_to ? parseInt(reelForm.assigned_to) : null, supervisor_id: reelForm.supervisor_id ? parseInt(reelForm.supervisor_id) : null, participating_trainees: reelForm.participating_trainees })
      });
      if (!res.ok) throw new Error('Failed');
      setToast({ message: 'تمت إضافة الريلز بنجاح', type: 'success' });
      setShowAddReel(false);
      setReelForm({ project_id: '', title: '', shoot_date: '', publish_date: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] });
      await fetchData();
    } catch {
      setToast({ message: 'حدث خطأ أثناء إضافة الريلز', type: 'error' });
    }
  };

  const openEditTask = (task: any) => {
    setEditType('task');
    setEditingItem(task);
    let parsedTrainees: number[] = [];
    try { if (task.participating_trainees) parsedTrainees = JSON.parse(task.participating_trainees); } catch {}
    setEditTaskForm({ title: task.title || '', due_date: task.due_date || '', description: task.description || '', content_type: task.content_type || '', caption: task.caption || '', hashtags: task.hashtags || '', assigned_to: String(task.assigned_to ?? ''), supervisor_id: String(task.supervisor_id ?? ''), participating_trainees: parsedTrainees, service_name: task.service_name || '', service_price: String(task.service_price ?? '') });
  };

  const openEditAd = (ad: any) => {
    setEditType('ad');
    setEditingItem(ad);
    let adPt: number[] = [];
    try { if (ad.participating_trainees) adPt = JSON.parse(ad.participating_trainees); } catch {}
    setEditAdForm({ platform: ad.platform || '', budget: String(ad.budget ?? ''), start_date: ad.start_date || '', end_date: ad.end_date || '', notes: ad.notes || '', assigned_to: String(ad.assigned_to ?? ''), supervisor_id: String(ad.supervisor_id ?? ''), participating_trainees: adPt });
  };

  const openEditReel = (reel: any) => {
    setEditType('reel');
    setEditingItem(reel);
    let reelPt: number[] = [];
    try { if (reel.participating_trainees) reelPt = JSON.parse(reel.participating_trainees); } catch {}
    setEditReelForm({ title: reel.title || '', shoot_date: reel.shoot_date || '', publish_date: reel.publish_date || '', notes: reel.notes || '', assigned_to: String(reel.assigned_to ?? ''), supervisor_id: String(reel.supervisor_id ?? ''), participating_trainees: reelPt });
  };

  const handleEditTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/tasks/${editingItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...editTaskForm,
          assigned_to: editTaskForm.assigned_to ? parseInt(editTaskForm.assigned_to) : undefined,
          supervisor_id: editTaskForm.supervisor_id ? parseInt(editTaskForm.supervisor_id) : undefined,
          participating_trainees: editTaskForm.participating_trainees,
        })
      });
      if (!res.ok) throw new Error('Failed');
      setToast({ message: 'تم تعديل المهمة بنجاح', type: 'success' });
      setEditingItem(null);
      await fetchData();
    } catch {
      setToast({ message: 'حدث خطأ أثناء تعديل المهمة', type: 'error' });
    }
  };

  const handleEditAd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/sponsored-ads/${editingItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...editAdForm, budget: parseFloat(editAdForm.budget), assigned_to: editAdForm.assigned_to ? parseInt(editAdForm.assigned_to) : null, supervisor_id: editAdForm.supervisor_id ? parseInt(editAdForm.supervisor_id) : null })
      });
      if (!res.ok) throw new Error('Failed');
      setToast({ message: 'تم تعديل الإعلان بنجاح', type: 'success' });
      setEditingItem(null);
      await fetchData();
    } catch {
      setToast({ message: 'حدث خطأ أثناء تعديل الإعلان', type: 'error' });
    }
  };

  const handleEditReel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/reels-schedule/${editingItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...editReelForm, assigned_to: editReelForm.assigned_to ? parseInt(editReelForm.assigned_to) : null, supervisor_id: editReelForm.supervisor_id ? parseInt(editReelForm.supervisor_id) : null })
      });
      if (!res.ok) throw new Error('Failed');
      setToast({ message: 'تم تعديل الريلز بنجاح', type: 'success' });
      setEditingItem(null);
      await fetchData();
    } catch {
      setToast({ message: 'حدث خطأ أثناء تعديل الريلز', type: 'error' });
    }
  };

  const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const dayNames = ['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];

  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));

  const typeConfig = {
    task: { label: 'مهمة', icon: ListChecks, color: 'bg-blue-500', lightColor: 'bg-blue-100 text-blue-700' },
    ad: { label: 'إعلان ممول', icon: Megaphone, color: 'bg-purple-500', lightColor: 'bg-purple-100 text-purple-700' },
    reel: { label: 'ريلز / فيديو', icon: Video, color: 'bg-pink-500', lightColor: 'bg-pink-100 text-pink-700' },
  };

  if (isLoading) return <LoadingSpinner />;

  const tabs = [
    { key: 'info' as const, label: 'معلومات العميل', icon: Info },
    { key: 'calendar' as const, label: 'التقويم', icon: Calendar },
    { key: 'content' as const, label: 'خطة المحتوى', icon: FileText },
    { key: 'ads' as const, label: 'إعلانات ممولة', icon: Megaphone },
    { key: 'reels' as const, label: 'ريلز وفيديو', icon: Video },
  ];

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Briefcase className="w-6 h-6 text-indigo-600" />
          بوابة الشركاء
        </h2>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="المشاريع" value={projects.length} icon={Briefcase} color="bg-indigo-500" />
        <StatCard label="المهام" value={tasks.length} icon={ListChecks} color="bg-blue-500" />
        <StatCard label="الإعلانات" value={ads.length} icon={Megaphone} color="bg-purple-500" />
        <StatCard label="الريلز" value={reels.length} icon={Video} color="bg-pink-500" />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex border-b border-gray-200 overflow-x-auto">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition-colors",
                activeTab === tab.key
                  ? "border-indigo-600 text-indigo-600 bg-indigo-50/50"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50"
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-4 md:p-5">
          {activeTab === 'info' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-gradient-to-br from-indigo-50 to-white rounded-xl border border-indigo-100 p-5">
                  <h3 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
                    <User className="w-5 h-5 text-indigo-600" />
                    بيانات العميل
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-medium text-gray-500">اسم العميل</p>
                      <p className="text-sm font-bold text-gray-900 mt-0.5">{partnerInfo?.name || '—'}</p>
                    </div>
                    {partnerInfo?.role && (
                      <div>
                        <p className="text-xs font-medium text-gray-500">المجال / التخصص</p>
                        <p className="text-sm text-gray-900 mt-0.5">{partnerInfo.role}</p>
                      </div>
                    )}
                    {partnerInfo?.phone && (
                      <div>
                        <p className="text-xs font-medium text-gray-500">رقم التواصل</p>
                        <p className="text-sm text-gray-900 mt-0.5" dir="ltr">{partnerInfo.phone}</p>
                      </div>
                    )}
                    {partnerInfo?.description && (
                      <div>
                        <p className="text-xs font-medium text-gray-500">وصف العميل / طبيعة النشاط</p>
                        <p className="text-sm text-gray-700 mt-0.5 bg-white rounded-lg p-3 border border-gray-100 leading-relaxed whitespace-pre-wrap">{partnerInfo.description}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-gradient-to-br from-emerald-50 to-white rounded-xl border border-emerald-100 p-5">
                  <h3 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-emerald-600" />
                    إدارة الحساب
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-medium text-gray-500">اكاونت مانيجر / المسؤول عن المتابعة</p>
                      {accountManager ? (
                        <div className="flex items-center gap-3 mt-1 bg-white rounded-lg p-3 border border-gray-100">
                          <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm">
                            {accountManager.name?.charAt(0) || '؟'}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-gray-900">{accountManager.name}</p>
                            {accountManager.role && <p className="text-xs text-gray-500">{accountManager.role}</p>}
                            {accountManager.phone && <p className="text-xs text-gray-500" dir="ltr">{accountManager.phone}</p>}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-400 mt-1">لم يتم تعيين مسؤول متابعة بعد</p>
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500">المشاريع النشطة</p>
                      <div className="space-y-1.5 mt-1">
                        {projects.map(p => (
                          <div key={p.id} className="bg-white rounded-lg p-2.5 border border-gray-100 flex items-center justify-between">
                            <div>
                              <p className="text-sm font-medium text-gray-900">{p.title}</p>
                              <p className="text-[11px] text-gray-500">{p.type === 'wedding' ? 'أعراس' : p.type === 'content' ? 'محتوى' : p.type === 'commercial' ? 'تجاري' : p.type === 'charity' ? 'خيري' : p.type}</p>
                            </div>
                            <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold",
                              p.status === 'completed' ? 'bg-green-100 text-green-700' :
                              p.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
                              'bg-gray-100 text-gray-600'
                            )}>
                              {p.status === 'completed' ? 'مكتمل' : p.status === 'in_progress' ? 'جاري' : 'معلق'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    {projects[0]?.partner_package && (
                      <div>
                        <p className="text-xs font-medium text-gray-500">الباقة</p>
                        <p className="text-sm text-gray-900 mt-0.5">{projects[0].partner_package}</p>
                      </div>
                    )}
                    {projects[0]?.partner_policy && (
                      <div>
                        <p className="text-xs font-medium text-gray-500">سياسة الشراكة</p>
                        <p className="text-sm text-gray-700 mt-0.5 bg-white rounded-lg p-3 border border-gray-100 leading-relaxed whitespace-pre-wrap">{projects[0].partner_policy}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-br from-purple-50 to-white rounded-xl border border-purple-100 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <Target className="w-5 h-5 text-purple-600" />
                    استراتيجية التسويق
                  </h3>
                  <button
                    onClick={() => setShowAddStrategy(true)}
                    className="flex items-center gap-1.5 bg-purple-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-purple-700 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> إضافة استراتيجية
                  </button>
                </div>
                {strategies.length === 0 ? (
                  <div className="text-center py-8">
                    <Target className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                    <p className="text-gray-500 text-sm">لا توجد استراتيجيات مسجلة بعد</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {strategies.map(s => (
                      <div key={s.id} className="bg-white rounded-lg p-4 border border-gray-100 hover:shadow-sm transition-shadow">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1">
                            <h4 className="text-sm font-bold text-gray-900 mb-1">{s.title}</h4>
                            {s.content && <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">{s.content}</p>}
                            <p className="text-[11px] text-gray-400 mt-2">{s._projectTitle} {s.created_at ? `• ${s.created_at.split('T')[0]}` : ''}</p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                setEditingStrategy(s);
                                setEditStrategyForm({ title: s.title, content: s.content || '' });
                              }}
                              className="text-gray-400 hover:text-indigo-600 transition-colors p-1"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={async () => {
                                try {
                                  const res = await fetch(`/api/marketing-strategies/${s.id}`, { method: 'DELETE' });
                                  if (!res.ok) throw new Error('Failed');
                                  setToast({ message: 'تم حذف الاستراتيجية', type: 'success' });
                                  await fetchData();
                                } catch { setToast({ message: 'حدث خطأ', type: 'error' }); }
                              }}
                              className="text-gray-400 hover:text-red-500 transition-colors p-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-gradient-to-br from-amber-50 to-white rounded-xl border border-amber-100 p-5">
                <h3 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-amber-600" />
                  الحملات الفعّالة
                </h3>
                {(() => {
                  const today = new Date().toISOString().split('T')[0];
                  const activeAds = ads.filter(a => {
                    if (a.start_date && a.start_date > today) return false;
                    if (a.end_date && a.end_date < today) return false;
                    return true;
                  });
                  if (activeAds.length === 0) return (
                    <div className="text-center py-8">
                      <Megaphone className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                      <p className="text-gray-500 text-sm">لا توجد حملات فعّالة حالياً</p>
                    </div>
                  );
                  return (
                    <div className="space-y-2">
                      {activeAds.map(a => (
                        <div key={a.id} className="bg-white rounded-lg p-3 border border-gray-100 flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                              <Megaphone className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="text-sm font-medium text-gray-900">{a.platform || 'إعلان ممول'}</p>
                              <p className="text-[11px] text-gray-500">{a._projectTitle} • {a.start_date}{a.end_date ? ` → ${a.end_date}` : ''}</p>
                            </div>
                          </div>
                          <div className="text-left">
                            {a.budget > 0 && <p className="text-sm font-bold text-amber-700">{Number(a.budget).toLocaleString()} ₪</p>}
                            <ApprovalBadge approval={a.client_approval || 'pending'} />
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {activeTab === 'calendar' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between mb-2">
                <button onClick={nextMonth} className="p-1.5 hover:bg-gray-100 rounded-lg"><ChevronRight className="w-4 h-4" /></button>
                <h3 className="text-sm font-bold text-gray-900">
                  {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
                </h3>
                <button onClick={prevMonth} className="p-1.5 hover:bg-gray-100 rounded-lg"><ChevronLeft className="w-4 h-4" /></button>
              </div>

              <div className="grid grid-cols-7 gap-0.5">
                {dayNames.map(day => (
                  <div key={day} className="text-center text-[10px] font-bold text-gray-400 py-1">{day}</div>
                ))}
                {calendarDays.map((day, i) => {
                  if (day === null) return <div key={`pad-${i}`} className="h-14" />;
                  const dayItems = getItemsForDay(day);
                  const dateStr = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const isSelected = selectedDate === dateStr;
                  const isToday = dateStr === new Date().toISOString().slice(0, 10);
                  return (
                    <button
                      key={day}
                      onClick={() => setSelectedDate(isSelected ? null : dateStr)}
                      className={cn(
                        "h-14 border rounded p-0.5 text-right flex flex-col transition-all",
                        isSelected ? "border-indigo-400 bg-indigo-50 ring-1 ring-indigo-200" :
                        isToday ? "border-indigo-200 bg-indigo-50/30" :
                        "border-gray-100 hover:border-gray-300 hover:bg-gray-50"
                      )}
                    >
                      <span className={cn(
                        "text-[10px] font-bold w-5 h-5 flex items-center justify-center rounded-full mx-auto",
                        isToday ? "bg-indigo-600 text-white" : "text-gray-600"
                      )}>{day}</span>
                      <div className="flex-1 flex flex-col gap-px overflow-hidden">
                        {dayItems.slice(0, 2).map(item => {
                          const itemColor = item.client_approval === 'rejected' ? 'bg-red-500' :
                            item.client_approval === 'needs_edit' ? 'bg-amber-500' :
                            typeConfig[item.type].color;
                          return (
                            <div key={`${item.type}-${item.id}`} className={cn("text-[7px] md:text-[8px] px-0.5 rounded truncate text-white font-medium leading-tight", itemColor)}>
                              {item.title}
                            </div>
                          );
                        })}
                        {dayItems.length > 2 && (
                          <span className="text-[7px] text-gray-400 text-center">+{dayItems.length - 2}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 text-[10px] text-gray-400 pt-1 flex-wrap">
                <span className="flex items-center gap-1"><span className="w-2 h-2 bg-blue-500 rounded" /> مهام</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 bg-purple-500 rounded" /> إعلانات</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 bg-pink-500 rounded" /> ريلز</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 bg-red-500 rounded" /> مرفوض</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 bg-amber-500 rounded" /> يحتاج تعديل</span>
              </div>

              {selectedDate && (
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-200">
                  <h4 className="font-bold text-gray-900 mb-2 flex items-center gap-2 text-sm">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    {selectedDate}
                  </h4>
                  <button
                    onClick={() => {
                      const defaultProjectId = projects.length === 1 ? projects[0].id.toString() : '';
                      setTaskForm({ ...taskForm, project_id: defaultProjectId, due_date: selectedDate || '', caption: '', hashtags: '', assigned_to: '', supervisor_id: '', participating_trainees: [], service_name: '', service_price: '' });
                      setShowAddTask(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-indigo-50 text-indigo-600 border border-dashed border-indigo-300 rounded-lg py-2 text-sm font-medium hover:bg-indigo-100 transition-colors mb-1"
                  >
                    <Plus className="w-4 h-4" /> إضافة مهمة
                  </button>
                  <button
                    onClick={() => {
                      const defaultProjectId = projects.length === 1 ? projects[0].id.toString() : '';
                      setAdForm({ ...adForm, project_id: defaultProjectId, start_date: selectedDate || '', end_date: '', platform: '', budget: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] });
                      setShowAddAd(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-purple-50 text-purple-600 border border-dashed border-purple-300 rounded-lg py-2 text-sm font-medium hover:bg-purple-100 transition-colors mb-1"
                  >
                    <Plus className="w-4 h-4" /> إضافة إعلان ممول
                  </button>
                  <button
                    onClick={() => {
                      const defaultProjectId = projects.length === 1 ? projects[0].id.toString() : '';
                      setReelForm({ ...reelForm, project_id: defaultProjectId, publish_date: selectedDate || '', shoot_date: '', title: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] });
                      setShowAddReel(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-pink-50 text-pink-600 border border-dashed border-pink-300 rounded-lg py-2 text-sm font-medium hover:bg-pink-100 transition-colors mb-2"
                  >
                    <Plus className="w-4 h-4" /> إضافة ريلز
                  </button>
                  {getSelectedDateItems().length === 0 ? (
                    <p className="text-gray-500 text-sm text-center py-3">لا توجد عناصر في هذا اليوم</p>
                  ) : (
                    <div className="space-y-2">
                      {getSelectedDateItems().map(item => {
                        const fullItem = item.type === 'task' ? tasks.find(t => t.id === item.id)
                          : item.type === 'ad' ? ads.find(a => a.id === item.id)
                          : reels.find(r => r.id === item.id);
                        return (
                          <CalendarItemCard
                            key={`${item.type}-${item.id}`}
                            item={item}
                            typeConfig={typeConfig}
                            onApprove={(approval) => updateApproval(item.type, item.id, approval)}
                            onEdit={() => {
                              if (!fullItem) return;
                              if (item.type === 'task') openEditTask(fullItem);
                              else if (item.type === 'ad') openEditAd(fullItem);
                              else openEditReel(fullItem);
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'content' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-gray-900">خطة المحتوى والمهام</h3>
                <button onClick={() => {
                  const defaultProjectId = projects.length === 1 ? projects[0].id.toString() : '';
                  setTaskForm({ ...taskForm, project_id: defaultProjectId, due_date: '', caption: '', hashtags: '', assigned_to: '', supervisor_id: '', participating_trainees: [], service_name: '', service_price: '' });
                  setShowAddTask(true);
                }} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 text-sm">
                  <Plus className="w-4 h-4" /> إضافة مهمة
                </button>
              </div>
              {tasks.length === 0 ? (
                <EmptyState icon={FileText} text="لا توجد مهام حالياً" />
              ) : (
                <div className="space-y-3">
                  {tasks.map(task => (
                    <ItemCard
                      key={task.id}
                      type="task"
                      title={task.title}
                      subtitle={task._projectTitle}
                      date={task.due_date}
                      approval={task.client_approval || 'pending'}
                      onApprove={(v) => updateApproval('task', task.id, v)}
                      onView={() => { setSelectedDetailItem(task); setDetailType('task'); }}
                      onEdit={() => openEditTask(task)}
                      extra={task.description}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'ads' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-gray-900">الإعلانات الممولة</h3>
                <button onClick={() => {
                  const defaultProjectId = projects.length === 1 ? projects[0].id.toString() : '';
                  setAdForm({ ...adForm, project_id: defaultProjectId, platform: '', budget: '', start_date: '', end_date: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] });
                  setShowAddAd(true);
                }} className="flex items-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 text-sm">
                  <Plus className="w-4 h-4" /> إضافة إعلان
                </button>
              </div>
              {ads.length === 0 ? (
                <EmptyState icon={Megaphone} text="لا توجد إعلانات ممولة حالياً" />
              ) : (
                <div className="space-y-3">
                  {ads.map(ad => (
                    <ItemCard
                      key={ad.id}
                      type="ad"
                      title={`${ad.platform || 'إعلان'} - ${ad._projectTitle}`}
                      subtitle={`الميزانية: ${ad.budget || 0} ₪`}
                      date={ad.start_date}
                      dateTo={ad.end_date}
                      approval={ad.client_approval || 'pending'}
                      onApprove={(v) => updateApproval('ad', ad.id, v)}
                      onView={() => { setSelectedDetailItem(ad); setDetailType('ad'); }}
                      onEdit={() => openEditAd(ad)}
                      extra={ad.notes}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reels' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-gray-900">ريلز وفيديو</h3>
                <button onClick={() => {
                  const defaultProjectId = projects.length === 1 ? projects[0].id.toString() : '';
                  setReelForm({ ...reelForm, project_id: defaultProjectId, title: '', shoot_date: '', publish_date: '', notes: '', assigned_to: '', supervisor_id: '', participating_trainees: [] });
                  setShowAddReel(true);
                }} className="flex items-center gap-2 bg-pink-600 text-white px-4 py-2 rounded-lg hover:bg-pink-700 text-sm">
                  <Plus className="w-4 h-4" /> إضافة ريلز
                </button>
              </div>
              {reels.length === 0 ? (
                <EmptyState icon={Video} text="لا توجد ريلز أو فيديوهات حالياً" />
              ) : (
                <div className="space-y-3">
                  {reels.map(reel => (
                    <ItemCard
                      key={reel.id}
                      type="reel"
                      title={reel.title}
                      subtitle={reel._projectTitle}
                      date={reel.publish_date}
                      approval={reel.client_approval || 'pending'}
                      onApprove={(v) => updateApproval('reel', reel.id, v)}
                      onView={() => { setSelectedDetailItem(reel); setDetailType('reel'); }}
                      onEdit={() => openEditReel(reel)}
                      extra={reel.notes}
                      shootDate={reel.shoot_date}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showAddStrategy && (
        <Modal title="إضافة استراتيجية تسويق" onClose={() => { setShowAddStrategy(false); setNewStrategy({ title: '', content: '' }); }}>
          <form onSubmit={async (e) => {
            e.preventDefault();
            const sel = document.getElementById('strat-proj') as HTMLSelectElement | null;
            const projId = sel ? parseInt(sel.value) : projects[0]?.id;
            if (!projId) return;
            try {
              const res = await fetch(`/api/projects/${projId}/marketing-strategies`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: newStrategy.title, content: newStrategy.content })
              });
              if (!res.ok) throw new Error('Failed');
              setToast({ message: 'تمت إضافة الاستراتيجية بنجاح', type: 'success' });
              setShowAddStrategy(false);
              setNewStrategy({ title: '', content: '' });
              await fetchData();
            } catch { setToast({ message: 'حدث خطأ', type: 'error' }); }
          }} className="space-y-4">
            {projects.length > 1 && (
              <FormField label="المشروع">
                <select className="form-input" id="strat-proj">
                  {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </FormField>
            )}
            <FormField label="عنوان الاستراتيجية">
              <input required className="form-input" value={newStrategy.title} onChange={e => setNewStrategy({...newStrategy, title: e.target.value})} />
            </FormField>
            <FormField label="تفاصيل الاستراتيجية">
              <textarea className="form-input min-h-[120px]" value={newStrategy.content} onChange={e => setNewStrategy({...newStrategy, content: e.target.value})} placeholder="وصف الاستراتيجية التسويقية، الأهداف، القنوات، الجمهور المستهدف..." />
            </FormField>
            <ModalButtons onCancel={() => { setShowAddStrategy(false); setNewStrategy({ title: '', content: '' }); }} submitLabel="إضافة" />
          </form>
        </Modal>
      )}

      {editingStrategy && (
        <Modal title="تعديل الاستراتيجية" onClose={() => setEditingStrategy(null)}>
          <form onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await fetch(`/api/marketing-strategies/${editingStrategy.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: editStrategyForm.title, content: editStrategyForm.content })
              });
              if (!res.ok) throw new Error('Failed');
              setToast({ message: 'تم تعديل الاستراتيجية بنجاح', type: 'success' });
              setEditingStrategy(null);
              await fetchData();
            } catch { setToast({ message: 'حدث خطأ', type: 'error' }); }
          }} className="space-y-4">
            <FormField label="عنوان الاستراتيجية">
              <input required className="form-input" value={editStrategyForm.title} onChange={e => setEditStrategyForm({...editStrategyForm, title: e.target.value})} />
            </FormField>
            <FormField label="تفاصيل الاستراتيجية">
              <textarea className="form-input min-h-[120px]" value={editStrategyForm.content} onChange={e => setEditStrategyForm({...editStrategyForm, content: e.target.value})} placeholder="وصف الاستراتيجية التسويقية، الأهداف، القنوات، الجمهور المستهدف..." />
            </FormField>
            <ModalButtons onCancel={() => setEditingStrategy(null)} submitLabel="حفظ التعديلات" />
          </form>
        </Modal>
      )}

      {showAddTask && (
        <Modal title="إضافة مهمة جديدة" onClose={() => setShowAddTask(false)}>
          <form onSubmit={handleAddTask} className="space-y-4">
            <FormField label="المشروع">
              <select required className="form-input" value={taskForm.project_id} onChange={e => setTaskForm({...taskForm, project_id: e.target.value})}>
                <option value="">اختر المشروع</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </FormField>
            <FormField label="عنوان المهمة">
              <input type="text" required className="form-input" value={taskForm.title} onChange={e => setTaskForm({...taskForm, title: e.target.value})} />
            </FormField>
            <FormField label="نوع المحتوى">
              <select className="form-input" value={taskForm.content_type} onChange={e => setTaskForm({...taskForm, content_type: e.target.value})}>
                <option value="">اختر النوع</option>
                <option value="post">منشور</option>
                <option value="story">ستوري</option>
                <option value="reel">ريلز</option>
                <option value="carousel">كاروسيل</option>
                <option value="video">فيديو</option>
                <option value="design">تصميم</option>
              </select>
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="الموظف المنفذ">
                <select className="form-input" value={taskForm.assigned_to} onChange={e => setTaskForm({...taskForm, assigned_to: e.target.value, service_name: '', service_price: ''})}>
                  <option value="">اختر الموظف</option>
                  {teamMembers.filter(m => m.type === 'member').map(m => <option key={m.id} value={m.id}>{m.name}{m.contract_type === 'piecework' ? ' (قطعة)' : ''}</option>)}
                </select>
              </FormField>
              {(() => {
                const sel = teamMembers.find(m => String(m.id) === String(taskForm.assigned_to));
                if (!sel || sel.contract_type !== 'piecework') return null;
                let svcs: any[] = [];
                try { if (sel.services) svcs = JSON.parse(sel.services); } catch {}
                if (svcs.length === 0) return null;
                return (
                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="الخدمة">
                      <select className="form-input" value={taskForm.service_name} onChange={e => {
                        const svc = svcs.find((s: any) => s.name === e.target.value);
                        setTaskForm({...taskForm, service_name: e.target.value, service_price: svc ? String(svc.price) : ''});
                      }}>
                        <option value="">اختر الخدمة</option>
                        {svcs.map((s: any, i: number) => <option key={i} value={s.name}>{s.name} — {s.price} ₪</option>)}
                      </select>
                    </FormField>
                    <FormField label="سعر الخدمة">
                      <input type="number" className="form-input bg-gray-50" value={taskForm.service_price} readOnly />
                    </FormField>
                  </div>
                );
              })()}
              <FormField label="المدير المسؤول">
                <select className="form-input" value={taskForm.supervisor_id} onChange={e => setTaskForm({...taskForm, supervisor_id: e.target.value})}>
                  <option value="">اختر المدير</option>
                  {teamMembers.filter(m => m.type === 'admin').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </FormField>
            </div>
            <TraineeCheckboxList
              trainees={teamMembers.filter(m => m.type?.startsWith('trainee'))}
              selected={taskForm.participating_trainees}
              onChange={(ids) => setTaskForm({...taskForm, participating_trainees: ids})}
            />
            <FormField label="تاريخ التسليم">
              <input type="date" className="form-input" value={taskForm.due_date} onChange={e => setTaskForm({...taskForm, due_date: e.target.value})} />
            </FormField>
            <FormField label="الوصف">
              <textarea className="form-input" rows={3} value={taskForm.description} onChange={e => setTaskForm({...taskForm, description: e.target.value})} />
            </FormField>
            <FormField label="الكابشن">
              <textarea className="form-input" rows={3} value={taskForm.caption} onChange={e => setTaskForm({...taskForm, caption: e.target.value})} placeholder="نص الكابشن الذي سيظهر مع المنشور..." />
            </FormField>
            <FormField label="الهاشتاقات">
              <textarea className="form-input" rows={2} value={taskForm.hashtags} onChange={e => setTaskForm({...taskForm, hashtags: e.target.value})} placeholder="#هاشتاق1 #هاشتاق2 #هاشتاق3" />
            </FormField>
            <ModalButtons onCancel={() => setShowAddTask(false)} submitLabel="إضافة المهمة" color="indigo" />
          </form>
        </Modal>
      )}

      {showAddAd && (
        <Modal title="إضافة إعلان ممول" onClose={() => setShowAddAd(false)}>
          <form onSubmit={handleAddAd} className="space-y-4">
            <FormField label="المشروع">
              <select required className="form-input" value={adForm.project_id} onChange={e => setAdForm({...adForm, project_id: e.target.value})}>
                <option value="">اختر المشروع</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </FormField>
            <FormField label="المنصة">
              <select required className="form-input" value={adForm.platform} onChange={e => setAdForm({...adForm, platform: e.target.value})}>
                <option value="">اختر المنصة</option>
                <option value="Instagram">انستغرام</option>
                <option value="Facebook">فيسبوك</option>
                <option value="TikTok">تيك توك</option>
                <option value="Google">جوجل</option>
                <option value="Snapchat">سناب شات</option>
                <option value="YouTube">يوتيوب</option>
                <option value="Twitter">تويتر</option>
              </select>
            </FormField>
            <FormField label="الميزانية (₪)">
              <input type="number" required min="0" className="form-input" value={adForm.budget} onChange={e => setAdForm({...adForm, budget: e.target.value})} />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="تاريخ البدء">
                <input type="date" required className="form-input" value={adForm.start_date} onChange={e => setAdForm({...adForm, start_date: e.target.value})} />
              </FormField>
              <FormField label="تاريخ الانتهاء">
                <input type="date" required className="form-input" value={adForm.end_date} onChange={e => setAdForm({...adForm, end_date: e.target.value})} />
              </FormField>
            </div>
            <FormField label="الموظف المنفذ">
              <select className="form-input" value={adForm.assigned_to} onChange={e => setAdForm({...adForm, assigned_to: e.target.value})}>
                <option value="">اختر الموظف</option>
                {teamMembers.filter(m => m.type === 'member').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </FormField>
            <FormField label="المدير المشرف">
              <select className="form-input" value={adForm.supervisor_id} onChange={e => setAdForm({...adForm, supervisor_id: e.target.value})}>
                <option value="">اختر المدير</option>
                {teamMembers.filter(m => m.type === 'admin').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </FormField>
            <TraineeCheckboxList trainees={teamMembers.filter(m => m.type?.startsWith('trainee'))} selected={adForm.participating_trainees} onChange={ids => setAdForm({...adForm, participating_trainees: ids})} />
            <FormField label="ملاحظات">
              <textarea className="form-input" rows={3} value={adForm.notes} onChange={e => setAdForm({...adForm, notes: e.target.value})} />
            </FormField>
            <ModalButtons onCancel={() => setShowAddAd(false)} submitLabel="إضافة الإعلان" color="purple" />
          </form>
        </Modal>
      )}

      {showAddReel && (
        <Modal title="إضافة ريلز / فيديو" onClose={() => setShowAddReel(false)}>
          <form onSubmit={handleAddReel} className="space-y-4">
            <FormField label="المشروع">
              <select required className="form-input" value={reelForm.project_id} onChange={e => setReelForm({...reelForm, project_id: e.target.value})}>
                <option value="">اختر المشروع</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </FormField>
            <FormField label="عنوان الريلز">
              <input type="text" required className="form-input" value={reelForm.title} onChange={e => setReelForm({...reelForm, title: e.target.value})} />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="تاريخ التصوير">
                <input type="date" className="form-input" value={reelForm.shoot_date} onChange={e => setReelForm({...reelForm, shoot_date: e.target.value})} />
              </FormField>
              <FormField label="تاريخ النشر">
                <input type="date" required className="form-input" value={reelForm.publish_date} onChange={e => setReelForm({...reelForm, publish_date: e.target.value})} />
              </FormField>
            </div>
            <FormField label="الموظف المنفذ">
              <select className="form-input" value={reelForm.assigned_to} onChange={e => setReelForm({...reelForm, assigned_to: e.target.value})}>
                <option value="">اختر الموظف</option>
                {teamMembers.filter(m => m.type === 'member').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </FormField>
            <FormField label="المدير المشرف">
              <select className="form-input" value={reelForm.supervisor_id} onChange={e => setReelForm({...reelForm, supervisor_id: e.target.value})}>
                <option value="">اختر المدير</option>
                {teamMembers.filter(m => m.type === 'admin').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </FormField>
            <TraineeCheckboxList trainees={teamMembers.filter(m => m.type?.startsWith('trainee'))} selected={reelForm.participating_trainees} onChange={ids => setReelForm({...reelForm, participating_trainees: ids})} />
            <FormField label="ملاحظات وتفاصيل التنفيذ">
              <textarea className="form-input" rows={4} value={reelForm.notes} onChange={e => setReelForm({...reelForm, notes: e.target.value})} placeholder="مثل: الموقع، الفكرة، المدة المطلوبة..." />
            </FormField>
            <ModalButtons onCancel={() => setShowAddReel(false)} submitLabel="إضافة الريلز" color="pink" />
          </form>
        </Modal>
      )}

      {editingItem && editType === 'task' && (
        <Modal title="تعديل المهمة" onClose={() => setEditingItem(null)}>
          <form onSubmit={handleEditTask} className="space-y-4">
            <FormField label="عنوان المهمة">
              <input type="text" required className="form-input" value={editTaskForm.title} onChange={e => setEditTaskForm({...editTaskForm, title: e.target.value})} />
            </FormField>
            <FormField label="نوع المحتوى">
              <select className="form-input" value={editTaskForm.content_type} onChange={e => setEditTaskForm({...editTaskForm, content_type: e.target.value})}>
                <option value="">اختر النوع</option>
                <option value="post">منشور</option>
                <option value="story">ستوري</option>
                <option value="reel">ريلز</option>
                <option value="carousel">كاروسيل</option>
                <option value="video">فيديو</option>
                <option value="design">تصميم</option>
              </select>
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="الموظف المنفذ">
                <select className="form-input" value={editTaskForm.assigned_to} onChange={e => setEditTaskForm({...editTaskForm, assigned_to: e.target.value, service_name: '', service_price: ''})}>
                  <option value="">اختر الموظف</option>
                  {teamMembers.filter(m => m.type === 'member').map(m => <option key={m.id} value={m.id}>{m.name}{m.contract_type === 'piecework' ? ' (قطعة)' : ''}</option>)}
                </select>
              </FormField>
              {(() => {
                const sel = teamMembers.find(m => String(m.id) === String(editTaskForm.assigned_to));
                if (!sel || sel.contract_type !== 'piecework') return null;
                let svcs: any[] = [];
                try { if (sel.services) svcs = JSON.parse(sel.services); } catch {}
                if (svcs.length === 0) return null;
                return (
                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="الخدمة">
                      <select className="form-input" value={editTaskForm.service_name} onChange={e => {
                        const svc = svcs.find((s: any) => s.name === e.target.value);
                        setEditTaskForm({...editTaskForm, service_name: e.target.value, service_price: svc ? String(svc.price) : ''});
                      }}>
                        <option value="">اختر الخدمة</option>
                        {svcs.map((s: any, i: number) => <option key={i} value={s.name}>{s.name} — {s.price} ₪</option>)}
                      </select>
                    </FormField>
                    <FormField label="سعر الخدمة">
                      <input type="number" className="form-input bg-gray-50" value={editTaskForm.service_price} readOnly />
                    </FormField>
                  </div>
                );
              })()}
              <FormField label="المدير المسؤول">
                <select className="form-input" value={editTaskForm.supervisor_id} onChange={e => setEditTaskForm({...editTaskForm, supervisor_id: e.target.value})}>
                  <option value="">اختر المدير</option>
                  {teamMembers.filter(m => m.type === 'admin').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </FormField>
            </div>
            <TraineeCheckboxList
              trainees={teamMembers.filter(m => m.type?.startsWith('trainee'))}
              selected={editTaskForm.participating_trainees}
              onChange={(ids) => setEditTaskForm({...editTaskForm, participating_trainees: ids})}
            />
            <FormField label="تاريخ التسليم">
              <input type="date" className="form-input" value={editTaskForm.due_date} onChange={e => setEditTaskForm({...editTaskForm, due_date: e.target.value})} />
            </FormField>
            <FormField label="الوصف">
              <textarea className="form-input" rows={3} value={editTaskForm.description} onChange={e => setEditTaskForm({...editTaskForm, description: e.target.value})} />
            </FormField>
            <FormField label="الكابشن">
              <textarea className="form-input" rows={3} value={editTaskForm.caption} onChange={e => setEditTaskForm({...editTaskForm, caption: e.target.value})} placeholder="نص الكابشن الذي سيظهر مع المنشور..." />
            </FormField>
            <FormField label="الهاشتاقات">
              <textarea className="form-input" rows={2} value={editTaskForm.hashtags} onChange={e => setEditTaskForm({...editTaskForm, hashtags: e.target.value})} placeholder="#هاشتاق1 #هاشتاق2 #هاشتاق3" />
            </FormField>
            <ModalButtons onCancel={() => setEditingItem(null)} submitLabel="حفظ التعديلات" color="indigo" />
          </form>
        </Modal>
      )}

      {editingItem && editType === 'ad' && (
        <Modal title="تعديل الإعلان" onClose={() => setEditingItem(null)}>
          <form onSubmit={handleEditAd} className="space-y-4">
            <FormField label="المنصة">
              <select required className="form-input" value={editAdForm.platform} onChange={e => setEditAdForm({...editAdForm, platform: e.target.value})}>
                <option value="">اختر المنصة</option>
                <option value="Instagram">انستغرام</option>
                <option value="Facebook">فيسبوك</option>
                <option value="TikTok">تيك توك</option>
                <option value="Google">جوجل</option>
                <option value="Snapchat">سناب شات</option>
                <option value="YouTube">يوتيوب</option>
                <option value="Twitter">تويتر</option>
              </select>
            </FormField>
            <FormField label="الميزانية (₪)">
              <input type="number" required min="0" className="form-input" value={editAdForm.budget} onChange={e => setEditAdForm({...editAdForm, budget: e.target.value})} />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="تاريخ البدء">
                <input type="date" required className="form-input" value={editAdForm.start_date} onChange={e => setEditAdForm({...editAdForm, start_date: e.target.value})} />
              </FormField>
              <FormField label="تاريخ الانتهاء">
                <input type="date" required className="form-input" value={editAdForm.end_date} onChange={e => setEditAdForm({...editAdForm, end_date: e.target.value})} />
              </FormField>
            </div>
            <FormField label="الموظف المنفذ">
              <select className="form-input" value={editAdForm.assigned_to} onChange={e => setEditAdForm({...editAdForm, assigned_to: e.target.value})}>
                <option value="">اختر الموظف</option>
                {teamMembers.filter(m => m.type === 'member').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </FormField>
            <FormField label="المدير المشرف">
              <select className="form-input" value={editAdForm.supervisor_id} onChange={e => setEditAdForm({...editAdForm, supervisor_id: e.target.value})}>
                <option value="">اختر المدير</option>
                {teamMembers.filter(m => m.type === 'admin').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </FormField>
            <TraineeCheckboxList trainees={teamMembers.filter(m => m.type?.startsWith('trainee'))} selected={editAdForm.participating_trainees} onChange={ids => setEditAdForm({...editAdForm, participating_trainees: ids})} />
            <FormField label="ملاحظات">
              <textarea className="form-input" rows={3} value={editAdForm.notes} onChange={e => setEditAdForm({...editAdForm, notes: e.target.value})} />
            </FormField>
            <ModalButtons onCancel={() => setEditingItem(null)} submitLabel="حفظ التعديلات" color="purple" />
          </form>
        </Modal>
      )}

      {editingItem && editType === 'reel' && (
        <Modal title="تعديل الريلز" onClose={() => setEditingItem(null)}>
          <form onSubmit={handleEditReel} className="space-y-4">
            <FormField label="عنوان الريلز">
              <input type="text" required className="form-input" value={editReelForm.title} onChange={e => setEditReelForm({...editReelForm, title: e.target.value})} />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="تاريخ التصوير">
                <input type="date" className="form-input" value={editReelForm.shoot_date} onChange={e => setEditReelForm({...editReelForm, shoot_date: e.target.value})} />
              </FormField>
              <FormField label="تاريخ النشر">
                <input type="date" required className="form-input" value={editReelForm.publish_date} onChange={e => setEditReelForm({...editReelForm, publish_date: e.target.value})} />
              </FormField>
            </div>
            <FormField label="الموظف المنفذ">
              <select className="form-input" value={editReelForm.assigned_to} onChange={e => setEditReelForm({...editReelForm, assigned_to: e.target.value})}>
                <option value="">اختر الموظف</option>
                {teamMembers.filter(m => m.type === 'member').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </FormField>
            <FormField label="المدير المشرف">
              <select className="form-input" value={editReelForm.supervisor_id} onChange={e => setEditReelForm({...editReelForm, supervisor_id: e.target.value})}>
                <option value="">اختر المدير</option>
                {teamMembers.filter(m => m.type === 'admin').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </FormField>
            <TraineeCheckboxList trainees={teamMembers.filter(m => m.type?.startsWith('trainee'))} selected={editReelForm.participating_trainees} onChange={ids => setEditReelForm({...editReelForm, participating_trainees: ids})} />
            <FormField label="ملاحظات وتفاصيل التنفيذ">
              <textarea className="form-input" rows={4} value={editReelForm.notes} onChange={e => setEditReelForm({...editReelForm, notes: e.target.value})} />
            </FormField>
            <ModalButtons onCancel={() => setEditingItem(null)} submitLabel="حفظ التعديلات" color="pink" />
          </form>
        </Modal>
      )}

      {selectedDetailItem && (
        <Modal title={detailType === 'task' ? 'تفاصيل المهمة' : detailType === 'ad' ? 'تفاصيل الإعلان' : 'تفاصيل الريلز'} onClose={() => setSelectedDetailItem(null)}>
          <div className="space-y-4">
            {detailType === 'task' && (
              <>
                <DetailRow label="العنوان" value={selectedDetailItem.title} />
                <DetailRow label="المشروع" value={selectedDetailItem._projectTitle} />
                <DetailRow label="الوصف" value={selectedDetailItem.description} />
                <DetailRow label="تاريخ التسليم" value={selectedDetailItem.due_date} />
                <DetailRow label="الحالة" value={selectedDetailItem.status === 'done' ? 'مكتمل' : selectedDetailItem.status === 'in_progress' ? 'جاري' : 'قيد الانتظار'} />
                <DetailRow label="نوع المحتوى" value={selectedDetailItem.content_type} />
                <DetailRow label="الموظف المنفذ" value={teamMembers.find(m => m.id === selectedDetailItem.assigned_to)?.name} />
                <DetailRow label="المدير المسؤول" value={teamMembers.find(m => m.id === selectedDetailItem.supervisor_id)?.name} />
                {(() => {
                  let pt: number[] = [];
                  try { if (selectedDetailItem.participating_trainees) pt = JSON.parse(selectedDetailItem.participating_trainees); } catch {}
                  const names = pt.map((id: number) => teamMembers.find(m => m.id === id)?.name).filter(Boolean).join('، ');
                  return names ? <DetailRow label="المتدربين المشاركين" value={names} /> : null;
                })()}
                <DetailRow label="الكابشن" value={selectedDetailItem.caption} />
                <DetailRow label="الهاشتاقات" value={selectedDetailItem.hashtags} />
              </>
            )}
            {detailType === 'ad' && (
              <>
                <DetailRow label="المنصة" value={selectedDetailItem.platform} />
                <DetailRow label="المشروع" value={selectedDetailItem._projectTitle} />
                <DetailRow label="الميزانية" value={`${selectedDetailItem.budget || 0} ₪`} />
                <DetailRow label="تاريخ البدء" value={selectedDetailItem.start_date} />
                <DetailRow label="تاريخ الانتهاء" value={selectedDetailItem.end_date} />
                <DetailRow label="الموظف المنفذ" value={teamMembers.find(m => m.id === selectedDetailItem.assigned_to)?.name} />
                <DetailRow label="المدير المشرف" value={teamMembers.find(m => m.id === selectedDetailItem.supervisor_id)?.name} />
                {(() => {
                  let pt: number[] = [];
                  try { if (selectedDetailItem.participating_trainees) pt = JSON.parse(selectedDetailItem.participating_trainees); } catch {}
                  const names = pt.map((id: number) => teamMembers.find(m => m.id === id)?.name).filter(Boolean).join('، ');
                  return names ? <DetailRow label="المتدربين المشاركين" value={names} /> : null;
                })()}
                <DetailRow label="ملاحظات" value={selectedDetailItem.notes} />
              </>
            )}
            {detailType === 'reel' && (
              <>
                <DetailRow label="العنوان" value={selectedDetailItem.title} />
                <DetailRow label="المشروع" value={selectedDetailItem._projectTitle} />
                <DetailRow label="تاريخ التصوير" value={selectedDetailItem.shoot_date} />
                <DetailRow label="تاريخ النشر" value={selectedDetailItem.publish_date} />
                <DetailRow label="الموظف المنفذ" value={teamMembers.find(m => m.id === selectedDetailItem.assigned_to)?.name} />
                <DetailRow label="المدير المشرف" value={teamMembers.find(m => m.id === selectedDetailItem.supervisor_id)?.name} />
                {(() => {
                  let pt: number[] = [];
                  try { if (selectedDetailItem.participating_trainees) pt = JSON.parse(selectedDetailItem.participating_trainees); } catch {}
                  const names = pt.map((id: number) => teamMembers.find(m => m.id === id)?.name).filter(Boolean).join('، ');
                  return names ? <DetailRow label="المتدربين المشاركين" value={names} /> : null;
                })()}
                <DetailRow label="ملاحظات" value={selectedDetailItem.notes} />
              </>
            )}
            <div className="pt-4 border-t border-gray-200">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-medium text-gray-700">حالة الموافقة</p>
                <button
                  onClick={() => {
                    setSelectedDetailItem(null);
                    if (detailType === 'task') openEditTask(selectedDetailItem);
                    else if (detailType === 'ad') openEditAd(selectedDetailItem);
                    else openEditReel(selectedDetailItem);
                  }}
                  className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                >
                  <Pencil className="w-3.5 h-3.5" /> تعديل
                </button>
              </div>
              <ApprovalBadge approval={selectedDetailItem.client_approval || 'pending'} />
              <div className="flex gap-2 mt-3">
                {APPROVAL_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      updateApproval(detailType, selectedDetailItem.id, opt.value);
                      setSelectedDetailItem({ ...selectedDetailItem, client_approval: opt.value });
                    }}
                    className={cn("flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-bold border transition-colors", opt.cls)}
                  >
                    <opt.icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color }: { label: string; value: number; icon: any; color: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3 flex items-center gap-3">
      <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center text-white", color)}>
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <p className="text-xl font-bold text-gray-900">{value}</p>
        <p className="text-[11px] text-gray-500">{label}</p>
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon, text }: { icon: any; text: string }) {
  return (
    <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-200">
      <Icon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
      <p className="text-gray-500">{text}</p>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
      <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {React.Children.map(children, child => {
        if (React.isValidElement(child)) {
          const existing = (child.props as any).className || '';
          if (existing.includes('form-input')) {
            return React.cloneElement(child as React.ReactElement<any>, {
              className: 'w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white'
            });
          }
        }
        return child;
      })}
    </div>
  );
}

function ModalButtons({ onCancel, submitLabel, color }: { onCancel: () => void; submitLabel: string; color: string }) {
  const colorMap: Record<string, string> = {
    indigo: 'bg-indigo-600 hover:bg-indigo-700',
    purple: 'bg-purple-600 hover:bg-purple-700',
    pink: 'bg-pink-600 hover:bg-pink-700',
  };
  return (
    <div className="flex justify-end gap-3 pt-2">
      <button type="button" onClick={onCancel} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">إلغاء</button>
      <button type="submit" className={cn("px-4 py-2 text-white rounded-lg transition-colors", colorMap[color] || colorMap.indigo)}>{submitLabel}</button>
    </div>
  );
}

function ApprovalBadge({ approval }: { approval: string }) {
  const badge = APPROVAL_BADGES[approval] || APPROVAL_BADGES.pending;
  return <span className={cn("px-3 py-1 rounded-full text-xs font-bold", badge.cls)}>{badge.label}</span>;
}

function ItemCard({ type, title, subtitle, date, dateTo, approval, onApprove, onView, onEdit, extra, shootDate }: {
  type: 'task' | 'ad' | 'reel'; title: string; subtitle: string; date?: string; dateTo?: string;
  approval: string; onApprove: (v: string) => void; onView: () => void; onEdit: () => void; extra?: string; shootDate?: string;
}) {
  const typeConfig = {
    task: { icon: ListChecks, color: 'border-r-blue-500' },
    ad: { icon: Megaphone, color: 'border-r-purple-500' },
    reel: { icon: Video, color: 'border-r-pink-500' },
  };
  const config = typeConfig[type];

  return (
    <div className={cn("bg-white border border-gray-200 rounded-xl p-4 border-r-4 hover:shadow-md transition-shadow", config.color)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <config.icon className="w-4 h-4 text-gray-400 shrink-0" />
            <h4 className="font-bold text-gray-900 truncate">{title}</h4>
          </div>
          <p className="text-xs text-gray-500 mb-2">{subtitle}</p>
          {extra && <p className="text-xs text-gray-600 bg-gray-50 rounded-lg p-2 mb-2 line-clamp-2">{extra}</p>}
          <div className="flex items-center gap-3 text-xs text-gray-500">
            {date && (
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {dateTo ? `${date} → ${dateTo}` : date}
              </span>
            )}
            {shootDate && (
              <span className="flex items-center gap-1">
                <Video className="w-3 h-3" /> تصوير: {shootDate}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          <ApprovalBadge approval={approval} />
          <div className="flex items-center gap-2">
            <button onClick={onEdit} className="text-xs text-amber-600 hover:text-amber-800 flex items-center gap-1">
              <Pencil className="w-3.5 h-3.5" /> تعديل
            </button>
            <button onClick={onView} className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" /> تفاصيل
            </button>
          </div>
        </div>
      </div>
      <div className="flex gap-2 mt-3 pt-3 border-t border-gray-100">
        {APPROVAL_OPTIONS.map(opt => (
          <button
            key={opt.value}
            onClick={() => onApprove(opt.value)}
            className={cn(
              "flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors",
              approval === opt.value ? opt.cls + ' ring-2 ring-offset-1' : 'border-gray-200 text-gray-500 hover:bg-gray-50'
            )}
          >
            <opt.icon className="w-3 h-3" />
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function CalendarItemCard({ item, typeConfig, onApprove, onEdit }: { item: CalendarItem; typeConfig: any; onApprove: (v: string) => void; onEdit: () => void }) {
  const config = typeConfig[item.type];
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className={cn("w-6 h-6 rounded flex items-center justify-center text-white", config.color)}>
            <config.icon className="w-3.5 h-3.5" />
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900">{item.title}</p>
            <p className="text-[10px] text-gray-500">{item.projectTitle} • {config.label}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onEdit} className="text-xs text-amber-600 hover:text-amber-800 flex items-center gap-1">
            <Pencil className="w-3 h-3" /> تعديل
          </button>
          <ApprovalBadge approval={item.client_approval} />
        </div>
      </div>
      <div className="flex gap-2">
        {APPROVAL_OPTIONS.map(opt => (
          <button
            key={opt.value}
            onClick={() => onApprove(opt.value)}
            className={cn(
              "flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded text-[10px] font-bold border transition-colors",
              item.client_approval === opt.value ? opt.cls + ' ring-1 ring-offset-1' : 'border-gray-200 text-gray-500 hover:bg-gray-50'
            )}
          >
            <opt.icon className="w-3 h-3" />
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function TraineeCheckboxList({ trainees, selected, onChange }: { trainees: any[]; selected: number[]; onChange: (ids: number[]) => void }) {
  if (trainees.length === 0) return null;
  const toggle = (id: number) => {
    onChange(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);
  };
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">المتدربين المشاركين</label>
      <div className="border border-gray-300 rounded-lg p-3 max-h-36 overflow-y-auto space-y-2 bg-white">
        {trainees.map(t => (
          <label key={t.id} className="flex items-center gap-2 cursor-pointer hover:bg-gray-50 rounded px-1 py-0.5">
            <input
              type="checkbox"
              checked={selected.includes(t.id)}
              onChange={() => toggle(t.id)}
              className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-sm text-gray-800">{t.name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="text-sm text-gray-900 mt-0.5">{value}</p>
    </div>
  );
}
