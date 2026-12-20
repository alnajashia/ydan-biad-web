import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { pickupTrackingApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Modal, Spinner } from '../components/ui';
import {
  PICKUP_METHODS, SHIPMENT_STATUSES, branchDisplayName, fmtDate, fmtDateTime,
  fmtMoney, fmtNum, label, shipmentPricePending, shipmentReceivedAtSource, shipmentWeightPending, statusBadgeClass,
} from '../utils/labels';
import { useCouriers } from '../components/roster';
import { usePlaceNames } from '../hooks/usePlaceNames';

// «متابعة التوصيل» — shipments this branch's couriers were assigned
// (pickup and/or delivery), so the manager can follow each courier's
// progress: still awaiting pickup, on its way, delivered, etc.
// Read-only: assignment itself happens on «شحنات تحتاج توصيل».
export default function PickupTracking() {
  const { branch, branchName } = useMyBranch();
  const places = usePlaceNames();
  // Courier name fallback from the couriers roster when the shipment
  // payload carries only the courier id (never shown — owner's rule).
  const { couriers } = useCouriers();
  const list = useFetch(() => pickupTrackingApi.list(), []);
  const { items } = pageOf(list.data);
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(null);

  // Chips: every status actually present, in journey order, with counts.
  const chips = useMemo(() => {
    const counts = {};
    for (const s of items) if (s.status) counts[s.status] = (counts[s.status] || 0) + 1;
    return Object.keys(SHIPMENT_STATUSES)
      .filter((st) => counts[st])
      .map((st) => ({ status: st, count: counts[st] }));
  }, [items]);

  const visible = status === 'all' ? items : items.filter((s) => s.status === status);

  return (
    <div>
      <h1 className="page-title">متابعة التوصيل</h1>
      <div className="page-sub">
        الشحنات المسندة لموصّلي فرعك وحالتها الحالية{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}.
        اضغط أي شحنة لعرض تفاصيلها.
      </div>

      <div className="chips">
        <button className={status === 'all' ? 'active' : ''} onClick={() => setStatus('all')}>
          الكل ({fmtNum(items.length)})
        </button>
        {chips.map((c) => (
          <button
            key={c.status}
            className={status === c.status ? 'active' : ''}
            onClick={() => setStatus(c.status)}
          >
            {label(SHIPMENT_STATUSES, c.status)} ({fmtNum(c.count)})
          </button>
        ))}
        <button onClick={list.reload} disabled={list.loading}>تحديث</button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && visible.length === 0 && (
          <Empty text={items.length === 0
            ? 'لا توجد شحنات مسندة لموصّلي فرعك بعد — أسند شحنة من «شحنات تحتاج توصيل»'
            : 'لا توجد شحنات بهذه الحالة الآن'} />
        )}
        {visible.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>رقم التتبع</th>
                  <th>الحالة</th>
                  <th>الموصّل</th>
                  <th>المرسل</th>
                  <th>عنوان الاستلام</th>
                  <th>تاريخ الاستلام</th>
                  <th>وقت الإسناد</th>
                  <th>إجراء</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.id} onClick={() => setSelected(s)} style={{ cursor: 'pointer' }}>
                    <td dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number || '—'}</td>
                    <td>
                      <span className={`badge ${statusBadgeClass(s.status)}`}>
                        {s.status_label || label(SHIPMENT_STATUSES, s.status)}
                      </span>
                    </td>
                    <td>
                      {courierName(s, couriers)}
                      {courierPhone(s) && (
                        <div dir="ltr" style={{ textAlign: 'right', color: 'var(--muted)', fontSize: 12.5 }}>
                          {courierPhone(s)}
                        </div>
                      )}
                    </td>
                    <td>
                      {senderName(s)}
                      {senderPhone(s) && (
                        <div dir="ltr" style={{ textAlign: 'right', color: 'var(--muted)', fontSize: 12.5 }}>
                          {senderPhone(s)}
                        </div>
                      )}
                    </td>
                    <td>{s.pickup_address || s.pickup_area_name || placeName(s, places)}</td>
                    <td>{fmtDate(s.pickup_date || s.schedule?.scheduled_date)}</td>
                    <td>{fmtDateTime(assignedAt(s))}</td>
                    <td>
                      <button className="btn small" onClick={(e) => { e.stopPropagation(); setSelected(s); }}>
                        التفاصيل
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && <TrackingDetailModal shipment={selected} places={places} couriers={couriers} onClose={() => setSelected(null)} />}
    </div>
  );
}

function courierOf(s) {
  return s.pickup_courier || s.delivery_courier || s.courier || null;
}

function courierName(s, couriers = []) {
  const c = courierOf(s);
  const fromPayload = c?.name || c?.full_name || s.courier_name || s.pickup_courier_name
    || s.delivery_courier_name;
  if (fromPayload) return fromPayload;
  const courierId = s.pickup_courier_id || s.delivery_courier_id;
  const fromRoster = couriers.find((x) => String(x.id) === String(courierId));
  if (fromRoster) return fromRoster.full_name || fromRoster.name || 'غير محدد';
  return courierId ? 'غير محدد' : '—';
}

