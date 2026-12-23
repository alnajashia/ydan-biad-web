import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { fleetApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { useAuth } from '../auth/AuthContext';
import { USER_STATUSES, VEHICLE_STATUSES, VEHICLE_TYPES, fmtNum, isSystemAdminEmployee, label } from '../utils/labels';
import { changed, filled } from '../utils/formState';

export default function Fleet() {
  const { tr } = useLang();
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState('vehicles');
  return (
    <div>
      <h1 className="page-title">{tr('الأسطول والسائقون', 'Fleet & Drivers')}</h1>
      <div className="page-sub">
        {tr('المركبات المسجلة على السائقين وقائمة السائقين ومركبات كل منهم', 'Registered vehicles assigned to drivers and the drivers directory')}
      </div>
      <div className="tabs ui-segmented-tabs">
        <button className={tab === 'vehicles' ? 'active' : ''} onClick={() => setTab('vehicles')}>
          {tr('المركبات', 'Vehicles')}
        </button>
        <button className={tab === 'drivers' ? 'active' : ''} onClick={() => setTab('drivers')}>
          {tr('السائقون', 'Drivers')}
        </button>
      </div>
      {tab === 'vehicles' ? <VehiclesTab /> : <DriversTab />}
    </div>
  );
}

function VehiclesTab() {
  const { lang, tr } = useLang();
  const list = useFetch(() => fleetApi.vehicles(1, 100));
  const drivers = useFetch(() => fleetApi.drivers());
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { items } = pageOf(list.data);
  // Drivers only: a system admin (an employee since 2026-12-23)
  // never appears in a driver picker/list.
  const driverList = (drivers.data?.data || []).filter((d) => !isSystemAdminEmployee(d));
  const driverById = useMemo(() => new Map(driverList.map((d) => [d.id, d])), [driverList]);

  const remove = async (v) => {
    if (busyId) return;
    if (!window.confirm(tr(`حذف المركبة «${v.plate_number}»؟`, `Delete vehicle "${v.plate_number}"?`))) return;
    setBusyId(v.id);
    setActionError(null);
    try {
      await fleetApi.removeVehicle(v.id);
      setNotice(tr('تم حذف المركبة', 'Vehicle deleted'));
      list.reload();
    } catch (err) { setActionError(err); }
    finally { setBusyId(null); }
  };

  return (
    <div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar ui-list-toolbar">
        {hasPermission('vehicles.manage') && (
        <button className="btn primary" onClick={() => setForm({})}>
          {tr('+ مركبة جديدة', '+ New Vehicle')}
        </button>
        )}
      </div>
      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text={tr('لا توجد مركبات بعد', 'No vehicles yet')} />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl fy-tabular">
              <thead>
                <tr>
                  <th>{tr('رقم اللوحة', 'Plate Number')}</th>
                  <th>{tr('النوع', 'Type')}</th>
                  <th>{tr('الموديل', 'Model')}</th>
                  <th>{tr('السائق المالك', 'Assigned Driver')}</th>
                  <th>{tr('الحالة', 'Status')}</th>
                  <th>{tr('الحمولة القصوى (كغ)', 'Max Load (kg)')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((v) => (
                  <tr key={v.id}>
                    <td>{v.plate_number}</td>
                    <td>{v.type_label || label(VEHICLE_TYPES, v.type, lang)}</td>
                    <td>{v.model}</td>
                    <td>{v.user_id ? (driverById.get(v.user_id)?.full_name || tr('سائق غير معروف', 'Unknown Driver')) : '—'}</td>
                    <td>
                      <span className={`badge ${v.status === 'active' ? 'green' : v.status === 'maintenance' ? 'amber' : 'gray'}`}>
                        {label(VEHICLE_STATUSES, v.status, lang)}
                      </span>
                    </td>
                    <td>{fmtNum(v.max_load_kg)}</td>
                    <td>
                      <div className="btn-row">
                        {hasPermission('vehicles.manage') && (<>
                        <button className="btn small" onClick={() => setForm(v)}>{tr('تعديل', 'Edit')}</button>
                        <button className="btn small danger" disabled={!!busyId} onClick={() => remove(v)}>{busyId === v.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}</button>
                        </>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {form !== null && (
        <VehicleForm
          vehicle={form.id ? form : null}
          drivers={driverList}
          onClose={() => setForm(null)}
          onDone={() => { setForm(null); setNotice(tr('تم حفظ المركبة', 'Vehicle saved')); list.reload(); }}
        />
      )}
    </div>
  );
}

function VehicleForm({ vehicle, drivers, onClose, onDone }) {
  const { lang, tr } = useLang();
  const [initialForm] = useState(() => ({
    user_id: vehicle?.user_id || '',
    type: vehicle?.type || 'truck',
    model: vehicle?.model || '',
    plate_number: vehicle?.plate_number || '',
    status: vehicle?.status || 'active',
    max_load_kg: vehicle?.max_load_kg ?? '',
  }));
  const [f, setF] = useState(initialForm);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  // Vehicle types are a catalog (شاحنة / هيلوكس / دراجة نارية + added).
  const typesFetch = useFetch(() => fleetApi.vehicleTypes());
  const typeOptions = (typesFetch.data?.data || []).map((t) => ({
    value: t.code,
    label: lang === 'en' ? (t.name_en || t.name_ar) : t.name_ar,
  }));
  const [addingType, setAddingType] = useState(false);
  const [newType, setNewType] = useState({ name_ar: '', name_en: '' });
  const [typeError, setTypeError] = useState(null);
  const [addingBusy, setAddingBusy] = useState(false);
  const addType = async () => {
    if (addingBusy) return;
    setAddingBusy(true);
    setTypeError(null);
    try {
      const res = await fleetApi.createVehicleType({
        name_ar: newType.name_ar.trim(),
        name_en: newType.name_en.trim() || null,
      });
      await typesFetch.reload();
      setF((s) => ({ ...s, type: res.vehicle_type.code }));
      setAddingType(false);
      setNewType({ name_ar: '', name_en: '' });
    } catch (err) {
      setTypeError(err.errors?.name_ar?.[0] || err.message || tr('تعذر إضافة النوع', 'Could not add the type'));
    } finally { setAddingBusy(false); }
  };

  // Grey until ready: edit = something changed (adding a vehicle
  // type and selecting it counts); create = required fields filled.
  const dirty = changed(initialForm, f);
  const canSave = vehicle
    ? dirty
    : filled(f.user_id, f.type, f.status, f.model, f.plate_number, f.max_load_kg);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    const body = {
      user_id: Number(f.user_id),
      type: f.type,
      model: f.model,
      plate_number: f.plate_number,
      status: f.status,
      max_load_kg: Number(f.max_load_kg),
    };
    try {
      if (vehicle) await fleetApi.updateVehicle(vehicle.id, body);
      else await fleetApi.createVehicle(body);
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={vehicle ? `${tr('تعديل مركبة:', 'Edit Vehicle:')} ${vehicle.plate_number}` : tr('مركبة جديدة', 'New Vehicle')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field
          label={tr('السائق المالك', 'Assigned Driver')}
          name="user_id"
          errors={errors}
          hint={drivers.length === 0 ? tr('لا يوجد سائقون بعد — أنشئ حساب سائق أولاً', 'No drivers yet — create a driver account first') : undefined}
        >
          <Select
            name="user_id"
            value={f.user_id}
            onChange={set('user_id')}
            placeholder={tr('اختر السائق…', 'Select driver…')}
            options={optionsFromList(drivers, 'id', (d) => `${d.full_name} — ${d.phone}`)}
          />
        </Field>
        <div className="form-grid">
          <Field label={tr('نوع المركبة', 'Vehicle Type')} name="type" errors={errors}>
            <Select
              name="type"
              value={f.type}
              onChange={set('type')}
              options={typeOptions.length ? typeOptions : optionsFrom(VEHICLE_TYPES, lang)}
            />
            {!addingType && (
              <button type="button" className="btn small" style={{ marginTop: 6 }} onClick={() => setAddingType(true)}>
                {tr('+ إضافة نوع مركبة آخر', '+ Add another vehicle type')}
              </button>
            )}
          </Field>
          <Field label={tr('الحالة', 'Status')} name="status" errors={errors}>
            <Select name="status" value={f.status} onChange={set('status')} options={optionsFrom(VEHICLE_STATUSES, lang)} />
          </Field>
          <Field label={tr('الموديل', 'Model')} name="model" errors={errors}>
            <input name="model" value={f.model} onChange={set('model')} required />
          </Field>
          <Field label={tr('رقم اللوحة', 'Plate Number')} name="plate_number" errors={errors}>
            <input name="plate_number" value={f.plate_number} onChange={set('plate_number')} required />
          </Field>
          <Field label={tr('الحمولة القصوى (كغ)', 'Max Load (kg)')} name="max_load_kg" errors={errors}>
            <input name="max_load_kg" type="number" min="0" step="any" value={f.max_load_kg} onChange={set('max_load_kg')} required />
          </Field>
        </div>
        {addingType && (
          <div className="card" style={{ marginTop: 4 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{tr('نوع مركبة جديد', 'New Vehicle Type')}</div>
            {typeError && <div className="alert error">{typeError}</div>}
            <div className="form-grid">
              <Field label={tr('اسم النوع بالعربية', 'Type Name (Arabic)')} name="new_type_ar">
                <input value={newType.name_ar} onChange={(e) => setNewType((s) => ({ ...s, name_ar: e.target.value }))} placeholder={tr('مثال: دباب', 'e.g. دباب')} />
              </Field>
              <Field label={tr('اسم النوع بالإنجليزية (اختياري)', 'Type Name (English, optional)')} name="new_type_en">
                <input value={newType.name_en} onChange={(e) => setNewType((s) => ({ ...s, name_en: e.target.value }))} placeholder="Dabbab" dir="ltr" />
              </Field>
            </div>
            <div className="btn-row">
              <button type="button" className="btn primary" disabled={!newType.name_ar.trim() || addingBusy} onClick={addType}>
                {addingBusy ? tr('جارٍ الإضافة…', 'Adding…') : tr('إضافة النوع', 'Add Type')}
              </button>
              <button type="button" className="btn" onClick={() => setAddingType(false)}>{tr('إلغاء', 'Cancel')}</button>
            </div>
          </div>
        )}
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

function DriversTab() {
  const { lang, tr } = useLang();
  const drivers = useFetch(() => fleetApi.drivers());
  const items = (drivers.data?.data || []).filter((d) => !isSystemAdminEmployee(d));
  const alignStart = lang === 'ar' ? 'right' : 'left';
  const sep = lang === 'ar' ? '، ' : ', ';

  return (
    <div className="card">
      {drivers.loading && <Spinner />}
      <ErrorBox error={drivers.error} onRetry={drivers.reload} />
      {!drivers.loading && items.length === 0 && <Empty text={tr('لا يوجد سائقون بعد', 'No drivers yet')} />}
      {items.length > 0 && (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{tr('السائق', 'Driver')}</th>
                <th>{tr('الهاتف', 'Phone')}</th>
                <th>{tr('الحالة', 'Status')}</th>
                <th>{tr('المركبات', 'Vehicles')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((d) => (
                <tr key={d.id}>
                  <td>{d.full_name}</td>
                  <td dir="ltr" style={{ textAlign: alignStart }}>{d.phone}</td>
                  <td>
                    <span className={`badge ${d.status === 'active' ? 'green' : 'amber'}`}>
                      {label(USER_STATUSES, d.status, lang)}
                    </span>
                  </td>
                  <td>
                    {(d.vehicles || []).length === 0
                      ? '—'
                      : d.vehicles.map((v) => `${v.type_label || label(VEHICLE_TYPES, v.type, lang)} — ${v.plate_number}`).join(sep)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
