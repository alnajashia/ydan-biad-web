import { useFetch, pageOf } from '../hooks/useFetch';
import { referenceApi } from '../api/endpoints';
import { Modal } from './ui';
import {
  PICKUP_METHODS, PICKUP_SLOTS, SHIPMENT_STATUSES, VERIFICATION_TYPES,
  branchDisplayName, fmtDateTime, fmtMoney, fmtNum, label, shipmentPricePending, shipmentReceivedAtSource, shipmentWeightPending, statusBadgeClass,
} from '../utils/labels';

// Read-only shipment detail. `shipment` may be a full detail payload
// (employee detail endpoint: parcels, tracking events, verifications,
// customer) or a list row (admin reports) — missing sections are hidden.
export default function ShipmentDetail({ shipment, onClose, actions = null }) {
  const parcelTypes = useFetch(() => referenceApi.parcelTypes());
  if (!shipment) return null;
  const parcelTypeName = (p) => {
    if (p.type_name_ar || p.type_name) return p.type_name_ar || p.type_name;
    const found = pageOf(parcelTypes.data).items.find(
      (t) => t.code === (p.type_code || p.type),
    );
    return found?.name_ar || found?.name || '—';
  };
  const s = shipment;
  return (
    <Modal title={`شحنة ${s.tracking_number || ''}`} onClose={onClose} wide>
      <div style={{ marginBottom: 12 }}>
        <span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status)}</span>
        {s.is_favorite && <span className="badge amber" style={{ marginInlineStart: 6 }}>مفضلة ★</span>}
      </div>
      <dl className="kv">
        <dt>المستلم</dt><dd>{s.recipient_name} — <span dir="ltr">{s.recipient_phone}</span>{s.recipient_alt_phone ? <> — <span dir="ltr">{s.recipient_alt_phone}</span></> : null}</dd>
        <dt>فرع الإرسال</dt><dd>{shipmentReceivedAtSource(s) && s.sender_branch ? branchDisplayName(s.sender_branch) : 'لم تصل إلى فرع الإرسال بعد'}</dd>
        <dt>فرع الاستلام</dt><dd>{s.receiver_branch ? branchDisplayName(s.receiver_branch) : '—'}</dd>
        <dt>طريقة الاستلام</dt><dd>{label(PICKUP_METHODS, s.pickup_method)}</dd>
        {s.pickup_person && (<><dt>شخص الاستلام</dt><dd>{s.pickup_person}</dd></>)}
        {s.pickup_address && (<><dt>عنوان الاستلام</dt><dd>{s.pickup_address}</dd></>)}
        {s.pickup_area_name && (<><dt>منطقة الاستلام</dt><dd>{s.pickup_area_name}</dd></>)}
        {s.schedule && (<><dt>موعد الاستلام</dt><dd>{s.schedule.scheduled_date || '—'} — {label(PICKUP_SLOTS, s.schedule.time_slot)}</dd></>)}
        <dt>الوزن الإجمالي</dt><dd>{shipmentWeightPending(s) ? 'لم يوزن بعد' : `${fmtNum(s.total_weight)} كغ`}</dd>
        <dt>السعر الإجمالي</dt><dd>{shipmentPricePending(s) ? 'لم يحسب بعد' : fmtMoney(s.total_price)}</dd>
        {!shipmentPricePending(s) && s.delivery_fee != null && (<><dt>رسوم التوصيل للمنزل</dt><dd>{fmtMoney(s.delivery_fee)}</dd></>)}
        {s.notes && (<><dt>ملاحظات</dt><dd>{s.notes}</dd></>)}
        <dt>أُنشئت</dt><dd>{fmtDateTime(s.created_at)}</dd>
        {s.customer && (<><dt>المرسل</dt><dd>{s.customer.name || '—'} — <span dir="ltr">{s.customer.phone || ''}</span></dd></>)}
      </dl>

      {Array.isArray(s.parcels) && s.parcels.length > 0 && (
        <>
          <h4>الطرود ({s.parcels.length})</h4>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>النوع</th><th>الوصف</th><th>العدد</th><th>الوزن (كغ)</th><th>قابل للكسر</th><th>مواد كيميائية</th></tr></thead>
              <tbody>
                {s.parcels.map((p) => (
                  <tr key={p.id}>
                    <td>{parcelTypeName(p)}</td>
                    <td>{p.description || '—'}</td>
                    <td>{fmtNum(p.item_count)}</td>
                    <td>{shipmentWeightPending(s) ? 'لم يوزن بعد' : fmtNum(p.weight)}</td>
                    <td>{p.is_fragile ? 'نعم' : 'لا'}</td>
                    <td>{p.has_chemicals ? 'نعم' : 'لا'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {Array.isArray(s.verifications) && s.verifications.length > 0 && (
        <>
          <h4>حالات رموز التحقق (لا تُعرض الرموز نفسها)</h4>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>النوع</th><th>الحالة</th><th>ينتهي</th><th>تم التحقق</th></tr></thead>
              <tbody>
                {s.verifications.map((v, i) => (
                  <tr key={i}>
                    <td>{label(VERIFICATION_TYPES, v.type)}</td>
                    <td>
                      {v.verified
                        ? <span className="badge green">تم التحقق</span>
                        : v.expired
                          ? <span className="badge red">منتهٍ</span>
                          : <span className="badge amber">بانتظار التحقق</span>}
                    </td>
                    <td>{fmtDateTime(v.expires_at)}</td>
                    <td>{fmtDateTime(v.verified_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {Array.isArray(s.tracking_events) && s.tracking_events.length > 0 && (
        <>
          <h4>سجل التتبع</h4>
          <ul className="timeline">
            {s.tracking_events.map((ev) => (
              <li key={ev.id}>
                <div className="t-title">{ev.title || label(SHIPMENT_STATUSES, ev.status)}</div>
                {ev.description && <div style={{ fontSize: 13 }}>{ev.description}</div>}
                <div className="t-meta">{fmtDateTime(ev.occurred_at)}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      {actions}
    </Modal>
  );
}
