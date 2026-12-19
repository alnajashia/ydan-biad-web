import { Suspense, lazy, useEffect, useState } from 'react';
import Layout from './components/Layout';

const TransfersList = lazy(() => import('./pages/Transfers').then((m) => ({ default: m.TransfersList })));
const TransferDetail = lazy(() => import('./pages/Transfers').then((m) => ({ default: m.TransferDetail })));
const HandoverList = lazy(() => import('./pages/Handover').then((m) => ({ default: m.HandoverList })));
const HandoverDetail = lazy(() => import('./pages/Handover').then((m) => ({ default: m.HandoverDetail })));
const HandoverVerify = lazy(() => import('./pages/Handover').then((m) => ({ default: m.HandoverVerify })));
const ReceiveList = lazy(() => import('./pages/Receive').then((m) => ({ default: m.ReceiveList })));
const ReceiveDetail = lazy(() => import('./pages/Receive').then((m) => ({ default: m.ReceiveDetail })));
const ReceiveVerify = lazy(() => import('./pages/Receive').then((m) => ({ default: m.ReceiveVerify })));
const Notifications = lazy(() => import('./pages/Notifications'));
const ChangePassword = lazy(() => import('./pages/ChangePassword'));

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

export default function WarehouseApp() {
  const fullRoute = useHashRoute();
  const route = fullRoute.replace(/^\/warehouse/, '') || '/';

  let page = null;
  const transferMatch = route.match(/^\/transfers\/(\d+)$/);
  const handoverMatch = route.match(/^\/handover\/(\d+)$/);
  const handoverVerifyMatch = route.match(/^\/handover\/(\d+)\/verify$/);
  const receiveMatch = route.match(/^\/receive\/(\d+)$/);
  const receiveVerifyMatch = route.match(/^\/receive\/(\d+)\/verify$/);

  if (route === '/transfers') page = <TransfersList />;
  else if (route === '/change-password') page = <ChangePassword />;
  else if (transferMatch) page = <TransferDetail transferId={Number(transferMatch[1])} />;
  else if (route === '/handover') page = <HandoverList />;
  else if (handoverVerifyMatch) page = <HandoverVerify tripId={Number(handoverVerifyMatch[1])} />;
  else if (handoverMatch) page = <HandoverDetail tripId={Number(handoverMatch[1])} />;
  else if (route === '/receive') page = <ReceiveList />;
  else if (receiveVerifyMatch) page = <ReceiveVerify tripId={Number(receiveVerifyMatch[1])} />;
  else if (receiveMatch) page = <ReceiveDetail tripId={Number(receiveMatch[1])} />;
  else if (route === '/notifications') page = <Notifications />;

  if (!page) {
    return (
      <Layout route={fullRoute}>
        <div className="alert info">
          هذه الصفحة غير موجودة في لوحة أمين المخزن. <a href="#/warehouse/transfers">العودة إلى تحويلات المخزن</a>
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
