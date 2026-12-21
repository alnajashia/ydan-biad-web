import { Suspense, lazy, useEffect, useState } from 'react';
import { AuthProvider, useAuth, homeRouteForRole, sectionForRole } from './auth/AuthContext';
import { useLang } from './i18n/LanguageContext';
import { LanguageProvider as BranchLanguageProvider } from './branch/i18n/LanguageContext';
import Layout from './components/Layout';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Users = lazy(() => import('./pages/Users'));
const Employees = lazy(() => import('./pages/Employees'));
const Jobs = lazy(() => import('./pages/Jobs'));
const Locations = lazy(() => import('./pages/Locations'));
const Fleet = lazy(() => import('./pages/Fleet'));
const TripsList = lazy(() => import('./pages/Trips').then((m) => ({ default: m.TripsList })));
const TripDetail = lazy(() => import('./pages/Trips').then((m) => ({ default: m.TripDetail })));
const Shipments = lazy(() => import('./pages/Shipments'));
const Reports = lazy(() => import('./pages/Reports'));
const ParcelTypes = lazy(() => import('./pages/ParcelTypes'));
const Schedules = lazy(() => import('./pages/Schedules'));
const Notifications = lazy(() => import('./pages/Notifications'));
const SmsGateway = lazy(() => import('./pages/SmsGateway'));
const RolePermissions = lazy(() => import('./pages/RolePermissions'));
const BranchApp = lazy(() => import('./branch/App'));
const WarehouseApp = lazy(() => import('./warehouse/App'));

function PageFallback() {
  return (
    <div className="d-flex align-items-center justify-content-center py-5 text-muted">
      <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
      <span>جاري التحميل...</span>
    </div>
  );
}

function useHashRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  useEffect(() => {
    const onChange = () => setRoute(window.location.hash.slice(1) || '/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

const ADMIN_ROUTES = [
  '/dashboard', '/users', '/employees', '/jobs', '/locations', '/fleet',
  '/shipments', '/reports', '/trips', '/parcel-types', '/schedules', '/notifications', '/sms-gateway', '/role-permissions',
];

function AdminShell({ fullRoute }) {
  const { t } = useLang(); // Re-renders active page smoothly when switching AR/EN
  const route = fullRoute.replace(/^\/admin/, '') || '/';

  const tripMatch = route.match(/^\/trips\/(\d+)$/);
  let page = null;
  if (tripMatch) {
    page = <TripDetail tripId={Number(tripMatch[1])} />;
  } else if (ADMIN_ROUTES.includes(route)) {
    page = {
      '/dashboard': <Dashboard />,
      '/users': <Users />,
      '/employees': <Employees />,
      '/jobs': <Jobs />,
      '/locations': <Locations />,
      '/fleet': <Fleet />,
      '/shipments': <Shipments />,
      '/reports': <Reports />,
      '/trips': <TripsList />,
      '/parcel-types': <ParcelTypes />,
      '/schedules': <Schedules />,
      '/notifications': <Notifications />,
      '/sms-gateway': <SmsGateway />,
      '/role-permissions': <RolePermissions />,
    }[route];
  }

  if (!page) {
    return (
      <Layout route={fullRoute}>
        <div className="alert info">
          {t('unavailableRoute')}{' '}
          <a href="#/admin/dashboard" className="fw-bold text-decoration-underline">
            {t('backHome')}
          </a>
        </div>
      </Layout>
    );
  }

  return (
    <Layout route={fullRoute}>
      <Suspense fallback={<PageFallback />}>{page}</Suspense>
    </Layout>
  );
}

const PERMISSIONS_ROUTE = '/admin/role-permissions';

function Shell() {
  const { user, canManagePermissions, permissionsLoading } = useAuth();
  const { tr } = useLang();
  const route = useHashRoute();
  const section = user ? sectionForRole(user.role) : null;
  // «إدارة الصلاحيات»: the role-permissions page is reachable by the
  // admin and by any staff member granted permissions.manage, even
  // though the rest of the admin section stays admin-only.
  const isPermissionsRoute = route === PERMISSIONS_ROUTE;

  useEffect(() => {
    if (!user) {
      if (route !== '/login') window.location.hash = '#/login';
      return;
    }
    if (isPermissionsRoute) return; // gated below with a plain message
    const inSection = section && (route === section || route.startsWith(`${section}/`));
    if (!inSection) window.location.hash = homeRouteForRole(user.role);
  }, [user, route, section, isPermissionsRoute]);

  if (!user) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Login />
      </Suspense>
    );
  }
  if (isPermissionsRoute) {
    if (permissionsLoading && !canManagePermissions) return <PageFallback />;
    if (!canManagePermissions) {
      return (
        <div className="login-wrap">
          <div className="login-card">
            <div className="fy-card">
              <div className="alert error">
                {tr(
                  'هذه الصفحة خاصة بمدير النظام أو بمن لديه صلاحية «إدارة الصلاحيات». تواصل مع مدير النظام إذا كنت تحتاج هذه الصلاحية.',
                  'This page is for the system admin or holders of the "Manage Permissions" permission. Ask the system admin if you need it.',
                )}
              </div>
              <a href={homeRouteForRole(user.role)} className="btn primary w-100 py-2">
                {tr('العودة إلى الصفحة الرئيسية', 'Back to home')}
              </a>
            </div>
          </div>
        </div>
      );
    }
    return <AdminShell fullRoute={route} />;
  }
  if (!section || !(route === section || route.startsWith(`${section}/`))) return null;

  if (section === '/admin') return <AdminShell fullRoute={route} />;
  if (section === '/branch') {
    return (
      <BranchLanguageProvider>
        <Suspense fallback={<PageFallback />}>
          <BranchApp />
        </Suspense>
      </BranchLanguageProvider>
    );
  }
  return (
    <Suspense fallback={<PageFallback />}>
      <WarehouseApp />
    </Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
