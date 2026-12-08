import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { adminApi, adminTokenStore, type Admin } from './api';

interface AdminAuthValue {
  admin: Admin | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Admin>;
  logout: () => void;
  refresh: () => Promise<Admin | null>;
}

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      if (!adminTokenStore.get()) {
        setLoading(false);
        return;
      }
      try {
        const response = await adminApi.me();
        if (active) setAdmin(response.admin);
      } catch {
        adminTokenStore.clear();
      } finally {
        if (active) setLoading(false);
      }
    };
    boot();
    const onUnauthorized = () => setAdmin(null);
    window.addEventListener('sankofa:admin-unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('sankofa:admin-unauthorized', onUnauthorized);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await adminApi.login(email, password);
    adminTokenStore.set(response.token);
    setAdmin(response.admin);
    return response.admin;
  }, []);

  const logout = useCallback(() => {
    // Révocation côté serveur (best effort), puis nettoyage local immédiat.
    if (adminTokenStore.get()) adminApi.logout().catch(() => undefined).finally(() => adminTokenStore.clear());
    else adminTokenStore.clear();
    setAdmin(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!adminTokenStore.get()) return null;
    try {
      const response = await adminApi.me();
      setAdmin(response.admin);
      return response.admin;
    } catch {
      return null;
    }
  }, []);

  return (
    <AdminAuthContext.Provider value={{ admin, loading, login, logout, refresh }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

/** Indique si l'administrateur connecté dispose d'un droit (miroir de la matrice serveur). */
export function useCan(): (permission: string) => boolean {
  const { admin } = useAdmin();
  return (permission: string) => !!admin && (!admin.permissions || admin.permissions.includes(permission));
}

export function useAdmin(): AdminAuthValue {
  const context = useContext(AdminAuthContext);
  if (!context) throw new Error('useAdmin doit être utilisé dans AdminAuthProvider');
  return context;
}
