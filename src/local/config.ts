// Cloud sync settings (publishable values only)
export const SUPABASE_URL = (import.meta.env.VITE_TEST_SB_URL as string) || 'https://qpccdnhznxtwklctyzgz.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_vUaw-ItGhc0TtIlifv9HNQ_z2wtDoUm';
export const LOGIN_DOMAIN = 'oscar-studio.team';
export const DEVICE_RANGE = 10_000_000; // each device creates ids in its own range: device n -> [n*1e7, (n+1)*1e7)
