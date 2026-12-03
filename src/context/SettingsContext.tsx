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

interface SettingsCtx {
  settings: AppSettings;
  reload: () => Promise<void>;
}

const SettingsContext = createContext<SettingsCtx>({ settings: DEFAULT, reload: async () => {} });

const VALID_THEMES = ['basic', 'bauhaus', 'pop-art', 'scrapbook', 'glassmorphism', 'neo-brutalism'];

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT);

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
    document.title = settings.app_name;

    const theme = VALID_THEMES.includes(settings.theme) ? settings.theme : 'basic';
    if (theme === 'basic') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }

    const hex = settings.primary_color || '#4f46e5';
    document.documentElement.style.setProperty('--color-primary', hex);

    if (settings.favicon_url) {
      const link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (link) link.href = settings.favicon_url;
    }
  }, [settings]);

  return (
    <SettingsContext.Provider value={{ settings, reload }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
