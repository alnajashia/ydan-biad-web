import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authApi, permissionsApi } from '../api/endpoints';
import { tokenStore } from '../api/client';
import {
  ACCOUNT_SUSPENDED_EVENT, API_ERROR_MESSAGES, BRANCH_NOT_ASSIGNED_EVENT,
  currentUiLang, markBranchNotAssignedNotice,
} from '../utils/apiErrors';
import {
  PERMISSIONS_CHANGED_EVENT, USERS_ACTIVATE_CODE, USERS_EDIT_CODE,
  canManagePermissions, canManageSettings, canManageUserProtection,
  hasPermission,
  parseEffectivePermissions,
} from '../utils/permissions';

const AuthContext = createContext(null);

// Unified console (admin + branch + warehouse in one app): these four
// roles sign in through the single login page and are routed to their
// own section. Every other role is refused at login with an honest
// message and its tokens are never stored. Server-side role/permission
// enforcement already exists on every endpoint; this is defense-in-depth.
export const STAFF_ROLES = ['admin', 'branch_manager', 'employee', 'warehouse_keeper'];

export function homeRouteForRole(role) {
  switch (role) {
    case 'admin': return '#/admin/dashboard';
    case 'branch_manager': return '#/branch/trips';
    case 'employee': return '#/branch/console';
    case 'warehouse_keeper': return '#/warehouse/transfers';
    default: return '#/login';
  }
}

export function sectionForRole(role) {
  switch (role) {
    case 'admin': return '/admin';
    case 'branch_manager':
    case 'employee': return '/branch';
    case 'warehouse_keeper': return '/warehouse';
    default: return null;
  }
}

const ROLE_REFUSAL = {
  customer: 'حسابات العملاء تستخدم تطبيق «يداً بيد» للجوال، وليس لوحة التحكم هذه.',
  courier: 'حسابات الموصلين تستخدم تطبيق التوصيل للجوال، وليس لوحة التحكم هذه.',
  driver: 'حسابات السائقين تستخدم تطبيق السائق للجوال، وليس لوحة التحكم هذه.',
};
const ROLE_REFUSAL_EN = {
  customer: 'Customer accounts use the Ydan Biad mobile app, not this console.',
  courier: 'Courier accounts use the delivery mobile app, not this console.',
  driver: 'Driver accounts use the driver mobile app, not this console.',
};

