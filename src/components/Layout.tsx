import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { DEPARTMENTS, getDepartment, setDepartment } from '@/lib/weddings';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import Avatar from '@/components/Avatar';
import { 
  LayoutDashboard, 
  Briefcase, 
  CheckSquare, 
  Users, 
  DollarSign, 
  Settings,
  Menu,
  X,
  LogOut,
  FileText,
  ShieldCheck,
  User,
  GraduationCap,
  Handshake,
  ChevronDown,
  ChevronLeft,
  TrendingUp,
  Target,
  Heart,
  CalendarDays,
  Truck,
  Camera,
  Gem,
  HardDrive,
  BookOpen,
  PlayCircle,
  BarChart3,
  Download, Contact } from 'lucide-react';

import Notifications from '@/components/Notifications';
import NotificationBell from './NotificationBell';

type NavigationItem = {
  name: string;
  href?: string;
  icon: any;
  children?: NavigationItem[];
};

export default function Layout({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [openMenus, setOpenMenus] = useState<string[]>(['الإنتاج', 'الكادر', 'النمو', 'أوسكار الأفراح', 'أوسكار أكاديمي', 'أوسكار الإنتاج', 'المشاريع والمهام']); // Default open
  const location = useLocation();
  // every time a page is opened from the menu, show it from the top
  const mainRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [location.pathname]);
  const { user, role, userId, logout, avatar, avatarIcon } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();
  // cloud version: department managers only see their own departments
  const cloud = Boolean(import.meta.env.VITE_CLOUD);
  const oscarRole = cloud ? localStorage.getItem('oscar_role') : null;
  // Mac version: an admin can be assigned to one management area (team.department)
  const [adminDept, setAdminDept] = useState<string | null>(() => localStorage.getItem('studio_admin_dept'));
  React.useEffect(() => {
    if (cloud || role !== 'admin' || !userId) return;
    fetch(`/api/team/${userId}`).then((r) => r.json()).then((t) => {
      const d = ['weddings', 'academy', 'production'].includes(t?.department) ? t.department : 'general';
      localStorage.setItem('studio_admin_dept', d); setAdminDept(d);
      if (d !== 'general' && getDepartment() !== d) { setDepartment(d); }
    }).catch(() => {});
  }, [role, userId]);
  const myDepts: string[] = cloud
    ? (() => { try { return JSON.parse(localStorage.getItem('oscar_departments') || '[]'); } catch { return []; } })()
    : (adminDept && adminDept !== 'general' ? [adminDept] : ['weddings', 'academy', 'production']);
  const limited = cloud ? oscarRole === 'dept_manager' : Boolean(adminDept && adminDept !== 'general');
  const visibleDepts = limited ? DEPARTMENTS.filter((d) => myDepts.includes(d.id)) : DEPARTMENTS;
  const [dept, setDept] = useState(() => { const d = getDepartment(); return limited && !myDepts.includes(d) ? (myDepts[0] || 'all') : d; });
  React.useEffect(() => {
    const on = () => setDept(getDepartment());
    window.addEventListener('studio-department-changed', on);
    return () => window.removeEventListener('studio-department-changed', on);
  }, []);
  const switchDept = (d: string) => {
    setDepartment(d);
    setDept(d);
    navigate(d === 'weddings' ? '/weddings' : d === 'academy' ? '/academy' : d === 'production' ? '/production' : '/');
  };

  const toggleMenu = (name: string) => {
    setOpenMenus(prev => 
      prev.includes(name) 
        ? prev.filter(item => item !== name) 
        : [...prev, name]
    );
  };

  const sec = settings.sections;
  const productionChildren = [
    sec.projects && { name: 'المشاريع', href: '/projects', icon: Briefcase },
    sec.tasks && { name: 'المهام', href: '/tasks', icon: CheckSquare },
  ].filter(Boolean) as NavigationItem[];

  const staffChildren = [
    sec.management && { name: 'الإدارة', href: '/management', icon: ShieldCheck },
    sec.team && { name: 'الفريق', href: '/team', icon: Users },
    sec.team && { name: 'المتعاونون (بالقطعة)', href: '/collaborators', icon: Contact },
    sec.trainees && { name: 'المتدربين', href: '/trainees', icon: GraduationCap },
    sec.partners && { name: 'الشركاء', href: '/partners', icon: Handshake },
    cloud && (oscarRole === 'owner' || oscarRole === 'dept_manager') && { name: 'حسابات الدخول', href: '/accounts', icon: ShieldCheck },
  ].filter(Boolean) as NavigationItem[];

  const growthChildren = [
    sec.finance && { name: 'المالية', href: '/finance', icon: DollarSign },
    sec.expenses && { name: 'الفواتير والنثريات', href: '/expenses', icon: FileText },
    sec.goals && { name: 'الهدف المالي', href: '/goals', icon: Target },
    sec.financial_history && { name: 'سجل النتائج', href: '/financial-history', icon: FileText },
    sec.company_status && { name: 'حالة الشركة', href: '/company-status', icon: TrendingUp },
  ].filter(Boolean) as NavigationItem[];

  const adminNavigation: NavigationItem[] = [
    { name: 'لوحة التحكم', href: '/', icon: LayoutDashboard },
    ...(productionChildren.length > 0 ? [{ name: 'المشاريع والمهام', icon: Briefcase, children: productionChildren }] : []),
    ...(staffChildren.length > 0 ? [{ name: 'الكادر', icon: Users, children: staffChildren }] : []),
    ...(growthChildren.length > 0 && !limited ? [{ name: 'النمو', icon: TrendingUp, children: growthChildren }] : []),
    ...(sec.tasbeeh ? [{ name: 'المسبحة', href: '/tasbeeh', icon: Heart }] : []),
    { name: 'الملف الشخصي', href: '/profile', icon: User },
    { name: 'تثبيت البرنامج', href: '/install', icon: Download },
  ];

  const weddingChildren: NavigationItem[] = [
    { name: 'لوحة الأفراح', href: '/weddings', icon: LayoutDashboard },
    { name: 'تقويم الأفراح', href: '/weddings/calendar', icon: CalendarDays },
    { name: 'الحجوزات', href: '/weddings/bookings', icon: Gem },
    { name: 'التسليمات', href: '/weddings/deliveries', icon: Truck },
    { name: 'الأرشيف والنسخ', href: '/weddings/archive', icon: HardDrive },
  ];
  const equipmentItem: NavigationItem = { name: 'المعدات والتخزين', href: '/equipment', icon: Camera };

  const weddingsNavigation: NavigationItem[] = [
    ...weddingChildren,
    equipmentItem,
    ...(sec.team ? [{ name: 'الفريق', href: '/team', icon: Users }, { name: 'المتعاونون (بالقطعة)', href: '/collaborators', icon: Contact }] : []),
    ...(growthChildren.length > 0 && !limited ? [{ name: 'النمو', icon: TrendingUp, children: growthChildren }] : []),
    ...(sec.tasbeeh ? [{ name: 'المسبحة', href: '/tasbeeh', icon: Heart }] : []),
    { name: 'الملف الشخصي', href: '/profile', icon: User },
    { name: 'تثبيت البرنامج', href: '/install', icon: Download },
  ];

  const academyChildren: NavigationItem[] = [
    { name: 'لوحة الأكاديمي', href: '/academy', icon: LayoutDashboard },
    { name: 'الدورات الحضورية', href: '/academy/courses', icon: BookOpen },
    { name: 'الدورات المسجلة', href: '/academy/recorded', icon: PlayCircle },
    { name: 'سجل الطلاب', href: '/academy/students', icon: Users },
  ];
  const academyNavigation: NavigationItem[] = [
    ...academyChildren,
    ...(sec.trainees ? [{ name: 'المتدربين', href: '/trainees', icon: GraduationCap }] : []),
    ...(sec.team ? [{ name: 'الفريق', href: '/team', icon: Users }] : []),
    ...(growthChildren.length > 0 && !limited ? [{ name: 'النمو', icon: TrendingUp, children: growthChildren }] : []),
    ...(sec.tasbeeh ? [{ name: 'المسبحة', href: '/tasbeeh', icon: Heart }] : []),
    { name: 'الملف الشخصي', href: '/profile', icon: User },
    { name: 'تثبيت البرنامج', href: '/install', icon: Download },
  ];

  const productionDeptChildren: NavigationItem[] = [
    { name: 'حساباتنا على السوشيال', href: '/production', icon: BarChart3 },
    { name: 'العملاء والخدمات', href: '/production/clients', icon: Handshake },
  ];
  const productionNavigation: NavigationItem[] = [
    ...productionDeptChildren,
    ...(productionChildren.length > 0 ? [{ name: 'المشاريع والمهام', icon: Briefcase, children: productionChildren }] : []),
    ...(sec.team ? [{ name: 'الفريق', href: '/team', icon: Users }] : []),
    ...(sec.partners ? [{ name: 'الشركاء', href: '/partners', icon: Handshake }] : []),
    ...(growthChildren.length > 0 && !limited ? [{ name: 'النمو', icon: TrendingUp, children: growthChildren }] : []),
    ...(sec.tasbeeh ? [{ name: 'المسبحة', href: '/tasbeeh', icon: Heart }] : []),
    { name: 'الملف الشخصي', href: '/profile', icon: User },
    { name: 'تثبيت البرنامج', href: '/install', icon: Download },
  ];

  const allNavigation: NavigationItem[] = [
    adminNavigation[0],
    { name: 'أوسكار الأفراح', icon: Gem, children: weddingChildren },
    { name: 'أوسكار أكاديمي', icon: BookOpen, children: academyChildren },
    { name: 'أوسكار الإنتاج', icon: BarChart3, children: productionDeptChildren },
    equipmentItem,
    ...adminNavigation.slice(1),
  ];

  const teamNavigation = [
    { name: 'لوحتي', href: '/team-dashboard', icon: LayoutDashboard },
    { name: 'المسبحة', href: '/tasbeeh', icon: Heart },
    { name: 'الملف الشخصي', href: '/profile', icon: User },
    { name: 'تثبيت البرنامج', href: '/install', icon: Download },
  ];

  const traineeNavigation = [
    { name: 'الواجهة', href: '/team-dashboard', icon: LayoutDashboard },
    { name: 'المسبحة', href: '/tasbeeh', icon: Heart },
    { name: 'الملف الشخصي', href: '/profile', icon: User },
    { name: 'تثبيت البرنامج', href: '/install', icon: Download },
  ];

  const partnerNavigation = [
    { name: 'بوابة الشركاء', href: '/partner-dashboard', icon: LayoutDashboard },
  ];

  const navigation = role === 'admin' ? (dept === 'weddings' ? weddingsNavigation : dept === 'academy' ? academyNavigation : dept === 'production' ? productionNavigation : allNavigation) : (role === 'trainee' ? traineeNavigation : (role === 'partner' ? partnerNavigation : teamNavigation));

  const renderNavItem = (item: NavigationItem) => {
    if (item.children) {
      const isOpen = openMenus.includes(item.name);
      // Check if any child is active to highlight the parent
      const isChildActive = item.children.some(child => child.href === location.pathname);
      
      return (
        <div key={item.name} className="space-y-1">
          <button
            onClick={() => toggleMenu(item.name)}
            className={cn(
              "w-full flex items-center justify-between px-4 py-3 text-sm font-medium rounded-lg transition-colors",
              isChildActive ? "text-indigo-700 bg-indigo-50/50" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
            )}
          >
            <div className="flex items-center gap-3">
              <item.icon className="w-5 h-5" />
              {item.name}
            </div>
            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          
          {isOpen && (
            <div className="pr-8 space-y-1">
              {item.children.map(child => (
                <Link
                  key={child.name}
                  to={child.href!}
                  className={cn(
                    "flex items-center gap-3 px-4 py-2 text-sm font-medium rounded-lg transition-colors",
                    location.pathname === child.href
                      ? "bg-indigo-50 text-indigo-700" 
                      : "text-gray-500 hover:bg-gray-50 hover:text-gray-900"
                  )}
                  onClick={() => setIsSidebarOpen(false)}
                >
                  <child.icon className="w-4 h-4" />
                  {child.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      );
    }

    const isActive = location.pathname === item.href;
    return (
      <Link
        key={item.name}
        to={item.href!}
        className={cn(
          "flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-lg transition-colors",
          isActive 
            ? "bg-indigo-50 text-indigo-700" 
            : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
        )}
        onClick={() => setIsSidebarOpen(false)}
      >
        <item.icon className="w-5 h-5" />
        {item.name}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 flex font-sans" dir="rtl">
      <Notifications />
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={cn(
        "fixed lg:static inset-y-0 right-0 z-50 w-64 bg-white border-l border-gray-200 transform transition-transform duration-200 ease-in-out lg:transform-none overflow-y-auto",
        isSidebarOpen ? "translate-x-0" : "translate-x-full lg:translate-x-0"
      )}>
        <div className="h-16 flex items-center justify-center gap-2 border-b border-gray-100 shrink-0 px-4">
          {settings.logo_url ? (
            <img src={settings.logo_url} alt="logo" className="h-8 w-auto object-contain" onError={e => (e.currentTarget.style.display = 'none')} />
          ) : (
            <img src={`${import.meta.env.BASE_URL}icons/icon-96x96.png`} alt="Oscar Studio" className="w-9 h-9 rounded-xl shrink-0 shadow-sm" />
          )}
          <h1 className="text-base font-bold truncate" style={{ color: settings.primary_color }}>
            {!settings.app_name || settings.app_name === 'Oscar Team Work' ? 'Oscar Studio' : settings.app_name}
          </h1>
        </div>
        
        {role === 'admin' && (
          <div className="px-4 pt-4">
            <div className="text-[11px] text-gray-400 mb-1.5">الإدارة</div>
            <div className="grid gap-1 bg-gray-100 rounded-lg p-1" style={{ gridTemplateColumns: `repeat(${visibleDepts.length}, minmax(0, 1fr))` }}>
              {visibleDepts.map((d) => (
                <button key={d.id} onClick={() => switchDept(d.id)}
                  className={cn('text-[11px] py-1.5 rounded-md transition-colors', dept === d.id ? 'bg-white shadow text-gray-900 font-bold' : 'text-gray-500 hover:text-gray-800')}>
                  {d.label}
                </button>
              ))}
            </div>

          </div>
        )}
        <nav className="p-4 space-y-1">
          {navigation.map((item) => renderNavItem(item as NavigationItem))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 lg:px-8 shrink-0">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="lg:hidden p-2 text-gray-500 hover:bg-gray-100 rounded-md"
          >
            <Menu className="w-6 h-6" />
          </button>
          
          <div className="flex-1"></div>
          
          <div className="flex items-center gap-4">
            <NotificationBell />
            <div className="flex flex-col items-end">
              <span className="text-sm font-medium text-gray-900">{user}</span>
              <span className="text-xs text-gray-500">
                {role === 'admin' ? 'مدير' : (role === 'trainee' ? 'متدرب' : 'عضو فريق')}
              </span>
            </div>
            <Avatar 
              icon={avatarIcon || undefined}
              color={avatar || undefined}
              size="sm"
            />
            <button 
              onClick={logout}
              className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
              title="تسجيل الخروج"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main ref={mainRef} className="flex-1 overflow-y-auto p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
