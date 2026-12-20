import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { pickupQueueApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Modal, Spinner } from '../components/ui';
import { CourierSelect } from '../components/roster';
import { usePlaceNames } from '../hooks/usePlaceNames';
import { PICKUP_METHODS, fmtDate, fmtNum, label, shipmentWeightPending } from '../utils/labels';

// «شحنات تحتاج توصيل» — pickup-assignment queue (redesign 2026-12-16).
//
// The backend lists shipments that still need a pickup courier and are
// visible to this manager's branch: status awaiting_pickup, pickup
// method registered/another address (never branch dropoff), not yet
// assigned, and the pickup district is this branch's district — or,
// when that district has no branch, its city. The first branch manager
// to assign a courier claims the shipment; it then disappears from the
// other branches' queues. Assigning does NOT set sender_branch_id —
// that happens when a branch employee confirms receipt at the branch.
export default function PickupQueue() {
  const { branch, branchName } = useMyBranch();
  const places = usePlaceNames();
  const list = useFetch(() => pickupQueueApi.list(), []);
  const { items } = pageOf(list.data);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState(null);

  return (
    <div>
      <h1 className="page-title">شحنات تحتاج توصيل</h1>
      <div className="page-sub">
        شحنات بانتظار مندوب استلام في مديرية فرعك{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}.
        أول فرع يُسند الشحنة لموصّله يأخذها وتختفي من بقية الفروع.
      </div>
      {notice && <div className="alert ok">{notice}</div>}

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && items.length === 0 && (
          <Empty text="لا توجد شحنات تنتظر الاستلام في نطاق فرعك الآن" />
        )}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>رقم التتبع</th>
                  <th>المرسل</th>
                  <th>طريقة الاستلام</th>
                  <th>المدينة / المديرية</th>
                  <th>عنوان الاستلام</th>
                  <th>تاريخ الاستلام</th>
                  <th>الطرود</th>
                  <th>الوزن (كغ)</th>
                  <th>إجراء</th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.id}>
                    <td dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number || '—'}</td>
                    <td>
                      {senderName(s)}
                      {senderPhone(s) && (
                        <div dir="ltr" style={{ textAlign: 'right', color: 'var(--muted)', fontSize: 12.5 }}>
                          {senderPhone(s)}
                        </div>
                      )}
                    </td>
                    <td>{label(PICKUP_METHODS, s.pickup_method)}</td>
                    <td>{placeName(s, places)}</td>
                    <td>{s.pickup_address || s.pickup_area_name || '—'}</td>
                    <td>{fmtDate(s.pickup_date)}</td>
                    <td>{fmtNum(s.parcels_count ?? s.parcels?.length)}</td>
                    <td>{shipmentWeightPending(s) ? 'لم يوزن بعد' : fmtNum(s.total_weight ?? s.weight)}</td>
                    <td>
                      <button className="btn small" onClick={() => setSelected(s)}>إسناد موصّل</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <AssignPickupModal
          shipment={selected}
          places={places}
          onClose={() => setSelected(null)}
          onDone={(msg) => { setSelected(null); setNotice(msg); list.reload(); }}
        />
      )}
    </div>
  );
}

function senderName(s) {
  return s.sender?.name || s.sender?.full_name || s.sender_name || '—';
}

function senderPhone(s) {
  return s.sender?.phone || s.sender_phone || null;
}

function placeName(s, places) {
  const city = s.pickup_city?.name_ar || s.pickup_city_name || places?.cityName(s.pickup_city_id);
  const district = s.pickup_district?.name_ar || s.pickup_district_name || places?.districtName(s.pickup_district_id);
  return [city, district].filter(Boolean).join(' / ') || 'غير محددة';
}

function AssignPickupModal({ shipment, places, onClose, onDone }) {
  const [courierId, setCourierId] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    try {
      await pickupQueueApi.assign(shipment.id, Number(courierId));
      onDone(`تم إسناد موصّل الاستلام${shipment.tracking_number ? ` للشحنة ${shipment.tracking_number}` : ''} — ستختفي من قوائم بقية الفروع`);
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  return (
    <Modal title={shipment.tracking_number ? `إسناد موصّل استلام — ${shipment.tracking_number}` : 'إسناد موصّل استلام'} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <dl className="kv">
          <dt>المرسل</dt>
          <dd>
            {senderName(shipment)}
            {senderPhone(shipment) && <> — <span dir="ltr">{senderPhone(shipment)}</span></>}
          </dd>
          <dt>المدينة / المديرية</dt><dd>{placeName(shipment, places)}</dd>
          <dt>عنوان الاستلام</dt><dd>{shipment.pickup_address || shipment.pickup_area_name || '—'}</dd>
          <dt>تاريخ الاستلام</dt><dd>{fmtDate(shipment.pickup_date)}</dd>
        </dl>
        <CourierSelect
          name="courier_id"
          value={courierId}
          onChange={(e) => setCourierId(e.target.value)}
          errors={errors}
          hint="عند الإسناد تُحفظ رسالة SMS للموصّل برقم الشحنة واسم المرسل ورقمه"
        />
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !courierId}>{busy ? 'جارٍ الإسناد…' : 'إسناد الموصّل'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
