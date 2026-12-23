import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { courierAssignmentApi, employeeApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Field, Modal, Pagination, Spinner } from '../components/ui';
import { CourierSelect } from '../components/roster';
import ShipmentDetail from '../components/ShipmentDetail';
import WeighShipment from '../components/WeighShipment';
import {
  SHIPMENT_STATUSES, branchDisplayName, fmtDate, fmtMoney, fmtNum, label,
  shipmentPricePending, shipmentReceivedAtSource, shipmentWeightPending, statusBadgeClass,
} from '../utils/labels';

// Manager branch shipments: every shipment this branch is a party to
// (sender or receiver side), with search, per-status filter + counts,
// detail, and courier assignment while the shipment is in the eligible
// state (awaiting_pickup → pickup courier, at_destination_branch →
// delivery courier).
export default function BranchShipments() {
  const { branch, branchName } = useMyBranch();
  const [q, setQ] = useState('');
  const [qApplied, setQApplied] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [notice, setNotice] = useState(null);

  const list = useFetch(
    () => employeeApi.searchShipments({ search: qApplied || undefined, status: status || undefined, page }),
    [qApplied, status, page],
  );
  const { items, meta } = pageOf(list.data);
  const counts = list.data?.counts || {};

  const applySearch = (e) => { e.preventDefault(); setQApplied(q.trim()); setPage(1); };
  const clearFilters = () => { setQ(''); setQApplied(''); setStatus(''); setPage(1); };
  const filtering = Boolean(qApplied || status);

  const senderOf = (s) => s.customer?.name || s.customer?.full_name
    || s.sender?.name || s.sender?.full_name || s.sender_name || s.pickup_person || '—';
  const senderPhoneOf = (s) => s.customer?.phone || s.sender?.phone || s.sender_phone || null;

  return (
    <div>
      <h1 className="page-title">شحنات الفرع</h1>
      <div className="page-sub">
        {branch
          ? <>شحنات فرعك: <strong>{branchName}</strong> — تظهر شحنات فرعك، وشحنات «سأسلم للفرع» المنتظرة في مدينة ومديرية فرعك، وبالبحث تظهر المنتظرة من أي مدينة</>
          : 'الشحنات المرتبطة بفرعك'}
      </div>
      {notice && <div className="alert ok">{notice}</div>}

      <form onSubmit={applySearch} className="toolbar">
        <Field label="بحث برقم التتبع أو اسم/هاتف المستلم أو هاتف المرسل">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث…" style={{ minWidth: 300 }} />
        </Field>
        <button className="btn primary">بحث</button>
        {filtering && <button type="button" className="btn" onClick={clearFilters}>مسح البحث والفلترة</button>}
      </form>

      <div className="chips">
        <button className={status === '' ? 'active' : ''} onClick={() => { setStatus(''); setPage(1); }}>
          الكل ({counts.all ?? '…'})
        </button>
        {Object.keys(SHIPMENT_STATUSES).map((s) => (
          <button key={s} className={status === s ? 'active' : ''} onClick={() => { setStatus(s); setPage(1); }}>
            {label(SHIPMENT_STATUSES, s)} ({counts[s] ?? 0})
          </button>
        ))}
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && items.length === 0 && (
          <Empty text={filtering ? 'لا توجد شحنات مطابقة لبحثك في فرعك' : 'لا توجد شحنات في فرعك حالياً'} />
        )}
        {items.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>رقم التتبع</th><th>الحالة</th><th>المرسل</th><th>المستلم</th>
                    <th>من فرع</th><th>إلى فرع</th><th>الوزن (كغ)</th>
                    <th>السعر الإجمالي</th><th>تاريخ الإنشاء</th><th>إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((s) => (
                    <tr key={s.id}>
                      <td dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number}</td>
                      <td><span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status)}</span></td>
                      <td>
                        {senderOf(s)}
                        {senderPhoneOf(s) && <div style={{ color: 'var(--muted)', fontSize: 12 }} dir="ltr">{senderPhoneOf(s)}</div>}
                      </td>
                      <td>
                        {s.recipient_name || '—'}
                        {s.recipient_phone && <div style={{ color: 'var(--muted)', fontSize: 12 }} dir="ltr">{s.recipient_phone}</div>}
                      </td>
                      <td>{shipmentReceivedAtSource(s) && s.sender_branch ? branchDisplayName(s.sender_branch) : 'لم تصل إلى فرع الإرسال بعد'}</td>
                      <td>{s.receiver_branch ? branchDisplayName(s.receiver_branch) : '—'}</td>
                      <td>{shipmentWeightPending(s) ? 'لم يوزن بعد' : fmtNum(s.total_weight)}</td>
                      <td>{shipmentPricePending(s) ? 'لم يحسب بعد' : fmtMoney(s.total_price)}</td>
                      <td>{fmtDate(s.created_at)}</td>
                      <td>
                        <div className="btn-row" style={{ margin: 0 }}>
                          <button className="btn small" onClick={() => setDetailId(s.id)}>التفاصيل</button>
                          {(s.status === 'awaiting_pickup' || s.status === 'at_destination_branch') && (
                            <button className="btn small" onClick={() => setSelected(s)}>إسناد موصّل</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </div>

      {selected && (
        <CourierAssignModal
          shipment={selected}
          onClose={() => setSelected(null)}
          onDone={(msg) => { setSelected(null); setNotice(msg); list.reload().catch(() => {}); }}
        />
      )}
      {detailId && <BranchShipmentDetail shipmentId={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}

function BranchShipmentDetail({ shipmentId, onClose }) {
  const detail = useFetch(() => employeeApi.shipment(shipmentId), [shipmentId]);
  const shipment = detail.data?.shipment;
  if (detail.loading) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal" onClick={(e) => e.stopPropagation()}><Spinner /></div>
      </div>
    );
  }
  if (detail.error) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <ErrorBox error={detail.error} onRetry={detail.reload} />
          <button className="btn" onClick={onClose}>إغلاق</button>
        </div>
      </div>
    );
  }
  if (!shipment) return null;
  return (
    <ShipmentDetail
      shipment={shipment}
      onClose={onClose}
      actions={shipment.status === 'at_source_branch' ? (
        <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <WeighShipment shipment={shipment} onChanged={() => detail.reload()} />
        </div>
      ) : null}
    />
  );
}