// Explicit branch-assignment flags a backend payload may carry. Only
// an explicit false is acted on client-side — the absence of a branch
// field proves nothing (the branch lives on the employee record), so
// the backend's own login rejection stays the authority.
function branchAssignmentRefused(account) {
  return account?.branch_assigned === false || account?.has_branch === false;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = tokenStore.user;
    return stored && STAFF_ROLES.includes(stored.role) ? stored : null;
  });
  // Own effective permissions (GET /me/permissions, never cached) for
  // EVERY role, admin included: an explicit deny against a fellow
  // admin («إدارة الإعدادات» / «إدارة الصلاحيات») must hide those
  // menus, pages, buttons and actions — there is no admin bypass
  // over a deny. null = not loaded yet; gated UI waits for the first
  // load so a denied surface never flashes from a cached session.
  const [myPermissions, setMyPermissions] = useState(null);
  const [deniedPermissions, setDeniedPermissions] = useState(() => new Set());
  const [knownPermissions, setKnownPermissions] = useState(null);
  // Explicit-grant evidence from the same payload, for the
  // «حماية هذا المستخدم» gate (admin + explicit permissions.manage
  // only; see canManageUserProtection in utils/permissions).
  const [explicitPermissions, setExplicitPermissions] = useState(null);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);
  const [permissionsLoading, setPermissionsLoading] = useState(
    () => Boolean(tokenStore.user),
  );
  const myPermissionsFetchedAtRef = useRef(0);
  const permissionsLoadedRef = useRef(false);

  const refreshMyPermissions = useCallback(async (account) => {
    const who = account || tokenStore.user;
    if (!who) {
      setMyPermissions(null);
      setDeniedPermissions(new Set());
      setKnownPermissions(null);
      setExplicitPermissions(null);
      permissionsLoadedRef.current = false;
      setPermissionsLoaded(false);
      setPermissionsLoading(false);
      return null;
    }
    if (!permissionsLoadedRef.current) setPermissionsLoading(true);
    try {
      const res = await permissionsApi.mine();
      const {
        granted, denied, known,
        explicitGranted, explicitDenied, hasExplicitData,
      } = parseEffectivePermissions(res);
      myPermissionsFetchedAtRef.current = Date.now();
      setMyPermissions(granted);
      setDeniedPermissions(denied);
      setKnownPermissions(known);
      setExplicitPermissions({
        granted: explicitGranted, denied: explicitDenied, hasExplicitData,
      });
      permissionsLoadedRef.current = true;
      setPermissionsLoaded(true);
      return granted;
    } catch {
      // Endpoint unavailable: keep the last known set (never widen
      // access on failure); the server still enforces every endpoint.
      if (!permissionsLoadedRef.current) {
        permissionsLoadedRef.current = true;
        setPermissionsLoaded(true);
      }
      return null;
    } finally {
      setPermissionsLoading(false);
    }
  }, []);

  // The API client clears stored tokens and redirects to #/login when a
  // mid-session request reports the account suspended; drop the in-memory
  // user too, or the shell would bounce #/login straight back home.
  useEffect(() => {
    const onSessionEnded = () => {
      setUser(null); setMyPermissions(null); setDeniedPermissions(new Set());
      setKnownPermissions(null); setExplicitPermissions(null);
      permissionsLoadedRef.current = false;
      setPermissionsLoaded(false);
    };
    window.addEventListener(ACCOUNT_SUSPENDED_EVENT, onSessionEnded);
    window.addEventListener(BRANCH_NOT_ASSIGNED_EVENT, onSessionEnded);
    return () => {
      window.removeEventListener(ACCOUNT_SUSPENDED_EVENT, onSessionEnded);
      window.removeEventListener(BRANCH_NOT_ASSIGNED_EVENT, onSessionEnded);
    };
  }, []);

  // Load own permissions when any session appears (admin included),
  // refresh after any permission save, and re-check on window focus
  // and on hash-route change (throttled) so a fresh grant/deny by
  // another admin takes effect without re-login.
  useEffect(() => {
    if (!user) { setPermissionsLoading(false); return undefined; }
    refreshMyPermissions(user);
    const onChanged = () => refreshMyPermissions(user);
    const onFocus = () => {
      if (Date.now() - myPermissionsFetchedAtRef.current < 30000) return;
      refreshMyPermissions(user);
    };
    window.addEventListener(PERMISSIONS_CHANGED_EVENT, onChanged);
    window.addEventListener('focus', onFocus);
    window.addEventListener('hashchange', onFocus);
    return () => {
      window.removeEventListener(PERMISSIONS_CHANGED_EVENT, onChanged);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('hashchange', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  // Confirm the stored session against the server on load so routing
  // follows the account's current role, not a stale local copy.
  useEffect(() => {
    if (!tokenStore.access) return;
    let alive = true;
    authApi.me()
      .then((data) => {
        if (!alive) return;
        const fresh = data.data || data;
        if (!STAFF_ROLES.includes(fresh?.role)) {
          tokenStore.clear();
          setUser(null);
          window.location.hash = '#/login';
          return;
        }
        if (fresh.role !== 'admin' && branchAssignmentRefused(fresh)) {
          tokenStore.clear();
          markBranchNotAssignedNotice(API_ERROR_MESSAGES[currentUiLang()].branchNotAssigned);
          setUser(null);
          window.location.hash = '#/login';
          return;
        }
        tokenStore.save({ user: fresh });
        setUser(fresh);
      })
      .catch(() => {
        if (alive && !tokenStore.access) setUser(null);
      });
    return () => { alive = false; };
  }, []);

  const login = useCallback(async (phone, password) => {
    let data;
    try {
      data = await authApi.login(phone, password);
    } catch (err) {
      // Rejected login (wrong credentials, suspended, or staff with
      // no branch assigned): no token is stored and no partial
      // session survives — clear any stale stored session too. The
      // backend's message itself is presented by the login page.
      tokenStore.clear();
      setUser(null);
      throw err;
    }
    if (!STAFF_ROLES.includes(data.user?.role)) {
      // Do not persist tokens for roles this console is not built for.
      tokenStore.clear();
      const err = new Error(
        ROLE_REFUSAL[data.user?.role] ||
          'هذا الحساب غير مصرّح له باستخدام لوحة التحكم.',
      );
      err.messageEn =
        ROLE_REFUSAL_EN[data.user?.role] ||
        'This account is not authorized to use this console.';
      err.code = 'ROLE_NOT_ALLOWED';
      throw err;
    }
    if (data.user.role !== 'admin' && branchAssignmentRefused(data.user)) {
      tokenStore.clear();
      setUser(null);
      const err = new Error(API_ERROR_MESSAGES.ar.branchNotAssigned);
      err.messageEn = API_ERROR_MESSAGES.en.branchNotAssigned;
      err.code = 'branch_not_assigned';
      throw err;
    }
    tokenStore.save(data);
    setUser(data.user);
    return data.user;
  }, []);

  const [loggingOut, setLoggingOut] = useState(false);
  const loggingOutRef = useRef(false);
  const logout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    setLoggingOut(true);
    try { await authApi.logout(); } catch { /* session may already be gone */ }
    tokenStore.clear();
    setUser(null);
    setMyPermissions(null);
    setDeniedPermissions(new Set());
    setKnownPermissions(null);
    setExplicitPermissions(null);
    permissionsLoadedRef.current = false;
    setPermissionsLoaded(false);
    window.location.hash = '#/login';
    loggingOutRef.current = false;
    setLoggingOut(false);
  }, []);

  const refreshUser = useCallback(async () => {
    const data = await authApi.me();
    const fresh = data.data || data;
    tokenStore.save({ user: fresh });
    setUser(fresh);
    return fresh;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        logout,
        loggingOut,
        refreshUser,
        myPermissions,
        deniedPermissions,
        permissionsLoaded,
        permissionsLoading,
        refreshMyPermissions,
        canManagePermissions: canManagePermissions(user, myPermissions, deniedPermissions, knownPermissions),
        canManageSettings: canManageSettings(user, myPermissions, deniedPermissions, knownPermissions),
        // «حماية هذا المستخدم»: admin + EXPLICIT permissions.manage
        // grant only, and only once permissions have loaded — before
        // that (and for everyone else) the option is absent entirely.
        canManageUserProtection: permissionsLoaded && canManageUserProtection(
          user, myPermissions, deniedPermissions, knownPermissions, explicitPermissions,
        ),
        // Separate permissions (2026-12-21): editing a user and
        // activating/suspending a user are granted independently.
        canEditUsers: hasPermission(user, myPermissions, USERS_EDIT_CODE, deniedPermissions, knownPermissions),
        canActivateUsers: hasPermission(user, myPermissions, USERS_ACTIVATE_CODE, deniedPermissions, knownPermissions),
        hasPermission: (code) => hasPermission(user, myPermissions, code, deniedPermissions, knownPermissions),
        isAdmin: user?.role === 'admin',
        isBranchManager: user?.role === 'branch_manager',
        isEmployee: user?.role === 'employee',
        isKeeper: user?.role === 'warehouse_keeper',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
