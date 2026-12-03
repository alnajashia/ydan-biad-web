import { createContext, useCallback, useContext, useState } from 'react';
import { authApi } from '../api/endpoints';
import { tokenStore } from '../api/client';

const AuthContext = createContext(null);

export const STAFF_ROLES = ['admin', 'employee'];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStore.user);

  const login = useCallback(async (phone, password) => {
    const data = await authApi.login(phone, password);
    if (!STAFF_ROLES.includes(data.user?.role)) {
      // Do not persist tokens for roles this console is not built for.
      const err = new Error('هذا الحساب ليس حساب مدير أو موظف فرع. لوحة التحكم مخصصة للإدارة وموظفي الفروع فقط.');
      err.code = 'ROLE_NOT_ALLOWED';
      throw err;
    }
    tokenStore.save(data);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try { await authApi.logout(); } catch { /* session may already be gone */ }
    tokenStore.clear();
    setUser(null);
    window.location.hash = '#/login';
  }, []);

  const refreshUser = useCallback(async () => {
    const data = await authApi.me();
    const fresh = data.data || data;
    tokenStore.save({ user: fresh });
    setUser(fresh);
    return fresh;
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, refreshUser, isAdmin: user?.role === 'admin', isEmployee: user?.role === 'employee' }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
