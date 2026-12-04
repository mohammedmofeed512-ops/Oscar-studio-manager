import React, { createContext, useContext, useEffect, useState } from 'react';

export interface AppSettings {
  app_name: string;
  short_name: string;
  primary_color: string;
  logo_url: string;
  favicon_url: string;
  theme: string;
  color_palette: string;
  sections: {
    projects: boolean;
    tasks: boolean;
    management: boolean;
    team: boolean;
    trainees: boolean;
    partners: boolean;
    finance: boolean;
    expenses: boolean;
    goals: boolean;
    financial_history: boolean;
    company_status: boolean;
    tasbeeh: boolean;
  };
}

const DEFAULT: AppSettings = {
  app_name: 'Oscar Studio',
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

export interface Appearance { ui_theme: string | null; ui_color: string | null }

interface SettingsCtx {
  settings: AppSettings;
  reload: () => Promise<void>;
  appearance: Appearance;
  saveAppearance: (a: Appearance) => Promise<boolean>;
}

const SettingsContext = createContext<SettingsCtx>({
  settings: DEFAULT, reload: async () => {},
  appearance: { ui_theme: null, ui_color: null }, saveAppearance: async () => false,
});

const EMPTY: Appearance = { ui_theme: null, ui_color: null };
const cacheKey = (id: string) => `studio_appearance_${id}`;
function readCached(): Appearance {
  const id = localStorage.getItem('studio_user_id');
  if (!id) return EMPTY;
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(cacheKey(id)) || '{}') }; } catch { return EMPTY; }
}

const VALID_THEMES = ['basic', 'bauhaus', 'oscar', 'scrapbook', 'glassmorphism', 'neo-brutalism'];

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT);
  const [appearance, setAppearance] = useState<Appearance>(readCached);

  // Personal style of the logged-in user (saved on the server, cached on the device)
  const loadAppearance = async () => {
    const id = localStorage.getItem('studio_user_id');
    if (!id) { setAppearance(EMPTY); return; }
    setAppearance(readCached());
    try {
      const res = await fetch(`/api/team/${id}/appearance`);
      if (res.ok) {
        const a = { ...EMPTY, ...(await res.json()) };
        setAppearance(a);
        localStorage.setItem(cacheKey(id), JSON.stringify(a));
      }
    } catch {}
  };

  const saveAppearance = async (a: Appearance) => {
    const id = localStorage.getItem('studio_user_id');
    if (!id) return false;
    setAppearance(a);
    localStorage.setItem(cacheKey(id), JSON.stringify(a));
    try {
      const res = await fetch(`/api/team/${id}/appearance`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a),
      });
      return res.ok;
    } catch { return false; }
  };

  useEffect(() => {
    loadAppearance();
    window.addEventListener('studio-user-changed', loadAppearance);
    return () => window.removeEventListener('studio-user-changed', loadAppearance);
  }, []);

  const reload = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        setSettings({ ...DEFAULT, ...data, sections: { ...DEFAULT.sections, ...(data.sections || {}) } });
      }
    } catch {}
  };

  useEffect(() => {
    reload();
  }, []);

  useEffect(() => {
    document.title = !settings.app_name || settings.app_name === 'Oscar Team Work' ? 'Oscar Studio' : settings.app_name;

    // the studio style comes first; a user's own choice from the profile overrides it
    let wanted = appearance.ui_theme || (settings.theme && settings.theme !== 'basic' ? settings.theme : 'oscar');
    if (wanted === 'pop-art') wanted = 'oscar'; // Pop Art was replaced by the studio style
    const theme = VALID_THEMES.includes(wanted) ? wanted : 'basic';
    // "oscar" = the glass style in the studio colours (olive + gold)
    if (theme === 'oscar') document.documentElement.setAttribute('data-brand', 'oscar');
    else document.documentElement.removeAttribute('data-brand');
    if (theme === 'basic') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme === 'oscar' ? 'glassmorphism' : theme);
    }

    const hex = appearance.ui_color || settings.primary_color || '#4f46e5';
    document.documentElement.style.setProperty('--color-primary', hex);

    if (settings.favicon_url) {
      const link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (link) link.href = settings.favicon_url;
    }
  }, [settings, appearance]);

  return (
    <SettingsContext.Provider value={{ settings, reload, appearance, saveAppearance }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
