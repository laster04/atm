import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authApi } from '../services/api';
import i18n from 'i18next';
import { serverLocale } from '@/i18n/languages';
import { trackSignUp } from '@/utils/adsConversion';
import { Role } from '@types';
import type { User, AuthContextType } from '@types';

const AuthContext = createContext<AuthContextType | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (token && storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setLoading(false);
        return;
      }
      authApi.getMe()
        .then(res => setUser(res.data.user))
        .catch(() => {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          setUser(null);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  // The server writes e-mails in the language the user last picked in the app,
  // so a switch (or a first sign-in in another language) is passed on.
  useEffect(() => {
    if (!user) return;
    const sync = () => {
      const locale = serverLocale(i18n.language);
      if (user.locale === locale) return;
      authApi.updateProfile({ locale })
        .then(() => {
          const next = { ...user, locale };
          localStorage.setItem('user', JSON.stringify(next));
          setUser(next);
        })
        .catch(() => {
          // Not worth bothering the user; the next switch or sign-in tries again.
        });
    };
    sync();
    i18n.on('languageChanged', sync);
    return () => i18n.off('languageChanged', sync);
  }, [user]);

  const login = async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data;
  };

  const register = async (email: string, password: string, name: string) => {
    const res = await authApi.register({ email, password, name });
    trackSignUp();
    setUser(res.data.user);
    return res.data;
  };

  const startSession = (session: { user: User; token: string }) => {
    localStorage.setItem('token', session.token);
    localStorage.setItem('user', JSON.stringify(session.user));
    setUser(session.user);
  };

  const refreshUser = async () => {
    const res = await authApi.getMe();
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  const completeOnboarding = async () => {
    const res = await authApi.completeOnboarding();
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  };

  const completeTeamTour = async () => {
    const res = await authApi.completeTeamTour();
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  };

  /** Everything released so far counts as read for this account. */
  const markUpdatesSeen = async () => {
    if (!user) return;
    const res = await authApi.markUpdatesSeen();
    const next = { ...user, updatesSeenAt: res.data.updatesSeenAt };
    localStorage.setItem('user', JSON.stringify(next));
    setUser(next);
  };

  // These describe what the user actually manages, not a role they were given.
  // One account can be several of them at once - running a league and managing a
  // team are separate relations. The server re-checks every request; these only
  // decide what the UI offers.
  const isAdmin = () => user?.role === Role.ADMIN;
  const isSeasonManager = () => isAdmin() || (user?.manages?.leagues ?? 0) > 0;
  const isTeamManager = () => isAdmin() || (user?.manages?.teams ?? 0) > 0;
  const isTournamentManager = () => isAdmin() || (user?.manages?.series ?? 0) > 0;
  const canManageTeam = (teamManagerId?: string | null) =>
    isAdmin() || user?.id === teamManagerId || (user?.manages?.leagues ?? 0) > 0;

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      login,
      register,
      logout,
      completeOnboarding,
      completeTeamTour,
      isAdmin,
      isSeasonManager,
      isTeamManager,
      isTournamentManager,
      canManageTeam,
      markUpdatesSeen,
      startSession,
      refreshUser
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
