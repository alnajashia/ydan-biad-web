import { createContext, useCallback, useContext, useState } from 'react';
import { authApi } from '../api/endpoints';
import { tokenStore } from '../api/client';

const AuthContext = createContext(null);

// Admin-only console: every other role is refused at login with an honest
// message and its tokens are never stored. Server-side role enforcement
// already exists; this is defense-in-depth in the UI.
export const STAFF_ROLES = ['admin'];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStore.user);

  const login = useCallback(async (phone, password) => {
    const data = await authApi.login(phone, password);
    if (!STAFF_ROLES.includes(data.user?.role)) {
      // Do not persist tokens for roles this console is not built for.
      const err = new Error('هذا الحساب ليس حساب مدير نظام. هذه اللوحة مخصصة لمدير النظام فقط؛ لبقية الأدوار تطبيقات ووحدات تحكم خاصة بها.');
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
    <AuthContext.Provider value={{ user, login, logout, refreshUser, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
