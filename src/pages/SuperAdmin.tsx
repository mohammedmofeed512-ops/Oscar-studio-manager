import React, { useEffect, useState } from 'react';
import { Settings, Eye, EyeOff, Monitor, Palette, LayoutGrid, Save, RefreshCw, CheckCircle, XCircle, Database, Users, Briefcase, CheckSquare, DollarSign, Shield, LogOut } from 'lucide-react';
import type { AppSettings } from '../context/SettingsContext';

const DEFAULT_SETTINGS: AppSettings = {
  app_name: 'Oscar Team Work',
  short_name: 'Oscar',
  primary_color: '#4f46e5',
  logo_url: '',
  favicon_url: '',
  theme: 'glassmorphism',
  color_palette: 'custom',
  sections: {
    projects: true, tasks: true, management: true, team: true,
    trainees: true, partners: true, finance: true, expenses: true,
    goals: true, financial_history: true, company_status: true, tasbeeh: true,
  },
};

const THEMES = [
  {
    id: 'basic',
    name: 'Basic',
    desc: 'نظيف وعصري',
    preview: { bg: '#f9fafb', sidebar: '#ffffff', header: '#ffffff', card: '#ffffff', text: '#111827', accent: '#4f46e5' },
  },
  {
    id: 'bauhaus',
    name: 'Bauhaus',
    desc: 'هندسي وجريء',
    preview: { bg: '#f5f0e8', sidebar: '#1a1a1a', header: '#e63946', card: '#ffffff', text: '#000000', accent: '#e63946' },
  },
  {
    id: 'pop-art',
    name: 'Pop Art',
    desc: 'ملوّن وصاخب',
    preview: { bg: '#fff9c4', sidebar: '#ff006e', header: '#ffbe0b', card: '#ffffff', text: '#000000', accent: '#ff006e' },
  },
  {
    id: 'scrapbook',
    name: 'Scrapbook',
    desc: 'دافئ وكلاسيكي',
    preview: { bg: '#fdf6e3', sidebar: '#fef3c7', header: '#fef9c3', card: '#fffbeb', text: '#92400e', accent: '#d97706' },
  },
  {
    id: 'glassmorphism',
    name: 'Glassmorphism',
    desc: 'شفاف وعائم',
    preview: { bg: 'linear-gradient(135deg,#667eea,#764ba2,#f093fb)', sidebar: 'rgba(255,255,255,0.15)', header: 'rgba(255,255,255,0.15)', card: 'rgba(255,255,255,0.18)', text: '#ffffff', accent: '#a78bfa' },
  },
  {
    id: 'neo-brutalism',
    name: 'Neo-Brutalism',
    desc: 'صريح وقوي',
    preview: { bg: '#fffbeb', sidebar: '#ffffff', header: '#ffffff', card: '#ffffff', text: '#000000', accent: '#fbbf24' },
  },
];

const COLOR_PALETTES = [
  { id: 'indigo',   name: 'Indigo Classic', color: '#4f46e5', secondary: '#818cf8', accent: '#c7d2fe', desc: 'احترافي وهادئ' },
  { id: 'ocean',    name: 'Ocean Blue',     color: '#0ea5e9', secondary: '#38bdf8', accent: '#bae6fd', desc: 'منعش وحيوي' },
  { id: 'forest',   name: 'Forest Green',   color: '#10b981', secondary: '#34d399', accent: '#a7f3d0', desc: 'طبيعي وناضج' },
  { id: 'purple',   name: 'Royal Purple',   color: '#8b5cf6', secondary: '#a78bfa', accent: '#ddd6fe', desc: 'ملكي وفخم' },
  { id: 'orange',   name: 'Sunset Orange',  color: '#f97316', secondary: '#fb923c', accent: '#fed7aa', desc: 'دافئ وطاقي' },
  { id: 'rose',     name: 'Rose Red',       color: '#ef4444', secondary: '#f87171', accent: '#fecaca', desc: 'جريء ومؤثر' },
  { id: 'teal',     name: 'Midnight Teal',  color: '#0d9488', secondary: '#2dd4bf', accent: '#99f6e4', desc: 'أنيق وهادئ' },
  { id: 'gold',     name: 'Golden',         color: '#d97706', secondary: '#f59e0b', accent: '#fde68a', desc: 'ذهبي وفاخر' },
  { id: 'slate',    name: 'Slate Dark',     color: '#475569', secondary: '#64748b', accent: '#cbd5e1', desc: 'جاد ومهني' },
  { id: 'pink',     name: 'Vibrant Pink',   color: '#ec4899', secondary: '#f472b6', accent: '#fbcfe8', desc: 'نابض وجذاب' },
];

