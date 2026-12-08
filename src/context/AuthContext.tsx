import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, tokenStore } from '../lib/api';
import type { AuthResponse, MeResponse, RegisterPayload } from '../lib/types';

interface AuthContextValue {
  me: MeResponse | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<MeResponse>;
  register: (payload: RegisterPayload) => Promise<MeResponse>;
  logout: (options?: { everywhere?: boolean }) => Promise<void>;
  refresh: () => Promise<MeResponse | null>;
  applyMe: (me: MeResponse) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      if (!tokenStore.get()) {
        setLoading(false);
        return;
      }
      try {
        const response = await api.me();
        if (active) setMe(response);
      } catch {
        tokenStore.clear();
      } finally {
        if (active) setLoading(false);
      }
    };
    boot();
    const onUnauthorized = () => setMe(null);
    window.addEventListener('sankofa:unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('sankofa:unauthorized', onUnauthorized);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response: AuthResponse = await api.login(email, password);
    tokenStore.set(response.token);
    setMe(response);
    return response;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const response: AuthResponse = await api.register(payload);
    tokenStore.set(response.token);
    setMe(response);
    return response;
  }, []);

  const logout = useCallback(async (options: { everywhere?: boolean } = {}) => {
    if (tokenStore.get()) {
      // Le serveur marque le membre hors ligne (et révoque toutes les sessions si demandé).
      // La déconnexion locale a lieu même si l'appel échoue.
      try {
        await api.logout(!!options.everywhere);
      } catch {
        // hors ligne : on déconnecte quand même cet appareil
      }
    }
    tokenStore.clear();
    setMe(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) return null;
    try {
      const response = await api.me();
      setMe(response);
      return response;
    } catch {
      return null;
    }
  }, []);

  const applyMe = useCallback((response: MeResponse) => setMe(response), []);

  return (
    <AuthContext.Provider value={{ me, loading, login, register, logout, refresh, applyMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return context;
}
