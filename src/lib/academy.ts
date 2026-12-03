// Labels for the Academy department (أوسكار أكاديمي)
export const COURSE_STATUSES: Record<string, { label: string; color: string }> = {
  planned: { label: 'قيد التخطيط', color: 'bg-gray-100 text-gray-700 border-gray-300' },
  marketing: { label: 'قيد التسويق', color: 'bg-pink-100 text-pink-800 border-pink-300' },
  registration: { label: 'التسجيل مفتوح', color: 'bg-blue-100 text-blue-800 border-blue-300' },
  running: { label: 'جارية', color: 'bg-green-100 text-green-800 border-green-300' },
  finished: { label: 'انتهت', color: 'bg-purple-100 text-purple-800 border-purple-300' },
  cancelled: { label: 'ملغاة', color: 'bg-red-50 text-red-700 border-red-200' },
};
export const COURSE_FLOW = ['planned', 'marketing', 'registration', 'running', 'finished'];

export const COST_CATEGORIES: Record<string, string> = {
  internet: 'إنترنت', electricity: 'كهرباء', marketing: 'تسويق', venue: 'حجز قاعات / مساحات تدريبية',
  rewards: 'مكافآت', certificates: 'شهادات', hospitality: 'ضيافة', materials: 'مواد وأدوات', other: 'أخرى',
};

export const PAY_STATUS: Record<string, { label: string; color: string }> = {
  full: { label: 'أغلق الحساب', color: 'bg-green-100 text-green-800' },
  partial: { label: 'دفع جزئياً', color: 'bg-amber-100 text-amber-800' },
  unpaid: { label: 'لم يدفع', color: 'bg-red-100 text-red-700' },
  withdrawn: { label: 'منسحب', color: 'bg-gray-100 text-gray-500' },
};

export const STUDENT_PAYMENT_KINDS: Record<string, string> = { deposit: 'دفعة أولى', installment: 'قسط', full: 'الرسوم كاملة' };

export const SALES_CHANNELS: Record<string, string> = {
  instagram: 'إنستغرام', facebook: 'فيسبوك', whatsapp: 'واتساب', tiktok: 'تيك توك', youtube: 'يوتيوب',
  website: 'الموقع الإلكتروني', platform: 'منصة تعليمية', referral: 'توصية / معارف', direct: 'مباشر في الاستوديو', other: 'أخرى',
};

export const SECTION_STATE: Record<string, { label: string; color: string; bar: string }> = {
  below_min: { label: 'دون الحد الأدنى', color: 'bg-red-100 text-red-700', bar: '#ef4444' },
  ok: { label: 'تحقق الحد الأدنى', color: 'bg-green-100 text-green-800', bar: '#22c55e' },
  full: { label: 'ممتلئة', color: 'bg-indigo-100 text-indigo-800', bar: '#6366f1' },
};
