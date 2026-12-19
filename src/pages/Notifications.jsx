import { useState } from 'react';
import { Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { notificationsApi } from '../api/endpoints';
import { Empty, ErrorBox, Pagination, Spinner } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { fmtDateTime } from '../utils/labels';

export default function Notifications() {
  const { lang, tr } = useLang();
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const list = useFetch(() => notificationsApi.list(page, 20), [page]);
  const { items, meta } = pageOf(list.data);
  const unread = list.data?.unread_count || 0;

  const markRead = async (n) => {
    if (n.is_read || busyKey) return;
    setBusyKey(`read-${n.id}`);
    try {
      await notificationsApi.markRead(n.id);
      list.reload();
    } catch (err) { setActionError(err); }
    finally { setBusyKey(null); }
  };

  const markAll = async () => {
    if (busyKey) return;
    setBusyKey('all');
    setActionError(null);
    try {
      await notificationsApi.markAllRead();
      setNotice(tr('تم تعليم كل الإشعارات كمقروءة', 'All notifications marked as read'));
      list.reload();
    } catch (err) { setActionError(err); }
    finally { setBusyKey(null); }
  };

  return (
    <div>
      <h1 className="page-title">{tr('الإشعارات', 'Notifications')}</h1>
      <div className="page-sub">
        {unread > 0
          ? tr(`لديك ${unread} إشعار غير مقروء`, `You have ${unread} unread notification${unread === 1 ? '' : 's'}`)
          : tr('لا توجد إشعارات غير مقروءة', 'No unread notifications')}
      </div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar ui-list-toolbar">
        <button className="btn teal with-icon" onClick={markAll} disabled={unread === 0 || !!busyKey}>
          <CheckCheck size={16} aria-hidden="true" />
          {busyKey === 'all' ? tr('جارٍ التعليم…', 'Marking…') : tr('تعليم الكل كمقروء', 'Mark All Read')}
        </button>
        <button
          className="btn icon-only" onClick={() => list.reload()}
          title={tr('تحديث', 'Refresh')} aria-label={tr('تحديث', 'Refresh')}
        >
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      </div>

      {list.loading && <Spinner />}
      <ErrorBox error={list.error} onRetry={list.reload} />
      {!list.loading && items.length === 0 && <Empty text={tr('لا توجد إشعارات', 'No notifications')} />}
      {items.map((n) => (
        <div key={n.id} className={`notif-item${n.is_read ? '' : ' unread'}`}>
          <div style={{ flex: 1 }}>
            <div className="n-title">{n.title}</div>
            {n.body && <div className="n-body">{n.body}</div>}
            <div className="n-date">
              {fmtDateTime(n.created_at, lang)}
              {n.shipment_id
                ? ` — ${tr('شحنة', 'Shipment')}${(n.shipment_tracking_number || n.shipment?.tracking_number) ? ` ${n.shipment_tracking_number || n.shipment.tracking_number}` : ''}`
                : ''}
            </div>
          </div>
          {!n.is_read && (
            <button
              className="btn small icon-only" disabled={!!busyKey} onClick={() => markRead(n)}
              title={tr('تعليم كمقروء', 'Mark Read')} aria-label={tr('تعليم كمقروء', 'Mark Read')}
            >
              <Check size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
      <Pagination meta={meta} onPage={setPage} />
    </div>
  );
}
