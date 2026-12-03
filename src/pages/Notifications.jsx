import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { notificationsApi } from '../api/endpoints';
import { Empty, ErrorBox, Pagination, Spinner } from '../components/ui';
import { fmtDateTime } from '../utils/labels';

export default function Notifications() {
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const list = useFetch(() => notificationsApi.list(page, 20), [page]);
  const { items, meta } = pageOf(list.data);
  const unread = list.data?.unread_count || 0;

  const markRead = async (n) => {
    if (n.is_read) return;
    try {
      await notificationsApi.markRead(n.id);
      list.reload();
    } catch (err) { setActionError(err); }
  };

  const markAll = async () => {
    setActionError(null);
    try {
      await notificationsApi.markAllRead();
      setNotice('تم تعليم كل الإشعارات كمقروءة');
      list.reload();
    } catch (err) { setActionError(err); }
  };

  return (
    <div>
      <h1 className="page-title">الإشعارات</h1>
      <div className="page-sub">{unread > 0 ? `لديك ${unread} إشعار غير مقروء` : 'لا توجد إشعارات غير مقروءة'}</div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <button className="btn teal" onClick={markAll} disabled={unread === 0}>تعليم الكل كمقروء</button>
        <button className="btn" onClick={() => list.reload()}>تحديث</button>
      </div>

      {list.loading && <Spinner />}
      <ErrorBox error={list.error} onRetry={list.reload} />
      {!list.loading && items.length === 0 && <Empty text="لا توجد إشعارات" />}
      {items.map((n) => (
        <div key={n.id} className={`notif-item${n.is_read ? '' : ' unread'}`}>
          <div style={{ flex: 1 }}>
            <div className="n-title">{n.title}</div>
            {n.body && <div className="n-body">{n.body}</div>}
            <div className="n-date">{fmtDateTime(n.created_at)}{n.shipment_id ? ` — شحنة #${n.shipment_id}` : ''}</div>
          </div>
          {!n.is_read && (
            <button className="btn small" onClick={() => markRead(n)}>تعليم كمقروء</button>
          )}
        </div>
      ))}
      <Pagination meta={meta} onPage={setPage} />
    </div>
  );
}
