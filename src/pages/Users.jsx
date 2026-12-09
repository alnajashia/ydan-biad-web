import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { customersApi, locationsApi, usersApi } from '../api/endpoints';
import { imageUrl } from '../api/client';
import { Empty, ErrorBox, Field, Modal, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { GENDERS, IDENTITY_TYPES, ROLES, USER_STATUSES, fmtDate, fmtDateTime, label, statusBadgeClass } from '../utils/labels';

// The /users endpoints carry identity + role, but a customer's address
// (city_id / district_id / residence_address) lives on the customer
// record — created/updated via /customers (admin-allowed) after the user
// is saved. The form field is `residence_address`; the stored column is
// `current_address` (per the backend RegisterUserDTO mapping).
function addressBody(a) {
  return {
    city_id: a.city_id === '' || a.city_id == null ? null : Number(a.city_id),
    district_id: a.district_id === '' || a.district_id == null ? null : Number(a.district_id),
    current_address: a.residence_address || null,
  };
}

function hasAddress(a) {
  return !!(a.city_id || a.district_id || a.residence_address);
}

async function saveCustomerAddress(user, a) {
  if (!hasAddress(a)) return null;
  const body = addressBody(a);
  if (user.customer?.id) {
    await customersApi.update(user.customer.id, body);
  } else {
    await customersApi.create({ user_id: user.id, ...body });
  }
  return null;
}

export default function Users() {
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const list = useFetch(() => usersApi.list(page, 50), [page]);
  const cities = useFetch(() => locationsApi.cities(1, 100));
  const districts = useFetch(() => locationsApi.districts(1, 100));
  const { items, meta } = pageOf(list.data);
  const cityItems = pageOf(cities.data).items;
  const districtItems = pageOf(districts.data).items;

  // The backend users index has no server-side filters, so role/status/text
  // filters are applied to the loaded page client-side.
  const visible = useMemo(() => items.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (statusFilter && u.status !== statusFilter) return false;
    if (search && !`${u.full_name} ${u.phone}`.includes(search)) return false;
    return true;
  }), [items, roleFilter, statusFilter, search]);

  const act = async (fn, okMsg) => {
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      list.reload();
    } catch (err) {
      setActionError(err);
    }
  };

  return (
    <div>
      <h1 className="page-title">المستخدمون</h1>
      <div className="page-sub">إدارة حسابات كل الأدوار: عملاء، موظفون، مدراء فروع، أمناء مخازن، موصّلون، سائقون، ومدراء نظام</div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div className="toolbar">
        <Field label="بحث بالاسم أو الهاتف">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث…" />
        </Field>
        <Field label="الدور">
          <Select name="role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} placeholder="كل الأدوار" options={optionsFrom(ROLES)} />
        </Field>
        <Field label="الحالة">
          <Select name="status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder="كل الحالات" options={optionsFrom(USER_STATUSES)} />
        </Field>
        <button className="btn primary" onClick={() => setShowCreate(true)}>+ مستخدم جديد</button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && visible.length === 0 && <Empty text="لا يوجد مستخدمون مطابقون" />}
        {visible.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr><th>الاسم</th><th>الهاتف</th><th>الدور</th><th>الحالة</th><th>الهوية</th><th>أُنشئ</th><th>إجراءات</th></tr>
              </thead>
              <tbody>
                {visible.map((u) => (
                  <tr key={u.id}>
                    <td>{u.full_name}</td>
                    <td dir="ltr" style={{ textAlign: 'right' }}>{u.phone}</td>
                    <td>{label(ROLES, u.role)}</td>
                    <td><span className={`badge ${statusBadgeClass(u.status)}`}>{label(USER_STATUSES, u.status)}</span></td>
                    <td>{label(IDENTITY_TYPES, u.identity_type)} — {u.identity_number}</td>
                    <td>{fmtDate(u.created_at)}</td>
                    <td>
                      <div className="btn-row">
                        <button className="btn small" onClick={() => setDetailUser(u)}>تفاصيل</button>
                        <button className="btn small" onClick={() => setEditUser(u)}>تعديل</button>
                        {u.status !== 'active'
                          ? <button className="btn small teal" onClick={() => act(() => usersApi.activate(u.id), `تم تفعيل حساب ${u.full_name}`)}>تفعيل</button>
                          : <button className="btn small danger" onClick={() => act(() => usersApi.suspend(u.id), `تم إيقاف حساب ${u.full_name}`)}>إيقاف</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {showCreate && (
        <CreateUserModal
          cities={cityItems}
          districts={districtItems}
          onClose={() => setShowCreate(false)}
          onDone={(msg) => { setShowCreate(false); setNotice(msg || 'تم إنشاء المستخدم بنجاح'); list.reload(); }}
        />
      )}
      {editUser && (
        <EditUserModal
          user={editUser}
          cities={cityItems}
          districts={districtItems}
          onClose={() => setEditUser(null)}
          onDone={(msg) => { setEditUser(null); setNotice(msg || 'تم تحديث المستخدم بنجاح'); list.reload(); }}
        />
      )}
      {detailUser && (
        <UserDetailModal
          userId={detailUser.id}
          cities={cityItems}
          districts={districtItems}
          onClose={() => setDetailUser(null)}
          onChanged={() => list.reload()}
        />
      )}
    </div>
  );
}

/* ------------------------------ Detail ------------------------------ */
function UserDetailModal({ userId, cities, districts, onClose, onChanged }) {
  const detail = useFetch(() => usersApi.get(userId), [userId]);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const user = detail.data?.user || detail.data?.data;
  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);
  const districtById = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);

  const act = async (fn, okMsg) => {
    setBusy(true); setActionError(null); setNotice(null);
    try { await fn(); setNotice(okMsg); onChanged(); detail.reload(); }
    catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  const img = (path, alt) => {
    const url = imageUrl(path);
    if (!url) return '—';
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <img src={url} alt={alt} style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 8, border: '1px solid var(--border)' }} />
      </a>
    );
  };

  return (
    <Modal title={user ? `تفاصيل: ${user.full_name}` : 'تفاصيل المستخدم'} onClose={onClose} wide>
      {detail.loading && <Spinner />}
      <ErrorBox error={detail.error} onRetry={detail.reload} />
      {user && (
        <>
          {notice && <div className="alert ok">{notice}</div>}
          <ErrorBox error={actionError} />
          <dl className="kv">
            <dt>الاسم الكامل</dt><dd>{user.full_name}</dd>
            <dt>الهاتف</dt><dd dir="ltr" style={{ textAlign: 'right' }}>{user.phone}</dd>
            <dt>الدور</dt><dd>{label(ROLES, user.role)}</dd>
            <dt>الحالة</dt><dd><span className={`badge ${statusBadgeClass(user.status)}`}>{label(USER_STATUSES, user.status)}</span></dd>
            <dt>الجنس</dt><dd>{label(GENDERS, user.gender)}</dd>
            <dt>نوع الهوية</dt><dd>{label(IDENTITY_TYPES, user.identity_type)}</dd>
            <dt>رقم الهوية</dt><dd>{user.identity_number}</dd>
            <dt>انتهاء الهوية</dt><dd>{fmtDate(user.identity_expiry_date)}</dd>
            <dt>أُنشئ</dt><dd>{fmtDateTime(user.created_at)}</dd>
            {user.customer && (
              <>
                <dt>مدينة العميل</dt><dd>{user.customer.city_id ? (cityById.get(user.customer.city_id)?.name_ar || `#${user.customer.city_id}`) : (user.customer.city || '—')}</dd>
                <dt>مديرية العميل</dt><dd>{user.customer.district_id ? (districtById.get(user.customer.district_id)?.name_ar || `#${user.customer.district_id}`) : (user.customer.district || '—')}</dd>
                <dt>عنوان الإقامة</dt><dd>{user.customer.current_address || '—'}</dd>
                <dt>تم التحقق من الهاتف</dt><dd>{user.customer.phone_verified_at ? fmtDateTime(user.customer.phone_verified_at) : '—'}</dd>
              </>
            )}
          </dl>

          <h4>صور الهوية</h4>
          <div className="grid two">
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>الوجه الأمامي</div>
              {img(user.identity_front_image, 'صورة الهوية الأمامية')}
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>الوجه الخلفي</div>
              {img(user.identity_back_image, 'صورة الهوية الخلفية')}
            </div>
          </div>

          <div className="btn-row" style={{ marginTop: 16 }}>
            {user.status !== 'active'
              ? <button className="btn teal" disabled={busy} onClick={() => act(() => usersApi.activate(user.id), `تم تفعيل حساب ${user.full_name}`)}>تفعيل الحساب</button>
              : <button className="btn danger" disabled={busy} onClick={() => act(() => usersApi.suspend(user.id), `تم إيقاف حساب ${user.full_name}`)}>إيقاف الحساب</button>}
            <button className="btn" onClick={onClose}>إغلاق</button>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ------------------------------ Address fields (customer role) ------------------------------ */
function AddressFields({ address, setAddress, cities, districts, errors }) {
  const set = (k) => (e) => setAddress((a) => ({ ...a, [k]: e.target.value, ...(k === 'city_id' ? { district_id: '' } : {}) }));
  const cityDistricts = districts.filter((d) => String(d.city_id) === String(address.city_id));
  return (
    <>
      <h3 style={{ gridColumn: '1 / -1', marginBottom: 0 }}>عنوان العميل</h3>
      <div className="page-sub" style={{ gridColumn: '1 / -1' }}>
        تُحفظ هذه الحقول في ملف العميل (وليس في حساب المستخدم) — وتظهر في تفاصيل المستخدم بعد الحفظ.
      </div>
      <Field label="المدينة" name="city_id" errors={errors}>
        <Select name="city_id" value={address.city_id} onChange={set('city_id')} placeholder="اختر المدينة…" options={optionsFromList(cities, 'id', (c) => c.name_ar)} />
      </Field>
      <Field label="المديرية" name="district_id" errors={errors}>
        <Select name="district_id" value={address.district_id} onChange={set('district_id')} placeholder="اختر المديرية…" options={optionsFromList(cityDistricts, 'id', (d) => d.name_ar)} />
      </Field>
      <Field label="عنوان الإقامة" name="residence_address" errors={errors}>
        <input name="residence_address" value={address.residence_address} onChange={set('residence_address')} />
      </Field>
    </>
  );
}

/* ------------------------------ Create ------------------------------ */
function CreateUserModal({ cities, districts, onClose, onDone }) {
  const [form, setForm] = useState({
    full_name: '', phone: '', password: '', password_confirmation: '',
    gender: 'male', status: 'active', role: 'customer',
    identity_type: 'national_id', identity_number: '', identity_expiry_date: '',
  });
  const [address, setAddress] = useState({ city_id: '', district_id: '', residence_address: '' });
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.password_confirmation) {
      setErrors({ password_confirmation: ['تأكيد كلمة المرور غير متطابق'] });
      return;
    }
    setBusy(true);
    setError(null);
    setErrors(null);
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => { if (k !== 'password_confirmation' && v !== '') fd.append(k, v); });
    if (front) fd.append('identity_front_image', front);
    if (back) fd.append('identity_back_image', back);
    try {
      const res = await usersApi.create(fd);
      const created = res.user || res.data?.user || res;
      if (form.role === 'customer') {
        try {
          await saveCustomerAddress(created, address);
          onDone();
        } catch (addrErr) {
          // The user exists; only the address failed — report honestly
          // and let the admin fix the address from the detail view.
          onDone(`تم إنشاء المستخدم، لكن تعذّر حفظ عنوانه: ${addrErr.message}`);
        }
      } else {
        onDone();
      }
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="مستخدم جديد" onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="الاسم الكامل" name="full_name" errors={errors}><input name="full_name" value={form.full_name} onChange={set('full_name')} required /></Field>
          <Field label="رقم الهاتف" name="phone" errors={errors}><input name="phone" value={form.phone} onChange={set('phone')} required /></Field>
          <Field label="كلمة المرور" name="password" errors={errors}><input name="password" type="password" value={form.password} onChange={set('password')} required /></Field>
          <Field label="تأكيد كلمة المرور" name="password_confirmation" errors={errors}><input name="password_confirmation" type="password" value={form.password_confirmation} onChange={set('password_confirmation')} required /></Field>
          <Field label="الدور" name="role" errors={errors}>
            <Select name="role" value={form.role} onChange={set('role')} options={optionsFrom(ROLES)} />
          </Field>
          <Field label="الحالة" name="status" errors={errors}>
            <Select name="status" value={form.status} onChange={set('status')} options={optionsFrom(USER_STATUSES)} />
          </Field>
          <Field label="الجنس" name="gender" errors={errors}>
            <Select name="gender" value={form.gender} onChange={set('gender')} options={optionsFrom(GENDERS)} />
          </Field>
          <Field label="نوع الهوية" name="identity_type" errors={errors}>
            <Select name="identity_type" value={form.identity_type} onChange={set('identity_type')} options={optionsFrom(IDENTITY_TYPES)} />
          </Field>
          <Field label="رقم الهوية" name="identity_number" errors={errors}><input name="identity_number" value={form.identity_number} onChange={set('identity_number')} required /></Field>
          <Field label="تاريخ انتهاء الهوية" name="identity_expiry_date" errors={errors}><input name="identity_expiry_date" type="date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} required /></Field>
          <Field label="صورة الهوية (الوجه الأمامي)" name="identity_front_image" errors={errors}>
            <input name="identity_front_image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFront(e.target.files[0] || null)} required />
          </Field>
          <Field label="صورة الهوية (الوجه الخلفي)" name="identity_back_image" errors={errors}>
            <input name="identity_back_image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setBack(e.target.files[0] || null)} required />
          </Field>
          {form.role === 'customer' && (
            <AddressFields address={address} setAddress={setAddress} cities={cities} districts={districts} errors={errors} />
          )}
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الإنشاء…' : 'إنشاء المستخدم'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------ Edit ------------------------------ */
function EditUserModal({ user, cities, districts, onClose, onDone }) {
  const [form, setForm] = useState({
    full_name: user.full_name || '', phone: user.phone || '', password: '',
    gender: user.gender || 'male', status: user.status || 'active', role: user.role || 'customer',
    identity_type: user.identity_type || 'national_id', identity_number: user.identity_number || '',
    identity_expiry_date: user.identity_expiry_date || '',
  });
  const [address, setAddress] = useState({
    city_id: user.customer?.city_id || '',
    district_id: user.customer?.district_id || '',
    residence_address: user.customer?.current_address || '',
  });
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      let saved;
      if (front || back) {
        // Multipart update (image replacement).
        const fd = new FormData();
        Object.entries(form).forEach(([k, v]) => { if (k !== 'password' && v !== '') fd.append(k, v); });
        if (form.password) fd.append('password', form.password);
        if (front) fd.append('identity_front_image', front);
        if (back) fd.append('identity_back_image', back);
        saved = await usersApi.updateForm(user.id, fd);
      } else {
        const body = { ...form };
        if (!body.password) delete body.password;
        saved = await usersApi.update(user.id, body);
      }
      const updated = saved.user || saved.data?.user || { ...user, customer: user.customer };
      if (form.role === 'customer') {
        // Address save is a separate call; a failure here keeps the modal
        // open so the admin can retry (the user update is idempotent).
        await saveCustomerAddress(updated, address);
      }
      onDone();
    } catch (err) {
      // The customer-profile endpoint names the address field
      // `current_address`; the form shows it as `residence_address`.
      const errs = err.errors ? { ...err.errors } : null;
      if (errs?.current_address) {
        errs.residence_address = errs.current_address;
        delete errs.current_address;
      }
      setErrors(errs);
      setError(errs ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`تعديل: ${user.full_name}`} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="الاسم الكامل" name="full_name" errors={errors}><input name="full_name" value={form.full_name} onChange={set('full_name')} /></Field>
          <Field label="رقم الهاتف" name="phone" errors={errors}><input name="phone" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="كلمة مرور جديدة (اختياري)" name="password" errors={errors}><input name="password" type="password" value={form.password} onChange={set('password')} placeholder="اتركها فارغة للإبقاء على الحالية" /></Field>
          <Field label="الدور" name="role" errors={errors}><Select name="role" value={form.role} onChange={set('role')} options={optionsFrom(ROLES)} /></Field>
          <Field label="الحالة" name="status" errors={errors}><Select name="status" value={form.status} onChange={set('status')} options={optionsFrom(USER_STATUSES)} /></Field>
          <Field label="الجنس" name="gender" errors={errors}><Select name="gender" value={form.gender} onChange={set('gender')} options={optionsFrom(GENDERS)} /></Field>
          <Field label="نوع الهوية" name="identity_type" errors={errors}><Select name="identity_type" value={form.identity_type} onChange={set('identity_type')} options={optionsFrom(IDENTITY_TYPES)} /></Field>
          <Field label="رقم الهوية" name="identity_number" errors={errors}><input name="identity_number" value={form.identity_number} onChange={set('identity_number')} /></Field>
          <Field label="تاريخ انتهاء الهوية" name="identity_expiry_date" errors={errors}><input name="identity_expiry_date" type="date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} /></Field>
          <Field label="صورة الهوية الأمامية (اختياري — لاستبدال الحالية)" name="identity_front_image" errors={errors}>
            <input name="identity_front_image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFront(e.target.files[0] || null)} />
          </Field>
          <Field label="صورة الهوية الخلفية (اختياري — لاستبدال الحالية)" name="identity_back_image" errors={errors}>
            <input name="identity_back_image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setBack(e.target.files[0] || null)} />
          </Field>
          {form.role === 'customer' && (
            <AddressFields address={address} setAddress={setAddress} cities={cities} districts={districts} errors={errors} />
          )}
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
