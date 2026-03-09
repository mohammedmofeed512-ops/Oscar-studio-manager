import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, CheckCircle, Clock, DollarSign, Users, TrendingUp, MessageSquare } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner';

export default function Dashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalProjects: 0,
    completedTasks: 0,
    totalRevenue: 0,
    teamCount: 0,
  });
  const [recentUpdates, setRecentUpdates] = useState<any[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [projectsRes, tasksRes, expensesRes, teamRes, updatesRes] = await Promise.all([
        fetch('/api/projects'),
        fetch('/api/tasks'),
        fetch('/api/expenses'),
        fetch('/api/team'),
        fetch('/api/updates/recent'),
      ]);

      const projects = await projectsRes.json();
      const tasks = await tasksRes.json();
      const expenses = await expensesRes.json();
      const team = await teamRes.json();
      const updates = await updatesRes.json();

      const totalRevenue = projects.reduce((sum: number, p: any) => sum + Number(p.budget || 0), 0);
      const completedTasks = tasks.filter((t: any) => t.status === 'done').length;

      setStats({
        totalProjects: projects.length,
        completedTasks,
        totalRevenue,
        teamCount: team.length,
      });

      setRecentUpdates(updates);
    } catch (err) {
      console.error('Failed to fetch dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-900">لوحة التحكم</h2>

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
          title="إجمالي الإيرادات"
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