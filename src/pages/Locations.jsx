import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeesApi, locationsApi, usersApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { BRANCH_STATUSES, fmtMoney, label } from '../utils/labels';

const TABS = [
  { key: 'branches', text: 'الفروع' },
  { key: 'cities', text: 'المدن' },
  { key: 'districts', text: 'الأحياء' },
  { key: 'prices', text: 'أسعار الشحن' },
];

export default function Locations() {
  const [tab, setTab] = useState('branches');
  return (
    <div>
      <h1 className="page-title">الفروع والمدن والتسعير</h1>
      <div className="page-sub">إدارة الفروع والمدن والأحياء وأسعار الشحن بين المدن</div>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>{t.text}</button>
        ))}
      </div>
      {tab === 'branches' && <BranchesTab />}
      {tab === 'cities' && <CitiesTab />}
      {tab === 'districts' && <DistrictsTab />}
      {tab === 'prices' && <PricesTab />}
    </div>
  );
}

function useCities() {
  const cities = useFetch(() => locationsApi.cities(1, 100));
  const items = pageOf(cities.data).items;
  const byId = useMemo(() => new Map(items.map((c) => [c.id, c])), [items]);
  return { ...cities, items, byId };
}

function CrudShell({ title, addLabel, list, columns, renderRow, onAdd, notice, setNotice, actionError }) {
  return (
    <div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <button className="btn primary" onClick={onAdd}>{addLabel}</button>
      </div>
      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && pageOf(list.data).items.length === 0 && <Empty />}
        {pageOf(list.data).items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}<th>إجراءات</th></tr></thead>
              <tbody>{pageOf(list.data).items.map(renderRow)}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------ Branches ------------------------------ */
function BranchesTab() {
  const list = useFetch(() => locationsApi.branches(1, 100));
  const cities = useCities();
  const districts = useFetch(() => locationsApi.districts(1, 100));
  const employees = useFetch(() => employeesApi.list(1, 100));
  const users = useFetch(() => usersApi.list(1, 100));
  const [form, setForm] = useState(null); // null | {} new | branch edit
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const districtById = useMemo(() => new Map(pageOf(districts.data).items.map((d) => [d.id, d])), [districts.data]);
  const empName = (id) => {
    const emp = pageOf(employees.data).items.find((e) => e.id === id);
    if (!emp) return `#${id}`;
    const u = pageOf(users.data).items.find((x) => x.id === emp.user_id);
    return u?.full_name || `موظف #${emp.id}`;
  };

  const remove = async (b) => {
    if (!window.confirm(`حذف الفرع «${b.name}»؟ قد يرفض الخادم الحذف إذا كان الفرع مرتبطاً ببيانات أخرى.`)) return;
    setActionError(null);
    try { await locationsApi.removeBranch(b.id); setNotice('تم حذف الفرع'); list.reload(); }
    catch (err) { setActionError(err); }
  };

  return (
    <>
      <CrudShell
        addLabel="+ فرع جديد" list={list} notice={notice} setNotice={setNotice} actionError={actionError}
        onAdd={() => setForm({})}
        columns={['الاسم', 'الحالة', 'المدينة', 'الحي', 'سعر التوصيل', 'المدير', 'العنوان']}
        renderRow={(b) => (
          <tr key={b.id}>
            <td>{b.name}</td>
            <td><span className={`badge ${b.status === 'active' ? 'green' : 'gray'}`}>{label(BRANCH_STATUSES, b.status)}</span></td>
            <td>{cities.byId.get(b.city_id)?.name_ar || `#${b.city_id}`}</td>
            <td>{b.district_id ? (districtById.get(b.district_id)?.name_ar || `#${b.district_id}`) : '—'}</td>
            <td>{b.delivery_price != null ? fmtMoney(b.delivery_price) : '—'}</td>
            <td>{b.manager_employee_id ? empName(b.manager_employee_id) : '—'}</td>
            <td>{b.address_details || '—'}</td>
            <td>
              <div className="btn-row">
                <button className="btn small" onClick={() => setForm(b)}>تعديل</button>
                <button className="btn small danger" onClick={() => remove(b)}>حذف</button>
              </div>
            </td>
          </tr>
        )}
      />
      {form !== null && (
        <BranchForm
          branch={form.id ? form : null}
          cities={cities.items}
          districts={pageOf(districts.data).items}
          employees={pageOf(employees.data).items}
          empName={empName}
          onClose={() => setForm(null)}
          onDone={() => { setForm(null); setNotice('تم حفظ الفرع'); list.reload(); }}
        />
      )}
    </>
  );
}

function BranchForm({ branch, cities, districts, employees, empName, onClose, onDone }) {
  const [f, setF] = useState({
    name: branch?.name || '',
    status: branch?.status || 'active',
    delivery_price: branch?.delivery_price ?? '',
    address_details: branch?.address_details || '',
    latitude: branch?.latitude ?? '',
    longitude: branch?.longitude ?? '',
    city_id: branch?.city_id || '',
    district_id: branch?.district_id || '',
    manager_employee_id: branch?.manager_employee_id || '',
  });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'city_id' ? { district_id: '' } : {}) }));
  const cityDistricts = districts.filter((d) => String(d.city_id) === String(f.city_id));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null); setErrors(null);
    const body = {
      name: f.name,
      status: f.status,
      city_id: Number(f.city_id),
      delivery_price: f.delivery_price === '' ? null : Number(f.delivery_price),
      address_details: f.address_details || null,
      latitude: f.latitude === '' ? null : Number(f.latitude),
      longitude: f.longitude === '' ? null : Number(f.longitude),
      district_id: f.district_id === '' ? null : Number(f.district_id),
      manager_employee_id: f.manager_employee_id === '' ? null : Number(f.manager_employee_id),
    };
    try {
      if (branch) await locationsApi.updateBranch(branch.id, body);
      else await locationsApi.createBranch(body);
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={branch ? `تعديل فرع: ${branch.name}` : 'فرع جديد'} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="اسم الفرع" name="name" errors={errors}><input name="name" value={f.name} onChange={set('name')} required /></Field>
          <Field label="الحالة" name="status" errors={errors}><Select name="status" value={f.status} onChange={set('status')} options={optionsFrom(BRANCH_STATUSES)} /></Field>
          <Field label="المدينة" name="city_id" errors={errors}>
            <Select name="city_id" value={f.city_id} onChange={set('city_id')} placeholder="اختر المدينة…" options={optionsFromList(cities, 'id', (c) => c.name_ar)} />
          </Field>
          <Field label="الحي (اختياري)" name="district_id" errors={errors}>
            <Select name="district_id" value={f.district_id} onChange={set('district_id')} placeholder="بدون حي محدد" options={optionsFromList(cityDistricts, 'id', (d) => d.name_ar)} />
          </Field>
          <Field label="سعر التوصيل داخل المدينة" name="delivery_price" errors={errors}><input name="delivery_price" type="number" min="0" step="any" value={f.delivery_price} onChange={set('delivery_price')} /></Field>
          <Field label="مدير الفرع (موظف)" name="manager_employee_id" errors={errors}>
            <Select name="manager_employee_id" value={f.manager_employee_id} onChange={set('manager_employee_id')} placeholder="بدون مدير" options={optionsFromList(employees, 'id', (emp) => empName(emp.id))} />
          </Field>
          <Field label="خط العرض" name="latitude" errors={errors}><input name="latitude" type="number" step="any" value={f.latitude} onChange={set('latitude')} /></Field>
          <Field label="خط الطول" name="longitude" errors={errors}><input name="longitude" type="number" step="any" value={f.longitude} onChange={set('longitude')} /></Field>
        </div>
        <Field label="تفاصيل العنوان" name="address_details" errors={errors}>
          <textarea name="address_details" value={f.address_details} onChange={set('address_details')} rows={2} style={{ width: '100%' }} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------ Cities ------------------------------ */
function CitiesTab() {
  const list = useFetch(() => locationsApi.cities(1, 100));
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const remove = async (c) => {
    if (!window.confirm(`حذف مدينة «${c.name_ar}»؟`)) return;
    setActionError(null);
    try { await locationsApi.removeCity(c.id); setNotice('تم حذف المدينة'); list.reload(); }
    catch (err) { setActionError(err); }
  };
  return (
    <>
      <CrudShell
        addLabel="+ مدينة جديدة" list={list} notice={notice} setNotice={setNotice} actionError={actionError}
        onAdd={() => setForm({})}
        columns={['الاسم بالعربية', 'الاسم بالإنجليزية']}
        renderRow={(c) => (
          <tr key={c.id}>
            <td>{c.name_ar}</td><td>{c.name_en}</td>
            <td>
              <div className="btn-row">
                <button className="btn small" onClick={() => setForm(c)}>تعديل</button>
                <button className="btn small danger" onClick={() => remove(c)}>حذف</button>
              </div>
            </td>
          </tr>
        )}
      />
      {form !== null && (
        <SimpleForm
          title={form.id ? `تعديل مدينة: ${form.name_ar}` : 'مدينة جديدة'}
          fields={[
            { name: 'name_ar', label: 'الاسم بالعربية', value: form.name_ar || '' },
            { name: 'name_en', label: 'الاسم بالإنجليزية', value: form.name_en || '' },
          ]}
          onClose={() => setForm(null)}
          onSubmit={async (body) => {
            if (form.id) await locationsApi.updateCity(form.id, body);
            else await locationsApi.createCity(body);
            setForm(null); setNotice('تم حفظ المدينة'); list.reload();
          }}
        />
      )}
    </>
  );
}

/* ------------------------------ Districts ------------------------------ */
function DistrictsTab() {
  const list = useFetch(() => locationsApi.districts(1, 100));
  const cities = useCities();
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const remove = async (d) => {
    if (!window.confirm(`حذف حي «${d.name_ar}»؟`)) return;
    setActionError(null);
    try { await locationsApi.removeDistrict(d.id); setNotice('تم حذف الحي'); list.reload(); }
    catch (err) { setActionError(err); }
  };
  return (
    <>
      <CrudShell
        addLabel="+ حي جديد" list={list} notice={notice} setNotice={setNotice} actionError={actionError}
        onAdd={() => setForm({})}
        columns={['الحي', 'الاسم بالإنجليزية', 'المدينة']}
        renderRow={(d) => (
          <tr key={d.id}>
            <td>{d.name_ar}</td><td>{d.name_en || '—'}</td>
            <td>{cities.byId.get(d.city_id)?.name_ar || `#${d.city_id}`}</td>
            <td>
              <div className="btn-row">
                <button className="btn small" onClick={() => setForm(d)}>تعديل</button>
                <button className="btn small danger" onClick={() => remove(d)}>حذف</button>
              </div>
            </td>
          </tr>
        )}
      />
      {form !== null && (
        <DistrictForm
          district={form.id ? form : null}
          cities={cities.items}
          onClose={() => setForm(null)}
          onDone={() => { setForm(null); setNotice('تم حفظ الحي'); list.reload(); }}
        />
      )}
    </>
  );
}

function DistrictForm({ district, cities, onClose, onDone }) {
  const [f, setF] = useState({ city_id: district?.city_id || '', name_ar: district?.name_ar || '', name_en: district?.name_en || '' });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null); setErrors(null);
    const body = { city_id: Number(f.city_id), name_ar: f.name_ar, name_en: f.name_en || null };
    try {
      if (district) await locationsApi.updateDistrict(district.id, body);
      else await locationsApi.createDistrict(body);
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={district ? `تعديل حي: ${district.name_ar}` : 'حي جديد'} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="المدينة" name="city_id" errors={errors}>
          <Select name="city_id" value={f.city_id} onChange={set('city_id')} placeholder="اختر المدينة…" options={optionsFromList(cities, 'id', (c) => c.name_ar)} />
        </Field>
        <Field label="اسم الحي بالعربية" name="name_ar" errors={errors}><input name="name_ar" value={f.name_ar} onChange={set('name_ar')} required /></Field>
        <Field label="اسم الحي بالإنجليزية (اختياري)" name="name_en" errors={errors}><input name="name_en" value={f.name_en} onChange={set('name_en')} /></Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------ Prices ------------------------------ */
function PricesTab() {
  const list = useFetch(() => locationsApi.prices(1, 100));
  const cities = useCities();
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const remove = async (p) => {
    if (!window.confirm('حذف سعر الشحن هذا؟')) return;
    setActionError(null);
    try { await locationsApi.removePrice(p.id); setNotice('تم حذف السعر'); list.reload(); }
    catch (err) { setActionError(err); }
  };
  return (
    <>
      <CrudShell
        addLabel="+ سعر شحن جديد" list={list} notice={notice} setNotice={setNotice} actionError={actionError}
        onAdd={() => setForm({})}
        columns={['من مدينة', 'إلى مدينة', 'السعر الأساسي', 'السعر لكل كغ إضافي']}
        renderRow={(p) => (
          <tr key={p.id}>
            <td>{cities.byId.get(p.source_city_id)?.name_ar || `#${p.source_city_id}`}</td>
            <td>{cities.byId.get(p.destination_city_id)?.name_ar || `#${p.destination_city_id}`}</td>
            <td>{fmtMoney(p.price)}</td>
            <td>{p.price_per_kg != null ? fmtMoney(p.price_per_kg) : '—'}</td>
            <td>
              <div className="btn-row">
                <button className="btn small" onClick={() => setForm(p)}>تعديل</button>
                <button className="btn small danger" onClick={() => remove(p)}>حذف</button>
              </div>
            </td>
          </tr>
        )}
      />
      {form !== null && (
        <PriceForm
          price={form.id ? form : null}
          cities={cities.items}
          onClose={() => setForm(null)}
          onDone={() => { setForm(null); setNotice('تم حفظ السعر'); list.reload(); }}
        />
      )}
    </>
  );
}

function PriceForm({ price, cities, onClose, onDone }) {
  const [f, setF] = useState({
    source_city_id: price?.source_city_id || '',
    destination_city_id: price?.destination_city_id || '',
    price: price?.price ?? '',
    price_per_kg: price?.price_per_kg ?? '',
  });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null); setErrors(null);
    const body = {
      source_city_id: Number(f.source_city_id),
      destination_city_id: Number(f.destination_city_id),
      price: Number(f.price),
      price_per_kg: f.price_per_kg === '' ? null : Number(f.price_per_kg),
    };
    try {
      if (price) await locationsApi.updatePrice(price.id, body);
      else await locationsApi.createPrice(body);
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={price ? 'تعديل سعر شحن' : 'سعر شحن جديد'} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="مدينة المصدر" name="source_city_id" errors={errors}>
          <Select name="source_city_id" value={f.source_city_id} onChange={set('source_city_id')} placeholder="اختر…" options={optionsFromList(cities, 'id', (c) => c.name_ar)} />
        </Field>
        <Field label="مدينة الوجهة" name="destination_city_id" errors={errors}>
          <Select name="destination_city_id" value={f.destination_city_id} onChange={set('destination_city_id')} placeholder="اختر…" options={optionsFromList(cities, 'id', (c) => c.name_ar)} />
        </Field>
        <Field label="السعر الأساسي" name="price" errors={errors}><input name="price" type="number" min="0" step="any" value={f.price} onChange={set('price')} required /></Field>
        <Field label="السعر لكل كغ إضافي (اختياري)" name="price_per_kg" errors={errors}><input name="price_per_kg" type="number" min="0" step="any" value={f.price_per_kg} onChange={set('price_per_kg')} /></Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

/* Generic two-field form (cities) */
function SimpleForm({ title, fields, onClose, onSubmit }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, f.value])));
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null); setErrors(null);
    try { await onSubmit(values); }
    catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        {fields.map((f) => (
          <Field key={f.name} label={f.label} name={f.name} errors={errors}>
            <input name={f.name} value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} required />
          </Field>
        ))}
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
