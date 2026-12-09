import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { parcelTypeRequestsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Pagination, Select, Spinner, optionsFrom } from '../components/ui';
import { PARCEL_TYPE_REQUEST_STATUSES, fmtDateTime, label, statusBadgeClass } from '../utils/labels';

// Admin review of customer parcel-type requests. Approval inserts the
// requested name into the parcel-types catalog; rejection touches nothing.
export default function ParcelTypeRequests() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const list = useFetch(
    () => parcelTypeRequestsApi.list({ status: status || undefined, page }),
    [status, page],
  );
  const { items, meta } = pageOf(list.data);

  const review = async (req, approve) => {
    const verb = approve ? 'اعتماد' : 'رفض';
    if (!window.confirm(`${verb} طلب نوع الطرد «${req.requested_name}»؟`)) return;
    setBusyId(req.id);
    setActionError(null);
    setNotice(null);
    try {
      if (approve) await parcelTypeRequestsApi.approve(req.id);
      else await parcelTypeRequestsApi.reject(req.id);
      setNotice(approve ? `تم اعتماد «${req.requested_name}» وإضافته إلى قائمة أنواع الطرود` : `تم رفض طلب «${req.requested_name}»`);
      list.reload();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <h1 className="page-title">طلبات أنواع الطرود</h1>
      <div className="page-sub">طلبات العملاء لإضافة نوع طرد جديد — الاعتماد يضيف الاسم إلى قائمة الأنواع المتاحة</div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div className="toolbar">
        <Field label="الحالة">
          <Select
            name="status" value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            placeholder="كل الحالات" options={optionsFrom(PARCEL_TYPE_REQUEST_STATUSES)}
          />
        </Field>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا توجد طلبات مطابقة" />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr><th>النوع المطلوب</th><th>الوصف</th><th>العميل</th><th>الحالة</th><th>طُلب في</th><th>إجراءات</th></tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td>{r.requested_name}</td>
                    <td>{r.description || '—'}</td>
                    <td>
                      {r.customer_name || `عميل #${r.customer_id}`}
                      {r.customer_phone && <div style={{ color: 'var(--muted)', fontSize: 12 }} dir="ltr">{r.customer_phone}</div>}
                    </td>
                    <td><span className={`badge ${statusBadgeClass(r.status)}`}>{label(PARCEL_TYPE_REQUEST_STATUSES, r.status)}</span></td>
                    <td>{fmtDateTime(r.created_at)}</td>
                    <td>
                      {r.status === 'pending' && (
                        <div className="btn-row">
                          <button className="btn small teal" disabled={busyId === r.id} onClick={() => review(r, true)}>اعتماد</button>
                          <button className="btn small danger" disabled={busyId === r.id} onClick={() => review(r, false)}>رفض</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>
    </div>
  );
}
