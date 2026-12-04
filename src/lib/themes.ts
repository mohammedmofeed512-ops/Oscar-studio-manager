// Design styles and colour palettes, shared by Super Admin and the Profile page
export const THEMES = [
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
    id: 'oscar',
    name: 'Oscar Studio',
    desc: 'زجاجي بهوية الاستوديو',
    preview: { bg: 'linear-gradient(135deg,#1c2614,#46593c,#8a7a2c)', sidebar: 'rgba(20,28,14,0.8)', header: 'rgba(20,28,14,0.7)', card: 'rgba(24,33,18,0.6)', text: '#ffffff', accent: '#ffcc23' },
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

export const COLOR_PALETTES = [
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