function courierPhone(s) {
  const c = courierOf(s);
  return c?.phone || s.courier_phone || s.pickup_courier_phone || null;
}

function senderName(s) {
  return s.sender?.name || s.sender?.full_name || s.sender_name
    || s.customer?.name || s.customer?.full_name || '—';
}

function senderPhone(s) {
  return s.sender?.phone || s.sender_phone || s.customer?.phone || null;
}

function placeName(s, places) {
  const city = s.pickup_city?.name_ar || s.pickup_city_name || places?.cityName(s.pickup_city_id);
  const district = s.pickup_district?.name_ar || s.pickup_district_name || places?.districtName(s.pickup_district_id);
  return [city, district].filter(Boolean).join(' / ') || 'غير محددة';
}

function assignedAt(s) {
  return s.pickup_assigned_at || s.assigned_at || s.delivery_assigned_at || null;
}

function TrackingDetailModal({ shipment: s, places, couriers, onClose }) {
  return (
    <Modal title={s.tracking_number ? `شحنة ${s.tracking_number}` : 'تفاصيل الشحنة'} onClose={onClose} wide>
      <div style={{ marginBottom: 12 }}>
        <span className={`badge ${statusBadgeClass(s.status)}`}>
          {s.status_label || label(SHIPMENT_STATUSES, s.status)}
        </span>
        {s.status_description && (
          <div style={{ marginTop: 8, color: 'var(--muted)', fontSize: 13 }}>{s.status_description}</div>
        )}
      </div>
      <dl className="kv">
        <dt>الموصّل</dt>
        <dd>
          {courierName(s, couriers)}
          {courierPhone(s) && <> — <span dir="ltr">{courierPhone(s)}</span></>}
        </dd>
        <dt>وقت الإسناد</dt><dd>{fmtDateTime(assignedAt(s))}</dd>
        <dt>المرسل</dt>
        <dd>
          {senderName(s)}
          {senderPhone(s) && <> — <span dir="ltr">{senderPhone(s)}</span></>}
        </dd>
        {(s.recipient_name || s.recipient?.name) && (
          <>
            <dt>المستلم</dt>
            <dd>
              {s.recipient_name || s.recipient?.name}
              {(s.recipient_phone || s.recipient?.phone) && (
                <> — <span dir="ltr">{s.recipient_phone || s.recipient?.phone}</span></>
              )}
            </dd>
          </>
        )}
        <dt>طريقة الاستلام</dt><dd>{label(PICKUP_METHODS, s.pickup_method)}</dd>
        <dt>المدينة / المديرية</dt><dd>{placeName(s, places)}</dd>
        <dt>عنوان الاستلام</dt><dd>{s.pickup_address || s.pickup_area_name || '—'}</dd>
        <dt>تاريخ الاستلام</dt><dd>{fmtDate(s.pickup_date || s.schedule?.scheduled_date)}</dd>
        <dt>فرع الإرسال</dt>
        <dd>{shipmentReceivedAtSource(s) && s.sender_branch ? branchDisplayName(s.sender_branch) : 'لم تصل إلى فرع الإرسال بعد'}</dd>
        {s.receiver_branch && (<><dt>فرع التسليم</dt><dd>{branchDisplayName(s.receiver_branch)}</dd></>)}
        <dt>الطرود</dt><dd>{fmtNum(s.parcels_count ?? s.parcels?.length)}</dd>
        <dt>الوزن الإجمالي</dt><dd>{shipmentWeightPending(s) ? 'لم يوزن بعد' : `${fmtNum(s.total_weight ?? s.weight)} كغ`}</dd>
        <dt>السعر الإجمالي</dt>
        <dd>{shipmentPricePending(s) ? 'لم يحسب بعد' : fmtMoney(s.total_price ?? s.price)}</dd>
        {s.notes && (<><dt>ملاحظات</dt><dd>{s.notes}</dd></>)}
        <dt>أُنشئت</dt><dd>{fmtDateTime(s.created_at)}</dd>
        {s.delivered_at && (<><dt>تم التسليم</dt><dd>{fmtDateTime(s.delivered_at)}</dd></>)}
      </dl>

      {Array.isArray(s.tracking_events) && s.tracking_events.length > 0 && (
        <>
          <h4>سجل التتبع</h4>
          <ul className="timeline">
            {s.tracking_events.map((ev, i) => (
              <li key={ev.id ?? i}>
                <div className="t-title">{ev.title || ev.status_label || label(SHIPMENT_STATUSES, ev.status)}</div>
                {ev.description && <div style={{ fontSize: 13 }}>{ev.description}</div>}
                <div className="t-meta">{fmtDateTime(ev.occurred_at || ev.created_at)}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
