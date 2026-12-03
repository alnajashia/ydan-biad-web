import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import Employees from './pages/Employees';
import Locations from './pages/Locations';
import Fleet from './pages/Fleet';
import { TripsList, TripDetail } from './pages/Trips';
import Shipments from './pages/Shipments';
import Reports from './pages/Reports';
import EmployeeConsole from './pages/EmployeeConsole';
import EmployeeCreateShipment from './pages/EmployeeCreateShipment';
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

const ADMIN_ROUTES = ['/dashboard', '/users', '/employees', '/locations', '/fleet', '/shipments', '/reports'];
const SHARED_ROUTES = ['/trips', '/notifications'];
const EMPLOYEE_ROUTES = ['/console', '/console/create'];

function Shell() {
  const { user, isAdmin } = useAuth();
  const route = useHashRoute();

  useEffect(() => {
    if (!user && route !== '/login') window.location.hash = '#/login';
    if (user && (route === '/login' || route === '/')) {
      window.location.hash = isAdmin ? '#/dashboard' : '#/console';
    }
  }, [user, route, isAdmin]);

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
      '/locations': <Locations />,
      '/fleet': <Fleet />,
      '/shipments': <Shipments />,
      '/reports': <Reports />,
    }[route];
  } else if (EMPLOYEE_ROUTES.includes(route)) {
    page = route === '/console' ? <EmployeeConsole /> : <EmployeeCreateShipment />;
  } else if (SHARED_ROUTES.includes(route)) {
    page = route === '/trips' ? <TripsList /> : <Notifications />;
  }

  if (!page) {
    // Route not allowed for this role (or unknown): send the user home.
    return (
      <Layout route={route}>
        <div className="alert info">
          هذه الصفحة غير متاحة لحسابك. <a href={isAdmin ? '#/dashboard' : '#/console'}>العودة إلى الصفحة الرئيسية</a>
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
