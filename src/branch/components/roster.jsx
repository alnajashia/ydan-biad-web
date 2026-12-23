import { useFetch } from '../hooks/useFetch';
import { rostersApi } from '../api/endpoints';
import { Field, Select } from './ui';
import { currentUiLang, localizeApiMessage } from '../utils/apiErrors';
import { VEHICLE_TYPES, label } from '../utils/labels';
import { isSystemAdminEmployee } from '../../utils/labels';

// Human pickers for couriers / drivers / vehicles.
//
// Owner's rule: users never see or type raw account/shipment/vehicle
// ids anywhere in the branch-manager interfaces. Every assignment form
// picks a person (or vehicle) by name from these rosters instead:
//   GET /api/branch-manager/couriers → { couriers: [{ id, full_name, phone }] }
//   GET /api/branch-manager/drivers  → { drivers: [{ id, full_name, phone,
//                                      vehicles: [{ id, type, model, plate_number, status }] }] }
// An empty roster shows a clear Arabic message — never an id fallback.

export function useCouriers() {
  const q = useFetch(() => rostersApi.couriers(), []);
  // A system admin is an employee, but never a courier/driver:
  // defensively drop him if a roster payload ever carries him
  // (role/job fields), whatever the server roster returns.
  const couriers = (q.data?.couriers || q.data?.data || [])
    .filter((c) => !isSystemAdminEmployee(c));
  return { couriers, loading: q.loading, error: q.error, reload: q.reload };
}

export function useDrivers() {
  const q = useFetch(() => rostersApi.drivers(), []);
  const drivers = (q.data?.drivers || q.data?.data || [])
    .filter((d) => !isSystemAdminEmployee(d));
  return { drivers, loading: q.loading, error: q.error, reload: q.reload };
}

export function personLabel(p) {
  if (!p) return '—';
  const name = p.full_name || p.name || '—';
  return p.phone ? `${name} — ${p.phone}` : name;
}

export function vehicleLabel(v) {
  if (!v) return '—';
  const parts = [v.plate_number, v.model, v.type ? label(VEHICLE_TYPES, v.type) : null].filter(Boolean);
  return parts.length ? parts.join(' — ') : 'مركبة';
}

// Shared shell: loading / error / empty states around a <Select>.
function RosterField({ label, name, errors, hint, loading, error, reload, emptyText, isEmpty, children }) {
  return (
    <Field label={label} name={name} errors={errors} hint={!loading && !error && !isEmpty ? hint : undefined}>
      {loading && <div className="hint">جارٍ تحميل القائمة…</div>}
      {!loading && error && (
        <div className="alert error" style={{ marginBottom: 0 }}>
          تعذّر تحميل القائمة. {error.message ? localizeApiMessage(error.message, currentUiLang(), { status: error.status, code: error.code }) : ''}{' '}
          <button type="button" className="btn small" onClick={() => reload?.()}>إعادة المحاولة</button>
        </div>
      )}
      {!loading && !error && isEmpty && <div className="alert info" style={{ marginBottom: 0 }}>{emptyText}</div>}
      {!loading && !error && !isEmpty && children}
    </Field>
  );
}

export function CourierSelect({ name = 'user_id', value, onChange, errors, label = 'الموصّل', hint }) {
  const { couriers, loading, error, reload } = useCouriers();
  return (
    <RosterField
      label={label} name={name} errors={errors} hint={hint}
      loading={loading} error={error} reload={reload}
      isEmpty={couriers.length === 0}
      emptyText="لا يوجد موصلون في فرعك بعد — أضف موظفاً بوظيفة «موصل» من صفحة الموظفين، وسيظهر هنا مباشرة للإسناد."
    >
      <Select
        name={name} value={value} onChange={onChange}
        placeholder="اختر الموصّل…"
        options={couriers.map((c) => ({ value: c.id, label: personLabel(c) }))}
      />
    </RosterField>
  );
}

export function DriverSelect({ name = 'driver_user_id', value, onChange, errors, drivers, loading, error, reload }) {
  const options = (drivers || []).map((d) => ({ value: d.id, label: personLabel(d) }));
  // Editing a trip whose driver is not on the current roster: keep the
  // current choice selectable by a human label, never by its id.
  if (value && !options.some((o) => String(o.value) === String(value))) {
    options.unshift({ value, label: 'السائق الحالي للرحلة' });
  }
  return (
    <RosterField
      label="السائق" name={name} errors={errors}
      loading={loading} error={error} reload={reload}
      isEmpty={options.length === 0}
      emptyText="لا يوجد سائقون في فرعك بعد — أضف موظفاً بوظيفة «سائق» من صفحة الموظفين، وسيظهر هنا مباشرة."
    >
      <Select name={name} value={value} onChange={onChange} placeholder="اختر السائق…" options={options} />
    </RosterField>
  );
}

export function VehicleSelect({ name = 'vehicle_id', value, onChange, errors, driver, driverChosen }) {
  const vehicles = driver?.vehicles || [];
  const options = vehicles.map((v) => ({ value: v.id, label: vehicleLabel(v) }));
  if (value && !options.some((o) => String(o.value) === String(value))) {
    options.unshift({ value, label: 'المركبة الحالية للرحلة' });
  }
  return (
    <Field
      label="المركبة (اختياري)" name={name} errors={errors}
      hint={driverChosen && vehicles.length === 0 && !value ? 'لا مركبات مسجلة لهذا السائق — يمكن إنشاء الرحلة بدون مركبة.' : undefined}
    >
      <Select
        name={name} value={value} onChange={onChange}
        placeholder={driverChosen ? 'بدون مركبة' : 'اختر السائق أولاً'}
        options={options}
      />
    </Field>
  );
}
