import React, { useEffect, useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { Briefcase, CheckCircle, Clock, DollarSign, Users, TrendingUp, MessageSquare, Target, Flame, Star, Crown, Trophy, ShieldCheck, Footprints, Zap, Heart, Sparkles, Sun, Coins, Gem, Rocket, Download, Upload, Database, RotateCcw, Trash2, Plus, X, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner';
import DepartmentFinance from '../components/DepartmentFinance';
import { GoalProgressControl } from '../components/GoalProgress';
import { useAuth } from '../context/AuthContext';
import { getBadgeById } from '../lib/badges';
import MyWeddingWork from '../components/weddings/MyWeddingWork';

// The main dashboard (studio-wide money) is for the management only.
// Department managers go to their department, team members to their own page.
function homeFor(role: string | null): string | null {
  const cloud = Boolean(import.meta.env.VITE_CLOUD);
  if (role === 'team' || role === 'trainee') return '/team-dashboard';
  if (role === 'partner') return '/partner-dashboard';
  let limitedTo: string | null = null;
  if (cloud) {
    if (localStorage.getItem('oscar_role') === 'dept_manager') {
      try { limitedTo = JSON.parse(localStorage.getItem('oscar_departments') || '[]')[0] || null; } catch { limitedTo = null; }
    }
  } else {
    const d = localStorage.getItem('studio_admin_dept');
    if (d && d !== 'general') limitedTo = d;
  }
  return limitedTo ? `/${limitedTo}` : null;
}

export default function Dashboard() {
  const { role } = useAuth();
  const home = homeFor(role);
  if (home) return <Navigate to={home} replace />;
  return <MainDashboard />;
}

function MainDashboard() {
  const navigate = useNavigate();
  const { userId, role } = useAuth();
  const isAdmin = role === 'admin' || role === 'partner';
  const [loading, setLoading] = useState(true);
  const [streakData, setStreakData] = useState<{ streak_count: number; history: any[] }>({ streak_count: 0, history: [] });
  const [stats, setStats] = useState({
    totalProjects: 0,
    completedTasks: 0,
    totalRevenue: 0,
    teamCount: 0,
  });
  const [recentUpdates, setRecentUpdates] = useState<any[]>([]);
  const [goals, setGoals] = useState<any>(null);
  const [projectsByCategory, setProjectsByCategory] = useState({ wedding: 0, content: 0, commercial: 0, charity: 0 });
  const [monthlyRevenue, setMonthlyRevenue] = useState(0);
  const [monthlyExpenses, setMonthlyExpenses] = useState(0);
  const [monthlyProfit, setMonthlyProfit] = useState(0);
  const [selectedBadges, setSelectedBadges] = useState<any[]>([]);
  const [importLoading, setImportLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [showBackups, setShowBackups] = useState(false);
  const [backups, setBackups] = useState<any[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupLabel, setBackupLabel] = useState('');
  const [cloud, setCloud] = useState<any>(null);
  const [cloudSnaps, setCloudSnaps] = useState<any[]>([]);
  const [cloudBusy, setCloudBusy] = useState(false);

  useEffect(() => {
    fetchData();
    if (userId) {
      fetch(`/api/login-streak/${userId}`)
        .then(res => res.json())
        .then(data => setStreakData({ streak_count: data.streak || 0, history: data.history || [] }))
        .catch(() => {});
      fetch(`/api/badges/${userId}/selected`)
        .then(res => res.json())
        .then(data => setSelectedBadges(Array.isArray(data) ? data : []))
        .catch(() => {});
    }
  }, [userId]);

  const fetchData = async () => {
    try {
      const now = new Date();
      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const [projectsRes, tasksRes, teamRes, updatesRes, goalsRes, monthStatsRes] = await Promise.all([
        fetch('/api/projects'),
        fetch('/api/tasks'),
        fetch('/api/team'),
        fetch('/api/updates/recent'),
        fetch(`/api/goals/${currentMonth}`),
        fetch(`/api/stats/${currentMonth}`),
      ]);

      const projects = await projectsRes.json();
      const tasks = await tasksRes.json();
      const team = await teamRes.json();
      const updates = await updatesRes.json();
      const goalsData = await goalsRes.json();
      const monthStats = await monthStatsRes.json();

      const totalRevenue = projects.reduce((sum: number, p: any) => sum + Number(p.budget || 0), 0);
      const completedTasks = tasks.filter((t: any) => t.status === 'done').length;

      const catCounts = { wedding: 0, content: 0, commercial: 0, charity: 0 };
      const monthlyProjects = projects.filter((p: any) => p.date && p.date.startsWith(currentMonth));
      monthlyProjects.forEach((p: any) => {
        if (p.type === 'wedding') catCounts.wedding++;
        else if (p.type === 'content') catCounts.content++;
        else if (p.type === 'commercial') catCounts.commercial++;
        else if (p.type === 'charity') catCounts.charity++;
      });
      setProjectsByCategory(catCounts);
      setMonthlyRevenue(monthStats.revenue || 0);
      setMonthlyExpenses(monthStats.expenses || 0);
      setMonthlyProfit(monthStats.profit || 0);

      setStats({
        totalProjects: projects.length,
        completedTasks,
        totalRevenue,
        teamCount: team.length,
      });

      if (goalsData && goalsData.month) {
        setGoals(goalsData);
      }

      setRecentUpdates(updates);
    } catch (err) {
      console.error('Failed to fetch dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const res = await fetch('/api/export-data');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `studio_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setToast({ message: 'تم تصدير البيانات بنجاح', type: 'success' });
    } catch {
      setToast({ message: 'حدث خطأ أثناء تصدير البيانات', type: 'error' });
    }
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e: any) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const confirmed = window.confirm('تحذير: سيتم استبدال جميع البيانات الحالية بالبيانات المستوردة. هل أنت متأكد؟');
      if (!confirmed) return;
      setImportLoading(true);
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data || typeof data !== 'object') throw new Error('Invalid format');
        const res = await fetch('/api/import-data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: text
        });
        if (!res.ok) throw new Error('Import failed');
        setToast({ message: 'تم استيراد البيانات بنجاح', type: 'success' });
        await fetchData();
      } catch {
        setToast({ message: 'حدث خطأ أثناء استيراد البيانات. تأكد من صحة الملف', type: 'error' });
      } finally {
        setImportLoading(false);
      }
    };
    input.click();
  };

  const fetchBackups = async () => {
    setBackupsLoading(true);
    try {
      const res = await fetch('/api/backups');
      const data = await res.json();
      setBackups(Array.isArray(data) ? data : []);
    } catch { setBackups([]); }
    finally { setBackupsLoading(false); }
  };

  const handleCreateBackup = async () => {
    try {
      await fetch('/api/backups/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: backupLabel || undefined })
      });
      setBackupLabel('');
      setToast({ message: 'تم إنشاء النسخة الاحتياطية بنجاح', type: 'success' });
      fetchBackups();
    } catch { setToast({ message: 'حدث خطأ أثناء إنشاء النسخة', type: 'error' }); }
  };

  const handleRestoreBackup = async (id: number) => {
    const confirmed = window.confirm('تحذير: سيتم استبدال جميع البيانات الحالية بهذه النسخة الاحتياطية. هل أنت متأكد؟');
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/backups/restore/${id}`, { method: 'POST' });
      if (!res.ok) throw new Error();
      setToast({ message: 'تم استرداد البيانات بنجاح! سيتم تحديث الصفحة...', type: 'success' });
      setTimeout(() => window.location.reload(), 2000);
    } catch { setToast({ message: 'حدث خطأ أثناء الاسترداد', type: 'error' }); }
  };

  const handleDeleteBackup = async (id: number) => {
    try {
      await fetch(`/api/backups/${id}`, { method: 'DELETE' });
      fetchBackups();
    } catch { setToast({ message: 'حدث خطأ أثناء الحذف', type: 'error' }); }
  };

  const fetchCloud = async () => {
    try { setCloud(await (await fetch('/api/cloud/status')).json()); } catch { setCloud(null); }
    try {
      const r = await fetch('/api/cloud/snapshots');
      const d = await r.json();
      setCloudSnaps(Array.isArray(d) ? d : []);
    } catch { setCloudSnaps([]); }
  };

  const handleCloudSync = async () => {
    setCloudBusy(true);
    try {
      const r = await (await fetch('/api/cloud/sync-now', { method: 'POST' })).json();
      setToast(r.ok ? { message: 'تم رفع البيانات إلى السحابة', type: 'success' } : { message: 'لا يوجد اتصال بالإنترنت، سيتم الرفع تلقائياً عند توفره', type: 'error' });
      await fetchCloud();
    } finally { setCloudBusy(false); }
  };

  const handleCloudRestore = async (id: number) => {
    if (!window.confirm('تحذير: سيتم استبدال جميع البيانات الحالية بهذه النسخة من السحابة (تُحفظ نسخة محلية قبلها). هل أنت متأكد؟')) return;
    setCloudBusy(true);
    try {
      const res = await fetch(`/api/cloud/restore/${id}`, { method: 'POST' });
      if (!res.ok) throw new Error();
      setToast({ message: 'تم الاسترداد من السحابة! سيتم تحديث الصفحة...', type: 'success' });
      setTimeout(() => window.location.reload(), 2000);
    } catch { setToast({ message: 'فشل الاسترداد من السحابة', type: 'error' }); }
    finally { setCloudBusy(false); }
  };

  const openBackups = () => { setShowBackups(true); fetchBackups(); fetchCloud(); };

  const backupTypeLabel: Record<string, string> = {
    daily: 'يومية', weekly: 'أسبوعية', monthly: 'شهرية', yearly: 'سنوية', manual: 'يدوية'
  };
  const backupTypeColor: Record<string, string> = {
    daily: 'bg-blue-100 text-blue-700', weekly: 'bg-purple-100 text-purple-700',
    monthly: 'bg-orange-100 text-orange-700', yearly: 'bg-red-100 text-red-700',
    manual: 'bg-green-100 text-green-700'
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-lg shadow-lg text-white ${toast.type === 'success' ? 'bg-green-500' : 'bg-red-500'}`}>
          {toast.message}
          <button className="mr-3 font-bold" onClick={() => setToast(null)}>×</button>
        </div>
      )}
      <MyWeddingWork />
      {isAdmin && <GoalProgressControl />}
      {isAdmin && <DepartmentFinance />}

      {showBackups && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) setShowBackups(false); }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" dir="rtl">
            <div className="flex items-center justify-between p-6 border-b">
              <div className="flex items-center gap-3">
                <Database className="w-6 h-6 text-gray-700" />
                <h3 className="text-xl font-bold text-gray-900">إدارة النسخ الاحتياطية</h3>
              </div>
              <button onClick={() => setShowBackups(false)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 border-b bg-gray-50">
              <p className="text-sm text-gray-600 mb-3">النسخ الاحتياطية التلقائية: يومية في 2ص — أسبوعية الأحد 3ص — شهرية في أول الشهر — سنوية في يناير</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  placeholder="اسم النسخة (اختياري)"
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
                <button
                  onClick={handleCreateBackup}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm"
                >
                  <Plus className="w-4 h-4" />
                  إنشاء نسخة الآن
                </button>
              </div>
            </div>
            <div className="p-4 border-b">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {cloud?.enabled && cloud?.online ? <Cloud className="w-5 h-5 text-green-600" /> : <CloudOff className="w-5 h-5 text-gray-400" />}
                  <div>
                    <div className="text-sm font-bold text-gray-900">النسخ السحابي (Supabase)</div>
                    <div className="text-xs text-gray-500">
                      {!cloud?.enabled ? 'غير مفعّل على هذا الجهاز'
                        : cloud?.online ? `متصل — آخر رفع: ${cloud?.lastSyncAt ? new Date(cloud.lastSyncAt).toLocaleString('ar') : 'لا تغييرات جديدة'}`
                        : 'لا يوجد إنترنت الآن — البيانات محفوظة محلياً وسترفع تلقائياً عند الاتصال'}
                    </div>
                  </div>
                </div>
                {cloud?.enabled && (
                  <button onClick={handleCloudSync} disabled={cloudBusy} className="flex items-center gap-2 px-3 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm disabled:opacity-50">
                    <RefreshCw className={`w-4 h-4 ${cloudBusy ? 'animate-spin' : ''}`} />
                    رفع الآن
                  </button>
                )}
              </div>
              {cloudSnaps.length > 0 && (
                <details className="mt-3">
                  <summary className="text-xs text-indigo-700 cursor-pointer">النسخ المحفوظة في السحابة ({cloudSnaps.length})</summary>
                  <div className="mt-2 space-y-1 max-h-40 overflow-y-auto">
                    {cloudSnaps.map((c) => (
                      <div key={c.id} className="flex items-center justify-between text-xs bg-gray-50 rounded px-2 py-1">
                        <span>{new Date(c.created_at).toLocaleString('ar')} — {c.device} — {Math.round((c.size_bytes || 0) / 1024)}KB</span>
                        <button onClick={() => handleCloudRestore(c.id)} disabled={cloudBusy} className="text-orange-600 hover:underline">استرداد</button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {backupsLoading ? (
                <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
              ) : backups.length === 0 ? (
                <div className="text-center py-8 text-gray-500">لا توجد نسخ احتياطية بعد</div>
              ) : (
                <div className="space-y-2">
                  {backups.map((b) => (
                    <div key={b.id} className="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${backupTypeColor[b.backup_type] || 'bg-gray-100 text-gray-600'}`}>
                            {backupTypeLabel[b.backup_type] || b.backup_type}
                          </span>
                          <span className="text-sm font-medium text-gray-900 truncate">{b.label || '—'}</span>
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(b.created_at).toLocaleString('ar-EG')} — {Math.round((b.size_bytes || 0) / 1024)}KB
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mr-3">
                        <button
                          onClick={() => handleRestoreBackup(b.id)}
                          className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-xs"
                          title="استرداد هذه النسخة"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          استرداد
                        </button>
                        <button
                          onClick={() => handleDeleteBackup(b.id)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900">لوحة التحكم</h2>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm"
          >
            <Download className="w-4 h-4" />
            تصدير البيانات
          </button>
          <button
            onClick={handleImport}
            disabled={importLoading}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {importLoading ? 'جاري الاستيراد...' : 'استيراد بيانات'}
          </button>
          <button
            onClick={openBackups}
            className="flex items-center gap-2 px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-800 transition-colors text-sm"
          >
            <Database className="w-4 h-4" />
            النسخ الاحتياطية
          </button>
          <SelectedBadges badges={selectedBadges} />
          <StreakWidget streakCount={streakData.streak_count} history={streakData.history} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="إجمالي المشاريع"
          value={stats.totalProjects}
          icon={Briefcase}
          color="blue"
        />
        <StatCard
          title="المهام المنجزة"
          value={stats.completedTasks}
          icon={CheckCircle}
          color="green"
        />
        <StatCard
          title="قيمة عقود المشاريع"
          value={`${stats.totalRevenue.toLocaleString()} ₪`}
          icon={DollarSign}
          color="indigo"
        />
        <StatCard
          title="أعضاء الفريق"
          value={stats.teamCount}
          icon={Users}
          color="yellow"
        />
      </div>

      <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <DollarSign className="w-5 h-5 text-emerald-600" />
          الملخص المالي — {new Date().toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-green-50 rounded-lg p-4 border border-green-100">
            <p className="text-sm text-green-700 mb-1">الإيرادات</p>
            <p className="text-xl font-bold text-green-700">{monthlyRevenue.toLocaleString()} ₪</p>
          </div>
          <div className="bg-red-50 rounded-lg p-4 border border-red-100">
            <p className="text-sm text-red-700 mb-1">المصروفات</p>
            <p className="text-xl font-bold text-red-700">{monthlyExpenses.toLocaleString()} ₪</p>
          </div>
          <div className={`rounded-lg p-4 border ${monthlyProfit >= 0 ? 'bg-blue-50 border-blue-100' : 'bg-orange-50 border-orange-100'}`}>
            <p className={`text-sm mb-1 ${monthlyProfit >= 0 ? 'text-blue-700' : 'text-orange-700'}`}>صافي الربح</p>
            <p className={`text-xl font-bold ${monthlyProfit >= 0 ? 'text-blue-700' : 'text-orange-700'}`}>{monthlyProfit.toLocaleString()} ₪</p>
          </div>
        </div>
      </div>

      {goals && (
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-emerald-600" />
            نسبة تحقيق الأهداف — {new Date().toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <GoalProgressCard
              label="الهدف المالي"
              actual={monthlyRevenue}
              target={goals.revenue_target || 0}
              unit="₪"
              color="emerald"
            />
            <GoalProgressCard
              label="الأعراس"
              actual={projectsByCategory.wedding}
              target={goals.target_wedding || 0}
              color="pink"
            />
            <GoalProgressCard
              label="صناعة المحتوى"
              actual={projectsByCategory.content}
              target={goals.target_content || 0}
              color="blue"
            />
            <GoalProgressCard
              label="التجاري"
              actual={projectsByCategory.commercial}
              target={goals.target_commercial || 0}
              color="amber"
            />
            <GoalProgressCard
              label="الخيري"
              actual={projectsByCategory.charity}
              target={goals.target_charity || 0}
              color="purple"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-indigo-600" />
            آخر التحديثات
          </h3>
          <div className="space-y-4">
            {recentUpdates.length > 0 ? (
              recentUpdates.map((update: any) => (
                <div key={update.id} className="flex gap-4 p-4 rounded-lg bg-gray-50 border border-gray-100">
                  <div className="bg-white p-2 rounded-full h-fit shadow-sm">
                    <TrendingUp className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start mb-1">
                      <h4 className="font-bold text-gray-900 text-sm">{update.project_title}</h4>
                      <span className="text-[10px] text-gray-400">
                        {update.created_at ? new Date(update.created_at).toLocaleString('ar-EG') : ''}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 leading-relaxed">{update.content}</p>
                    <p className="text-[10px] text-indigo-600 mt-1 font-medium">بواسطة: {update.created_by}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center text-gray-500 py-8">لا توجد تحديثات أخيرة</p>
            )}
          </div>
        </div>

        <div className="bg-indigo-600 p-6 rounded-xl shadow-lg text-white flex flex-col justify-between">
          <div>
            <h3 className="text-xl font-bold mb-2">نظام أوسكار ستوديو</h3>
            <p className="text-indigo-100 text-sm leading-relaxed">
              هذا النظام مصمم لمساعدتكم في إدارة المشاريع والمهام والتقييمات بكل سهولة. تأكد من تحديث حالة المهام بانتظام.
            </p>
          </div>
          <div className="mt-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-white/20 p-2 rounded-lg">
                <CheckCircle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-indigo-200">المهام المنجزة</p>
                <p className="text-lg font-bold">{stats.completedTasks} مهمة</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/projects')}
              className="w-full bg-white text-indigo-600 py-2 rounded-lg font-bold text-sm hover:bg-indigo-50 transition-colors"
            >
              عرض المشاريع
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color }: any) {
  const colors: any = {
    blue: { bg: 'bg-blue-50', text: 'text-blue-600' },
    green: { bg: 'bg-green-50', text: 'text-green-600' },
    yellow: { bg: 'bg-yellow-50', text: 'text-yellow-600' },
    indigo: { bg: 'bg-indigo-50', text: 'text-indigo-600' },
  };

  const theme = colors[color] || colors.blue;

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between">
      <div>
        <p className="text-sm text-gray-500 mb-1">{title}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
      </div>
      <div className={`p-3 rounded-lg ${theme.bg} ${theme.text}`}>
        <Icon className="w-6 h-6" />
      </div>
    </div>
  );
}

function GoalProgressCard({ label, actual, target, unit, color }: { label: string; actual: number; target: number; unit?: string; color: string }) {
  const percentage = target > 0 ? Math.min(Math.round((actual / target) * 100), 100) : 0;
  const overTarget = target > 0 && actual > target;

  const colorMap: any = {
    emerald: { bg: 'bg-emerald-50', bar: 'bg-emerald-500', text: 'text-emerald-700', light: 'text-emerald-600', track: 'bg-emerald-100' },
    pink: { bg: 'bg-pink-50', bar: 'bg-pink-500', text: 'text-pink-700', light: 'text-pink-600', track: 'bg-pink-100' },
    blue: { bg: 'bg-blue-50', bar: 'bg-blue-500', text: 'text-blue-700', light: 'text-blue-600', track: 'bg-blue-100' },
    amber: { bg: 'bg-amber-50', bar: 'bg-amber-500', text: 'text-amber-700', light: 'text-amber-600', track: 'bg-amber-100' },
    purple: { bg: 'bg-purple-50', bar: 'bg-purple-500', text: 'text-purple-700', light: 'text-purple-600', track: 'bg-purple-100' },
  };
  const c = colorMap[color] || colorMap.emerald;

  const formatVal = (v: number) => unit ? `${v.toLocaleString()} ${unit}` : String(v);

  return (
    <div className={`${c.bg} rounded-xl p-4 border border-gray-100`}>
      <p className={`text-xs font-semibold ${c.light} mb-2`}>{label}</p>
      <div className="flex items-end justify-between mb-2">
        <p className={`text-2xl font-bold ${c.text}`}>{percentage}%</p>
        {overTarget && <span className="text-[10px] font-bold text-green-600 bg-green-100 px-1.5 py-0.5 rounded-full">تجاوز!</span>}
      </div>
      <div className={`w-full ${c.track} rounded-full h-2 mb-2`}>
        <div className={`${c.bar} h-2 rounded-full transition-all duration-500`} style={{ width: `${percentage}%` }} />
      </div>
      <p className="text-[11px] text-gray-500">
        {formatVal(actual)} / {formatVal(target)}
      </p>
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