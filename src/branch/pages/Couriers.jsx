import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { courierAssignmentApi, employeeApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { ErrorBox, Field, Select, Spinner } from '../components/ui';
import { CourierSelect, personLabel, useCouriers } from '../components/roster';
import { SHIPMENT_STATUSES, label } from '../utils/labels';

// Manager courier console.
//
// Shipments and couriers are picked by name/tracking number from human
// dropdowns — raw ids are never shown or typed (owner's rule). The
// shipment list is filtered to the state eligible for the chosen
// assignment kind: pickup → awaiting_pickup, delivery →
// at_destination_branch, and can be narrowed by a text search over the
// tracking number and the sender/recipient names.
//
// There is NO unassign endpoint in the backend; reassignment while the
// shipment is still in the eligible state replaces the previous courier.
const KIND_STATUS = { pickup: 'awaiting_pickup', delivery: 'at_destination_branch' };
const KIND_LABEL = { pickup: 'موصّل استلام', delivery: 'موصّل توصيل' };

export default function Couriers() {
  const { branch, branchName } = useMyBranch();
  const { couriers, loading: couriersLoading } = useCouriers();
  const [form, setForm] = useState({ shipment_id: '', kind: 'pickup', courier_user_id: '' });
  const [search, setSearch] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lastShipment, setLastShipment] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const shipmentsQ = useFetch(
    () => employeeApi.searchShipments({ status: KIND_STATUS[form.kind], per_page: 100 }),
    [form.kind],
  );
  const { items: shipments } = pageOf(shipmentsQ.data);
  const visibleShipments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return shipments;
    return shipments.filter((s) => [
      s.tracking_number, s.sender_name, s.sender_phone,
      s.recipient_name, s.recipient_phone,
    ].some((v) => String(v || '').toLowerCase().includes(q)));
  }, [shipments, search]);
  const selectedShipment = useMemo(
    () => shipments.find((s) => String(s.id) === String(form.shipment_id)),
    [shipments, form.shipment_id],
  );
  const selectedCourier = useMemo(
    () => couriers.find((c) => String(c.id) === String(form.courier_user_id)),
    [couriers, form.courier_user_id],
  );

  const changeKind = (e) => {
    setForm((f) => ({ ...f, kind: e.target.value, shipment_id: '' }));
    setSearch('');
  };

  const courierName = (id) => {
    const c = couriers.find((x) => String(x.id) === String(id));
    return c ? personLabel(c) : '—';
  };

  const missing = !form.shipment_id && !form.courier_user_id
    ? 'اختر الشحنة والموصّل أولاً لإتمام الإسناد.'
    : !form.shipment_id
      ? 'اختر الشحنة أولاً لإتمام الإسناد.'
      : !form.courier_user_id
        ? 'اختر الموصّل أولاً لإتمام الإسناد.'
        : null;

  const submit = async (e) => {
    e.preventDefault();
    if (busy || missing) return;
    setBusy(true); setError(null); setErrors(null); setNotice(null); setLastShipment(null);
    try {
      const fn = form.kind === 'pickup' ? courierAssignmentApi.assignPickup : courierAssignmentApi.assignDelivery;
      const res = await fn(Number(form.shipment_id), Number(form.courier_user_id));
      setLastShipment(res.shipment || null);
      setNotice(
        `تم إسناد الموصّل (${form.kind === 'pickup' ? 'استلام' : 'توصيل'}) للشحنة ${selectedShipment?.tracking_number || res.shipment?.tracking_number || ''}`,
      );
      setForm((f) => ({ ...f, shipment_id: '', courier_user_id: '' }));
      setSearch('');
      shipmentsQ.reload().catch(() => {});
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  return (
    <div>
      <h1 className="page-title">الموصلون — إسناد الشحنات</h1>
      <div className="page-sub">
        إسناد موصّل لشحنة من شحنات فرعك{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}.
        الإسناد متاح فقط للشحنات التي فرعك طرف فيها، وبحسب حالة الشحنة.
      </div>
      {notice && <div className="alert ok" role="status">{notice}</div>}

      <div className="ui-stat-grid" aria-label="ملخص الإسناد">
        <div className="ui-stat">
          <span className="ui-stat-label">شحنات مؤهلة الآن</span>
          <strong className="ui-stat-value">{shipmentsQ.loading ? '…' : shipments.length}</strong>
          <span className="ui-stat-note">{label(SHIPMENT_STATUSES, KIND_STATUS[form.kind])}</span>
        </div>
        <div className="ui-stat">
          <span className="ui-stat-label">موصلون مسجلون</span>
          <strong className="ui-stat-value">{couriersLoading ? '…' : couriers.length}</strong>
          <span className="ui-stat-note">في فرعك</span>
        </div>
        <div className="ui-stat">
          <span className="ui-stat-label">نوع الإسناد الحالي</span>
          <strong className="ui-stat-value ui-stat-value-sm">{KIND_LABEL[form.kind]}</strong>
          <span className="ui-stat-note">إعادة الإسناد تستبدل الموصّل السابق</span>
        </div>
      </div>

      {!couriersLoading && couriers.length === 0 && (
        <div className="alert info ui-cta-banner">
          <span>لا يوجد موصلون في فرعك بعد — أضف موظفاً بوظيفة «موصل» من صفحة الموظفين، وسيظهر هنا مباشرة للإسناد.</span>
          <a className="btn small primary" href="#/branch/employees">إضافة موصّل من الموظفين</a>
        </div>
      )}

      <form className="card" onSubmit={submit}>
        <h2 className="ui-card-heading">إسناد موصّل جديد لشحنة</h2>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="١ — نوع الإسناد" name="kind" errors={errors}>
            <Select
              name="kind" value={form.kind} onChange={changeKind}
              options={[
                { value: 'pickup', label: 'موصّل استلام — بانتظار مندوب استلام الشحنة' },
                { value: 'delivery', label: 'موصّل توصيل — الشحنة في فرع الوجهة' },
              ]}
            />
          </Field>
          <Field label="٢ — الشحنة" name="shipment_id" errors={errors}>
            {shipmentsQ.loading && <Spinner />}
            <ErrorBox error={shipmentsQ.error} onRetry={shipmentsQ.reload} />
            {!shipmentsQ.loading && !shipmentsQ.error && shipments.length === 0 && (
              <div className="alert info" style={{ marginBottom: 0 }}>
                {form.kind === 'pickup'
                  ? 'لا توجد شحنات بانتظار مندوب استلام الآن.'
                  : 'لا توجد شحنات في فرع الوجهة بانتظار موصّل توصيل الآن.'}
              </div>
            )}
            {!shipmentsQ.loading && !shipmentsQ.error && shipments.length > 0 && (
              <>
                <div className="ui-search-row">
                  <input
                    type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                    placeholder="ابحث برقم التتبع أو اسم المرسل أو المستلم…"
                    aria-label="بحث في الشحنات المؤهلة"
                  />
                  {search && (
                    <button type="button" className="btn small" onClick={() => setSearch('')}>مسح البحث</button>
                  )}
                </div>
                <div className="hint" role="status">
                  {visibleShipments.length} من {shipments.length} شحنة مؤهلة
                </div>
                {visibleShipments.length === 0 ? (
                  <div className="alert info" style={{ marginBottom: 0 }}>
                    لا شحنات مطابقة لبحثك — جرّب كلمة أخرى أو امسح البحث.
                  </div>
                ) : (
                  <Select
                    name="shipment_id" value={form.shipment_id} onChange={set('shipment_id')}
                    placeholder="اختر الشحنة…"
                    options={visibleShipments.map((s) => ({
                      value: s.id,
                      label: `${s.tracking_number || 'شحنة'} — ${label(SHIPMENT_STATUSES, s.status)}`,
                    }))}
                  />
                )}
              </>
            )}
          </Field>
          <CourierSelect
            label="٣ — الموصّل"
            name="user_id" value={form.courier_user_id}
            onChange={set('courier_user_id')} errors={errors}
          />
        </div>

        {(selectedShipment || selectedCourier) && (
          <div className="ui-summary-strip" role="status">
            <span>
              <strong>ملخص الإسناد:</strong>{' '}
              {KIND_LABEL[form.kind]}
              {selectedShipment ? <> للشحنة <span dir="ltr">{selectedShipment.tracking_number}</span></> : ' — لم تُختر الشحنة بعد'}
              {selectedCourier ? <> إلى {personLabel(selectedCourier)}</> : ' — لم يُختر الموصّل بعد'}
            </span>
            {selectedShipment?.recipient_name && (
              <span className="ui-summary-note">المستلم: {selectedShipment.recipient_name}</span>
            )}
          </div>
        )}

        <div className="btn-row ui-form-actions">
          <button className="btn primary" disabled={busy || Boolean(missing)} aria-describedby={missing ? 'assign-missing' : undefined}>
            {busy ? 'جارٍ الإسناد…' : 'إسناد الموصّل'}
          </button>
          {missing && !busy && <span id="assign-missing" className="hint">{missing}</span>}
        </div>
      </form>

      {lastShipment && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>آخر شحنة أُسندت</h3>
          <dl className="kv">
            <dt>رقم التتبع</dt><dd dir="ltr" style={{ textAlign: 'right' }}>{lastShipment.tracking_number}</dd>
            <dt>الحالة</dt><dd>{label(SHIPMENT_STATUSES, lastShipment.status)}</dd>
            <dt>موصّل الاستلام</dt><dd>{lastShipment.pickup_courier_id ? courierName(lastShipment.pickup_courier_id) : '—'}</dd>
            <dt>موصّل التوصيل</dt><dd>{lastShipment.delivery_courier_id ? courierName(lastShipment.delivery_courier_id) : '—'}</dd>
          </dl>
        </div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>قواعد وآلية الإسناد</h3>
        <div className="ui-rule-grid">
          <div className="ui-rule">
            <strong>موصّل الاستلام</strong>
            <span>الشحنة بحالة «بانتظار مندوب استلام الشحنة» فقط.</span>
          </div>
          <div className="ui-rule">
            <strong>موصّل التوصيل</strong>
            <span>الشحنة بحالة «في فرع الوجهة» فقط.</span>
          </div>
          <div className="ui-rule">
            <strong>إعادة الإسناد</strong>
            <span>مسموحة ما دامت الشحنة في الحالة المؤهلة، وتستبدل الموصّل السابق.</span>
          </div>
          <div className="ui-rule">
            <strong>متابعة المهام</strong>
            <span>تظهر المهام في تطبيق الموصّل، ويمكن متابعة تقدمه من صفحة «متابعة التوصيل».</span>
          </div>
        </div>
      </div>
    </div>
  );
}