const SECTION_LABELS: Record<string, string> = {
  projects: 'المشاريع', tasks: 'المهام', management: 'الإدارة',
  team: 'الفريق', trainees: 'المتدربين', partners: 'الشركاء',
  finance: 'المالية', expenses: 'الفواتير والنثريات', goals: 'الهدف المالي',
  financial_history: 'سجل النتائج', company_status: 'حالة الشركة', tasbeeh: 'المسبحة',
};

const SECTION_GROUPS = [
  { label: 'الإنتاج', keys: ['projects', 'tasks'] },
  { label: 'الكادر', keys: ['management', 'team', 'trainees', 'partners'] },
  { label: 'النمو المالي', keys: ['finance', 'expenses', 'goals', 'financial_history', 'company_status'] },
  { label: 'أخرى', keys: ['tasbeeh'] },
];

export default function SuperAdmin() {
  const [token, setToken] = useState(() => sessionStorage.getItem('superadmin_token') || '');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [tab, setTab] = useState<'branding' | 'sections' | 'monitor'>('branding');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [monitor, setMonitor] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  };

  const headers = () => ({ 'Content-Type': 'application/json', 'x-superadmin-token': token });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await fetch('/api/superadmin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) { setLoginError('كلمة المرور غير صحيحة'); return; }
      const data = await res.json();
      sessionStorage.setItem('superadmin_token', data.token);
      setToken(data.token);
    } catch { setLoginError('حدث خطأ في الاتصال'); }
  };

  const loadSettings = async () => {
    const res = await fetch('/api/settings');
    if (res.ok) {
      const data = await res.json();
      setSettings({ ...DEFAULT_SETTINGS, ...data, sections: { ...DEFAULT_SETTINGS.sections, ...(data.sections || {}) } });
    }
  };

  const loadMonitor = async () => {
    const res = await fetch('/api/superadmin/monitoring', { headers: headers() });
    if (res.ok) setMonitor(await res.json());
  };

  useEffect(() => {
    if (token) { loadSettings(); }
  }, [token]);

  useEffect(() => {
    if (token && tab === 'monitor') loadMonitor();
  }, [tab, token]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/superadmin/settings', {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify(settings),
      });
      if (res.ok) { showToast('تم حفظ الإعدادات بنجاح'); }
      else showToast('فشل الحفظ', false);
    } catch { showToast('خطأ في الاتصال', false); }
    finally { setSaving(false); }
  };

  const logout = () => { sessionStorage.removeItem('superadmin_token'); setToken(''); };

  if (!token) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 to-gray-800 flex items-center justify-center p-4" dir="rtl">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center mb-4">
              <Shield className="w-9 h-9 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">لوحة المدير الرئيسي</h1>
            <p className="text-gray-500 text-sm mt-1">Super Admin Panel</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="كلمة المرور الرئيسية"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-right pr-12"
                autoFocus
              />
              <button type="button" onClick={() => setShowPass(!showPass)} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
            {loginError && <p className="text-red-500 text-sm text-center">{loginError}</p>}
            <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors">
              دخول
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100" dir="rtl">
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-6 py-3 rounded-xl shadow-lg text-white text-sm font-medium ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.ok ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Top bar */}
      <header className="bg-gray-900 text-white h-14 flex items-center justify-between px-6">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 bg-indigo-500 rounded-lg flex items-center justify-center">
            <Shield className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm">Super Admin Panel</span>
        </div>
        <button onClick={logout} className="flex items-center gap-2 text-gray-400 hover:text-white text-sm transition-colors">
          <LogOut className="w-4 h-4" />
          خروج
        </button>
      </header>

      <div className="max-w-5xl mx-auto p-6">
        {/* Tabs */}
        <div className="flex gap-2 mb-6 bg-white rounded-xl p-1 shadow-sm border border-gray-200 w-fit">
          {[
            { key: 'branding', label: 'الهوية البصرية', icon: Palette },
            { key: 'sections', label: 'الأقسام', icon: LayoutGrid },
            { key: 'monitor', label: 'المراقبة', icon: Monitor },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key as any)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors ${tab === key ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* ── BRANDING TAB ── */}
        {tab === 'branding' && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-6">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Palette className="w-5 h-5 text-indigo-600" /> الهوية البصرية للتطبيق</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">اسم التطبيق الكامل</label>
                <input
                  type="text"
                  value={settings.app_name}
                  onChange={e => setSettings(s => ({ ...s, app_name: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
                  placeholder="مثال: استوديو الإبداع"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">الاسم المختصر (للأيقونة)</label>
                <input
                  type="text"
                  value={settings.short_name}
                  onChange={e => setSettings(s => ({ ...s, short_name: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
                  placeholder="مثال: Oscar"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">رابط الشعار (Logo URL)</label>
                <input
                  type="url"
                  value={settings.logo_url}
                  onChange={e => setSettings(s => ({ ...s, logo_url: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
                  placeholder="https://example.com/logo.png"
                />
                {settings.logo_url && (
                  <div className="mt-2 p-3 border border-gray-200 rounded-lg bg-gray-50 flex items-center justify-center">
                    <img src={settings.logo_url} alt="Logo preview" className="max-h-16 max-w-full object-contain" onError={e => (e.currentTarget.style.display = 'none')} />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">رابط الأيقونة الصغيرة (Favicon)</label>
                <input
                  type="url"
                  value={settings.favicon_url}
                  onChange={e => setSettings(s => ({ ...s, favicon_url: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
                  placeholder="https://example.com/favicon.ico"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">اللون الرئيسي</label>
              <div className="flex items-center gap-4">
                <input
                  type="color"
                  value={settings.primary_color}
                  onChange={e => setSettings(s => ({ ...s, primary_color: e.target.value }))}
                  className="w-14 h-14 rounded-xl border border-gray-300 cursor-pointer p-1"
                />
                <input
                  type="text"
                  value={settings.primary_color}
                  onChange={e => setSettings(s => ({ ...s, primary_color: e.target.value }))}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-36 font-mono"
                  placeholder="#4f46e5"
                />
                <div className="flex gap-2 flex-wrap">
                  {['#4f46e5','#0ea5e9','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#14b8a6','#f97316','#6b7280'].map(c => (
                    <button key={c} onClick={() => setSettings(s => ({ ...s, primary_color: c }))}
                      className={`w-8 h-8 rounded-lg border-2 transition-transform hover:scale-110 ${settings.primary_color === c ? 'border-gray-900 scale-110' : 'border-transparent'}`}
                      style={{ backgroundColor: c }} title={c}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* ── COLOR PALETTES ── */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-500 inline-block"></span>
                مجموعات الألوان الجاهزة
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {COLOR_PALETTES.map(p => (
                  <button
                    key={p.id}
                    onClick={() => setSettings(s => ({ ...s, color_palette: p.id, primary_color: p.color }))}
                    className={`relative flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all ${
                      settings.color_palette === p.id ? 'border-gray-900 shadow-md scale-105' : 'border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    <div className="flex gap-1">
                      <div className="w-5 h-5 rounded-full" style={{ backgroundColor: p.color }} />
                      <div className="w-5 h-5 rounded-full" style={{ backgroundColor: p.secondary }} />
                      <div className="w-5 h-5 rounded-full" style={{ backgroundColor: p.accent }} />
                    </div>
                    <span className="text-xs font-medium text-gray-700 text-center leading-tight">{p.name}</span>
                    <span className="text-xs text-gray-400 text-center">{p.desc}</span>
                    {settings.color_palette === p.id && (
                      <div className="absolute top-1.5 left-1.5 w-3 h-3 bg-gray-900 rounded-full flex items-center justify-center">
                        <div className="w-1.5 h-1.5 bg-white rounded-full" />
                      </div>
                    )}
                  </button>
                ))}
                <button
                  onClick={() => setSettings(s => ({ ...s, color_palette: 'custom' }))}
                  className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border-2 transition-all ${
                    settings.color_palette === 'custom' ? 'border-gray-900' : 'border-dashed border-gray-300 hover:border-gray-400'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full border-2 border-dashed border-gray-400 flex items-center justify-center text-gray-400 text-lg">+</div>
                  <span className="text-xs text-gray-500">مخصص</span>
                </button>
              </div>
            </div>

            {/* ── THEME PICKER ── */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-purple-500 inline-block"></span>
                ستايل تصميم الواجهة
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {THEMES.map(t => (
                  <button
                    key={t.id}
                    onClick={() => setSettings(s => ({ ...s, theme: t.id }))}
                    className={`relative rounded-xl border-2 overflow-hidden transition-all text-right ${
                      settings.theme === t.id ? 'border-gray-900 shadow-lg scale-[1.02]' : 'border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    {/* Mini preview */}
                    <div className="h-20 flex" style={{ background: t.preview.bg }}>
                      <div className="w-10 h-full flex-shrink-0" style={{ background: t.preview.sidebar, borderLeft: t.id === 'neo-brutalism' ? '3px solid #000' : undefined }} />
                      <div className="flex-1 flex flex-col">
                        <div className="h-5 flex-shrink-0" style={{ background: t.preview.header, borderBottom: t.id === 'neo-brutalism' ? '2px solid #000' : t.id === 'scrapbook' ? '1px dashed #ca8a04' : undefined }} />
                        <div className="flex-1 p-1 gap-1 flex flex-col justify-center">
                          <div className="h-3 rounded-sm mx-1" style={{
                            background: t.preview.card,
                            border: t.id === 'bauhaus' ? '1.5px solid #000' : t.id === 'pop-art' ? '2px solid #000' : t.id === 'neo-brutalism' ? '2px solid #000' : '1px solid rgba(0,0,0,0.1)',
                            boxShadow: t.id === 'pop-art' ? '3px 3px 0 #000' : t.id === 'neo-brutalism' ? '3px 3px 0 #000' : undefined,
                            borderRadius: t.id === 'bauhaus' || t.id === 'neo-brutalism' ? '0' : '4px',
                          }} />
                          <div className="h-3 rounded-sm mx-1" style={{
                            background: t.preview.card,
                            border: t.id === 'bauhaus' ? '1.5px solid #000' : t.id === 'pop-art' ? '2px solid #000' : t.id === 'neo-brutalism' ? '2px solid #000' : '1px solid rgba(0,0,0,0.1)',
                            boxShadow: t.id === 'pop-art' ? '3px 3px 0 #000' : t.id === 'neo-brutalism' ? '3px 3px 0 #000' : undefined,
                            borderRadius: t.id === 'bauhaus' || t.id === 'neo-brutalism' ? '0' : '4px',
                          }} />
                        </div>
                      </div>
                    </div>
                    {/* Label */}
                    <div className="p-2 bg-white border-t border-gray-100">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-900">{t.name}</span>
                        {settings.theme === t.id && (
                          <span className="w-4 h-4 rounded-full bg-gray-900 flex items-center justify-center">
                            <span className="w-2 h-2 bg-white rounded-full block" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400">{t.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Live Preview */}
            <div className="border border-gray-200 rounded-xl p-4 bg-gray-50">
              <p className="text-xs text-gray-500 mb-3 font-medium">معاينة مباشرة</p>
              <div className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-200">
                {settings.logo_url ? (
                  <img src={settings.logo_url} alt="logo" className="w-8 h-8 object-contain rounded" onError={e => (e.currentTarget.style.display = 'none')} />
                ) : (
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold" style={{ backgroundColor: settings.primary_color }}>
                    {settings.short_name?.slice(0, 2) || 'O'}
                  </div>
                )}
                <span className="font-bold text-gray-900">{settings.app_name || 'اسم التطبيق'}</span>
                <span className="mr-auto px-3 py-1 text-white text-xs rounded-lg font-medium" style={{ backgroundColor: settings.primary_color }}>
                  دخول
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                <Save className="w-4 h-4" />
                {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
              </button>
            </div>
          </div>
        )}

        {/* ── SECTIONS TAB ── */}
        {tab === 'sections' && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2"><LayoutGrid className="w-5 h-5 text-indigo-600" /> إدارة الأقسام</h2>
              <p className="text-sm text-gray-500">تحكم في الأقسام الظاهرة في القائمة الجانبية</p>
            </div>

            <div className="space-y-5">
              {SECTION_GROUPS.map(group => (
                <div key={group.label}>
                  <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">{group.label}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {group.keys.map(key => (
                      <label key={key} className="flex items-center justify-between p-3 border border-gray-200 rounded-xl cursor-pointer hover:bg-gray-50 transition-colors">
                        <span className="font-medium text-gray-800">{SECTION_LABELS[key]}</span>
                        <button
                          onClick={() => setSettings(s => ({
                            ...s,
                            sections: { ...s.sections, [key]: !s.sections[key as keyof AppSettings['sections']] }
                          }))}
                          className={`relative w-12 h-6 rounded-full transition-colors ${settings.sections[key as keyof AppSettings['sections']] ? 'bg-indigo-600' : 'bg-gray-300'}`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${settings.sections[key as keyof AppSettings['sections']] ? 'translate-x-1' : 'translate-x-6'}`} />
                        </button>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
              <strong>ملاحظة:</strong> إخفاء القسم لا يحذف بياناته — يمكن إعادة تفعيله في أي وقت.
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                <Save className="w-4 h-4" />
                {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
              </button>
            </div>
          </div>
        )}

        {/* ── MONITOR TAB ── */}
        {tab === 'monitor' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Monitor className="w-5 h-5 text-indigo-600" /> مراقبة الأداء</h2>
              <button onClick={loadMonitor} className="flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-800 font-medium">
                <RefreshCw className="w-4 h-4" />
                تحديث
              </button>
            </div>

            {!monitor ? (
              <div className="bg-white rounded-2xl p-12 text-center text-gray-500 border border-gray-200">جاري التحميل...</div>
            ) : (
              <>
                {/* Stats Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'أعضاء الفريق', value: monitor.counts.team, icon: Users, color: 'text-blue-600 bg-blue-50' },
                    { label: 'المشاريع', value: monitor.counts.projects, icon: Briefcase, color: 'text-purple-600 bg-purple-50' },
                    { label: 'المهام', value: monitor.counts.tasks, icon: CheckSquare, color: 'text-green-600 bg-green-50' },
                    { label: 'المصروفات', value: monitor.counts.expenses, icon: DollarSign, color: 'text-orange-600 bg-orange-50' },
                  ].map(({ label, value, icon: Icon, color }) => (
                    <div key={label} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color}`}><Icon className="w-5 h-5" /></div>
                      <div>
                        <div className="text-2xl font-bold text-gray-900">{value}</div>
                        <div className="text-xs text-gray-500">{label}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Database */}
                  <div className="bg-white rounded-2xl border border-gray-200 p-5">
                    <h3 className="font-bold text-gray-900 flex items-center gap-2 mb-4"><Database className="w-4 h-4 text-indigo-600" /> قاعدة البيانات</h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">حجم قاعدة البيانات</span>
                        <span className="font-bold text-gray-900">{monitor.database.size}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">البيئة</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${monitor.environment === 'production' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                          {monitor.environment}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Node.js</span>
                        <span className="font-mono text-xs text-gray-700">{monitor.nodeVersion}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">وقت التشغيل</span>
                        <span className="font-medium text-gray-900">
                          {Math.floor(monitor.uptime / 3600)}س {Math.floor((monitor.uptime % 3600) / 60)}د {Math.floor(monitor.uptime % 60)}ث
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Backups */}
                  <div className="bg-white rounded-2xl border border-gray-200 p-5">
                    <h3 className="font-bold text-gray-900 flex items-center gap-2 mb-4"><Settings className="w-4 h-4 text-indigo-600" /> النسخ الاحتياطية</h3>
                    {monitor.backups.length === 0 ? (
                      <p className="text-sm text-gray-500 text-center py-4">لا توجد نسخ احتياطية</p>
                    ) : (
                      <div className="space-y-2">
                        {monitor.backups.map((b: any) => {
                          const typeLabel: Record<string, string> = { daily: 'يومية', weekly: 'أسبوعية', monthly: 'شهرية', yearly: 'سنوية', manual: 'يدوية' };
                          const typeColor: Record<string, string> = { daily: 'bg-blue-100 text-blue-700', weekly: 'bg-purple-100 text-purple-700', monthly: 'bg-orange-100 text-orange-700', yearly: 'bg-red-100 text-red-700', manual: 'bg-green-100 text-green-700' };
                          return (
                            <div key={b.backup_type} className="flex items-center justify-between text-sm">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${typeColor[b.backup_type] || 'bg-gray-100 text-gray-600'}`}>{typeLabel[b.backup_type] || b.backup_type}</span>
                              <span className="text-gray-600">{b.count} نسخة</span>
                              <span className="text-xs text-gray-400">{new Date(b.last_backup).toLocaleDateString('ar-EG')}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Tables */}
                <div className="bg-white rounded-2xl border border-gray-200 p-5">
                  <h3 className="font-bold text-gray-900 mb-4">إحصائيات الجداول</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-100">
                          <th className="text-right py-2 font-medium text-gray-600">الجدول</th>
                          <th className="text-left py-2 font-medium text-gray-600">عدد السجلات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monitor.tables.filter((t: any) => t.row_count > 0).map((t: any) => (
                          <tr key={t.table_name} className="border-b border-gray-50 hover:bg-gray-50">
                            <td className="py-2 font-mono text-xs text-gray-700">{t.table_name}</td>
                            <td className="py-2 text-left">
                              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded text-xs font-medium">{t.row_count}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Error Log */}
                <div className="bg-white rounded-2xl border border-gray-200 p-5">
                  <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${monitor.recentErrors?.length > 0 ? 'bg-red-500' : 'bg-green-500'}`} />
                    سجل الأخطاء
                    {monitor.recentErrors?.length > 0 && (
                      <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs rounded-full font-medium">{monitor.recentErrors.length}</span>
                    )}
                  </h3>
                  {!monitor.recentErrors || monitor.recentErrors.length === 0 ? (
                    <div className="text-center py-6">
                      <div className="text-3xl mb-2">✅</div>
                      <p className="text-sm text-gray-500">لا توجد أخطاء مسجّلة — النظام يعمل بشكل سليم</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {monitor.recentErrors.map((err: any, i: number) => (
                        <div key={i} className="border border-red-100 bg-red-50 rounded-lg p-3 text-xs">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-mono font-bold text-red-700">{err.method} {err.path}</span>
                            <span className="text-gray-400 text-[11px]">{new Date(err.time).toLocaleString('ar-EG')}</span>
                          </div>
                          <p className="text-red-600 font-medium">{err.message}</p>
                          {err.stack && (
                            <p className="text-gray-400 mt-1 truncate font-mono" title={err.stack}>{err.stack}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
