import { Suspense, lazy, useEffect, useState } from 'react';
import { useAuth } from './auth/AuthContext';
import Layout from './components/Layout';

const TripsList = lazy(() => import('./pages/Trips').then((m) => ({ default: m.TripsList })));
const TripDetail = lazy(() => import('./pages/Trips').then((m) => ({ default: m.TripDetail })));
const BranchShipments = lazy(() => import('./pages/BranchShipments'));
const PickupQueue = lazy(() => import('./pages/PickupQueue'));
const PickupTracking = lazy(() => import('./pages/PickupTracking'));
const Couriers = lazy(() => import('./pages/Couriers'));
const BranchEmployees = lazy(() => import('./pages/BranchEmployees'));
const Holidays = lazy(() => import('./pages/Holidays'));
const WorkingDays = lazy(() => import('./pages/WorkingDays'));
const BranchProfile = lazy(() => import('./pages/BranchProfile'));
const EmployeeConsole = lazy(() => import('./pages/EmployeeConsole'));
const ReceiveShipment = lazy(() => import('./pages/ReceiveShipment'));
const DriverReceipt = lazy(() => import('./pages/DriverReceipt'));
const BulkTransfer = lazy(() => import('./pages/BulkTransfer'));
const EmployeeCreateShipment = lazy(() => import('./pages/EmployeeCreateShipment'));
const Notifications = lazy(() => import('./pages/Notifications'));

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

const MANAGER_ROUTES = ['/trips', '/shipments', '/pickup-queue', '/pickup-tracking', '/couriers', '/employees', '/holidays', '/working-days', '/branch', '/notifications'];
const EMPLOYEE_ROUTES = ['/console', '/console/receive', '/console/driver-receipt', '/console/transfer', '/console/create', '/trips', '/notifications'];

export default function BranchApp() {
  const { isBranchManager } = useAuth();
  const fullRoute = useHashRoute();
  const route = fullRoute.replace(/^\/branch/, '') || '/';
  const home = isBranchManager ? '#/branch/trips' : '#/branch/console';

  const tripMatch = route.match(/^\/trips\/(\d+)$/);
  let page = null;
  if (tripMatch) {
    page = <TripDetail tripId={Number(tripMatch[1])} />;
  } else if (isBranchManager && MANAGER_ROUTES.includes(route)) {
    page = {
      '/trips': <TripsList />,
      '/shipments': <BranchShipments />,
      '/pickup-queue': <PickupQueue />,
      '/pickup-tracking': <PickupTracking />,
      '/couriers': <Couriers />,
      '/employees': <BranchEmployees />,
      '/holidays': <Holidays />,
      '/working-days': <WorkingDays />,
      '/branch': <BranchProfile />,
      '/notifications': <Notifications />,
    }[route];
  } else if (!isBranchManager && EMPLOYEE_ROUTES.includes(route)) {
    page = {
      '/console': <EmployeeConsole />,
      '/console/receive': <ReceiveShipment />,
      '/console/driver-receipt': <DriverReceipt />,
      '/console/transfer': <BulkTransfer />,
      '/console/create': <EmployeeCreateShipment />,
      '/trips': <TripsList />,
      '/notifications': <Notifications />,
    }[route];
  }

  if (!page) {
    return (
      <Layout route={fullRoute}>
        <div className="alert info">
          هذه الصفحة غير متاحة لحسابك. <a href={home}>العودة إلى الصفحة الرئيسية</a>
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