function CourierAssignModal({ shipment, onClose, onDone }) {
  const [kind, setKind] = useState(shipment.status === 'awaiting_pickup' ? 'pickup' : 'delivery');
  const [courierId, setCourierId] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const eligible =
    (kind === 'pickup' && shipment.status === 'awaiting_pickup') ||
    (kind === 'delivery' && shipment.status === 'at_destination_branch');

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    try {
      const fn = kind === 'pickup' ? courierAssignmentApi.assignPickup : courierAssignmentApi.assignDelivery;
      await fn(shipment.id, Number(courierId));
      onDone(`تم إسناد الموصّل (${kind === 'pickup' ? 'استلام' : 'توصيل'}) للشحنة ${shipment.tracking_number}`);
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  return (
    <Modal title={`إسناد موصّل — ${shipment.tracking_number}`} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <p style={{ marginTop: 0, fontSize: 14 }}>
          الحالة الحالية: <span className={`badge ${statusBadgeClass(shipment.status)}`}>{label(SHIPMENT_STATUSES, shipment.status)}</span>
        </p>
        <Field label="نوع الإسناد" name="kind">
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="pickup">موصّل استلام (بانتظار مندوب استلام الشحنة فقط)</option>
            <option value="delivery">موصّل توصيل (الشحنة في فرع الوجهة فقط)</option>
          </select>
        </Field>
        <CourierSelect name="user_id" value={courierId} onChange={(e) => setCourierId(e.target.value)} errors={errors} />
        {!eligible && (
          <div className="alert info">
            الشحنة ليست في الحالة المؤهلة لهذا النوع من الإسناد.
            الاستلام يتطلب حالة «بانتظار مندوب استلام الشحنة»، والتوصيل يتطلب «في فرع الوجهة».
          </div>
        )}
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !eligible || !courierId}>{busy ? 'جارٍ الإسناد…' : 'إسناد الموصّل'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
