import { useMemo, useState } from 'react';
import { ErrorBox, Modal } from './ui';
import { adminShipmentsApi, parcelTypesApi } from '../api/endpoints';
import { useFetch } from '../hooks/useFetch';
import { useLang } from '../i18n/LanguageContext';
import {
  PICKUP_METHODS, PICKUP_SLOTS, SHIPMENT_STATUSES, VERIFICATION_TYPES,
  fmtDateTime, fmtMoney, fmtNum, label, shipmentPricePending, shipmentReceivedAtSource, shipmentWeightPending, statusBadgeClass,
} from '../utils/labels';

const TERMINAL = ['delivered', 'cancelled'];

// Shipment detail with the admin status actions (تعليق / إلغاء التعليق /
// إلغاء الشحنة / إلغاء الإلغاء), each shown only in the statuses the
// backend accepts it from. `onChanged` refreshes the parent list.
export default function ShipmentDetail({ shipment, onClose, actions = null, onChanged }) {
  const { lang, tr } = useLang();
  const [s, setS] = useState(shipment);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!shipment) return null;

  const act = async (fn, okMsg, nextStatus) => {
    if (busy) return;
    setBusy(true); setActionError(null); setNotice(null);
    try {
      const res = await fn();
      const updated = res?.shipment || res?.data || res;
      if (updated?.status) setS((prev) => ({ ...prev, ...updated }));
      else if (nextStatus) setS((prev) => ({ ...prev, status: nextStatus }));
      setNotice(okMsg);
      await onChanged?.();
      // Resume/uncancel restore a server-side previous status; without
      // it in the response the modal would show a stale badge — close.
      if (!updated?.status && !nextStatus) onClose();
    } catch (err) {
      setActionError(err);
    } finally { setBusy(false); }
  };
  const confirmAct = (question, fn, okMsg, nextStatus) => () => {
    if (window.confirm(question)) act(fn, okMsg, nextStatus);
  };
  const nonTerminal = !TERMINAL.includes(s.status);
  // Parcel type names (Arabic first) — never show the raw type code.
  const parcelTypes = useFetch(() => parcelTypesApi.list());
  const parcelTypeName = useMemo(() => {
    const rows = parcelTypes.data?.data || parcelTypes.data || [];
    const byCode = new Map((Array.isArray(rows) ? rows : []).map((t) => [t.code, t]));
    return (parcel) => {
      const t = byCode.get(parcel.type_code || parcel.type);
      if (t) return lang === 'en' ? (t.name_en || t.name_ar) : (t.name_ar || t.name_en);
      return parcel.type_name_ar || parcel.type_name || '—';
    };
  }, [parcelTypes.data, lang]);
  const kgUnit = tr('كغ', 'kg');

  return (
    <Modal title={`${tr('شحنة', 'Shipment')} ${s.tracking_number || ''}`} onClose={onClose} wide>
      <div style={{ marginBottom: 12 }}>
        <span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status, lang)}</span>
        {s.is_favorite && (
          <span className="badge amber" style={{ marginInlineStart: 6 }}>
            {tr('مفضلة ★', 'Favorite ★')}
          </span>
        )}
      </div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <dl className="kv">
        <dt>{tr('المستلم', 'Recipient')}</dt>
        <dd>
          {s.recipient_name} — <span dir="ltr">{s.recipient_phone}</span>
          {s.recipient_alt_phone ? <> — <span dir="ltr">{s.recipient_alt_phone}</span></> : null}
        </dd>
        <dt>{tr('فرع الإرسال', 'Origin Branch')}</dt>
        <dd>{shipmentReceivedAtSource(s) && s.sender_branch?.name ? s.sender_branch.name : tr('لم تصل إلى فرع الإرسال بعد', 'Not yet received at the origin branch')}</dd>
        <dt>{tr('فرع الاستلام', 'Destination Branch')}</dt>
        <dd>{s.receiver_branch?.name || '—'}</dd>
        <dt>{tr('طريقة الاستلام', 'Pickup Method')}</dt>
        <dd>{label(PICKUP_METHODS, s.pickup_method, lang)}</dd>
        {s.pickup_person && (<><dt>{tr('شخص الاستلام', 'Pickup Contact')}</dt><dd>{s.pickup_person}</dd></>)}
        {s.pickup_address && (<><dt>{tr('عنوان الاستلام', 'Pickup Address')}</dt><dd>{s.pickup_address}</dd></>)}
        {s.pickup_area_name && (<><dt>{tr('منطقة الاستلام', 'Pickup Area')}</dt><dd>{s.pickup_area_name}</dd></>)}
        {s.schedule && (
          <>
            <dt>{tr('موعد الاستلام', 'Pickup Schedule')}</dt>
            <dd>{s.schedule.scheduled_date || '—'} — {label(PICKUP_SLOTS, s.schedule.time_slot, lang)}</dd>
          </>
        )}
        <dt>{tr('الوزن الإجمالي', 'Total Weight')}</dt>
        <dd>{shipmentWeightPending(s) ? tr('لم يوزن بعد', 'Not weighed yet') : `${fmtNum(s.total_weight)} ${kgUnit}`}</dd>
        <dt>{tr('السعر الإجمالي', 'Total Price')}</dt>
        <dd>{shipmentPricePending(s) ? tr('لم يحسب بعد', 'Not calculated yet') : fmtMoney(s.total_price, lang)}</dd>
        {!shipmentPricePending(s) && s.delivery_fee != null && (<><dt>{tr('رسوم التوصيل للمنزل', 'Home Delivery Fee')}</dt><dd>{fmtMoney(s.delivery_fee, lang)}</dd></>)}
        {s.notes && (<><dt>{tr('ملاحظات', 'Notes')}</dt><dd>{s.notes}</dd></>)}
        <dt>{tr('أُنشئت', 'Created At')}</dt>
        <dd>{fmtDateTime(s.created_at, lang)}</dd>
        {s.customer && (
          <>
            <dt>{tr('العميل', 'Customer')}</dt>
            <dd>{s.customer.name || '—'} — <span dir="ltr">{s.customer.phone || ''}</span></dd>
          </>
        )}
      </dl>

      {Array.isArray(s.parcels) && s.parcels.length > 0 && (
        <>
          <h4 className="mt-3 mb-2 fs-6 fw-bold">{tr('الطرود', 'Parcels')} ({s.parcels.length})</h4>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('النوع', 'Type')}</th>
                  <th>{tr('الوصف', 'Description')}</th>
                  <th>{tr('العدد', 'Qty')}</th>
                  <th>{tr('الوزن (كغ)', 'Weight (kg)')}</th>
                  <th>{tr('قابل للكسر', 'Fragile')}</th>
                  <th>{tr('مواد كيميائية', 'Chemicals')}</th>
                </tr>
              </thead>
              <tbody>
                {s.parcels.map((p) => (
                  <tr key={p.id}>
                    <td>{parcelTypeName(p)}</td>
                    <td>{p.description || '—'}</td>
                    <td>{fmtNum(p.item_count)}</td>
                    <td>{shipmentWeightPending(s) ? tr('لم يوزن بعد', 'Not weighed yet') : fmtNum(p.weight)}</td>
                    <td>{p.is_fragile ? tr('نعم', 'Yes') : tr('لا', 'No')}</td>
                    <td>{p.has_chemicals ? tr('نعم', 'Yes') : tr('لا', 'No')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {Array.isArray(s.verifications) && s.verifications.length > 0 && (
        <>
          <h4 className="mt-3 mb-2 fs-6 fw-bold">
            {tr('حالات رموز التحقق (لا تُعرض الرموز نفسها)', 'Verification Status (codes are hidden)')}
          </h4>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('النوع', 'Type')}</th>
                  <th>{tr('الحالة', 'Status')}</th>
                  <th>{tr('ينتهي', 'Expires At')}</th>
                  <th>{tr('تم التحقق', 'Verified At')}</th>
                </tr>
              </thead>
              <tbody>
                {s.verifications.map((v, i) => (
                  <tr key={i}>
                    <td>{label(VERIFICATION_TYPES, v.type, lang)}</td>
                    <td>
                      {v.verified
                        ? <span className="badge green">{tr('تم التحقق', 'Verified')}</span>
                        : v.expired
                          ? <span className="badge red">{tr('منتهٍ', 'Expired')}</span>
                          : <span className="badge amber">{tr('بانتظار التحقق', 'Pending')}</span>}
                    </td>
                    <td>{fmtDateTime(v.expires_at, lang)}</td>
                    <td>{fmtDateTime(v.verified_at, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {Array.isArray(s.tracking_events) && s.tracking_events.length > 0 && (
        <>
          <h4 className="mt-3 mb-2 fs-6 fw-bold">{tr('سجل التتبع', 'Tracking History')}</h4>
          <ul className="timeline">
            {s.tracking_events.map((ev) => (
              <li key={ev.id}>
                <div className="t-title">{ev.title || label(SHIPMENT_STATUSES, ev.status, lang)}</div>
                {ev.description && <div style={{ fontSize: 13 }}>{ev.description}</div>}
                <div className="t-meta">{fmtDateTime(ev.occurred_at, lang)}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      {(nonTerminal || s.status === 'cancelled') && (
        <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <h4 className="mt-0 mb-2 fs-6 fw-bold">{tr('إجراءات الحالة', 'Status Actions')}</h4>
          <div className="btn-row">
            {nonTerminal && s.status !== 'on_hold' && (
              <button className="btn" disabled={busy} onClick={confirmAct(
                tr('تعليق هذه الشحنة؟ ستتوقف حركتها حتى يلغي مدير النظام التعليق.', 'Hold this shipment? It stops moving until the admin resumes it.'),
                () => adminShipmentsApi.hold(s.id), tr('تم تعليق الشحنة', 'Shipment held'), 'on_hold',
              )}>{tr('تعليق الشحنة', 'Hold Shipment')}</button>
            )}
            {s.status === 'on_hold' && (
              <button className="btn teal" disabled={busy} onClick={confirmAct(
                tr('إلغاء تعليق هذه الشحنة وإعادتها إلى حالتها السابقة؟', 'Resume this shipment back to its previous status?'),
                () => adminShipmentsApi.resume(s.id), tr('تم إلغاء التعليق', 'Hold removed'), null,
              )}>{tr('إلغاء التعليق', 'Resume')}</button>
            )}
            {s.status === 'cancelled' && (
              <button className="btn teal" disabled={busy} onClick={confirmAct(
                tr('إلغاء إلغاء هذه الشحنة وإعادتها إلى حالتها السابقة؟', 'Undo the cancellation and restore its previous status?'),
                () => adminShipmentsApi.uncancel(s.id), tr('تم إلغاء الإلغاء', 'Cancellation undone'), null,
              )}>{tr('إلغاء الإلغاء', 'Undo Cancellation')}</button>
            )}
            {nonTerminal && (
              <button className="btn danger" disabled={busy} onClick={confirmAct(
                tr('إلغاء هذه الشحنة نهائياً؟', 'Cancel this shipment permanently?'),
                () => adminShipmentsApi.cancel(s.id), tr('تم إلغاء الشحنة', 'Shipment cancelled'), 'cancelled',
              )}>{tr('إلغاء الشحنة', 'Cancel Shipment')}</button>
            )}
          </div>
        </div>
      )}

      {actions}
    </Modal>
  );
}
