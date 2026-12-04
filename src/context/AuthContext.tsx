import React, { createContext, useContext, useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

interface AuthContextType {
  user: string | null;
  role: 'admin' | 'team' | 'trainee' | 'partner' | null;
  userId: string | number | null;
  avatar: string | null;
  avatarIcon: string | null;
  login: (username: string, role: 'admin' | 'team' | 'trainee' | 'partner', id?: string | number) => void;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  firebaseUser: any;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const MANAGERS = [
  'اسلام مفيد',
  'احمد حسن',
  'محمد مفيد'
];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<string | null>(localStorage.getItem('studio_user'));
  const [role, setRole] = useState<'admin' | 'team' | 'trainee' | 'partner' | null>(
    localStorage.getItem('studio_role') as any
  );
  const [userId, setUserId] = useState<string | number | null>(() => {
    const id = localStorage.getItem('studio_user_id');
    return id ? (isNaN(Number(id)) ? id : parseInt(id)) : null;
  });
  const [avatar, setAvatar] = useState<string | null>(null);
  const [avatarIcon, setAvatarIcon] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!loading && !user && location.pathname !== '/login' && location.pathname !== '/install' && !location.pathname.startsWith('/superadmin')) {
      navigate('/login');
    }
    if (userId) {
      refreshProfile();
    }
  }, [user, location.pathname, userId, loading]);

  const refreshProfile = async () => {
    if (!userId) return;
    try {
      const response = await fetch(`/api/team/${userId}`);
      if (response.ok) {
        const data = await response.json();
        setAvatar(data.avatar || null);
        setAvatarIcon(data.avatar_icon || null);
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    }
  };

  const login = (username: string, role: 'admin' | 'team' | 'trainee' | 'partner', id?: string | number) => {
    if (import.meta.env.VITE_CLOUD) return;
    setUser(username);
    setRole(role);
    if (id) setUserId(id);
    
    localStorage.setItem('studio_user', username);
    localStorage.setItem('studio_role', role);
    if (id) localStorage.setItem('studio_user_id', id.toString());
    window.dispatchEvent(new Event('studio-user-changed'));

    if (id) {
      fetch(`/api/login-streak/${id}`, { method: 'POST' }).catch(() => {});
    }
    
    if (role === 'team' || role === 'trainee') {
      navigate('/team-dashboard');
    } else if (role === 'partner') {
      navigate('/partner-dashboard');
    } else {
      navigate('/');
    }
  };

  const logout = async () => {
    if (import.meta.env.VITE_CLOUD) {
      try {
        const eng = await import('../local/engine');
        await Promise.race([eng.syncNow(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
        eng.signOutLocal();
      } catch { /* ignore */ }
      ['studio_user', 'studio_role', 'studio_user_id', 'studio_admin_dept'].forEach((k) => localStorage.removeItem(k));
      window.location.replace(window.location.pathname);
      return;
    }
    setUser(null);
    setRole(null);
    setUserId(null);
    setAvatar(null);
    setAvatarIcon(null);
    
    localStorage.removeItem('studio_user');
    localStorage.removeItem('studio_role');
    localStorage.removeItem('studio_user_id');
    localStorage.removeItem('studio_admin_dept');
    window.dispatchEvent(new Event('studio-user-changed'));

    if (import.meta.env.VITE_CLOUD) {
      // cloud version: send pending changes, then end the account session
      try {
        const eng = await import('../local/engine');
        // send pending changes (at most 4 s), then always end the session
        await Promise.race([eng.syncNow(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
        eng.signOutLocal();
      } catch { /* ignore */ }
      window.location.replace(window.location.pathname);
      return;
    }
    navigate('/login');
  };

  return (
    <AuthContext.Provider value={{ user, role, userId, avatar, avatarIcon, login, logout, refreshProfile, firebaseUser, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
