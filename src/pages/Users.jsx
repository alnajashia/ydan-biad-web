import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { customersApi, fetchAllDistricts, locationsApi, usersApi } from '../api/endpoints';
import { api, imageUrl } from '../api/client';
import { uploadIdentityPairDirect } from '../utils/directUpload';
import { Empty, ErrorBox, Field, Modal, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { DatePicker, IdentityUpload, PasswordInput } from '../components/fields';
import { useLang } from '../i18n/LanguageContext';
import { GENDERS, IDENTITY_TYPES, ROLES, USER_STATUSES, fmtDate, fmtDateTime, label, statusBadgeClass } from '../utils/labels';
import { UserPermissionsModal } from './UserPermissions';
import { changed, filled } from '../utils/formState';
import { useAuth } from '../auth/AuthContext';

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
  const { lang, tr } = useLang();
  const { canManagePermissions } = useAuth();
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [permUser, setPermUser] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);

  const list = useFetch(() => usersApi.list(page, 50), [page]);
  const cities = useFetch(() => locationsApi.cities(1, 100));
  const districts = useFetch(() => fetchAllDistricts());
  const { items, meta } = pageOf(list.data);
  const cityItems = pageOf(cities.data).items;
  const districtItems = pageOf(districts.data).items;
  const alignStart = lang === 'ar' ? 'right' : 'left';

  const visible = useMemo(() => items.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (statusFilter && u.status !== statusFilter) return false;
    if (search && !`${u.full_name} ${u.phone}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [items, roleFilter, statusFilter, search]);

  const act = async (key, fn, okMsg) => {
    if (busyKey) return;
    setBusyKey(key);
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      list.reload();
    } catch (err) {
      setActionError(err);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div>
      <h1 className="page-title">{tr('المستخدمون', 'Users')}</h1>
      <div className="page-sub">
        {tr(
          'إدارة حسابات كل الأدوار: عملاء، موظفون، مدراء فروع، أمناء مخازن، موصّلون، سائقون، ومدراء نظام',
          'Manage all user accounts across roles: customers, staff, branch managers, warehouse keepers, couriers, drivers, and admins',
        )}
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div className="toolbar ui-list-toolbar">
        <Field label={tr('بحث بالاسم أو الهاتف', 'Search by Name or Phone')}>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('ابحث…', 'Search…')} />
        </Field>
        <Field label={tr('الدور', 'Role')}>
          <Select name="role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} placeholder={tr('كل الأدوار', 'All Roles')} options={optionsFrom(ROLES, lang)} />
        </Field>
        <Field label={tr('الحالة', 'Status')}>
          <Select name="status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder={tr('كل الحالات', 'All Statuses')} options={optionsFrom(USER_STATUSES, lang)} />
        </Field>
        <button className="btn primary" onClick={() => setShowCreate(true)}>
          {tr('+ مستخدم جديد', '+ New User')}
        </button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && visible.length === 0 && <Empty text={tr('لا يوجد مستخدمون مطابقون', 'No matching users')} />}
        {visible.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('الاسم', 'Name')}</th>
                  <th>{tr('الهاتف', 'Phone')}</th>
                  <th>{tr('الدور', 'Role')}</th>
                  <th>{tr('الحالة', 'Status')}</th>
                  <th>{tr('الهوية', 'ID')}</th>
                  <th>{tr('أُنشئ', 'Created')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((u) => (
                  <tr key={u.id}>
                    <td>{u.full_name}</td>
                    <td dir="ltr" style={{ textAlign: alignStart }}>{u.phone}</td>
                    <td>{label(ROLES, u.role, lang)}</td>
                    <td><span className={`badge ${statusBadgeClass(u.status)}`}>{label(USER_STATUSES, u.status, lang)}</span></td>
                    <td>{label(IDENTITY_TYPES, u.identity_type, lang)} — {u.identity_number}</td>
                    <td>{fmtDate(u.created_at, lang)}</td>
                    <td>
                      <div className="btn-row">
                        <button className="btn small" onClick={() => setDetailUser(u)}>{tr('تفاصيل', 'Details')}</button>
                        <button className="btn small" onClick={() => setEditUser(u)}>{tr('تعديل', 'Edit')}</button>
                        {u.role !== 'customer' && canManagePermissions && (
                          <button className="btn small" onClick={() => setPermUser(u)}>{tr('الصلاحيات', 'Permissions')}</button>
                        )}
                        {u.status !== 'active'
                          ? (
                            <button
                              className="btn small teal" disabled={!!busyKey}
                              onClick={() => act(`activate-${u.id}`, () => usersApi.activate(u.id), tr(`تم تفعيل حساب ${u.full_name}`, `Activated account for ${u.full_name}`))}
                            >
                              {busyKey === `activate-${u.id}` ? tr('جارٍ التفعيل…', 'Activating…') : tr('تفعيل', 'Activate')}
                            </button>
                          ) : (
                            <button
                              className="btn small danger" disabled={!!busyKey}
                              onClick={() => act(`suspend-${u.id}`, () => usersApi.suspend(u.id), tr(`تم إيقاف حساب ${u.full_name}`, `Suspended account for ${u.full_name}`))}
                            >
                              {busyKey === `suspend-${u.id}` ? tr('جارٍ الإيقاف…', 'Suspending…') : tr('إيقاف', 'Suspend')}
                            </button>
                          )}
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
          onClose={() => setShowCreate(false)}
          onDone={(msg) => { setShowCreate(false); setNotice(msg || tr('تم إنشاء المستخدم بنجاح', 'User created successfully')); list.reload(); }}
        />
      )}
      {editUser && (
        <EditUserModal
          user={editUser}
          cities={cityItems}
          onClose={() => setEditUser(null)}
          onDone={(msg) => { setEditUser(null); setNotice(msg || tr('تم تحديث المستخدم بنجاح', 'User updated successfully')); list.reload(); }}
        />
      )}
      {permUser && (
        <UserPermissionsModal
          user={permUser}
          onClose={() => setPermUser(null)}
          onDone={(msg) => { setPermUser(null); setNotice(msg); }}
        />
      )}
      {detailUser && (
        <UserDetailModal
          userId={detailUser.id}
          cities={cityItems}
          districts={districtItems}
          onClose={() => setDetailUser(null)}
          onChanged={() => list.reload()}
          onEdit={(u) => { setDetailUser(null); setEditUser(u); }}
        />
      )}
    </div>
  );
}

/* ------------------------------ Detail ------------------------------ */
export function UserDetailModal({ userId, cities, districts, onClose, onChanged, onEdit }) {
  const { lang, tr, locName } = useLang();
  const detail = useFetch(() => usersApi.get(userId), [userId]);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const user = detail.data?.user || detail.data?.data;
  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);
  const districtById = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);
  const alignStart = lang === 'ar' ? 'right' : 'left';

  const act = async (fn, okMsg) => {
    if (busy) return;
    setBusy(true); setActionError(null); setNotice(null);
    try { await fn(); setNotice(okMsg); onChanged(); detail.reload(); }
    catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (busy) return;
    if (!window.confirm(tr(
      `حذف المستخدم ${user.full_name} نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`,
      `Permanently delete user "${user.full_name}"? This action cannot be undone.`,
    ))) return;
    setBusy(true); setActionError(null);
    try { await usersApi.remove(user.id); onChanged(); onClose(); }
    catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  const img = (path, alt) => {
    const url = imageUrl(path);
    if (!url) return <div className="empty">{tr('لا توجد صورة', 'No image')}</div>;
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <img
          src={url}
          alt={alt}
          style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 8, border: '1px solid var(--border)' }}
          onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.parentElement.insertAdjacentHTML('beforeend', `<div class="empty">${tr('تعذر تحميل الصورة', 'Image failed to load')}</div>`); }}
        />
      </a>
    );
  };

  return (
    <Modal title={user ? `${tr('تفاصيل:', 'Details:')} ${user.full_name}` : tr('تفاصيل المستخدم', 'User Details')} onClose={onClose} wide>
      {detail.loading && <Spinner />}
      <ErrorBox error={detail.error} onRetry={detail.reload} />
      {user && (
        <>
          {notice && <div className="alert ok">{notice}</div>}
          <ErrorBox error={actionError} />
          <dl className="kv">
            <dt>{tr('الاسم الكامل', 'Full Name')}</dt><dd>{user.full_name}</dd>
            <dt>{tr('الهاتف', 'Phone')}</dt><dd dir="ltr" style={{ textAlign: alignStart }}>{user.phone}</dd>
            <dt>{tr('الدور', 'Role')}</dt><dd>{label(ROLES, user.role, lang)}</dd>
            <dt>{tr('الحالة', 'Status')}</dt><dd><span className={`badge ${statusBadgeClass(user.status)}`}>{label(USER_STATUSES, user.status, lang)}</span></dd>
            <dt>{tr('الجنس', 'Gender')}</dt><dd>{label(GENDERS, user.gender, lang)}</dd>
            <dt>{tr('نوع الهوية', 'ID Type')}</dt><dd>{label(IDENTITY_TYPES, user.identity_type, lang)}</dd>
            <dt>{tr('رقم الهوية', 'ID Number')}</dt><dd>{user.identity_number}</dd>
            <dt>{tr('انتهاء الهوية', 'ID Expiry')}</dt><dd>{fmtDate(user.identity_expiry_date, lang)}</dd>
            <dt>{tr('أُنشئ', 'Created At')}</dt><dd>{fmtDateTime(user.created_at, lang)}</dd>
            {user.customer && (
              <>
                <dt>{tr('مدينة العميل', 'Customer City')}</dt>
                <dd>{user.customer.city_id ? locName(cityById.get(user.customer.city_id), tr('غير معروف', 'Unknown')) : (user.customer.city || '—')}</dd>
                <dt>{tr('مديرية العميل', 'Customer District')}</dt>
                <dd>{user.customer.district_id ? locName(districtById.get(user.customer.district_id), tr('غير معروف', 'Unknown')) : (user.customer.district || '—')}</dd>
                <dt>{tr('عنوان الإقامة', 'Residence Address')}</dt>
                <dd>{user.customer.current_address || '—'}</dd>
                <dt>{tr('تم التحقق من الهاتف', 'Phone Verified At')}</dt>
                <dd>{user.customer.phone_verified_at ? fmtDateTime(user.customer.phone_verified_at, lang) : '—'}</dd>
              </>
            )}
          </dl>

          <h4 className="mt-3 mb-2 fs-6 fw-bold">{tr('صور الهوية', 'Identity Documents')}</h4>
          <div className="grid two">
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{tr('الوجه الأمامي', 'Front Side')}</div>
              {img(user.identity_front_image, tr('صورة الهوية الأمامية', 'Identity Front'))}
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{tr('الوجه الخلفي', 'Back Side')}</div>
              {img(user.identity_back_image, tr('صورة الهوية الخلفية', 'Identity Back'))}
            </div>
          </div>

          <div className="btn-row" style={{ marginTop: 16 }}>
            {user.status !== 'active'
              ? (
                <button className="btn teal" disabled={busy} onClick={() => act(() => usersApi.activate(user.id), tr(`تم تفعيل حساب ${user.full_name}`, `Activated account for ${user.full_name}`))}>
                  {tr('تفعيل الحساب', 'Activate Account')}
                </button>
              ) : (
                <button className="btn danger" disabled={busy} onClick={() => act(() => usersApi.suspend(user.id), tr(`تم إيقاف حساب ${user.full_name}`, `Suspended account for ${user.full_name}`))}>
                  {tr('إيقاف الحساب', 'Suspend Account')}
                </button>
              )}
            <button className="btn" disabled={busy} onClick={() => onEdit(user)}>{tr('تعديل', 'Edit')}</button>
            <button className="btn danger" disabled={busy} onClick={remove}>{tr('حذف المستخدم', 'Delete User')}</button>
            <button className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
          </div>
        </>
      )}
    </Modal>
  );
}

/* ------------------------------ Address fields (customer role) ------------------------------ */
function AddressFields({ address, setAddress, cities, errors }) {
  const { tr, locName } = useLang();
  const set = (k) => (e) => setAddress((a) => ({ ...a, [k]: e.target.value, ...(k === 'city_id' ? { district_id: '' } : {}) }));
  const cityDistrictsFetch = useFetch(
    () => (address.city_id ? locationsApi.districts(1, 100, Number(address.city_id)) : Promise.resolve({ data: [] })),
    [address.city_id],
  );
  const cityDistricts = pageOf(cityDistrictsFetch.data).items;

  return (
    <>
      <h3 style={{ gridColumn: '1 / -1', marginBottom: 0, fontSize: '0.96rem', fontWeight: 800 }}>
        {tr('عنوان العميل', 'Customer Address')}
      </h3>
      <div className="page-sub" style={{ gridColumn: '1 / -1' }}>
        {tr(
          'عنوان سكن العميل، ويظهر في تفاصيله بعد الحفظ.',
          'The customer home address, shown in their details after saving.',
        )}
      </div>
      <Field label={tr('المدينة', 'City')} name="city_id" errors={errors}>
        <Select name="city_id" value={address.city_id} onChange={set('city_id')} placeholder={tr('اختر المدينة…', 'Select city…')} options={optionsFromList(cities, 'id', (c) => locName(c))} />
      </Field>
      <Field label={tr('المديرية', 'District')} name="district_id" errors={errors}>
        <Select name="district_id" value={address.district_id} onChange={set('district_id')} placeholder={tr('اختر المديرية…', 'Select district…')} options={optionsFromList(cityDistricts, 'id', (d) => locName(d))} />
      </Field>
      <Field label={tr('عنوان الإقامة', 'Residence Address')} name="residence_address" errors={errors}>
        <input name="residence_address" value={address.residence_address} onChange={set('residence_address')} />
      </Field>
    </>
  );
}

/* ------------------------------ Create ------------------------------ */
function CreateUserModal({ cities, onClose, onDone }) {
  const { lang, tr } = useLang();
  const [form, setForm] = useState({
    full_name: '', phone: '', password: '', password_confirmation: '',
    gender: '', status: 'active', role: 'customer',
    identity_type: 'national_id', identity_number: '', identity_expiry_date: '',
  });
  const [address, setAddress] = useState({ city_id: '', district_id: '', residence_address: '' });
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  // Grey until every required field is filled, identity photos
  // included (the submit handler requires both). Role, status and
  // identity type have defaults; the customer address is optional.
  const canSave = filled(form.full_name, form.phone, form.password, form.password_confirmation,
    form.gender, form.identity_number, form.identity_expiry_date) && !!front && !!back;

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!front || !back) {
      setErrors({
        ...(!front ? { identity_front_image: [tr('صورة الهوية الأمامية مطلوبة', 'Front identity image is required')] } : {}),
        ...(!back ? { identity_back_image: [tr('صورة الهوية الخلفية مطلوبة', 'Back identity image is required')] } : {}),
      });
      return;
    }
    if (form.password !== form.password_confirmation) {
      setErrors({ password_confirmation: [tr('تأكيد كلمة المرور غير متطابق', 'Password confirmation does not match')] });
      return;
    }
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      const uploaded = await uploadIdentityPairDirect({ front, back }, api);
      let payload;
      if (uploaded.direct) {
        payload = {};
        Object.entries(form).forEach(([k, v]) => { if (k !== 'password_confirmation' && v !== '') payload[k] = v; });
        if (uploaded.frontPath) payload.identity_front_image = uploaded.frontPath;
        if (uploaded.backPath) payload.identity_back_image = uploaded.backPath;
      } else {
        payload = new FormData();
        Object.entries(form).forEach(([k, v]) => { if (k !== 'password_confirmation' && v !== '') payload.append(k, v); });
        if (front) payload.append('identity_front_image', front);
        if (back) payload.append('identity_back_image', back);
      }
      const res = await usersApi.create(payload);
      const created = res.user || res.data?.user || res;
      if (form.role === 'customer') {
        try {
          await saveCustomerAddress(created, address);
          onDone();
        } catch (addrErr) {
          onDone(tr(`تم إنشاء المستخدم، لكن تعذّر حفظ عنوانه: ${addrErr.message}`, `User created, but saving address failed: ${addrErr.message}`));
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
    <Modal title={tr('مستخدم جديد', 'New User')} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label={tr('الدور', 'Role')} name="role" errors={errors} hint={tr('اختر الدور أولاً — الحقول أسفله تختلف حسب الدور', 'Choose the role first — the fields below differ by role')}>
            <Select name="role" value={form.role} onChange={set('role')} options={optionsFrom(ROLES, lang)} />
          </Field>
          <Field label={tr('الاسم الكامل', 'Full Name')} name="full_name" errors={errors}><input name="full_name" value={form.full_name} onChange={set('full_name')} required /></Field>
          <Field label={tr('رقم الهاتف', 'Phone Number')} name="phone" errors={errors}><input name="phone" value={form.phone} onChange={set('phone')} required /></Field>
          <Field label={tr('كلمة المرور', 'Password')} name="password" errors={errors}><PasswordInput name="password" value={form.password} onChange={set('password')} autoComplete="new-password" required /></Field>
          <Field label={tr('تأكيد كلمة المرور', 'Confirm Password')} name="password_confirmation" errors={errors}><PasswordInput name="password_confirmation" value={form.password_confirmation} onChange={set('password_confirmation')} autoComplete="new-password" required /></Field>
          <Field label={tr('الحالة', 'Status')} name="status" errors={errors}>
            <Select name="status" value={form.status} onChange={set('status')} options={optionsFrom(USER_STATUSES, lang)} />
          </Field>
          <Field label={tr('الجنس', 'Gender')} name="gender" errors={errors}>
            <Select name="gender" value={form.gender} onChange={set('gender')} required placeholder={tr('اختر الجنس', 'Select gender')} options={optionsFrom(GENDERS, lang)} />
          </Field>
          <Field label={tr('نوع الهوية', 'ID Type')} name="identity_type" errors={errors}>
            <Select name="identity_type" value={form.identity_type} onChange={set('identity_type')} options={optionsFrom(IDENTITY_TYPES, lang)} />
          </Field>
          <Field label={tr('رقم الهوية', 'ID Number')} name="identity_number" errors={errors}><input name="identity_number" value={form.identity_number} onChange={set('identity_number')} required /></Field>
          <Field label={tr('تاريخ انتهاء الهوية', 'ID Expiry Date')} name="identity_expiry_date" errors={errors}><DatePicker name="identity_expiry_date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} required /></Field>
          <Field label={tr('صورة الهوية (الوجه الأمامي)', 'ID Image (Front)')} name="identity_front_image" errors={errors}>
            <IdentityUpload name="identity_front_image" file={front} onChange={setFront} />
          </Field>
          <Field label={tr('صورة الهوية (الوجه الخلفي)', 'ID Image (Back)')} name="identity_back_image" errors={errors}>
            <IdentityUpload name="identity_back_image" file={back} onChange={setBack} />
          </Field>
          {form.role === 'customer' && (
            <AddressFields address={address} setAddress={setAddress} cities={cities} errors={errors} />
          )}
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الإنشاء…', 'Creating…') : tr('إنشاء المستخدم', 'Create User')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------ Edit ------------------------------ */
export function EditUserModal({ user, cities, onClose, onDone }) {
  const { lang, tr } = useLang();
  const [initialForm] = useState(() => ({
    full_name: user.full_name || '', phone: user.phone || '', password: '',
    gender: user.gender || 'male', status: user.status || 'active', role: user.role || 'customer',
    identity_type: user.identity_type || 'national_id', identity_number: user.identity_number || '',
    identity_expiry_date: user.identity_expiry_date || '',
  }));
  const [form, setForm] = useState(initialForm);
  const [initialAddress] = useState(() => ({
    city_id: user.customer?.city_id || '',
    district_id: user.customer?.district_id || '',
    residence_address: user.customer?.current_address || '',
  }));
  const [address, setAddress] = useState(initialAddress);
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  // Grey until something differs from the opened values — account
  // fields, customer address, a new password, or a replacement
  // identity photo.
  const dirty = changed(initialForm, form) || changed(initialAddress, address) || !!front || !!back;

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      let saved;
      if (front || back) {
        const uploaded = await uploadIdentityPairDirect({ front, back }, api);
        if (uploaded.direct) {
          const body = { ...form };
          if (!body.password) delete body.password;
          if (uploaded.frontPath) body.identity_front_image = uploaded.frontPath;
          if (uploaded.backPath) body.identity_back_image = uploaded.backPath;
          saved = await usersApi.update(user.id, body);
        } else {
          const fd = new FormData();
          Object.entries(form).forEach(([k, v]) => { if (k !== 'password' && v !== '') fd.append(k, v); });
          if (form.password) fd.append('password', form.password);
          if (front) fd.append('identity_front_image', front);
          if (back) fd.append('identity_back_image', back);
          saved = await usersApi.updateForm(user.id, fd);
        }
      } else {
        const body = { ...form };
        if (!body.password) delete body.password;
        saved = await usersApi.update(user.id, body);
      }
      const updated = saved.user || saved.data?.user || { ...user, customer: user.customer };
      if (form.role === 'customer') {
        await saveCustomerAddress(updated, address);
      }
      onDone();
    } catch (err) {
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
    <Modal title={`${tr('تعديل:', 'Edit:')} ${user.full_name}`} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label={tr('الدور', 'Role')} name="role" errors={errors} hint={tr('اختر الدور أولاً — الحقول أسفله تختلف حسب الدور', 'Choose the role first — the fields below differ by role')}><Select name="role" value={form.role} onChange={set('role')} options={optionsFrom(ROLES, lang)} /></Field>
          <Field label={tr('الاسم الكامل', 'Full Name')} name="full_name" errors={errors}><input name="full_name" value={form.full_name} onChange={set('full_name')} /></Field>
          <Field label={tr('رقم الهاتف', 'Phone Number')} name="phone" errors={errors}><input name="phone" value={form.phone} onChange={set('phone')} /></Field>
          <Field label={tr('كلمة مرور جديدة (اختياري)', 'New Password (Optional)')} name="password" errors={errors}>
            <PasswordInput name="password" value={form.password} onChange={set('password')} autoComplete="new-password" placeholder={tr('اتركها فارغة للإبقاء على الحالية', 'Leave blank to keep current password')} />
          </Field>
          <Field label={tr('الحالة', 'Status')} name="status" errors={errors}><Select name="status" value={form.status} onChange={set('status')} options={optionsFrom(USER_STATUSES, lang)} /></Field>
          <Field label={tr('الجنس', 'Gender')} name="gender" errors={errors}><Select name="gender" value={form.gender} onChange={set('gender')} options={optionsFrom(GENDERS, lang)} /></Field>
          <Field label={tr('نوع الهوية', 'ID Type')} name="identity_type" errors={errors}><Select name="identity_type" value={form.identity_type} onChange={set('identity_type')} options={optionsFrom(IDENTITY_TYPES, lang)} /></Field>
          <Field label={tr('رقم الهوية', 'ID Number')} name="identity_number" errors={errors}><input name="identity_number" value={form.identity_number} onChange={set('identity_number')} /></Field>
          <Field label={tr('تاريخ انتهاء الهوية', 'ID Expiry Date')} name="identity_expiry_date" errors={errors}><DatePicker name="identity_expiry_date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} /></Field>
          <Field label={tr('صورة الهوية الأمامية (اختياري — لاستبدال الحالية)', 'ID Front Image (Optional — replaces current)')} name="identity_front_image" errors={errors}>
            <IdentityUpload name="identity_front_image" file={front} onChange={setFront} existingUrl={imageUrl(user.identity_front_image)} />
          </Field>
          <Field label={tr('صورة الهوية الخلفية (اختياري — لاستبدال الحالية)', 'ID Back Image (Optional — replaces current)')} name="identity_back_image" errors={errors}>
            <IdentityUpload name="identity_back_image" file={back} onChange={setBack} existingUrl={imageUrl(user.identity_back_image)} />
          </Field>
          {form.role === 'customer' && (
            <AddressFields address={address} setAddress={setAddress} cities={cities} errors={errors} />
          )}
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={busy || !dirty}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ التعديلات', 'Save Changes')}
          </button>
          {dirty && <span className="badge">{tr('تعديلات غير محفوظة', 'Unsaved changes')}</span>}
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
