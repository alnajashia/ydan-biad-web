import { useEffect, useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { fleetApi, referenceApi, tripsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { SHIPMENT_STATUSES, TRIP_STATUSES, fmtDateTime, fmtNum, label, statusBadgeClass } from '../utils/labels';

function useBranchNames() {
  const ref = useFetch(() => referenceApi.branches());
  const byId = useMemo(() => new Map((ref.data?.data || []).map((b) => [b.id, b.name])), [ref.data]);
  return { branches: ref.data?.data || [], byId };
}

export function TripsList() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState(null);
  const { byId } = useBranchNames();

  const list = useFetch(() => tripsApi.list({ status: status || undefined, page }), [status, page]);
  const { items, meta } = pageOf(list.data);

  return (
    <div>
      <h1 className="page-title">الرحلات</h1>
      <div className="page-sub">رحلات النقل بين الفروع: إنشاء، إسناد شحنات، مغادرة ووصول</div>
      {notice && <div className="alert ok">{notice}</div>}
      <div className="toolbar">
        <Field label="الحالة">
          <Select name="status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} placeholder="كل الحالات" options={optionsFrom(TRIP_STATUSES)} />
        </Field>
        <button className="btn primary" onClick={() => setShowCreate(true)}>+ رحلة جديدة</button>
      </div>
      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا توجد رحلات مطابقة" />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>رقم الرحلة</th><th>من</th><th>إلى</th><th>الحالة</th><th>الشحنات</th><th>الوزن (كغ)</th><th>المغادرة</th><th>الوصول</th></tr></thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id} className="clickable" onClick={() => { window.location.hash = `#/trips/${t.id}`; }}>
                    <td>{t.trip_number || `#${t.id}`}</td>
                    <td>{byId.get(t.source_branch_id) || `#${t.source_branch_id}`}</td>
                    <td>{byId.get(t.destination_branch_id) || `#${t.destination_branch_id}`}</td>
                    <td><span className={`badge ${statusBadgeClass(t.status)}`}>{label(TRIP_STATUSES, t.status)}</span></td>
                    <td>{fmtNum(t.shipments_count)}</td>
                    <td>{fmtNum(t.total_weight)}</td>
                    <td>{fmtDateTime(t.departed_at)}</td>
                    <td>{fmtDateTime(t.arrived_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>
      {showCreate && (
        <TripCreateModal onClose={() => setShowCreate(false)} onDone={() => { setShowCreate(false); setNotice('تم إنشاء الرحلة'); list.reload(); }} />
      )}
    </div>
  );
}

// Driver / vehicle pickers: both lists are admin-only endpoints, and this
// console is admin-only, so selects are always available.
function useDriverVehicleOptions() {
  const [drivers, setDrivers] = useState(null);
  const [vehicles, setVehicles] = useState(null);
  useEffect(() => {
    fleetApi.drivers().then((r) => setDrivers(r.data || [])).catch(() => setDrivers([]));
    fleetApi.vehicles(1, 100).then((r) => setVehicles(pageOf(r).items)).catch(() => setVehicles([]));
  }, []);
  return { drivers, vehicles };
}

function DriverVehicleFields({ form, set, errors, opts }) {
  const { drivers, vehicles } = opts;
  return (
    <>
      <Field label="السائق" name="driver_user_id" errors={errors} hint={drivers && drivers.length === 0 ? 'لا يوجد سائقون بعد — أنشئ حساب سائق أولاً' : undefined}>
        <Select name="driver_user_id" value={form.driver_user_id} onChange={set('driver_user_id')} placeholder="اختر السائق…" options={optionsFromList(drivers || [], 'id', (d) => `${d.full_name} — ${d.phone}`)} />
      </Field>
      <Field label="المركبة (اختياري)" name="vehicle_id" errors={errors}>
        <Select name="vehicle_id" value={form.vehicle_id} onChange={set('vehicle_id')} placeholder="بدون مركبة" options={optionsFromList(vehicles || [], 'id', (v) => `${v.plate_number} — ${v.model}`)} />
      </Field>
    </>
  );
}

function TripCreateModal({ onClose, onDone }) {
  const { branches } = useBranchNames();
  const opts = useDriverVehicleOptions();
  const [f, setF] = useState({ source_branch_id: '', destination_branch_id: '', driver_user_id: '', vehicle_id: '', notes: '' });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null); setErrors(null);
    try {
      await tripsApi.create({
        source_branch_id: Number(f.source_branch_id),
        destination_branch_id: Number(f.destination_branch_id),
        driver_user_id: Number(f.driver_user_id),
        vehicle_id: f.vehicle_id === '' ? null : Number(f.vehicle_id),
        notes: f.notes || null,
      });
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title="رحلة جديدة" onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="فرع المصدر" name="source_branch_id" errors={errors}>
          <Select name="source_branch_id" value={f.source_branch_id} onChange={set('source_branch_id')} placeholder="اختر…" options={optionsFromList(branches, 'id', (b) => b.name)} />
        </Field>
        <Field label="فرع الوجهة" name="destination_branch_id" errors={errors}>
          <Select name="destination_branch_id" value={f.destination_branch_id} onChange={set('destination_branch_id')} placeholder="اختر…" options={optionsFromList(branches, 'id', (b) => b.name)} />
        </Field>
        <DriverVehicleFields form={f} set={set} errors={errors} opts={opts} />
        <Field label="ملاحظات" name="notes" errors={errors}>
          <textarea name="notes" value={f.notes} onChange={set('notes')} rows={2} style={{ width: '100%' }} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الإنشاء…' : 'إنشاء الرحلة'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

export function TripDetail({ tripId }) {
  const { byId } = useBranchNames();
  const detail = useFetch(() => tripsApi.get(tripId), [tripId]);
  const trip = detail.data?.trip;
  const [assignId, setAssignId] = useState('');
  const [assignErrors, setAssignErrors] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showArrive, setShowArrive] = useState(false);
  const [departOtp, setDepartOtp] = useState(null);

  const act = async (fn, okMsg) => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try { await fn(); setNotice(okMsg); await detail.reload(); }
    catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  // Depart returns the one trip OTP (the same code the driver shows at the
  // source handover and at the destination receipt). Surface it — the
  // general trip resource deliberately never carries it.
  const depart = async () => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    setDepartOtp(null);
    try {
      const res = await tripsApi.depart(trip.id);
      setDepartOtp(res.otp_code || null);
      setNotice('بدأت الرحلة — الشحنات الآن في الطريق');
      await detail.reload();
    } catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  const assign = async (e) => {
    e.preventDefault();
    setAssignErrors(null);
    try {
      await tripsApi.assignShipment(tripId, Number(assignId));
      setAssignId('');
      setNotice('تمت إضافة الشحنة إلى الرحلة');
      detail.reload();
    } catch (err) {
      setAssignErrors(err.errors || null);
      if (!err.errors) setActionError(err);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 10 }}><a href="#/trips">→ عودة إلى الرحلات</a></div>
      <h1 className="page-title">تفاصيل الرحلة {trip?.trip_number || ''}</h1>
      {notice && <div className="alert ok">{notice}</div>}
      {departOtp && (
        <div className="alert info">
          رمز الرحلة (OTP): <strong dir="ltr" style={{ fontSize: 18 }}>{departOtp}</strong> — أعطِ هذا الرمز للسائق؛
          يُظهره السائق نفسه عند تسليم الشحنات في فرع المصدر وعند الاستلام في فرع الوجهة.
        </div>
      )}
      <ErrorBox error={actionError} />
      {detail.loading && <Spinner />}
      <ErrorBox error={detail.error} onRetry={detail.reload} />
      {trip && (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <dl className="kv">
              <dt>الحالة</dt><dd><span className={`badge ${statusBadgeClass(trip.status)}`}>{label(TRIP_STATUSES, trip.status)}</span></dd>
              <dt>من فرع</dt><dd>{byId.get(trip.source_branch_id) || `#${trip.source_branch_id}`}</dd>
              <dt>إلى فرع</dt><dd>{byId.get(trip.destination_branch_id) || `#${trip.destination_branch_id}`}</dd>
              <dt>السائق</dt><dd>مستخدم #{trip.driver_user_id}</dd>
              <dt>المركبة</dt><dd>{trip.vehicle_id ? `#${trip.vehicle_id}` : '—'}</dd>
              <dt>عدد الشحنات</dt><dd>{fmtNum(trip.shipments_count)}</dd>
              <dt>الوزن الإجمالي</dt><dd>{fmtNum(trip.total_weight)} كغ</dd>
              <dt>المغادرة</dt><dd>{fmtDateTime(trip.departed_at)}</dd>
              <dt>الوصول</dt><dd>{fmtDateTime(trip.arrived_at)}</dd>
              {trip.notes && (<><dt>ملاحظات</dt><dd>{trip.notes}</dd></>)}
            </dl>
            <div className="btn-row" style={{ marginTop: 14 }}>
              {trip.status === 'scheduled' && (
                <button className="btn teal" disabled={busy} onClick={depart}>بدء الرحلة (مغادرة)</button>
              )}
              {trip.status === 'in_progress' && (
                <button className="btn teal" disabled={busy} onClick={() => setShowArrive(true)}>تسجيل الوصول</button>
              )}
              {(trip.status === 'scheduled' || trip.status === 'in_progress') && (
                <button className="btn danger" disabled={busy} onClick={() => { if (window.confirm('إلغاء هذه الرحلة؟')) act(() => tripsApi.cancel(trip.id), 'تم إلغاء الرحلة'); }}>إلغاء الرحلة</button>
              )}
            </div>
            <div className="page-sub" style={{ marginTop: 8, marginBottom: 0 }}>
              المغادرة والوصول ينفذهما السائق أو موظف الفرع المعني؛ إن رفض الخادم الإجراء من حساب المدير فستظهر رسالته هنا.
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>شحنات الرحلة</h3>
            {trip.status === 'scheduled' && (
              <form onSubmit={assign} style={{ marginBottom: 14 }}>
                <div className="btn-row">
                  <div style={{ minWidth: 220 }}>
                    <Field name="shipment_id" errors={assignErrors}>
                      <input name="shipment_id" type="number" min="1" value={assignId} onChange={(e) => setAssignId(e.target.value)} placeholder="معرّف الشحنة (ID)" required />
                    </Field>
                  </div>
                  <button className="btn primary small">إضافة شحنة</button>
                </div>
              </form>
            )}
            {(!trip.shipments || trip.shipments.length === 0) && <Empty text="لا توجد شحنات مسندة بعد" />}
            {trip.shipments && trip.shipments.length > 0 && (
              <div className="table-wrap">
                <table className="tbl">
                  <thead><tr><th>رقم التتبع</th><th>الحالة</th><th>الوزن (كغ)</th>{trip.status === 'scheduled' && <th>إجراء</th>}</tr></thead>
                  <tbody>
                    {trip.shipments.map((s) => (
                      <tr key={s.id}>
                        <td dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number}</td>
                        <td><span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status)}</span></td>
                        <td>{fmtNum(s.total_weight)}</td>
                        {trip.status === 'scheduled' && (
                          <td>
                            <button className="btn small danger" disabled={busy} onClick={() => act(() => tripsApi.unassignShipment(trip.id, s.id), 'تمت إزالة الشحنة من الرحلة')}>إزالة</button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {showArrive && (
            <ArriveOtpModal
              trip={trip}
              onClose={() => setShowArrive(false)}
              onDone={() => { setShowArrive(false); setNotice('وصلت الرحلة إلى فرع الوجهة'); detail.reload(); }}
            />
          )}
        </>
      )}
    </div>
  );
}

// Arrival requires the same 6-digit trip OTP the driver shows at the
// destination receipt (generated at depart, one code per trip).
function ArriveOtpModal({ trip, onClose, onDone }) {
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null); setErrors(null);
    try {
      await tripsApi.arrive(trip.id, code.trim());
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  return (
    <Modal title={`تسجيل وصول الرحلة ${trip.trip_number || ''}`} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="page-sub">
          أدخل رمز الرحلة (OTP) المكوّن من 6 أرقام الذي يُظهره السائق عند الاستلام في فرع الوجهة.
          رمز خاطئ أو مفقود يرفضه الخادم برسالة خطأ.
        </div>
        <Field label="رمز الرحلة (OTP)" name="code" errors={errors}>
          <input
            name="code" value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
            placeholder="6 أرقام" dir="ltr" style={{ textAlign: 'right', letterSpacing: 4, fontSize: 18 }} required
          />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || code.length !== 6}>{busy ? 'جارٍ التحقق…' : 'تأكيد الوصول'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
