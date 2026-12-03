import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { User, Lock, Save, FileText, Palette, Smile, X, Search, Star, Crown, Trophy, ShieldCheck, CheckCircle, Zap, Target, Flame, Heart, Sparkles, Sun, Coins, Gem, Rocket, Footprints, Award as AwardIcon } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import Toast from '@/components/Toast';
import { cn } from '@/lib/utils';
import { THEMES, COLOR_PALETTES } from '@/lib/themes';
import { useSettings } from '@/context/SettingsContext';
import Avatar, { ICONS_MAP } from '@/components/Avatar';
import { BADGE_DEFINITIONS, BADGE_CATEGORIES, TIER_LABELS, TIER_BORDER_COLORS, type BadgeDefinition } from '@/lib/badges';

const BADGE_ICON_MAP: Record<string, any> = {
  Star, Crown, Trophy, ShieldCheck, CheckCircle, Zap, Target, Flame,
  Heart, Sparkles, Sun, Coins, Gem, Rocket, Footprints,
};

const BADGE_COLOR_MAP: Record<string, { bg: string; text: string; border: string }> = {
  amber: { bg: 'bg-amber-100', text: 'text-amber-600', border: 'border-amber-300' },
  yellow: { bg: 'bg-yellow-100', text: 'text-yellow-600', border: 'border-yellow-300' },
  orange: { bg: 'bg-orange-100', text: 'text-orange-600', border: 'border-orange-300' },
  green: { bg: 'bg-green-100', text: 'text-green-600', border: 'border-green-300' },
  emerald: { bg: 'bg-emerald-100', text: 'text-emerald-600', border: 'border-emerald-300' },
  blue: { bg: 'bg-blue-100', text: 'text-blue-600', border: 'border-blue-300' },
  indigo: { bg: 'bg-indigo-100', text: 'text-indigo-600', border: 'border-indigo-300' },
  red: { bg: 'bg-red-100', text: 'text-red-600', border: 'border-red-300' },
  rose: { bg: 'bg-rose-100', text: 'text-rose-600', border: 'border-rose-300' },
  purple: { bg: 'bg-purple-100', text: 'text-purple-600', border: 'border-purple-300' },
  violet: { bg: 'bg-violet-100', text: 'text-violet-600', border: 'border-violet-300' },
  lime: { bg: 'bg-lime-100', text: 'text-lime-600', border: 'border-lime-300' },
  cyan: { bg: 'bg-cyan-100', text: 'text-cyan-600', border: 'border-cyan-300' },
  sky: { bg: 'bg-sky-100', text: 'text-sky-600', border: 'border-sky-300' },
};

const AVATAR_COLORS = [
  'bg-indigo-100 text-indigo-600',
  'bg-red-100 text-red-600',
  'bg-green-100 text-green-600',
  'bg-blue-100 text-blue-600',
  'bg-yellow-100 text-yellow-600',
  'bg-purple-100 text-purple-600',
  'bg-pink-100 text-pink-600',
  'bg-gray-100 text-gray-600',
  'bg-orange-100 text-orange-600',
  'bg-teal-100 text-teal-600',
  'bg-cyan-100 text-cyan-600',
  'bg-lime-100 text-lime-600',
  'bg-emerald-100 text-emerald-600',
  'bg-rose-100 text-rose-600',
  'bg-slate-100 text-slate-600',
];

