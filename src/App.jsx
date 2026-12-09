import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import Employees from './pages/Employees';
import Jobs from './pages/Jobs';
import Locations from './pages/Locations';
import Fleet from './pages/Fleet';
import { TripsList, TripDetail } from './pages/Trips';
import Shipments from './pages/Shipments';
import Reports from './pages/Reports';
import ParcelTypeRequests from './pages/ParcelTypeRequests';
import Schedules from './pages/Schedules';
import Notifications from './pages/Notifications';

function useHashRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  useEffect(() => {
    const onChange = () => setRoute(window.location.hash.slice(1) || '/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

// Admin-only routes. Any other role is refused at login (AuthContext), so
// reaching this shell with a non-admin user cannot happen; the guard below
// stays as defense-in-depth.
const ADMIN_ROUTES = [
  '/dashboard', '/users', '/employees', '/jobs', '/locations', '/fleet',
  '/shipments', '/reports', '/trips', '/parcel-types', '/schedules', '/notifications',
];

function Shell() {
  const { user, isAdmin } = useAuth();
  const route = useHashRoute();

  useEffect(() => {
    if (!user && route !== '/login') window.location.hash = '#/login';
    if (user && (route === '/login' || route === '/')) {
      window.location.hash = '#/dashboard';
    }
  }, [user, route]);

  if (!user) return <Login />;

  const tripMatch = route.match(/^\/trips\/(\d+)$/);
  let page = null;
  if (tripMatch) {
    page = <TripDetail tripId={Number(tripMatch[1])} />;
  } else if (isAdmin && ADMIN_ROUTES.includes(route)) {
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
      '/parcel-types': <ParcelTypeRequests />,
      '/schedules': <Schedules />,
      '/notifications': <Notifications />,
    }[route];
  }

  if (!page) {
    // Unknown route (or a non-admin session): send the user home.
    return (
      <Layout route={route}>
        <div className="alert info">
          هذه الصفحة غير متاحة لحسابك. <a href="#/dashboard">العودة إلى الصفحة الرئيسية</a>
        </div>
      </Layout>
    );
  }

  return <Layout route={route}>{page}</Layout>;
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
