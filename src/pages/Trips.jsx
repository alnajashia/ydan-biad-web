import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useFetch, pageOf } from '../hooks/useFetch';
import { fleetApi, referenceApi, reportsApi, tripsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { SHIPMENT_STATUSES, TRIP_STATUSES, fmtDateTime, fmtNum, isSystemAdminEmployee, label, statusBadgeClass } from '../utils/labels';
import { filled } from '../utils/formState';

function useBranchNames() {
  const ref = useFetch(() => referenceApi.branches());
  const byId = useMemo(() => new Map((ref.data?.data || []).map((b) => [b.id, b.name])), [ref.data]);
  return { branches: ref.data?.data || [], byId };
}

export function TripsList() {
  const { lang, tr } = useLang();
  const { hasPermission } = useAuth();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState(null);
  const { byId } = useBranchNames();

  const list = useFetch(() => tripsApi.list({ status: status || undefined, page }), [status, page]);
  const { items, meta } = pageOf(list.data);

  return (
    <div>
      <h1 className="page-title">{tr('الرحلات', 'Trips')}</h1>
      <div className="page-sub">
        {tr('رحلات النقل بين الفروع: إنشاء، إسناد شحنات، مغادرة ووصول', 'Inter-branch transport trips: create, assign shipments, depart, and arrive')}
      </div>
      {notice && <div className="alert ok">{notice}</div>}
      <div className="toolbar ui-list-toolbar">
        <Field label={tr('الحالة', 'Status')}>
          <Select
            name="status"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            placeholder={tr('كل الحالات', 'All Statuses')}
            options={optionsFrom(TRIP_STATUSES, lang)}
          />
        </Field>
        {hasPermission('trips.manage') && (
          <button className="btn primary" onClick={() => setShowCreate(true)}>
            {tr('+ رحلة جديدة', '+ New Trip')}
          </button>
        )}
      </div>
      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text={tr('لا توجد رحلات مطابقة', 'No matching trips')} />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl fy-tabular">
              <thead>
                <tr>
                  <th>{tr('رقم الرحلة', 'Trip #')}</th>
                  <th>{tr('من', 'From')}</th>
                  <th>{tr('إلى', 'To')}</th>
                  <th>{tr('الحالة', 'Status')}</th>
                  <th>{tr('الشحنات', 'Shipments')}</th>
                  <th>{tr('الوزن (كغ)', 'Weight (kg)')}</th>
                  <th>{tr('المغادرة', 'Departed')}</th>
                  <th>{tr('الوصول', 'Arrived')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id} className="clickable" onClick={() => { window.location.hash = `#/admin/trips/${t.id}`; }}>
                    <td>{t.trip_number || '—'}</td>
                    <td>{byId.get(t.source_branch_id) || tr('فرع غير معروف', 'Unknown Branch')}</td>
                    <td>{byId.get(t.destination_branch_id) || tr('فرع غير معروف', 'Unknown Branch')}</td>
                    <td><span className={`badge ${statusBadgeClass(t.status)}`}>{label(TRIP_STATUSES, t.status, lang)}</span></td>
                    <td>{fmtNum(t.shipments_count)}</td>
                    <td>{fmtNum(t.total_weight)}</td>
                    <td>{fmtDateTime(t.departed_at, lang)}</td>
                    <td>{fmtDateTime(t.arrived_at, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>
      {showCreate && (
        <TripCreateModal
          onClose={() => setShowCreate(false)}
          onDone={() => { setShowCreate(false); setNotice(tr('تم إنشاء الرحلة', 'Trip created')); list.reload(); }}
        />
      )}
    </div>
  );
}

function useDriverVehicleOptions() {
  const [drivers, setDrivers] = useState(null);
  const [vehicles, setVehicles] = useState(null);
  useEffect(() => {
    // Driver picker: never a system admin (an employee, but not a driver).
    fleetApi.drivers().then((r) => setDrivers((r.data || []).filter((d) => !isSystemAdminEmployee(d)))).catch(() => setDrivers([]));
    fleetApi.vehicles(1, 100).then((r) => setVehicles(pageOf(r).items)).catch(() => setVehicles([]));
  }, []);
  return { drivers, vehicles };
}

function DriverVehicleFields({ form, set, errors, opts }) {
  const { tr } = useLang();
  const { drivers, vehicles } = opts;
  return (
    <>
      <Field
        label={tr('السائق', 'Driver')}
        name="driver_user_id"
        errors={errors}
        hint={drivers && drivers.length === 0 ? tr('لا يوجد سائقون بعد — أنشئ حساب سائق أولاً', 'No drivers yet — create a driver account first') : undefined}
      >
        <Select
          name="driver_user_id"
          value={form.driver_user_id}
          onChange={set('driver_user_id')}
          placeholder={tr('اختر السائق…', 'Select driver…')}
          options={optionsFromList(drivers || [], 'id', (d) => `${d.full_name} — ${d.phone}`)}
        />
      </Field>
      <Field label={tr('المركبة (اختياري)', 'Vehicle (Optional)')} name="vehicle_id" errors={errors}>
        <Select
          name="vehicle_id"
          value={form.vehicle_id}
          onChange={set('vehicle_id')}
          placeholder={tr('بدون مركبة', 'No vehicle')}
          options={optionsFromList(vehicles || [], 'id', (v) => `${v.plate_number} — ${v.model}`)}
        />
      </Field>
    </>
  );
}

function TripCreateModal({ onClose, onDone }) {
  const { tr } = useLang();
  const { branches } = useBranchNames();
  const opts = useDriverVehicleOptions();
  const [f, setF] = useState({ source_branch_id: '', destination_branch_id: '', driver_user_id: '', vehicle_id: '', notes: '' });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  // Grey until origin, destination and driver are chosen
  // (vehicle and notes are optional).
  const canSave = filled(f.source_branch_id, f.destination_branch_id, f.driver_user_id);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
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
    <Modal title={tr('رحلة جديدة', 'New Trip')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label={tr('فرع المصدر', 'Origin Branch')} name="source_branch_id" errors={errors}>
          <Select name="source_branch_id" value={f.source_branch_id} onChange={set('source_branch_id')} placeholder={tr('اختر…', 'Select…')} options={optionsFromList(branches, 'id', (b) => b.name)} />
        </Field>
        <Field label={tr('فرع الوجهة', 'Destination Branch')} name="destination_branch_id" errors={errors}>
          <Select name="destination_branch_id" value={f.destination_branch_id} onChange={set('destination_branch_id')} placeholder={tr('اختر…', 'Select…')} options={optionsFromList(branches, 'id', (b) => b.name)} />
        </Field>
        <DriverVehicleFields form={f} set={set} errors={errors} opts={opts} />
        <Field label={tr('ملاحظات', 'Notes')} name="notes" errors={errors}>
          <textarea name="notes" value={f.notes} onChange={set('notes')} rows={2} style={{ width: '100%' }} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الإنشاء…', 'Creating…') : tr('إنشاء الرحلة', 'Create Trip')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

export function TripDetail({ tripId }) {
  const { lang, tr } = useLang();
  const { hasPermission } = useAuth();
  const { byId } = useBranchNames();
  const detail = useFetch(() => tripsApi.get(tripId), [tripId]);
  const trip = detail.data?.trip;
  const [assignId, setAssignId] = useState('');
  const [assignErrors, setAssignErrors] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showArrive, setShowArrive] = useState(false);
  const [pickerKey, setPickerKey] = useState(0);
  const { drivers, vehicles } = useDriverVehicleOptions();
  const driver = (drivers || []).find((d) => d.id === trip?.driver_user_id);
  const vehicle = (vehicles || []).find((v) => v.id === trip?.vehicle_id);
  const [departOtp, setDepartOtp] = useState(null);
  const alignStart = lang === 'ar' ? 'right' : 'left';

  const act = async (fn, okMsg) => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try { await fn(); setNotice(okMsg); await detail.reload(); }
    catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  const depart = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    setDepartOtp(null);
    try {
      const res = await tripsApi.depart(trip.id);
      setDepartOtp(res.otp_code || null);
      setNotice(tr('بدأت الرحلة — الشحنات الآن في الطريق', 'Trip departed — shipments are now in transit'));
      await detail.reload();
    } catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  const assign = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setAssignErrors(null);
    try {
      await tripsApi.assignShipment(tripId, Number(assignId));
      setAssignId('');
      setPickerKey((k) => k + 1);
      setNotice(tr('تمت إضافة الشحنة إلى الرحلة', 'Shipment assigned to trip'));
      detail.reload();
    } catch (err) {
      setAssignErrors(err.errors || null);
      if (!err.errors) setActionError(err);
    } finally { setBusy(false); }
  };

  return (
    <div>
      <div style={{ marginBottom: 10 }}>
        <a href="#/admin/trips">{tr('→ عودة إلى الرحلات', '← Back to Trips')}</a>
      </div>
      <h1 className="page-title">{tr('تفاصيل الرحلة', 'Trip Details')} {trip?.trip_number || ''}</h1>
      {notice && <div className="alert ok">{notice}</div>}
      {departOtp && (
        <div className="alert info">
          {tr('رمز الرحلة:', 'Trip Code:')}{' '}
          <strong dir="ltr" style={{ fontSize: 18 }}>{departOtp}</strong> —{' '}
          {tr(
            'أعطِ هذا الرمز للسائق؛ يُظهره السائق نفسه عند تسليم الشحنات في فرع المصدر وعند الاستلام في فرع الوجهة.',
            'Share this code with the driver; the driver presents it at source handover and destination receipt.',
          )}
        </div>
      )}
      <ErrorBox error={actionError} />
      {detail.loading && <Spinner />}
      <ErrorBox error={detail.error} onRetry={detail.reload} />
      {trip && (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <dl className="kv">
              <dt>{tr('الحالة', 'Status')}</dt>
              <dd><span className={`badge ${statusBadgeClass(trip.status)}`}>{label(TRIP_STATUSES, trip.status, lang)}</span></dd>
              <dt>{tr('من فرع', 'From Branch')}</dt>
              <dd>{byId.get(trip.source_branch_id) || tr('فرع غير معروف', 'Unknown Branch')}</dd>
              <dt>{tr('إلى فرع', 'To Branch')}</dt>
              <dd>{byId.get(trip.destination_branch_id) || tr('فرع غير معروف', 'Unknown Branch')}</dd>
              <dt>{tr('السائق', 'Driver')}</dt>
              <dd>{driver ? `${driver.full_name}${driver.phone ? ` — ${driver.phone}` : ''}` : tr('سائق غير معروف', 'Unknown Driver')}</dd>
              <dt>{tr('المركبة', 'Vehicle')}</dt>
              <dd>{trip.vehicle_id ? (vehicle ? `${vehicle.plate_number}${vehicle.model ? ` — ${vehicle.model}` : ''}` : tr('مركبة غير معروفة', 'Unknown Vehicle')) : '—'}</dd>
              <dt>{tr('عدد الشحنات', 'Shipments Count')}</dt>
              <dd>{fmtNum(trip.shipments_count)}</dd>
              <dt>{tr('الوزن الإجمالي', 'Total Weight')}</dt>
              <dd>{fmtNum(trip.total_weight)} {tr('كغ', 'kg')}</dd>
              <dt>{tr('المغادرة', 'Departed At')}</dt>
              <dd>{fmtDateTime(trip.departed_at, lang)}</dd>
              <dt>{tr('الوصول', 'Arrived At')}</dt>
              <dd>{fmtDateTime(trip.arrived_at, lang)}</dd>
              {trip.notes && (<><dt>{tr('ملاحظات', 'Notes')}</dt><dd>{trip.notes}</dd></>)}
            </dl>
            <div className="btn-row" style={{ marginTop: 14 }}>
              {trip.status === 'scheduled' && hasPermission('trips.transition') && (
                <button className="btn teal" disabled={busy} onClick={depart}>
                  {tr('بدء الرحلة (مغادرة)', 'Start Trip (Depart)')}
                </button>
              )}
              {trip.status === 'in_progress' && hasPermission('trips.arrive') && (
                <button className="btn teal" disabled={busy} onClick={() => setShowArrive(true)}>
                  {tr('تسجيل الوصول', 'Record Arrival')}
                </button>
              )}
              {(trip.status === 'scheduled' || trip.status === 'in_progress') && hasPermission('trips.transition') && (
                <button
                  className="btn danger"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(tr('إلغاء هذه الرحلة؟', 'Cancel this trip?'))) {
                      act(() => tripsApi.cancel(trip.id), tr('تم إلغاء الرحلة', 'Trip cancelled'));
                    }
                  }}
                >
                  {tr('إلغاء الرحلة', 'Cancel Trip')}
                </button>
              )}
            </div>
            <div className="page-sub" style={{ marginTop: 8, marginBottom: 0 }}>
              {tr(
                'المغادرة والوصول ينفذهما السائق أو موظف الفرع المعني.',
                'Departure and arrival are handled by the driver or the assigned branch staff.',
              )}
            </div>
          </div>

          <div className="card">
            <h3 className="fy-card-title ui-card-heading">{tr('شحنات الرحلة', 'Trip Shipments')}</h3>
            {trip.status === 'scheduled' && hasPermission('trips.manage') && (
              <form onSubmit={assign} style={{ marginBottom: 14 }}>
                <ShipmentPicker
                  key={pickerKey}
                  trip={trip}
                  value={assignId}
                  onChange={setAssignId}
                  errors={assignErrors}
                />
                <div className="btn-row" style={{ marginTop: 8 }}>
                  <button className="btn primary small" disabled={!assignId || busy}>
                    {busy ? tr('جارٍ الإضافة…', 'Assigning…') : tr('إضافة شحنة', 'Assign Shipment')}
                  </button>
                </div>
              </form>
            )}
            {(!trip.shipments || trip.shipments.length === 0) && (
              <Empty text={tr('لا توجد شحنات مسندة بعد', 'No shipments assigned yet')} />
            )}
            {trip.shipments && trip.shipments.length > 0 && (
              <div className="table-wrap">
                <table className="tbl fy-tabular">
                  <thead>
                    <tr>
                      <th>{tr('رقم التتبع', 'Tracking #')}</th>
                      <th>{tr('الحالة', 'Status')}</th>
                      <th>{tr('الوزن (كغ)', 'Weight (kg)')}</th>
                      {trip.status === 'scheduled' && <th>{tr('إجراء', 'Action')}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {trip.shipments.map((s) => (
                      <tr key={s.id}>
                        <td dir="ltr" style={{ textAlign: alignStart }}>{s.tracking_number}</td>
                        <td><span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status, lang)}</span></td>
                        <td>{fmtNum(s.total_weight)}</td>
                        {trip.status === 'scheduled' && hasPermission('trips.manage') && (
                          <td>
                            <button
                              className="btn small danger"
                              disabled={busy}
                              onClick={() => act(() => tripsApi.unassignShipment(trip.id, s.id), tr('تمت إزالة الشحنة من الرحلة', 'Shipment removed from trip'))}
                            >
                              {tr('إزالة', 'Remove')}
                            </button>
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
              onDone={() => { setShowArrive(false); setNotice(tr('وصلت الرحلة إلى فرع الوجهة', 'Trip arrived at destination branch')); detail.reload(); }}
            />
          )}
        </>
      )}
    </div>
  );
}

// Shipment picker for trip assignment: search box + dropdown listing
// shipments by tracking number, sender, recipient and Arabic status
// label — never a raw numeric ID. Shipments already at the trip's
// source branch (status at_source_branch) sort first; all other
// shipments stay visible below them (the server validates eligibility
// on assign). Shipments already on this trip are excluded.
function ShipmentPicker({ trip, value, onChange, errors }) {
  const { lang, tr } = useLang();
  const [q, setQ] = useState('');
  const list = useFetch(() => reportsApi.shipments({ per_page: 100 }));
  const assignedIds = useMemo(
    () => new Set((trip.shipments || []).map((s) => s.id)),
    [trip.shipments],
  );

  const rank = (s) => {
    const atSource = s.status === 'at_source_branch';
    const sameBranch = s.sender_branch?.id != null
      ? s.sender_branch.id === trip.source_branch_id
      : false;
    if (atSource && sameBranch) return 0;
    if (atSource) return 1;
    return 2;
  };

  const options = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return pageOf(list.data).items
      .filter((s) => !assignedIds.has(s.id))
      .filter((s) => !needle || [
        s.tracking_number,
        s.customer?.name,
        s.recipient_name,
        s.recipient_phone,
        label(SHIPMENT_STATUSES, s.status, lang),
      ].some((v) => String(v || '').toLowerCase().includes(needle)))
      .sort((a, b) => rank(a) - rank(b))
      .map((s) => ({
        value: String(s.id),
        label: [
          s.tracking_number || tr('بدون رقم تتبع', 'No tracking #'),
          s.customer?.name ? `${tr('من', 'From')}: ${s.customer.name}` : null,
          s.recipient_name ? `${tr('إلى', 'To')}: ${s.recipient_name}` : null,
          label(SHIPMENT_STATUSES, s.status, lang),
        ].filter(Boolean).join(' — '),
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data, q, assignedIds, lang]);

  return (
    <div>
      <div className="btn-row" style={{ alignItems: 'flex-end' }}>
        <div style={{ minWidth: 220, flex: '0 1 280px' }}>
          <Field label={tr('بحث عن شحنة', 'Search Shipment')}>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tr('رقم التتبع أو اسم المرسل أو المستلم…', 'Tracking #, sender or recipient…')}
              style={{ width: '100%' }}
            />
          </Field>
        </div>
        <div style={{ minWidth: 280, flex: '1 1 340px' }}>
          <Field label={tr('الشحنة', 'Shipment')} name="shipment_id" errors={errors}>
            <Select
              name="shipment_id"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={list.loading
                ? tr('جارٍ تحميل الشحنات…', 'Loading shipments…')
                : tr('اختر شحنة…', 'Select a shipment…')}
              options={options}
            />
          </Field>
        </div>
      </div>
      <ErrorBox error={list.error} onRetry={list.reload} />
      {!list.loading && !list.error && options.length === 0 && (
        <div className="page-sub" style={{ marginBottom: 0 }}>
          {tr('لا توجد شحنات مطابقة للبحث', 'No shipments match the search')}
        </div>
      )}
      <div className="page-sub" style={{ marginBottom: 0 }}>
        {tr(
          'الشحنات الموجودة في فرع المصدر تظهر أولاً، وبقية الشحنات بعدها.',
          'Shipments at the source branch appear first, then the rest.',
        )}
      </div>
    </div>
  );
}

function ArriveOtpModal({ trip, onClose, onDone }) {
  const { lang, tr } = useLang();
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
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
    <Modal title={`${tr('تسجيل وصول الرحلة', 'Record Trip Arrival')} ${trip.trip_number || ''}`} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="page-sub">
          {tr(
            'أدخل رمز الرحلة المكوّن من 6 أرقام الذي يُظهره السائق عند الاستلام في فرع الوجهة.',
            'Enter the 6-digit trip code presented by the driver at destination receipt.',
          )}
        </div>
        <Field label={tr('رمز الرحلة', 'Trip Code')} name="code" errors={errors}>
          <input
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
            placeholder={tr('6 أرقام', '6 digits')}
            dir="ltr"
            style={{ textAlign: lang === 'ar' ? 'right' : 'left', letterSpacing: 4, fontSize: 18 }}
            required
          />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || code.length !== 6}>
            {busy ? tr('جارٍ التحقق…', 'Verifying…') : tr('تأكيد الوصول', 'Confirm Arrival')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
