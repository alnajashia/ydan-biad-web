import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { customersApi, fetchAllDistricts, locationsApi, usersApi } from '../api/endpoints';
import { api, imageUrl } from '../api/client';
import { uploadIdentityPairDirect } from '../utils/directUpload';
import { Empty, ErrorBox, Field, Modal, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { DatePicker, IdentityUpload, PasswordInput } from '../components/fields';
import { useLang } from '../i18n/LanguageContext';
import { GENDERS, IDENTITY_TYPES, ROLES, USER_STATUSES, fmtDate, fmtDateTime, label, statusBadgeClass } from '../utils/labels';
import { changed, filled } from '../utils/formState';
import { useAuth } from '../auth/AuthContext';
import { ShieldCheck } from 'lucide-react';
import {
  PROTECTED_USER_MESSAGE_AR, PROTECTED_USER_MESSAGE_EN,
  isProtectedFromViewer, isProtectedUser,
} from '../utils/permissions';
import { protectionRefusalMessage } from '../utils/apiErrors';

/* ---------- Protected user («محمي») shared pieces ---------- */
// Badge shown next to a protected user's name. Protection is
// visible only to an admin with an explicit permissions.manage
// grant; for everyone else there is no badge at all (and the API
// may omit is_protected, which also renders nothing here).
export function ProtectedBadge({ target }) {
  const { tr } = useLang();
  const { canManageUserProtection } = useAuth();
  if (!canManageUserProtection || !isProtectedUser(target)) return null;
  return (
    <span className="badge amber" title={tr(PROTECTED_USER_MESSAGE_AR, PROTECTED_USER_MESSAGE_EN)} style={{ marginInlineStart: 8 }}>
      <ShieldCheck size={13} aria-hidden="true" />
      {tr('محمي', 'Protected')}
    </span>
  );
}

// A protected account shows NO buttons at all to every other
// account (Ahmed, 2026-12-22) — not even «تفاصيل»: its row is
// button-free, and inside any details only «إغلاق» remains — never
// a disabled button and never a protection alert. The account owner sees their own actions
// normally (isProtectedFromViewer is false for the owner). An
// unprotected account — system admin included — shows edit /
// activate / delete purely by the viewer's own permissions; there
// is no admin-target block in the UI.

// «حماية هذا المستخدم» modern switch (same identity as the messages
// page switch). ONLY an admin with an explicit permissions.manage
// grant ever sees it — for everyone else it is absent from the DOM
// entirely, as if it did not exist (no disabled placeholder). The
// guard lives here as well as at the call sites so no surface can
// render it by mistake.
export function ProtectionSwitch({ checked, onChange, disabled, error }) {
  const { tr } = useLang();
  const { canManageUserProtection } = useAuth();
  if (!canManageUserProtection) return null;
  return (
    <div className="ui-switch-row" style={{ marginTop: 16 }}>
      <button
        id="user-is-protected"
        type="button"
        role="switch"
        aria-checked={!!checked}
        aria-label={tr('حماية هذا المستخدم', 'Protect this user')}
        className={`ui-switch${checked ? ' is-on' : ''}`}
        disabled={disabled}
        onClick={() => { if (!disabled) onChange(!checked); }}
      >
        <span className="ui-switch-knob" aria-hidden="true" />
      </button>
      <div className="ui-switch-text">
        <label className="ui-switch-label" htmlFor="user-is-protected">
          <ShieldCheck size={16} aria-hidden="true" />
          {tr('حماية هذا المستخدم', 'Protect this user')}
          <span className={`ui-switch-state${checked ? ' is-on' : ''}`}>
            {checked ? tr('محمي', 'Protected') : tr('غير محمي', 'Not protected')}
          </span>
        </label>
        <div className="hint">
          {tr(
            'عند تفعيلها لا يستطيع أي شخص آخر تعديل هذا المستخدم أو تفعيله أو إيقافه أو حذفه أو تغيير صلاحياته أو كلمة مروره. تفعيل الحماية وإيقافها بيد مدير النظام الممنوح صلاحية «إدارة الصلاحيات» صراحةً فقط.',
            'When on, nobody else can edit, activate, suspend, or delete this user, or change their permissions or password. Only an admin explicitly granted "Manage Permissions" can turn protection on or off.',
          )}
        </div>
        {/* Backend refusal (e.g. target lacks «إدارة الصلاحيات»):
            the server's exact Arabic explanation, right under the
            switch the admin just flipped — never a generic error. */}
        {error && (
          <div className="alert error" role="alert" style={{ marginTop: 8 }}>{error}</div>
        )}
      </div>
    </div>
  );
}

// Ahmed (2026-12-23, final wording 18:06 Aden): nobody edits a
// customer's data except the customer himself, and even he may edit
// his account ONLY before the system admin confirms it — after
// confirmation his data is locked against editing. In this web
// console that means NO edit button/form for customer data for ANY
// signed-in user, whatever his role or permissions (activate /
// suspend / delete keep their own separate permissions), the edit
// modal refuses to open its form with a clear message, and the
// server refuses a direct request. There is no customer self-edit
// surface in this admin console; the pre-confirmation self-edit
// lives in the customer app. Employees — system admins included —
// stay editable from the Employees page.
export function cannotEditCustomer(target) {
  return target?.role === 'customer';
}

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
  const { user: viewer, canActivateUsers, hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [detailUser, setDetailUser] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);

  // «العملاء» (Ahmed, 2026-12-23): customers only, filtered on
  // the server before pagination so search/status/counts cover
  // every customer, not just the fetched page. Employees live on
  // the Employees page.
  const list = useFetch(
    () => usersApi.list(page, 50, { role: 'customer', status: statusFilter, search: search.trim() }),
    [page, statusFilter, search],
  );
  const cities = useFetch(() => locationsApi.cities(1, 100));
  const districts = useFetch(() => fetchAllDistricts());
  const { items, meta } = pageOf(list.data);
  const cityItems = pageOf(cities.data).items;
  const districtItems = pageOf(districts.data).items;
  const alignStart = lang === 'ar' ? 'right' : 'left';

  const visible = items;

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
      <h1 className="page-title">{tr('العملاء', 'Customers')}</h1>
      <div className="page-sub">
        {tr(
          'حسابات العملاء فقط. لا يستطيع أحد في هذه الواجهة تعديل بيانات عميل مهما كانت صلاحياته — العميل وحده يعدّل حسابه، وقبل تأكيد حسابه من مدير النظام فقط؛ فبعد التأكيد تُقفل بياناته عن التعديل. والموظفون (ومدراء النظام منهم) يُدارون من صفحة الموظفين.',
          'Customer accounts only. Nobody in this console can edit a customer’s data, whatever their permissions — only the customer himself edits his account, and only before the system admin confirms it; after confirmation his data is locked against editing. Employees (system admins included) are managed on the Employees page.',
        )}
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div className="toolbar ui-list-toolbar">
        <Field label={tr('بحث بالاسم أو الهاتف', 'Search by Name or Phone')}>
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={tr('ابحث عن عميل…', 'Search customers…')} />
        </Field>
        <Field label={tr('الحالة', 'Status')}>
          <Select name="status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} placeholder={tr('كل الحالات', 'All Statuses')} options={optionsFrom(USER_STATUSES, lang)} />
        </Field>
        {(search || statusFilter) && (
          <button type="button" className="btn" onClick={() => { setSearch(''); setStatusFilter(''); setPage(1); }}>
            {tr('مسح البحث والفلترة', 'Clear Search & Filters')}
          </button>
        )}
        <span className="hint" role="status">
          {tr(`${meta?.total ?? visible.length} عميل`, `${meta?.total ?? visible.length} customers`)}
        </span>
        {hasPermission('users.create') && (
          <button className="btn primary" onClick={() => setShowCreate(true)}>
            {tr('+ عميل جديد', '+ New Customer')}
          </button>
        )}
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && visible.length === 0 && <Empty text={tr('لا يوجد عملاء مطابقون', 'No matching customers')} />}
        {visible.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('الاسم', 'Name')}</th>
                  <th>{tr('الهاتف', 'Phone')}</th>
                  <th>{tr('الحالة', 'Status')}</th>
                  <th>{tr('الهوية', 'ID')}</th>
                  <th>{tr('أُنشئ', 'Created')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((u) => {
                  const blocked = isProtectedFromViewer(u, viewer);
                  return (
                  <tr key={u.id}>
                    <td>{u.full_name}<ProtectedBadge target={u} /></td>
                    <td dir="ltr" style={{ textAlign: alignStart }}>{u.phone}</td>
                    <td><span className={`badge ${statusBadgeClass(u.status)}`}>{label(USER_STATUSES, u.status, lang)}</span></td>
                    <td>{label(IDENTITY_TYPES, u.identity_type, lang)} — {u.identity_number}</td>
                    <td>{fmtDate(u.created_at, lang)}</td>
                    <td>
                      <div className="btn-row">
                        {!blocked && <button className="btn small" onClick={() => setDetailUser(u)}>{tr('تفاصيل', 'Details')}</button>}
                        {/* No edit button for a customer, for anyone:
                            only the customer himself edits his data,
                            and only before the system admin confirms
                            his account (Ahmed, 2026-12-23).
                            Activate/suspend/delete keep their own
                            separate permissions. */}
                        {!blocked && canActivateUsers && (u.status !== 'active'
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
                          ))}
                      </div>
                    </td>
                  </tr>
                  );
                })}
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
          onDone={(msg) => { setShowCreate(false); setNotice(msg || tr('تم إنشاء العميل بنجاح', 'Customer created successfully')); list.reload(); }}
        />
      )}
      {detailUser && (
        <UserDetailModal
          userId={detailUser.id}
          cities={cityItems}
          districts={districtItems}
          onClose={() => setDetailUser(null)}
          onChanged={() => list.reload()}
          onEdit={null}
        />
      )}
    </div>
  );
}

