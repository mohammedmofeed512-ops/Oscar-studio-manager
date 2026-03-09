import React, { useState, useEffect } from 'react';
import {
  Briefcase,
  FolderOpen,
  CheckCircle,
  Clock,
  ListTodo,
  Package,
  ChevronDown,
  ChevronUp,
  FileText,
  DollarSign,
  Calendar,
  User,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import { cn } from '@/lib/utils';

export default function PartnerDashboard() {
  const { userId } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [expandedProject, setExpandedProject] = useState<string | null>(null);
  const [projectTasks, setProjectTasks] = useState<Record<string, any[]>>({});
  const [projectItems, setProjectItems] = useState<Record<string, any[]>>({});

  useEffect(() => {
    fetchProjects();
  }, [userId]);

  const fetchProjects = async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/projects');
      if (!res.ok) throw new Error('فشل في تحميل المشاريع');
      const allProjects = await res.json();
      const filtered = allProjects.filter((p: any) => p.partner_id === userId || p.partner_id === String(userId));
      setProjects(filtered);
      if (filtered.length > 0) {
        setExpandedProject(filtered[0].id);
        await loadProjectDetails(filtered[0].id);
      }
    } catch (error) {
      setToast({ message: 'حدث خطأ في تحميل المشاريع', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  const loadProjectDetails = async (projectId: string) => {
    try {
      const [tasksRes, itemsRes] = await Promise.all([
        fetch('/api/tasks'),
        fetch(`/api/projects/${projectId}/items`)
      ]);

      if (tasksRes.ok) {
        const allTasks = await tasksRes.json();
        const filtered = allTasks.filter((t: any) => String(t.project_id) === String(projectId));
        setProjectTasks(prev => ({ ...prev, [projectId]: filtered }));
      }

      if (itemsRes.ok) {
        const items = await itemsRes.json();
        setProjectItems(prev => ({ ...prev, [projectId]: items }));
      }
    } catch (error) {
      console.error('Error loading project details:', error);
    }
  };

  const toggleProject = async (projectId: string) => {
    if (expandedProject === projectId) {
      setExpandedProject(null);
    } else {
      setExpandedProject(projectId);
      if (!projectTasks[projectId]) {
        await loadProjectDetails(projectId);
      }
    }
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      'active': { label: 'نشط', cls: 'bg-green-100 text-green-700' },
      'completed': { label: 'مكتمل', cls: 'bg-blue-100 text-blue-700' },
      'paused': { label: 'متوقف', cls: 'bg-yellow-100 text-yellow-700' },
      'cancelled': { label: 'ملغي', cls: 'bg-red-100 text-red-700' },
      'pending': { label: 'قيد الانتظار', cls: 'bg-gray-100 text-gray-700' },
    };
    const s = map[status] || { label: status || 'غير محدد', cls: 'bg-gray-100 text-gray-600' };
    return <span className={cn('text-xs px-3 py-1 rounded-full font-bold', s.cls)}>{s.label}</span>;
  };

  const getTaskStatusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      'todo': { label: 'قيد الانتظار', cls: 'bg-yellow-100 text-yellow-700' },
      'in_progress': { label: 'قيد التنفيذ', cls: 'bg-blue-100 text-blue-700' },
      'done': { label: 'مكتمل', cls: 'bg-green-100 text-green-700' },
      'failed': { label: 'فشل', cls: 'bg-red-100 text-red-700' },
      'deferred': { label: 'مؤجل', cls: 'bg-gray-100 text-gray-600' },
    };
    const s = map[status] || { label: status || 'غير محدد', cls: 'bg-gray-100 text-gray-600' };
    return <span className={cn('text-xs px-2 py-0.5 rounded-full font-bold', s.cls)}>{s.label}</span>;
  };

  const getPriorityBadge = (priority: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      'high': { label: 'عالية', cls: 'bg-red-100 text-red-700' },
      'medium': { label: 'متوسطة', cls: 'bg-orange-100 text-orange-700' },
      'low': { label: 'منخفضة', cls: 'bg-green-100 text-green-700' },
    };
    const s = map[priority] || { label: priority || '-', cls: 'bg-gray-100 text-gray-600' };
    return <span className={cn('text-xs px-2 py-0.5 rounded-full font-bold', s.cls)}>{s.label}</span>;
  };

  if (isLoading) return <LoadingSpinner />;

  const totalTasks = projects.reduce((sum, p) => sum + (projectTasks[p.id]?.length || 0), 0);
  const completedTasks = projects.reduce((sum, p) => sum + (projectTasks[p.id]?.filter((t: any) => t.status === 'done').length || 0), 0);

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-3 bg-indigo-50 rounded-xl">
            <Briefcase className="w-6 h-6 text-indigo-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">لوحة تحكم الشريك</h2>
            <p className="text-gray-500 mt-1">متابعة المشاريع والمهام الخاصة بك</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-indigo-50 rounded-xl">
            <FolderOpen className="w-6 h-6 text-indigo-600" />
          </div>
          <div>
            <p className="text-sm text-gray-500">إجمالي المشاريع</p>
            <p className="text-2xl font-bold text-gray-900">{projects.length}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-green-50 rounded-xl">
            <CheckCircle className="w-6 h-6 text-green-600" />
          </div>
          <div>
            <p className="text-sm text-gray-500">المهام المكتملة</p>
            <p className="text-2xl font-bold text-gray-900">{completedTasks} / {totalTasks}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-purple-50 rounded-xl">
            <DollarSign className="w-6 h-6 text-purple-600" />
          </div>
          <div>
            <p className="text-sm text-gray-500">إجمالي الميزانية</p>
            <p className="text-2xl font-bold text-gray-900">{projects.reduce((s, p) => s + (Number(p.budget) || 0), 0).toLocaleString()} ر.س</p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <FolderOpen className="w-5 h-5 text-indigo-600" />
          مشاريعك
        </h3>

        {projects.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-16 text-center">
            <AlertCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 text-lg">لا توجد مشاريع مرتبطة بحسابك حالياً</p>
          </div>
        ) : (
          projects.map(project => {
            const isExpanded = expandedProject === project.id;
            const tasks = projectTasks[project.id] || [];
            const items = projectItems[project.id] || [];

            return (
              <div key={project.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <button
                  onClick={() => toggleProject(project.id)}
                  className="w-full p-6 flex items-center justify-between hover:bg-gray-50/50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-indigo-50 rounded-xl">
                      <Briefcase className="w-5 h-5 text-indigo-600" />
                    </div>
                    <div className="text-right">
                      <h4 className="text-lg font-bold text-gray-900">{project.title}</h4>
                      <div className="flex items-center gap-3 mt-1">
                        {getStatusBadge(project.status)}
                        {project.type && (
                          <span className="text-xs text-gray-500 bg-gray-50 px-2 py-0.5 rounded-full">{project.type}</span>
                        )}
                        {project.client && (
                          <span className="text-xs text-gray-500 flex items-center gap-1">
                            <User className="w-3 h-3" /> {project.client}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    {project.budget && (
                      <span className="text-sm font-bold text-indigo-600">{Number(project.budget).toLocaleString()} ر.س</span>
                    )}
                    {isExpanded ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-gray-100 p-6 space-y-6">
                    {project.description && (
                      <div className="bg-gray-50 rounded-xl p-4">
                        <p className="text-sm text-gray-600 leading-relaxed">{project.description}</p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      {project.date && (
                        <div className="flex items-center gap-2 text-gray-600">
                          <Calendar className="w-4 h-4 text-gray-400" />
                          <span>{project.date}</span>
                        </div>
                      )}
                      {project.budget && (
                        <div className="flex items-center gap-2 text-gray-600">
                          <DollarSign className="w-4 h-4 text-gray-400" />
                          <span>{Number(project.budget).toLocaleString()} ر.س</span>
                        </div>
                      )}
                    </div>

                    {items.length > 0 && (
                      <div>
                        <h5 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
                          <Package className="w-4 h-4 text-indigo-600" />
                          عناصر المشروع ({items.length})
                        </h5>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {items.map((item: any) => (
                            <div key={item.id} className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                              <p className="font-bold text-gray-900 text-sm">{item.name}</p>
                              {item.description && <p className="text-xs text-gray-500 mt-1">{item.description}</p>}
                              {item.quantity && <p className="text-xs text-gray-500 mt-1">الكمية: {item.quantity}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <h5 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2">
                        <ListTodo className="w-4 h-4 text-indigo-600" />
                        المهام ({tasks.length})
                      </h5>
                      {tasks.length > 0 ? (
                        <div className="space-y-3">
                          {tasks.map((task: any) => (
                            <div key={task.id} className="bg-gray-50 rounded-xl p-4 border border-gray-100 flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div className={cn(
                                  "w-2 h-2 rounded-full",
                                  task.status === 'done' ? 'bg-green-500' :
                                  task.status === 'in_progress' ? 'bg-blue-500' :
                                  'bg-yellow-500'
                                )} />
                                <div>
                                  <p className="font-bold text-gray-900 text-sm">{task.title}</p>
                                  <div className="flex items-center gap-2 mt-1">
                                    {task.assigned_to && (
                                      <span className="text-xs text-gray-500 flex items-center gap-1">
                                        <User className="w-3 h-3" /> {task.assigned_to_name || task.assigned_to}
                                      </span>
                                    )}
                                    {task.due_date && (
                                      <span className="text-xs text-gray-500 flex items-center gap-1">
                                        <Clock className="w-3 h-3" /> {task.due_date}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {getPriorityBadge(task.priority)}
                                {getTaskStatusBadge(task.status)}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 bg-gray-50 rounded-xl border-2 border-dashed border-gray-200">
                          <FileText className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                          <p className="text-gray-400 text-sm">لا توجد مهام لهذا المشروع</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
