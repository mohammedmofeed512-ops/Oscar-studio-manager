export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  color: string;
  tier: number;
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  { id: 'streak_7', name: 'نجم الحضور', description: 'سجل دخول 7 أيام متتالية', category: 'التزام', icon: 'Star', color: 'amber', tier: 1 },
  { id: 'streak_15', name: 'ملك الالتزام', description: 'سجل دخول 15 يوم متتالي', category: 'التزام', icon: 'Crown', color: 'amber', tier: 2 },
  { id: 'streak_30', name: 'أسطورة الالتزام', description: 'سجل دخول 30 يوم متتالي', category: 'التزام', icon: 'Trophy', color: 'yellow', tier: 3 },
  { id: 'streak_60', name: 'حارس المنصة', description: 'سجل دخول 60 يوم متتالي', category: 'التزام', icon: 'ShieldCheck', color: 'orange', tier: 4 },

  { id: 'first_task', name: 'الخطوة الأولى', description: 'أكمل أول مهمة لك', category: 'إنجاز', icon: 'Footprints', color: 'green', tier: 1 },
  { id: 'tasks_10', name: 'منجز المهام', description: 'أكمل 10 مهام بنجاح', category: 'إنجاز', icon: 'CheckCircle', color: 'emerald', tier: 1 },
  { id: 'tasks_30', name: 'حاسم المهام', description: 'أكمل 30 مهمة بنجاح', category: 'إنجاز', icon: 'Zap', color: 'blue', tier: 2 },
  { id: 'tasks_50', name: 'صاقل المهام', description: 'أكمل 50 مهمة بنجاح', category: 'إنجاز', icon: 'Target', color: 'indigo', tier: 3 },
  { id: 'tasks_100', name: 'وحش الإنتاج', description: 'أكمل 100 مهمة بنجاح', category: 'إنجاز', icon: 'Flame', color: 'red', tier: 4 },

  { id: 'tasbeeh_7', name: 'مسبّح مبتدئ', description: 'أكمل التسبيح 7 أيام', category: 'عبادة', icon: 'Heart', color: 'rose', tier: 1 },
  { id: 'tasbeeh_30', name: 'خاشع', description: 'أكمل التسبيح 30 يوم', category: 'عبادة', icon: 'Sparkles', color: 'purple', tier: 2 },
  { id: 'tasbeeh_100', name: 'عابد متميز', description: 'أكمل التسبيح 100 يوم', category: 'عبادة', icon: 'Sun', color: 'yellow', tier: 3 },

  { id: 'points_50', name: 'جامع النقاط', description: 'اجمع 50 نقطة', category: 'نقاط', icon: 'Coins', color: 'lime', tier: 1 },
  { id: 'points_200', name: 'ثري النقاط', description: 'اجمع 200 نقطة', category: 'نقاط', icon: 'Gem', color: 'cyan', tier: 2 },
  { id: 'points_500', name: 'سلطان النقاط', description: 'اجمع 500 نقطة', category: 'نقاط', icon: 'Crown', color: 'violet', tier: 3 },

  { id: 'projects_10', name: 'رائد المشاريع', description: 'شارك في 10 مشاريع مختلفة', category: 'خاص', icon: 'Rocket', color: 'sky', tier: 2 },
];

export const BADGE_CATEGORIES = ['التزام', 'إنجاز', 'عبادة', 'نقاط', 'خاص'];

export const TIER_LABELS: Record<number, string> = {
  1: 'برونزي',
  2: 'فضي',
  3: 'ذهبي',
  4: 'أسطوري',
};

export const TIER_BORDER_COLORS: Record<number, string> = {
  1: 'border-amber-600',
  2: 'border-gray-400',
  3: 'border-yellow-400',
  4: 'border-purple-500',
};

export function getBadgeById(id: string): BadgeDefinition | undefined {
  return BADGE_DEFINITIONS.find(b => b.id === id);
}
