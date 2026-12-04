import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, RefreshCw, ShieldCheck, Star, BarChart2, ClipboardCheck } from 'lucide-react';
import ConfirmationModal from '@/components/ConfirmationModal';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import Avatar from '@/components/Avatar';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';

export default function Management() {
  const { userId } = useAuth();
  const [team, setTeam] = useState<any[]>([]);
  const [teamStats, setTeamStats] = useState<any[]>([]);
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<any>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [evalTarget, setEvalTarget] = useState<any>(null);
  const [evalForm, setEvalForm] = useState({
    month: new Date().toISOString().slice(0, 7),
    attendance_score: 5,
    deadline_score: 5,
    policy_score: 5,
    teamwork_score: 5,
    development_score: 5,
    property_score: 5,
    notes: ''
  });

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    role: '',
    phone: '',
    type: 'admin',
    contract_type: 'contract',
    salary: '',
    piece_name: '',
    piece_price: '',
    password: '',
    department: 'general',
    username: ''
  });
  // cloud version: login accounts linked to team members
  const cloud = Boolean(import.meta.env.VITE_CLOUD);
  const [accounts, setAccounts] = useState<any[]>([]);
  const loadAccounts = async () => {
    if (!cloud) return;
    try { const eng = await import('../local/engine'); const r = await eng.rpc('oscar_members', {}); setAccounts(Array.isArray(r) ? r : []); } catch { /* offline */ }
  };
  useEffect(() => { loadAccounts(); }, []);
  const accountOf = (teamId: any) => accounts.find((a) => String(a.team_id) === String(teamId));

  const [activeTab, setActiveTab] = useState<'admins' | 'stats' | 'evaluations'>('admins');

  const fetchData = async () => {
    try {
      const [teamRes, statsRes, evalsRes] = await Promise.all([
        fetch('/api/team'),
        fetch('/api/team-stats'),
        fetch('/api/evaluations')
      ]);
      const teamData = await teamRes.json();
      const statsData = await statsRes.json();
      const evalsData = await evalsRes.json();

      setTeam(teamData.filter((m: any) => m.type === 'admin'));
      setTeamStats(statsData);
      setEvaluations(evalsData);
    } catch (error) {
      console.error('Error fetching data:', error);
      setToast({ message: 'حدث خطأ أثناء تحميل البيانات', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchData();
    setIsRefreshing(false);
  };

  const handleOpenModal = (member?: any) => {
    if (member) {
      setEditingMember(member);
      setFormData({
        name: member.name,
        email: member.email || '',
        role: member.role,
        phone: member.phone || '',
        type: 'admin',
        contract_type: member.contract_type || 'contract',
        salary: member.salary || '',
        piece_name: member.piece_name || '',
        piece_price: member.piece_price || '',
        password: '',
        department: member.department || 'general',
        username: ''
      });
    } else {
      setEditingMember(null);
      setFormData({ name: '', email: '', role: '', phone: '', type: 'admin', contract_type: 'contract', salary: '', piece_name: '', piece_price: '', password: '', department: 'general', username: '' });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = { ...formData };
      delete payload.username;
      if (!payload.password && editingMember) delete payload.password;
      const acc = editingMember ? accountOf(editingMember.id) : null;
      if (cloud && !acc && !formData.username) throw new Error('اكتب اسم مستخدم للدخول (بالإنجليزي)');
      if (cloud && !acc && formData.password.length < 6) throw new Error('كلمة المرور 6 أحرف على الأقل');

      if (editingMember) {
        const res = await fetch(`/api/team/${editingMember.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('Failed to update');
      } else {
        // a manager with the same name may already exist from an earlier attempt: reuse it
        const same = team.find((m: any) => (m.name || '').trim() === formData.name.trim());
        if (same) {
          if (cloud && accountOf(same.id)) throw new Error('يوجد مدير بنفس الاسم ولديه حساب دخول');
          const res = await fetch(`/api/team/${same.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          if (!res.ok) throw new Error('تعذّر حفظ بيانات المدير');
          (payload as any)._newId = same.id;
        } else {
          const res = await fetch('/api/team', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || 'تعذّر إضافة المدير'); }
          const created = await res.json().catch(() => ({}));
          (payload as any)._newId = created.id;
          (payload as any)._isNew = true;
        }
      }

      // cloud version: create / update the login account with the chosen management area
      if (cloud) {
        const eng = await import('../local/engine');
        const role = formData.department === 'general' ? 'owner' : 'dept_manager';
        const deps = formData.department === 'general' ? ['weddings', 'academy', 'production'] : [formData.department];
        const teamId = editingMember ? editingMember.id : payload._newId;
        if (acc) {
          await eng.rpc('oscar_update_member', { p_user_id: acc.user_id, p_role: role, p_departments: deps, p_display_name: formData.name });
          if (formData.password) await eng.rpc('oscar_reset_password', { p_user_id: acc.user_id, p_password: formData.password });
        } else {
          try {
            await eng.rpc('oscar_create_member', { p_username: formData.username, p_display_name: formData.name, p_password: formData.password, p_role: role, p_departments: deps, p_team_id: teamId ? Number(teamId) : null });
          } catch (e: any) {
            // account not created: undo the new team row so a retry starts clean
            if (payload._isNew && teamId) await fetch(`/api/team/${teamId}`, { method: 'DELETE' }).catch(() => {});
            throw new Error('لم يُنشأ حساب الدخول: ' + (/fetch|network/i.test(e?.message || '') ? 'لا يوجد اتصال بالإنترنت' : (e?.message || 'خطأ غير معروف')));
          }
        }
        await loadAccounts();
      }

      setToast({
        message: editingMember ? 'تم تحديث بيانات المدير بنجاح' : 'تم إضافة المدير بنجاح',
        type: 'success'
      });
      setIsModalOpen(false);
      setEditingMember(null);
      await fetchData();
    } catch (error) {
      console.error('Error saving member:', error);
      let m = (error as any)?.message || '';
      if (/dynamically imported module|Importing a module script failed/i.test(m)) m = 'تم تحديث البرنامج، أعد تحميل الصفحة (Cmd+R) ثم احفظ مرة ثانية';
      setToast({ message: m && !/^Failed to (update|create)$/.test(m) ? m : 'حدث خطأ أثناء حفظ البيانات', type: 'error' });
    }
  };

  const handleDelete = (id: string) => {
    setDeleteId(id);
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (deleteId) {
      try {
        const res = await fetch(`/api/team/${deleteId}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed to delete');
        setToast({ message: 'تم حذف المدير بنجاح', type: 'success' });
        await fetchData();
      } catch (error) {
        console.error('Error deleting member:', error);
        setToast({ message: 'حدث خطأ أثناء حذف العضو', type: 'error' });
      } finally {
        setDeleteId(null);
      }
    }
  };

  const openEvalModal = (member: any) => {
    setEvalTarget(member);
    setEvalForm({
      month: new Date().toISOString().slice(0, 7),
      attendance_score: 5,
      deadline_score: 5,
      policy_score: 5,
      teamwork_score: 5,
      development_score: 5,
      property_score: 5,
      notes: ''
    });
    setEvalModalOpen(true);
  };

  const handleEvalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalTarget) return;
    try {
      const res = await fetch('/api/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: evalTarget.id,
          evaluator_id: userId,
          ...evalForm
        })
      });
      if (!res.ok) throw new Error('Failed to save evaluation');
      setToast({ message: 'تم حفظ التقييم بنجاح', type: 'success' });
      setEvalModalOpen(false);
      setEvalTarget(null);
      await fetchData();
    } catch (error) {
      console.error('Error saving evaluation:', error);
      setToast({ message: 'حدث خطأ أثناء حفظ التقييم', type: 'error' });
    }
  };

  const getAvgRating = (stat: any) => {
    return stat.avg_rating ? Number(stat.avg_rating).toFixed(1) : '-';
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
          <ShieldCheck className="w-7 h-7 text-purple-600" />
          الإدارة والمسؤولين
        </h2>
        <div className="flex gap-2">
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-gray-100 rounded-lg transition-all disabled:opacity-50"
            title="تحديث القائمة"
          >
            <RefreshCw className={cn("w-5 h-5", isRefreshing && "animate-spin")} />
          </button>
          {activeTab === 'admins' && (
            <button
              onClick={() => handleOpenModal()}
              className="flex items-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              إضافة مدير
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        <button
          onClick={() => setActiveTab('admins')}
          className={cn(
            "px-4 py-2 rounded-t-lg text-sm font-medium transition-colors",
            activeTab === 'admins' ? 'bg-purple-100 text-purple-700 border-b-2 border-purple-600' : 'text-gray-500 hover:text-gray-700'
          )}
        >
          <ShieldCheck className="w-4 h-4 inline ml-1" />
          المديرين
        </button>
        <button
          onClick={() => setActiveTab('stats')}
          className={cn(
            "px-4 py-2 rounded-t-lg text-sm font-medium transition-colors",
            activeTab === 'stats' ? 'bg-purple-100 text-purple-700 border-b-2 border-purple-600' : 'text-gray-500 hover:text-gray-700'
          )}
        >
          <BarChart2 className="w-4 h-4 inline ml-1" />
          إحصائيات الفريق
        </button>
        <button
          onClick={() => setActiveTab('evaluations')}
          className={cn(
            "px-4 py-2 rounded-t-lg text-sm font-medium transition-colors",
            activeTab === 'evaluations' ? 'bg-purple-100 text-purple-700 border-b-2 border-purple-600' : 'text-gray-500 hover:text-gray-700'
          )}
        >
          <ClipboardCheck className="w-4 h-4 inline ml-1" />
          التقييمات
        </button>
      </div>

      {activeTab === 'admins' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {team.map((member: any) => (
            <div key={member.id} className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex items-center gap-4 relative overflow-hidden group hover:border-purple-200 transition-colors">
              <Avatar
                icon={member.avatar_icon}
                color={member.avatar}
                size="lg"
              />
              <div className="flex-1">
                <h3 className="font-bold text-gray-900 flex items-center gap-2">
                  {member.name}
                  <span className="px-2 py-0.5 text-[10px] rounded-full bg-purple-100 text-purple-700">
                    {({ weddings: 'مدير الأفراح', academy: 'مدير الأكاديمي', production: 'مدير الإنتاج' } as any)[member.department] || 'مدير عام'}
                  </span>
                </h3>
                <p className="text-sm text-gray-500">{member.role}</p>
                <p className="text-xs text-gray-400 mt-1">{member.phone}</p>
                {cloud && (accountOf(member.id)
                  ? <p className="text-[11px] text-gray-400 mt-1" dir="ltr">{accountOf(member.id).username}</p>
                  : <p className="text-[11px] text-amber-600 mt-1">لا يوجد حساب دخول — عدّل لإضافته</p>)}
                {member.salary && (
                  <p className="text-xs font-semibold text-green-600 mt-1">
                    الراتب: {member.salary} شيكل
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => openEvalModal(member)}
                  className="p-1.5 text-gray-400 hover:text-yellow-600 hover:bg-yellow-50 rounded-md transition-colors"
                  title="تقييم"
                >
                  <Star className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleOpenModal(member)}
                  className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                  title="تعديل"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(member.id)}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                  title="حذف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          {team.length === 0 && (
            <div className="col-span-full p-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <p className="text-gray-500 text-sm">لا يوجد مديرين حالياً</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'stats' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {teamStats.map((stat: any) => (
            <div key={stat.id} className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm hover:border-purple-200 transition-colors">
              <div className="flex items-center gap-3 mb-3">
                <Avatar icon={stat.avatar_icon} color={stat.avatar} size="md" />
                <div>
                  <h3 className="font-bold text-gray-900">{stat.name}</h3>
                  <p className="text-xs text-gray-500">{stat.role} · {stat.type === 'admin' ? 'مدير' : stat.type === 'member' ? 'عضو' : stat.type}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-blue-50 rounded-lg p-2">
                  <p className="text-lg font-bold text-blue-700">{stat.total_tasks || 0}</p>
                  <p className="text-[10px] text-blue-600">المهام</p>
                </div>
                <div className="bg-green-50 rounded-lg p-2">
                  <p className="text-lg font-bold text-green-700">{stat.completed_tasks || 0}</p>
                  <p className="text-[10px] text-green-600">مكتملة</p>
                </div>
                <div className="bg-yellow-50 rounded-lg p-2">
                  <p className="text-lg font-bold text-yellow-700">{getAvgRating(stat)}</p>
                  <p className="text-[10px] text-yellow-600">التقييم</p>
                </div>
              </div>
              <div className="mt-2 text-center">
                <p className="text-xs text-gray-400">المشاريع: {stat.projects_count || 0}</p>
              </div>
            </div>
          ))}
          {teamStats.length === 0 && (
            <div className="col-span-full p-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <p className="text-gray-500 text-sm">لا توجد إحصائيات</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'evaluations' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => {
                if (team.length > 0) openEvalModal(team[0]);
              }}
              className="flex items-center gap-2 bg-yellow-500 text-white px-4 py-2 rounded-lg hover:bg-yellow-600 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              تقييم جديد
            </button>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-right px-4 py-3 font-medium text-gray-700">الموظف</th>
                  <th className="text-right px-4 py-3 font-medium text-gray-700">الشهر</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-700">الحضور</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-700">المواعيد</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-700">السياسات</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-700">العمل الجماعي</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-700">التطوير</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-700">الممتلكات</th>
                  <th className="text-center px-4 py-3 font-medium text-gray-700">المعدل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {evaluations.map((ev: any, i: number) => {
                  const avg = (
                    (ev.attendance_score + ev.deadline_score + ev.policy_score +
                      ev.teamwork_score + ev.development_score + ev.property_score) / 6
                  ).toFixed(1);
                  return (
                    <tr key={ev.id || i} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium">{ev.employee_name}</td>
                      <td className="px-4 py-3 text-gray-500">{ev.month}</td>
                      <td className="px-4 py-3 text-center">{ev.attendance_score}</td>
                      <td className="px-4 py-3 text-center">{ev.deadline_score}</td>
                      <td className="px-4 py-3 text-center">{ev.policy_score}</td>
                      <td className="px-4 py-3 text-center">{ev.teamwork_score}</td>
                      <td className="px-4 py-3 text-center">{ev.development_score}</td>
                      <td className="px-4 py-3 text-center">{ev.property_score}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={cn(
                          "px-2 py-0.5 rounded-full text-xs font-bold",
                          Number(avg) >= 7 ? 'bg-green-100 text-green-700' :
                          Number(avg) >= 4 ? 'bg-yellow-100 text-yellow-700' :
                          'bg-red-100 text-red-700'
                        )}>
                          {avg}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {evaluations.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                      لا توجد تقييمات بعد
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold mb-4">{editingMember ? 'تعديل بيانات المدير' : 'إضافة مدير جديد'}</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الاسم</label>
                <input
                  type="text"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">البريد الإلكتروني</label>
                <input
                  type="email"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                  value={formData.email}
                  onChange={e => setFormData({...formData, email: e.target.value})}
                  placeholder="example@studio.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">المسمى الوظيفي</label>
                <input
                  type="text"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                  value={formData.role}
                  onChange={e => setFormData({...formData, role: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">رقم الهاتف</label>
                <input
                  type="text"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                  value={formData.phone}
                  onChange={e => setFormData({...formData, phone: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الراتب الشهري</label>
                <input
                  type="number"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                  value={formData.salary}
                  onChange={e => setFormData({...formData, salary: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الإدارة المسؤول عنها</label>
                <select
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                  value={formData.department}
                  onChange={e => setFormData({...formData, department: e.target.value})}
                >
                  <option value="general">كل الإدارات (صلاحيات كاملة)</option>
                  <option value="weddings">أوسكار الأفراح فقط</option>
                  <option value="academy">أوسكار أكاديمي فقط</option>
                  <option value="production">أوسكار الإنتاج فقط</option>
                </select>
                {formData.department !== 'general' && <p className="text-xs text-gray-500 mt-1">يرى هذا القسم وحساباته فقط، ولا يصل للأقسام الأخرى ولا للحسابات العامة.</p>}
              </div>
              {cloud && !(editingMember && accountOf(editingMember.id)) && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">اسم المستخدم للدخول (إنجليزي)</label>
                  <input
                    type="text" dir="ltr" required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                    value={formData.username}
                    onChange={e => setFormData({...formData, username: e.target.value.replace(/[^a-zA-Z0-9_.-]/g, '')})}
                    placeholder="مثال: academy.ali"
                  />
                </div>
              )}
              {cloud && editingMember && accountOf(editingMember.id) && (
                <p className="text-xs text-gray-500">اسم الدخول: <span dir="ltr" className="font-mono">{accountOf(editingMember.id).username}</span></p>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">كلمة المرور {editingMember && '(اتركها فارغة للإبقاء على الحالية)'}</label>
                <input
                  type="password"
                  required={!editingMember}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                  value={formData.password}
                  onChange={e => setFormData({...formData, password: e.target.value})}
                  placeholder="كلمة مرور الدخول"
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
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-bold"
                >
                  حفظ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {evalModalOpen && evalTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold mb-4">تقييم: {evalTarget.name}</h3>
            <form onSubmit={handleEvalSubmit} className="space-y-4">
              {activeTab === 'evaluations' && team.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">الموظف</label>
                  <select
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-yellow-500"
                    value={evalTarget.id}
                    onChange={e => {
                      const selected = team.find((m: any) => m.id === e.target.value);
                      if (selected) setEvalTarget(selected);
                    }}
                  >
                    {team.map((m: any) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الشهر</label>
                <input
                  type="month"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-yellow-500"
                  value={evalForm.month}
                  onChange={e => setEvalForm({...evalForm, month: e.target.value})}
                />
              </div>
              {[
                { key: 'attendance_score', label: 'الحضور والانضباط' },
                { key: 'deadline_score', label: 'الالتزام بالمواعيد' },
                { key: 'policy_score', label: 'الالتزام بالسياسات' },
                { key: 'teamwork_score', label: 'العمل الجماعي' },
                { key: 'development_score', label: 'التطوير الذاتي' },
                { key: 'property_score', label: 'المحافظة على الممتلكات' }
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {label}: <span className="text-purple-600 font-bold">{(evalForm as any)[key]}/10</span>
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    className="w-full accent-purple-600"
                    value={(evalForm as any)[key]}
                    onChange={e => setEvalForm({...evalForm, [key]: Number(e.target.value)})}
                  />
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ملاحظات</label>
                <textarea
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-yellow-500 h-20"
                  value={evalForm.notes}
                  onChange={e => setEvalForm({...evalForm, notes: e.target.value})}
                />
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setEvalModalOpen(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 font-bold"
                >
                  حفظ التقييم
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={confirmDelete}
        title="حذف المدير"
        message="هل أنت متأكد من حذف هذا المدير؟ سيؤدي ذلك إلى فقدان صلاحيات الوصول الخاصة به."
      />
    </div>
  );
}