/* ------------------------------ Detail ------------------------------ */
export function UserDetailModal({ userId, cities, districts, onClose, onChanged, onEdit, employee = null, employeeBranchName = null }) {
  const { lang, tr, locName } = useLang();
  const { user: viewer, canEditUsers, canActivateUsers, hasPermission } = useAuth();
  const detail = useFetch(() => usersApi.get(userId), [userId]);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const user = detail.data?.user || detail.data?.data;
  const cityById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);
  const districtById = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);
  const alignStart = lang === 'ar' ? 'right' : 'left';

  const blocked = isProtectedFromViewer(user, viewer);
  const isCustomer = user?.role === 'customer';
  const detailTitle = isCustomer ? tr('تفاصيل العميل', 'Customer Details') : tr('تفاصيل الحساب', 'Account Details');

  const act = async (fn, okMsg) => {
    if (busy || blocked) return;
    setBusy(true); setActionError(null); setNotice(null);
    try { await fn(); setNotice(okMsg); onChanged(); detail.reload(); }
    catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (busy || blocked) return;
    if (!window.confirm(tr(
      isCustomer
        ? `حذف العميل ${user.full_name} نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`
        : `حذف حساب ${user.full_name} نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`,
      isCustomer
        ? `Permanently delete customer "${user.full_name}"? This action cannot be undone.`
        : `Permanently delete the account of "${user.full_name}"? This action cannot be undone.`,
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

  // Viewing a protected user's details is itself forbidden for
  // every other account (Ahmed, 2026-12-22): no list button opens
  // this, and even if reached somehow, nothing of theirs renders.
  if (user && blocked) {
    return (
      <Modal title={detailTitle} onClose={onClose} wide>
        <div className="btn-row">
          <button className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={user ? `${tr('تفاصيل:', 'Details:')} ${user.full_name}` : detailTitle} onClose={onClose} wide>
      {detail.loading && <Spinner />}
      <ErrorBox error={detail.error} onRetry={detail.reload} />
      {user && (
        <>
          {notice && <div className="alert ok">{notice}</div>}
          <ErrorBox error={actionError} />
          <dl className="kv">
            <dt>{tr('الاسم الكامل', 'Full Name')}</dt><dd>{user.full_name}<ProtectedBadge target={user} /></dd>
            <dt>{tr('الهاتف', 'Phone')}</dt><dd dir="ltr" style={{ textAlign: alignStart }}>{user.phone}</dd>
            <dt>{tr('الدور', 'Role')}</dt><dd>{label(ROLES, user.role, lang)}</dd>
            {employee && (<>
              <dt>{tr('الوظيفة', 'Job Title')}</dt>
              <dd>{employee.job?.name || (user.role === 'admin' ? tr('مدير نظام', 'System Admin') : '—')}</dd>
              <dt>{tr('الفرع', 'Branch')}</dt>
              <dd>{employeeBranchName || (employee.branch_id ? tr('فرع غير معروف', 'Unknown Branch') : '—')}</dd>
            </>)}
            <dt>{tr('الحالة', 'Status')}</dt><dd><span className={`badge ${statusBadgeClass(user.status)}`}>{label(USER_STATUSES, user.status, lang)}</span><ProtectedBadge target={user} /></dd>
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
            {!blocked && String(user.id) !== String(viewer?.id) && canActivateUsers && (user.status !== 'active'
              ? (
                <button className="btn teal" disabled={busy} onClick={() => act(() => usersApi.activate(user.id), tr(`تم تفعيل حساب ${user.full_name}`, `Activated account for ${user.full_name}`))}>
                  {tr('تفعيل الحساب', 'Activate Account')}
                </button>
              ) : (
                <button className="btn danger" disabled={busy} onClick={() => act(() => usersApi.suspend(user.id), tr(`تم إيقاف حساب ${user.full_name}`, `Suspended account for ${user.full_name}`))}>
                  {tr('إيقاف الحساب', 'Suspend Account')}
                </button>
              ))}
            {!blocked && canEditUsers && onEdit && !cannotEditCustomer(user) && (
              <button className="btn" disabled={busy} onClick={() => onEdit(user)}>{tr('تعديل', 'Edit')}</button>
            )}
            {!blocked && String(user.id) !== String(viewer?.id) && hasPermission('users.delete') && (
              <button className="btn danger" disabled={busy} onClick={remove}>{isCustomer ? tr('حذف العميل', 'Delete Customer') : tr('حذف الحساب', 'Delete Account')}</button>
            )}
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

/* ------------------------------ Create customer ------------------------------ */
// Creating a customer account stays available (Ahmed's rule is
// about EDITING customer personal data). Staff accounts are
// created from the Employees page, so there is no role picker
// here any more — this form always creates a customer.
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
      try {
        await saveCustomerAddress(created, address);
        onDone();
      } catch (addrErr) {
        onDone(tr(`تم إنشاء العميل، لكن تعذّر حفظ عنوانه: ${addrErr.message}`, `Customer created, but saving address failed: ${addrErr.message}`));
      }
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={tr('عميل جديد', 'New Customer')} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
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
          <AddressFields address={address} setAddress={setAddress} cities={cities} errors={errors} />
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الإنشاء…', 'Creating…') : tr('إنشاء العميل', 'Create Customer')}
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
  const { user: viewer, canActivateUsers, canManageUserProtection } = useAuth();
  // «حماية هذا المستخدم»: only an admin with an explicit
  // permissions.manage grant sees/toggles it (on and off). For
  // everyone else — including the user themself — it is absent.
  const blocked = isProtectedFromViewer(user, viewer);
  // On a protected account every other account gets no actions at
  // all — the switch included. The owner (blocked === false) with
  // the explicit grant still sees it and can stop protection.
  const showProtection = canManageUserProtection && !blocked;
  const [initialForm] = useState(() => ({
    full_name: user.full_name || '', phone: user.phone || '', password: '',
    gender: user.gender || 'male', status: user.status || 'active', role: user.role || 'customer',
    identity_type: user.identity_type || 'national_id', identity_number: user.identity_number || '',
    identity_expiry_date: user.identity_expiry_date || '',
    is_protected: isProtectedUser(user),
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
  // Only an eligible admin can change protection, and only through
  // the dedicated endpoint below — is_protected never rides along
  // in the edit payload, so an ineligible save cannot flip it and a
  // hidden API field cannot be written back as false.
  const protectionChanged = showProtection
    && !!form.is_protected !== !!initialForm.is_protected;
  // A refused protection change arrives as a 422 field error (or a
  // plain message) and the switch has no field-error slot, so without
  // this it would vanish behind the hidden banner. Extract the
  // server's exact explanation from whichever state holds it.
  const protectionError = protectionRefusalMessage({
    message: error?.message, errors, payload: error?.payload,
  });

  // Payload rules: status is sent only with the separate
  // «تفعيل/إيقاف الحسابات» permission, so editing an account can
  // never activate/suspend them without that permission.
  const bodyFromForm = () => {
    const body = { ...form };
    if (!body.password) delete body.password;
    if (!canActivateUsers) delete body.status;
    delete body.is_protected;
    return body;
  };

  const submit = async (e) => {
    e.preventDefault();
    // A protected account cannot be modified by anyone else at all;
    // only its owner (blocked === false) reaches a save here.
    if (busy || blocked) return;
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      let saved;
      if (front || back) {
        const uploaded = await uploadIdentityPairDirect({ front, back }, api);
        if (uploaded.direct) {
          const body = bodyFromForm();
          if (uploaded.frontPath) body.identity_front_image = uploaded.frontPath;
          if (uploaded.backPath) body.identity_back_image = uploaded.backPath;
          saved = await usersApi.update(user.id, body);
        } else {
          const fd = new FormData();
          Object.entries(form).forEach(([k, v]) => {
            if (k === 'password' || k === 'is_protected') return;
            if (k === 'status' && !canActivateUsers) return;
            if (v !== '') fd.append(k, v);
          });
          if (form.password) fd.append('password', form.password);
          if (front) fd.append('identity_front_image', front);
          if (back) fd.append('identity_back_image', back);
          saved = await usersApi.updateForm(user.id, fd);
        }
      } else {
        saved = await usersApi.update(user.id, bodyFromForm());
      }
      const updated = saved.user || saved.data?.user || { ...user, customer: user.customer };
      if (form.role === 'customer') {
        await saveCustomerAddress(updated, address);
      }
      // Protection last: turning it on must not lock the edit above.
      if (protectionChanged) {
        await usersApi.setProtection(user.id, !!form.is_protected);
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

  if (cannotEditCustomer(user)) {
    return (
      <Modal title={tr('تعديل العميل', 'Edit Customer')} onClose={onClose} wide>
        <div className="alert error" role="alert">
          {tr(
            'لا يستطيع أحد تعديل بيانات العميل إلا العميل نفسه، ولا يستطيع العميل نفسه تعديل حسابه إلا قبل تأكيد حسابه من مدير النظام؛ فبعد التأكيد تُقفل بياناته عن التعديل. بيانات الموظفين (ومدراء النظام منهم) تُعدّل من صفحة الموظفين.',
            'Nobody can edit a customer’s data except the customer himself, and even he may edit his account only before the system admin confirms it; after confirmation his data is locked against editing. Employee data (system admins included) is edited from the Employees page.',
          )}
        </div>
        <div className="btn-row">
          <button type="button" className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
        </div>
      </Modal>
    );
  }

  if (blocked) {
    return (
      <Modal title={tr('تعديل الحساب', 'Edit Account')} onClose={onClose} wide>
        <div className="btn-row">
          <button type="button" className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`${tr('تعديل:', 'Edit:')} ${user.full_name}`} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <fieldset disabled={blocked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="form-grid">
          <Field label={tr('الدور', 'Role')} name="role" errors={errors} hint={tr('اختر الدور أولاً — الحقول أسفله تختلف حسب الدور', 'Choose the role first — the fields below differ by role')}><Select name="role" value={form.role} onChange={set('role')} options={optionsFrom(ROLES, lang)} /></Field>
          <Field label={tr('الاسم الكامل', 'Full Name')} name="full_name" errors={errors}><input name="full_name" value={form.full_name} onChange={set('full_name')} /></Field>
          <Field label={tr('رقم الهاتف', 'Phone Number')} name="phone" errors={errors}><input name="phone" value={form.phone} onChange={set('phone')} /></Field>
          <Field label={tr('كلمة مرور جديدة (اختياري)', 'New Password (Optional)')} name="password" errors={errors}>
            <PasswordInput name="password" value={form.password} onChange={set('password')} autoComplete="new-password" placeholder={tr('اتركها فارغة للإبقاء على الحالية', 'Leave blank to keep current password')} />
          </Field>
          <Field label={tr('الحالة', 'Status')} name="status" errors={errors} hint={!canActivateUsers ? tr('تفعيل الحساب أو إيقافه يحتاج صلاحية «تفعيل/إيقاف الحسابات».', 'Activating or suspending needs the "Activate/Suspend Accounts" permission.') : undefined}><Select name="status" value={form.status} onChange={set('status')} disabled={!canActivateUsers} options={optionsFrom(USER_STATUSES, lang)} /></Field>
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
        </fieldset>
        {showProtection && (
          <ProtectionSwitch
            checked={form.is_protected}
            disabled={busy}
            error={protectionError}
            onChange={(v) => setForm((f) => ({ ...f, is_protected: v }))}
          />
        )}
        <div className="btn-row" style={{ marginTop: 16 }}>
          {!blocked && (
            <button
              className="btn primary"
              disabled={busy || !dirty}
            >
              {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ التعديلات', 'Save Changes')}
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