const EMOJIS = [
  '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇',
  '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚',
  '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩',
  '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹', '😣',
  '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬',
  '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗',
  '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯',
  '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐',
  '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈',
  '👿', '👹', '👺', '🤡', '💩', '👻', '💀', '👽', '👾', '🤖',
  '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾', '🙈',
  '🙉', '🙊', '🐵', '🐶', '🐺', '🐱', '🦁', '🐯', '🦒', '🦊',
  '🦝', '🐮', '🐷', '🐗', '🐭', '🐹', '🐰', '🐻', '🐨', '🐼',
  '🐸', '🦓', '🐴', '🦄', '🐔', '🐲', '🐽', '🐾', '🐒', '🦍',
  '🦧', '🦮', '🐕', '🐩', '🐈', '🐅', '🐆', '🐎', '🦌', '🦏',
  '🦛', '🐂', '🐃', '🐄', '🐖', '🐏', '🐑', '🐐', '🐪', '🐫',
  '🦙', '🦘', '🦥', '🦨', '🦡', '🐘', '🐁', '🐀', '🦔', '🐇',
  '🐿', '🦎', '🐊', '🐢', '🐍', '🐉', '🦕', '🦖', '🦦', '🦈',
  '🐬', '🐳', '🐋', '🐟', '🐠', '🐡', '🦐', '🦑', '🐙', '🦞',
  '🦀', '🐚', '🦆', '🐓', '🦃', '🦅', '🕊', '🦢', '🦜', '🦩',
  '🦚', '🦉', '🐦', '🐧', '🐥', '🐤', '🐣', '🦇', '🦋', '🐌',
  '🐛', '🦟', '🦗', '🐜', '🐝', '🐞', '🦂', '🕷', '🕸', '🦠',
  '💐', '🌸', '💮', '🏵', '🌹', '🥀', '🌺', '🌻', '🌼', '🌷',
  '🌱', '🌲', '🌳', '🌴', '🌵', '🌾', '🌿', '☘', '🍀', '🍁',
  '🍂', '🍃', '🍄', '🌰', '🎨', '🎭', '🎬', '🎤', '🎧', '🎮',
  '🏆', '🏅', '🥇', '⚽', '🏀', '🎾', '🎯', '🔮', '💎', '👑',
  '🔥', '⭐', '🌟', '✨', '💫', '🌈', '☀', '🌙', '❤', '💙',
  '💚', '💛', '💜', '🤍', '🖤', '💯', '✅', '❌', '⚡', '💡',
];

