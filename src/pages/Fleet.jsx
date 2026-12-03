import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { fleetApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { USER_STATUSES, VEHICLE_STATUSES, VEHICLE_TYPES, fmtNum, label } from '../utils/labels';

export default function Fleet() {
  const [tab, setTab] = useState('vehicles');
  return (
    <div>
      <h1 className="page-title">الأسطول والسائقون</h1>
      <div className="page-sub">المركبات المسجلة على السائقين وقائمة السائقين ومركبات كل منهم</div>
      <div className="tabs">
        <button className={tab === 'vehicles' ? 'active' : ''} onClick={() => setTab('vehicles')}>المركبات</button>
        <button className={tab === 'drivers' ? 'active' : ''} onClick={() => setTab('drivers')}>السائقون</button>
      </div>
      {tab === 'vehicles' ? <VehiclesTab /> : <DriversTab />}
    </div>
  );
}

function VehiclesTab() {
  const list = useFetch(() => fleetApi.vehicles(1, 100));
  const drivers = useFetch(() => fleetApi.drivers());
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const { items } = pageOf(list.data);
  const driverList = drivers.data?.data || [];
  const driverById = useMemo(() => new Map(driverList.map((d) => [d.id, d])), [driverList]);

  const remove = async (v) => {
    if (!window.confirm(`حذف المركبة «${v.plate_number}»؟`)) return;
    setActionError(null);
    try { await fleetApi.removeVehicle(v.id); setNotice('تم حذف المركبة'); list.reload(); }
    catch (err) { setActionError(err); }
  };

  return (
    <div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <button className="btn primary" onClick={() => setForm({})}>+ مركبة جديدة</button>
      </div>
      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا توجد مركبات بعد" />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>رقم اللوحة</th><th>النوع</th><th>الموديل</th><th>السائق المالك</th><th>الحالة</th><th>الحمولة القصوى (كغ)</th><th>إجراءات</th></tr></thead>
              <tbody>
                {items.map((v) => (
                  <tr key={v.id}>
                    <td>{v.plate_number}</td>
                    <td>{label(VEHICLE_TYPES, v.type)}</td>
                    <td>{v.model}</td>
                    <td>{driverById.get(v.user_id)?.full_name || `سائق #${v.user_id}`}</td>
                    <td><span className={`badge ${v.status === 'active' ? 'green' : v.status === 'maintenance' ? 'amber' : 'gray'}`}>{label(VEHICLE_STATUSES, v.status)}</span></td>
                    <td>{fmtNum(v.max_load_kg)}</td>
                    <td>
                      <div className="btn-row">
                        <button className="btn small" onClick={() => setForm(v)}>تعديل</button>
                        <button className="btn small danger" onClick={() => remove(v)}>حذف</button>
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
          onDone={() => { setForm(null); setNotice('تم حفظ المركبة'); list.reload(); }}
        />
      )}
    </div>
  );
}

function VehicleForm({ vehicle, drivers, onClose, onDone }) {
  const [f, setF] = useState({
    user_id: vehicle?.user_id || '',
    type: vehicle?.type || 'truck',
    model: vehicle?.model || '',
    plate_number: vehicle?.plate_number || '',
    status: vehicle?.status || 'active',
    max_load_kg: vehicle?.max_load_kg ?? '',
  });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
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
    <Modal title={vehicle ? `تعديل مركبة: ${vehicle.plate_number}` : 'مركبة جديدة'} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="السائق المالك" name="user_id" errors={errors} hint={drivers.length === 0 ? 'لا يوجد سائقون بعد — أنشئ حساب سائق أولاً' : undefined}>
          <Select name="user_id" value={f.user_id} onChange={set('user_id')} placeholder="اختر السائق…" options={optionsFromList(drivers, 'id', (d) => `${d.full_name} — ${d.phone}`)} />
        </Field>
        <div className="form-grid">
          <Field label="نوع المركبة" name="type" errors={errors}>
            <Select name="type" value={f.type} onChange={set('type')} options={optionsFrom(VEHICLE_TYPES)} />
          </Field>
          <Field label="الحالة" name="status" errors={errors}>
            <Select name="status" value={f.status} onChange={set('status')} options={optionsFrom(VEHICLE_STATUSES)} />
          </Field>
          <Field label="الموديل" name="model" errors={errors}><input name="model" value={f.model} onChange={set('model')} required /></Field>
          <Field label="رقم اللوحة" name="plate_number" errors={errors}><input name="plate_number" value={f.plate_number} onChange={set('plate_number')} required /></Field>
          <Field label="الحمولة القصوى (كغ)" name="max_load_kg" errors={errors}><input name="max_load_kg" type="number" min="0" step="any" value={f.max_load_kg} onChange={set('max_load_kg')} required /></Field>
        </div>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

function DriversTab() {
  const drivers = useFetch(() => fleetApi.drivers());
  const items = drivers.data?.data || [];
  return (
    <div className="card">
      {drivers.loading && <Spinner />}
      <ErrorBox error={drivers.error} onRetry={drivers.reload} />
      {!drivers.loading && items.length === 0 && <Empty text="لا يوجد سائقون بعد" />}
      {items.length > 0 && (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>السائق</th><th>الهاتف</th><th>الحالة</th><th>المركبات</th></tr></thead>
            <tbody>
              {items.map((d) => (
                <tr key={d.id}>
                  <td>{d.full_name}</td>
                  <td dir="ltr" style={{ textAlign: 'right' }}>{d.phone}</td>
                  <td><span className={`badge ${d.status === 'active' ? 'green' : 'amber'}`}>{label(USER_STATUSES, d.status)}</span></td>
                  <td>
                    {(d.vehicles || []).length === 0
                      ? '—'
                      : d.vehicles.map((v) => `${label(VEHICLE_TYPES, v.type)} — ${v.plate_number}`).join('، ')}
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