export default function Profile() {
  const { userId, refreshProfile } = useAuth();
  const [member, setMember] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const { settings: appSettings, appearance, saveAppearance } = useSettings();
  const pickAppearance = async (next: { ui_theme: string | null; ui_color: string | null }) => {
    const ok = await saveAppearance(next);
    setToast(ok ? { message: 'تم حفظ مظهرك', type: 'success' } : { message: 'تم التطبيق على هذا الجهاز فقط — تعذّر الحفظ على الخادم', type: 'error' });
  };

  const [isIconModalOpen, setIsIconModalOpen] = useState(false);
  const [iconTab, setIconTab] = useState<'icons' | 'emojis'>('icons');
  const [searchQuery, setSearchQuery] = useState('');

  const [formData, setFormData] = useState({
    password: '',
    description: '',
    avatar: '',
    avatarIcon: ''
  });

  const [earnedBadges, setEarnedBadges] = useState<any[]>([]);
  const [selectedBadgeIds, setSelectedBadgeIds] = useState<string[]>([]);
  const [savedSelectedBadgeIds, setSavedSelectedBadgeIds] = useState<string[]>([]);
  const [badgesSaving, setBadgesSaving] = useState(false);

  useEffect(() => {
    if (userId) {
      fetchProfile();
      fetchBadges();
      fetchSelectedBadges();
    }
  }, [userId]);

  const fetchProfile = async () => {
    try {
      setIsLoading(true);
      const res = await fetch(`/api/team/${userId}`);
      if (!res.ok) throw new Error('Failed to fetch profile');
      const data = await res.json();
      setMember(data);
      setFormData({
        password: data.password || '',
        description: data.description || '',
        avatar: data.avatar || AVATAR_COLORS[0],
        avatarIcon: data.avatar_icon || ''
      });
    } catch (error) {
      console.error('Error fetching profile:', error);
      setToast({ message: 'حدث خطأ أثناء تحميل البيانات', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  const fetchBadges = async () => {
    try {
      const res = await fetch(`/api/badges/${userId}`);
      if (res.ok) {
        const data = await res.json();
        setEarnedBadges(data);
      }
    } catch (error) {
      console.error('Error fetching badges:', error);
    }
  };

  const fetchSelectedBadges = async () => {
    try {
      const res = await fetch(`/api/badges/${userId}/selected`);
      if (res.ok) {
        const data = await res.json();
        const ids = data.map((b: any) => b.badge_id);
        setSelectedBadgeIds(ids);
        setSavedSelectedBadgeIds(ids);
      }
    } catch (error) {
      console.error('Error fetching selected badges:', error);
    }
  };

  const toggleBadgeSelection = (badgeId: string) => {
    const isEarned = earnedBadges.some((b: any) => b.badge_id === badgeId);
    if (!isEarned) return;

    setSelectedBadgeIds(prev => {
      if (prev.includes(badgeId)) {
        return prev.filter(id => id !== badgeId);
      }
      if (prev.length >= 3) {
        return prev;
      }
      return [...prev, badgeId];
    });
  };

  const saveSelectedBadges = async () => {
    setBadgesSaving(true);
    try {
      const res = await fetch(`/api/badges/${userId}/selected`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ badges: selectedBadgeIds })
      });
      if (!res.ok) throw new Error('Failed to save selected badges');
      setSavedSelectedBadgeIds([...selectedBadgeIds]);
      setToast({ message: 'تم حفظ الشارات المختارة بنجاح', type: 'success' });
    } catch (error) {
      console.error('Error saving selected badges:', error);
      setToast({ message: 'حدث خطأ أثناء حفظ الشارات', type: 'error' });
    } finally {
      setBadgesSaving(false);
    }
  };

  const isBadgeEarned = (badgeId: string) => earnedBadges.some((b: any) => b.badge_id === badgeId);
  const getEarnedDate = (badgeId: string) => {
    const badge = earnedBadges.find((b: any) => b.badge_id === badgeId);
    return badge?.earned_at ? new Date(badge.earned_at).toLocaleDateString('ar-EG') : null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;

    try {
      const res = await fetch(`/api/team/${member.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: formData.password,
          description: formData.description,
          avatar: formData.avatar,
          avatar_icon: formData.avatarIcon
        })
      });
      if (!res.ok) throw new Error('Failed to update profile');

      setToast({ message: 'تم تحديث البيانات بنجاح', type: 'success' });
      await refreshProfile();
    } catch (error) {
      console.error('Error updating profile:', error);
      setToast({ message: 'حدث خطأ أثناء حفظ البيانات', type: 'error' });
    }
  };

  if (isLoading) return <LoadingSpinner />;
  if (!member) return <div className="text-center py-12 text-gray-500">لم يتم العثور على بيانات المستخدم</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="bg-indigo-600 h-32 flex items-end justify-center pb-6 relative">
          <div className="absolute -bottom-12 w-24 h-24 bg-white rounded-full p-1 shadow-lg group">
            <Avatar
              icon={formData.avatarIcon}
              color={formData.avatar}
              size="xl"
              className="w-full h-full cursor-pointer hover:opacity-90"
              onClick={() => setIsIconModalOpen(true)}
            />
            <button
              onClick={() => setIsIconModalOpen(true)}
              className="absolute bottom-0 right-0 bg-indigo-600 text-white p-1.5 rounded-full shadow-md hover:bg-indigo-700 transition-colors"
              title="تغيير الأيقونة"
            >
              <User className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="pt-16 pb-8 px-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900">{member.name}</h1>
          <p className="text-indigo-600 font-medium">{member.role}</p>
          <div className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            {member.type === 'admin' ? 'مدير' : member.type === 'partner' ? 'شريك' : member.type?.startsWith('trainee') ? 'متدرب' : 'عضو فريق'}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2">
          <User className="w-5 h-5 text-indigo-600" />
          بيانات الحساب
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
              <Smile className="w-4 h-4" />
              أيقونة الملف الشخصي
            </label>
            <div className="flex items-center gap-4">
              <Avatar icon={formData.avatarIcon} color={formData.avatar} size="lg" />
              <button
                type="button"
                onClick={() => setIsIconModalOpen(true)}
                className="px-4 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
              >
                تغيير الأيقونة
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
              <Palette className="w-4 h-4" />
              لون الأيقونة الشخصية
            </label>
            <div className="flex flex-wrap gap-3">
              {AVATAR_COLORS.map((colorClass) => (
                <button
                  key={colorClass}
                  type="button"
                  onClick={() => setFormData({ ...formData, avatar: colorClass })}
                  className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all",
                    colorClass,
                    formData.avatar === colorClass ? "border-gray-900 scale-110" : "border-transparent hover:scale-105"
                  )}
                >
                  <Avatar icon={formData.avatarIcon} color="bg-transparent" size="sm" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">الاسم (للقراءة فقط)</label>
            <input
              type="text"
              value={member.name}
              disabled
              className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-500 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">البريد الإلكتروني (للقراءة فقط)</label>
            <input
              type="email"
              value={member.email || 'غير مسجل'}
              disabled
              className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-500 cursor-not-allowed"
            />
            <p className="text-xs text-gray-400 mt-1">لا يمكن تعديل البيانات الأساسية إلا من قبل الإدارة</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-2">
              <Lock className="w-4 h-4" />
              كلمة المرور
            </label>
            <input
              type="text"
              value={formData.password}
              onChange={e => setFormData({...formData, password: e.target.value})}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="أدخل كلمة المرور الجديدة"
            />
            <p className="text-xs text-gray-400 mt-1">يمكنك تغيير كلمة المرور، وستكون مرئية للإدارة</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-2">
              <FileText className="w-4 h-4" />
              نبذة / وصف
            </label>
            <textarea
              value={formData.description}
              onChange={e => setFormData({...formData, description: e.target.value})}
              rows={4}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="أضف نبذة عنك أو ملاحظات..."
            />
          </div>

          <div className="flex justify-end pt-4 border-t border-gray-100">
            <button
              type="submit"
              className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
            >
              <Save className="w-4 h-4" />
              حفظ التغييرات
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <Palette className="w-5 h-5 text-indigo-600" />
            مظهر التطبيق
          </h2>
          {(appearance.ui_theme || appearance.ui_color) && (
            <button
              onClick={() => pickAppearance({ ui_theme: null, ui_color: null })}
              className="text-sm text-gray-500 hover:text-indigo-600 underline"
            >
              الرجوع لمظهر الشركة
            </button>
          )}
        </div>
        <p className="text-sm text-gray-500 mb-5">اختر الستايل والألوان التي تفضلها. يُحفظ لحسابك ويظهر لك أنت فقط على أي جهاز تدخل منه.</p>

        <h3 className="text-sm font-semibold text-gray-700 mb-3">ستايل التصميم</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          {THEMES.map(t => {
            const active = (appearance.ui_theme || appSettings.theme) === t.id;
            const border = t.id === 'bauhaus' ? '1.5px solid #000' : (t.id === 'pop-art' || t.id === 'neo-brutalism') ? '2px solid #000' : '1px solid rgba(0,0,0,0.1)';
            const shadow = (t.id === 'pop-art' || t.id === 'neo-brutalism') ? '3px 3px 0 #000' : undefined;
            const radius = (t.id === 'bauhaus' || t.id === 'neo-brutalism') ? '0' : '4px';
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => pickAppearance({ ui_theme: t.id, ui_color: appearance.ui_color })}
                className={cn('relative rounded-xl border-2 overflow-hidden transition-all text-right',
                  active ? 'border-indigo-600 shadow-lg scale-[1.02]' : 'border-gray-200 hover:border-gray-400')}
              >
                <div className="h-16 flex" style={{ background: t.preview.bg }}>
                  <div className="w-8 h-full flex-shrink-0" style={{ background: t.preview.sidebar }} />
                  <div className="flex-1 flex flex-col">
                    <div className="h-4 flex-shrink-0" style={{ background: t.preview.header }} />
                    <div className="flex-1 p-1 flex flex-col justify-center gap-1">
                      <div className="h-2.5 mx-1" style={{ background: t.preview.card, border, boxShadow: shadow, borderRadius: radius }} />
                      <div className="h-2.5 mx-1" style={{ background: t.preview.card, border, boxShadow: shadow, borderRadius: radius }} />
                    </div>
                  </div>
                </div>
                <div className="p-2 bg-white border-t border-gray-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900">{t.name}</span>
                    {active && <CheckCircle className="w-4 h-4 text-indigo-600" />}
                  </div>
                  <p className="text-xs text-gray-400">{t.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        <h3 className="text-sm font-semibold text-gray-700 mb-3">اللون الأساسي</h3>
        <div className="flex flex-wrap gap-2">
          {COLOR_PALETTES.map(pl => {
            const active = (appearance.ui_color || appSettings.primary_color) === pl.color;
            return (
              <button
                key={pl.id}
                type="button"
                title={pl.name}
                onClick={() => pickAppearance({ ui_theme: appearance.ui_theme, ui_color: pl.color })}
                className={cn('w-9 h-9 rounded-full border-2 transition-transform hover:scale-110',
                  active ? 'border-gray-900 scale-110 ring-2 ring-offset-2 ring-gray-300' : 'border-white shadow')}
                style={{ backgroundColor: pl.color }}
              />
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <AwardIcon className="w-5 h-5 text-indigo-600" />
            الأوسمة والشارات
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500">
              المختارة: {selectedBadgeIds.length}/3
            </span>
            {JSON.stringify(selectedBadgeIds) !== JSON.stringify(savedSelectedBadgeIds) && (
              <button
                onClick={saveSelectedBadges}
                disabled={badgesSaving}
                className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-1.5 rounded-lg hover:bg-indigo-700 transition-colors text-sm disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {badgesSaving ? 'جاري الحفظ...' : 'حفظ الاختيار'}
              </button>
            )}
          </div>
        </div>

        <p className="text-sm text-gray-500 mb-6">اضغط على أي شارة مكتسبة لاختيارها (حتى 3 شارات) لعرضها في لوحة التحكم</p>

        {BADGE_CATEGORIES.map(category => {
          const categoryBadges = BADGE_DEFINITIONS.filter(b => b.category === category);
          return (
            <div key={category} className="mb-6 last:mb-0">
              <h3 className="text-sm font-semibold text-gray-700 mb-3 border-b border-gray-100 pb-2">{category}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {categoryBadges.map(badge => {
                  const earned = isBadgeEarned(badge.id);
                  const earnedDate = getEarnedDate(badge.id);
                  const selected = selectedBadgeIds.includes(badge.id);
                  const colors = BADGE_COLOR_MAP[badge.color] || BADGE_COLOR_MAP.amber;
                  const BadgeIcon = BADGE_ICON_MAP[badge.icon] || Star;

                  return (
                    <button
                      key={badge.id}
                      onClick={() => toggleBadgeSelection(badge.id)}
                      disabled={!earned}
                      className={cn(
                        "relative p-3 rounded-xl border-2 text-center transition-all",
                        earned
                          ? cn(
                              colors.bg,
                              selected
                                ? "border-indigo-500 ring-2 ring-indigo-200 scale-[1.02]"
                                : cn(colors.border, "hover:scale-[1.02] hover:shadow-md")
                            )
                          : "bg-gray-50 border-gray-200 opacity-60 cursor-not-allowed"
                      )}
                    >
                      {selected && (
                        <div className="absolute -top-2 -right-2 w-5 h-5 bg-indigo-600 rounded-full flex items-center justify-center">
                          <CheckCircle className="w-3.5 h-3.5 text-white" />
                        </div>
                      )}
                      <div className={cn(
                        "w-10 h-10 rounded-full flex items-center justify-center mx-auto mb-2",
                        earned ? cn(colors.bg, colors.text) : "bg-gray-200 text-gray-400"
                      )}>
                        {earned ? (
                          <BadgeIcon className="w-5 h-5" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )}
                      </div>
                      <p className={cn(
                        "text-xs font-bold mb-0.5",
                        earned ? "text-gray-900" : "text-gray-400"
                      )}>
                        {badge.name}
                      </p>
                      <p className={cn(
                        "text-[10px] leading-tight",
                        earned ? "text-gray-600" : "text-gray-400"
                      )}>
                        {badge.description}
                      </p>
                      {earnedDate && (
                        <p className="text-[10px] text-gray-400 mt-1">{earnedDate}</p>
                      )}
                      <span className={cn(
                        "inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded-full",
                        earned
                          ? cn(TIER_BORDER_COLORS[badge.tier], "border bg-white/50 text-gray-600")
                          : "border border-gray-300 text-gray-400"
                      )}>
                        {TIER_LABELS[badge.tier]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {isIconModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[80vh] flex flex-col">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">اختر أيقونة شخصية</h3>
              <button
                onClick={() => setIsIconModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-gray-100">
              <div className="flex gap-4 mb-4">
                <button
                  onClick={() => setIconTab('icons')}
                  className={cn(
                    "flex-1 py-2 text-sm font-medium rounded-lg transition-colors",
                    iconTab === 'icons'
                      ? "bg-indigo-50 text-indigo-600"
                      : "text-gray-600 hover:bg-gray-50"
                  )}
                >
                  أيقونات
                </button>
                <button
                  onClick={() => setIconTab('emojis')}
                  className={cn(
                    "flex-1 py-2 text-sm font-medium rounded-lg transition-colors",
                    iconTab === 'emojis'
                      ? "bg-indigo-50 text-indigo-600"
                      : "text-gray-600 hover:bg-gray-50"
                  )}
                >
                  رموز تعبيرية
                </button>
              </div>

              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="بحث..."
                  className="w-full pl-4 pr-10 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-500"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-4">
                <button
                  onClick={() => {
                    setFormData({ ...formData, avatarIcon: '' });
                    setIsIconModalOpen(false);
                  }}
                  className={cn(
                    "aspect-square rounded-lg flex items-center justify-center transition-all hover:bg-gray-50",
                    !formData.avatarIcon ? "bg-indigo-50 text-indigo-600 ring-2 ring-indigo-600" : "text-gray-600 border border-gray-100"
                  )}
                  title="افتراضي"
                >
                  <User className="w-6 h-6" />
                </button>
                {iconTab === 'icons' ? (
                  Object.keys(ICONS_MAP)
                    .filter(name => name.toLowerCase().includes(searchQuery.toLowerCase()))
                    .map((name) => {
                      const Icon = ICONS_MAP[name];
                      return (
                        <button
                          key={name}
                          onClick={() => {
                            setFormData({ ...formData, avatarIcon: name });
                            setIsIconModalOpen(false);
                          }}
                          className={cn(
                            "aspect-square rounded-lg flex items-center justify-center transition-all hover:bg-gray-50",
                            formData.avatarIcon === name ? "bg-indigo-50 text-indigo-600 ring-2 ring-indigo-600" : "text-gray-600 border border-gray-100"
                          )}
                          title={name}
                        >
                          <Icon className="w-6 h-6" />
                        </button>
                      );
                    })
                ) : (
                  EMOJIS
                    .filter(emoji => emoji.includes(searchQuery))
                    .map((emoji, index) => (
                      <button
                        key={index}
                        onClick={() => {
                          setFormData({ ...formData, avatarIcon: emoji });
                          setIsIconModalOpen(false);
                        }}
                        className={cn(
                          "aspect-square rounded-lg flex items-center justify-center text-2xl transition-all hover:bg-gray-50",
                          formData.avatarIcon === emoji ? "bg-indigo-50 ring-2 ring-indigo-600" : "border border-gray-100"
                        )}
                      >
                        {emoji}
                      </button>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
