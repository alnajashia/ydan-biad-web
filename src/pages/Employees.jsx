import { api } from '../api/client';
import { uploadIdentityPairDirect } from '../utils/directUpload';
import { useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeesApi, fetchAllDistricts, jobsApi, locationsApi, usersApi } from '../api/endpoints';
import { UserPermissionsModal } from './UserPermissions';
import {
  EditUserModal, ProtectedAction, ProtectedBadge, ProtectionSwitch,
  UserDetailModal, protectedMessage,
} from './Users';
import { isProtectedFromViewer, isProtectedUser } from '../utils/permissions';
import { protectionRefusalMessage } from '../utils/apiErrors';
import { GENDERS, IDENTITY_TYPES, USER_STATUSES, label, statusBadgeClass } from '../utils/labels';
import { DatePicker, IdentityUpload, PasswordInput } from '../components/fields';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFromList } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { changed, filled } from '../utils/formState';
import { useAuth } from '../auth/AuthContext';

export default function Employees() {
  const { lang, tr } = useLang();
  const { user: viewer, canManagePermissions, canEditUsers, canActivateUsers, hasPermission } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [editUser, setEditUser] = useState(null);
  const [permUser, setPermUser] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [search, setSearch] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');

  const list = useFetch(() => employeesApi.list(1, 100));
  const users = useFetch(() => usersApi.list(1, 100));
  const branches = useFetch(() => locationsApi.branches(1, 100));
  const jobs = useFetch(() => jobsApi.list(1, 100));
  const cities = useFetch(() => locationsApi.cities(1, 100));
  const districts = useFetch(() => fetchAllDistricts());

  const { items } = pageOf(list.data);
  const jobItems = pageOf(jobs.data).items;
  const userById = useMemo(() => {
    const m = new Map();
    pageOf(users.data).items.forEach((u) => m.set(u.id, u));
    return m;
  }, [users.data]);
  const branchById = useMemo(() => {
    const m = new Map();
    pageOf(branches.data).items.forEach((b) => m.set(b.id, b));
    return m;
  }, [branches.data]);

  const alignStart = lang === 'ar' ? 'right' : 'left';

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((emp) => {
      const u = userById.get(emp.user_id);
      if (jobFilter && String(emp.job_id) !== jobFilter) return false;
      if (branchFilter && String(emp.branch_id) !== branchFilter) return false;
      if (!q) return true;
      return [u?.full_name, u?.phone, emp.job?.name, emp.employee_number,
        branchById.get(emp.branch_id)?.name]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [items, search, jobFilter, branchFilter, userById, branchById]);

  const act = async (key, fn, msg) => {
    if (busyKey) return;
    setBusyKey(key);
    setActionError(null);
    try { await fn(); setNotice(msg); users.reload(); list.reload(); }
    catch (err) { setActionError(err); }
    finally { setBusyKey(null); }
  };

  const remove = async (emp, blocked) => {
    if (busyKey || blocked) return;
    const empLabel = userById.get(emp.user_id)?.full_name || emp.id;
    if (!window.confirm(tr(`حذف ملف الموظف ${empLabel}؟`, `Delete employee profile "${empLabel}"?`))) return;
    setBusyKey(`delete-${emp.id}`);
    setActionError(null);
    try {
      await employeesApi.remove(emp.id);
      setNotice(tr('تم حذف ملف الموظف', 'Employee profile deleted'));
      list.reload();
    } catch (err) { setActionError(err); }
    finally { setBusyKey(null); }
  };

  return (
    <div>
      <h1 className="page-title">{tr('الموظفون', 'Employees')}</h1>
      <div className="page-sub">
        {tr('ملفات موظفي الفروع المرتبطة بحسابات المستخدمين (حساب واحد لكل موظف)', 'Branch employee profiles linked 1:1 with user accounts')}
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar ui-list-toolbar">
        <div className="field ui-search-field">
          <label htmlFor="admin-employee-search">{tr('بحث', 'Search')}</label>
          <input
            id="admin-employee-search" type="search" value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('ابحث بالاسم أو رقم الهاتف أو الرقم الوظيفي…', 'Search by name, phone, or employee number…')}
          />
        </div>
        <div className="field">
          <label htmlFor="admin-employee-job-filter">{tr('الوظيفة', 'Job Title')}</label>
          <select id="admin-employee-job-filter" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
            <option value="">{tr('كل الوظائف', 'All Jobs')}</option>
            {jobItems.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="admin-employee-branch-filter">{tr('الفرع', 'Branch')}</label>
          <select id="admin-employee-branch-filter" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            <option value="">{tr('كل الفروع', 'All Branches')}</option>
            {pageOf(branches.data).items.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        {(search || jobFilter || branchFilter) && (
          <button type="button" className="btn" onClick={() => { setSearch(''); setJobFilter(''); setBranchFilter(''); }}>
            {tr('مسح البحث والفلترة', 'Clear Search & Filters')}
          </button>
        )}
        <span className="hint" role="status">
          {tr(`${visible.length} من ${items.length} موظف`, `${visible.length} of ${items.length} employees`)}
        </span>
        {hasPermission('employees.create') && (
          <button className="btn primary ui-toolbar-end" onClick={() => { setEditing(null); setShowForm(true); }}>
            {tr('+ موظف جديد', '+ New Employee')}
          </button>
        )}
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text={tr('لا يوجد موظفون بعد', 'No employees yet')} />}
        {!list.loading && items.length > 0 && visible.length === 0 && (
          <Empty text={tr('لا موظفون مطابقون لبحثك — جرّب كلمة أخرى أو امسح البحث والفلترة', 'No employees match your search — try another word or clear the search and filters')} />
        )}
        {visible.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('الموظف', 'Employee')}</th>
                  <th>{tr('الهاتف', 'Phone')}</th>
                  <th>{tr('الفرع', 'Branch')}</th>
                  <th>{tr('الوظيفة', 'Job Title')}</th>
                  <th>{tr('الرقم الوظيفي', 'Employee #')}</th>
                  <th>{tr('حالة الحساب', 'Account Status')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((emp) => {
                  const u = userById.get(emp.user_id);
                  const blocked = isProtectedFromViewer(u, viewer)
                    || isProtectedFromViewer({ user_id: emp.user_id, is_protected: emp.is_protected }, viewer);
                  return (
                    <tr key={emp.id}>
                      <td>{u?.full_name || tr('مستخدم غير معروف', 'Unknown User')}<ProtectedBadge target={u?.is_protected !== undefined ? u : emp} /></td>
                      <td dir="ltr" style={{ textAlign: alignStart }}>{u?.phone || '—'}</td>
                      <td>{branchById.get(emp.branch_id)?.name || (emp.branch_id ? tr('فرع غير معروف', 'Unknown Branch') : '—')}</td>
                      <td>{emp.job?.name || '—'}</td>
                      <td>{emp.employee_number || '—'}</td>
                      <td>{u ? <span className={`badge ${statusBadgeClass(u.status)}`}>{label(USER_STATUSES, u.status, lang)}</span> : '—'}</td>
                      <td>
                        <div className="btn-row">
                          {u && <button className="btn small" onClick={() => setDetailUser(u)}>{tr('تفاصيل', 'Details')}</button>}
                          {hasPermission('employees.edit') && (
                            <ProtectedAction blocked={blocked}>
                              <button className="btn small" disabled={blocked} title={blocked ? protectedMessage(tr) : undefined} onClick={() => { setEditing(emp); setShowForm(true); }}>
                                {tr('تعديل ملف الموظف', 'Edit Profile')}
                              </button>
                            </ProtectedAction>
                          )}
                          {u && canEditUsers && (
                            <ProtectedAction blocked={blocked}>
                              <button className="btn small" disabled={blocked} title={blocked ? protectedMessage(tr) : undefined} onClick={() => setEditUser(u)}>{tr('تعديل الحساب', 'Edit Account')}</button>
                            </ProtectedAction>
                          )}
                          {u && canManagePermissions && (
                            <ProtectedAction blocked={blocked}>
                              <button className="btn small" disabled={blocked} title={blocked ? protectedMessage(tr) : undefined} onClick={() => setPermUser(u)}>{tr('الصلاحيات', 'Permissions')}</button>
                            </ProtectedAction>
                          )}
                          {u && canActivateUsers && (u.status !== 'active'
                            ? (
                              <ProtectedAction blocked={blocked}>
                                <button className="btn small teal" disabled={!!busyKey || blocked} title={blocked ? protectedMessage(tr) : undefined} onClick={() => act(`activate-${u.id}`, () => usersApi.activate(u.id), tr(`تم تفعيل حساب ${u.full_name}`, `Activated account for ${u.full_name}`))}>{busyKey === `activate-${u.id}` ? tr('جارٍ التفعيل…', 'Activating…') : tr('تفعيل الحساب', 'Activate')}</button>
                              </ProtectedAction>
                            )
                            : (
                              <ProtectedAction blocked={blocked}>
                                <button className="btn small danger" disabled={!!busyKey || blocked} title={blocked ? protectedMessage(tr) : undefined} onClick={() => act(`suspend-${u.id}`, () => usersApi.suspend(u.id), tr(`تم إيقاف حساب ${u.full_name}`, `Suspended account for ${u.full_name}`))}>{busyKey === `suspend-${u.id}` ? tr('جارٍ الإيقاف…', 'Suspending…') : tr('إيقاف الحساب', 'Suspend')}</button>
                              </ProtectedAction>
                            ))}
                          {hasPermission('employees.delete') && (
                          <ProtectedAction blocked={blocked}>
                            <button className="btn small danger" disabled={!!busyKey || blocked} title={blocked ? protectedMessage(tr) : undefined} onClick={() => remove(emp, blocked)}>
                              {busyKey === `delete-${emp.id}` ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}
                            </button>
                          </ProtectedAction>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="page-sub" style={{ marginTop: 18 }}>
        {tr('تُدار المسميات الوظيفية من ', 'Job titles are managed on the ')}
        <a href="#/admin/jobs">{tr('صفحة الوظائف', 'Jobs page')}</a>
        {tr(' — وتظهر هنا في نموذج الموظف.', ' — and appear in the employee form.')}
      </div>

      {detailUser && (
        <UserDetailModal
          userId={detailUser.id}
          cities={pageOf(cities.data).items}
          districts={pageOf(districts.data).items}
          onClose={() => setDetailUser(null)}
          onChanged={() => { users.reload(); list.reload(); }}
          onEdit={(u) => { setDetailUser(null); setEditUser(u); }}
        />
      )}
      {editUser && (
        <EditUserModal
          user={editUser}
          cities={pageOf(cities.data).items}
          onClose={() => setEditUser(null)}
          onDone={(msg) => { setEditUser(null); setNotice(msg || tr('تم تحديث الحساب بنجاح', 'Account updated')); users.reload(); list.reload(); }}
        />
      )}
      {permUser && (
        <UserPermissionsModal
          user={permUser}
          onClose={() => setPermUser(null)}
          onDone={(msg) => { setPermUser(null); setNotice(msg); }}
        />
      )}
      {showForm && (
        <EmployeeFormModal
          employee={editing}
          targetUser={editing ? userById.get(editing.user_id) : null}
          users={pageOf(users.data).items}
          branches={pageOf(branches.data).items}
          jobs={jobItems}
          onClose={() => setShowForm(false)}
          onDone={() => {
            setShowForm(false);
            setNotice(editing ? tr('تم تحديث الموظف', 'Employee updated') : tr('تم إنشاء ملف الموظف', 'Employee profile created'));
            list.reload(); users.reload();
          }}
        />
      )}
    </div>
  );
}

function EmployeeFormModal({ employee, targetUser, users, branches, jobs, onClose, onDone }) {
  const { lang, tr } = useLang();
  const { user: viewer, canManageUserProtection } = useAuth();
  const isEdit = !!employee;
  // «حماية هذا المستخدم»: only an admin with an explicit
  // permissions.manage grant sees/toggles it (on and off). For
  // everyone else — including the employee themself — it is absent.
  const showProtection = isEdit && canManageUserProtection;
  const blocked = isEdit && (isProtectedFromViewer(targetUser, viewer)
    || isProtectedFromViewer({ user_id: employee.user_id, is_protected: employee.is_protected }, viewer));
  // Two modes in one form (Ahmed, 2026-12-17): pick an existing user
  // account, or enter a new person's data here and create the account
  // + employee profile in one step — no trip to the Users page.
  const [mode, setMode] = useState('existing');
  const [initialForm] = useState(() => ({
    user_id: employee?.user_id || '',
    branch_id: employee?.branch_id || '',
    job_id: employee?.job_id || '',
    employee_number: employee?.employee_number || '',
    full_name: '', phone: '', password: '', password_confirmation: '',
    gender: '', identity_type: 'national_id', identity_number: '',
    identity_expiry_date: '',
    is_protected: isProtectedUser(targetUser) || isProtectedUser(employee),
  }));
  const [form, setForm] = useState(initialForm);
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  // Grey until ready: edit = something changed; create = required
  // fields of the chosen mode filled (identity photos stay optional
  // here, exactly as the form marks them).
  const dirty = changed(initialForm, form) || !!front || !!back;
  const protectionChanged = showProtection
    && !!form.is_protected !== !!initialForm.is_protected;
  // Same refused-protection surfacing as the user edit modal: the
  // server's exact Arabic explanation under the switch, extracted
  // from the 422 field errors / banner state (see Users.jsx).
  const protectionError = protectionRefusalMessage({
    message: error?.message, errors, payload: error?.payload,
  });
  const canSave = isEdit
    ? dirty && (!blocked || protectionChanged)
    : mode === 'existing'
      ? filled(form.user_id, form.branch_id, form.job_id)
      : filled(form.full_name, form.phone, form.password, form.password_confirmation,
        form.gender, form.identity_number, form.identity_expiry_date, form.branch_id, form.job_id);

  const submit = async (e) => {
    e.preventDefault();
    // A protected employee's profile stays locked for everyone else,
    // but an eligible admin may still stop (or start) protection
    // through the dedicated endpoint.
    if (busy || (blocked && !protectionChanged)) return;
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      if (isEdit) {
        if (!blocked) {
          await employeesApi.update(employee.id, {
            branch_id: Number(form.branch_id),
            job_id: Number(form.job_id),
            employee_number: form.employee_number || null,
          });
        }
        // Protection lives on the user account and flips only
        // through its dedicated endpoint, only when it changed and
        // only for an eligible admin (protectionChanged implies it).
        if (protectionChanged) {
          await usersApi.setProtection(employee.user_id, !!form.is_protected);
        }
      } else if (mode === 'existing') {
        await employeesApi.create({
          user_id: Number(form.user_id),
          branch_id: Number(form.branch_id),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
      } else {
        if (form.password !== form.password_confirmation) {
          setErrors({ password_confirmation: [tr('تأكيد كلمة المرور غير متطابق', 'Password confirmation does not match')] });
          setBusy(false);
          return;
        }
        const uploaded = await uploadIdentityPairDirect({ front, back }, api);
        const fields = ['full_name', 'phone', 'password', 'gender', 'identity_type', 'identity_number',
          'identity_expiry_date', 'branch_id', 'job_id', 'employee_number'];
        if (uploaded.direct) {
          const body = {};
          fields.forEach((k) => { if (form[k] !== '' && form[k] != null) body[k] = form[k]; });
          if (uploaded.frontPath) body.identity_front_image = uploaded.frontPath;
          if (uploaded.backPath) body.identity_back_image = uploaded.backPath;
          await employeesApi.createWithAccount(body);
        } else {
          const fd = new FormData();
          fields.forEach((k) => { if (form[k] !== '' && form[k] != null) fd.append(k, form[k]); });
          if (front) fd.append('identity_front_image', front);
          if (back) fd.append('identity_back_image', back);
          await employeesApi.createWithAccount(fd);
        }
      }
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  const employeeUsers = users.filter((u) => ['employee', 'branch_manager', 'warehouse_keeper', 'courier', 'driver'].includes(u.role)
    && !isProtectedFromViewer(u, viewer));
  const chosenJob = jobs.find((j) => String(j.id) === String(form.job_id));
  // Plain words for what the chosen job means in the system — the job
  // is the source of truth for where this person appears and works.
  const jobNote = (() => {
    const name = (chosenJob?.name || '').replace(/[ً-ٰٟـ]/g, '').trim();
    if (name === 'موصل' || name === 'مندوب' || name === 'مندوب توصيل') {
      return tr('بهذه الوظيفة سيظهر الموظف في صفحة «الموصلون — إسناد الشحنات» في فرعه، ويستخدم تطبيق الموصّل.',
        'With this job the employee appears on the courier assignment page of his branch and uses the courier app.');
    }
    if (name === 'سائق') {
      return tr('بهذه الوظيفة سيظهر الموظف في قائمة سائقي الرحلات في فرعه، ويستخدم تطبيق السائق.',
        'With this job the employee appears in the trip drivers list of his branch and uses the driver app.');
    }
    if (name === 'أمين مخزن' || name === 'امين مخزن') {
      return tr('بهذه الوظيفة سيعمل الموظف على واجهة المخزن الخاصة بفرعه.',
        'With this job the employee works on the warehouse interface of his branch.');
    }
    if (name === 'مدير فرع') {
      return tr('بهذه الوظيفة سيصبح الموظف مديراً للفرع المختار.',
        'With this job the employee becomes the manager of the chosen branch.');
    }
    return null;
  })();

  return (
    <Modal
      title={isEdit ? tr('تعديل موظف', 'Edit Employee') : tr('موظف جديد', 'New Employee')}
      subtitle={isEdit
        ? tr('تعديل فرع الموظف ووظيفته ورقمه الوظيفي', 'Change the employee branch, job, and employee number')
        : tr('إضافة موظف جديد وربطه بفرعه ووظيفته', 'Add a new employee and link him to his branch and job')}
      icon={<UserPlus size={22} className="emp-modal-icon" aria-hidden="true" />}
      className="emp-modal"
      onClose={onClose}
      wide
    >
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        {blocked && <div className="alert error">{protectedMessage(tr)}</div>}
        <fieldset disabled={blocked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {!isEdit && (
          <div className="ui-segmented emp-segmented" role="tablist" aria-label={tr('طريقة إضافة الموظف', 'How to add the employee')}>
            <button type="button" role="tab" aria-selected={mode === 'existing'}
              className={mode === 'existing' ? 'active' : ''} onClick={() => setMode('existing')}>
              {tr('اختيار حساب مستخدم موجود', 'Pick an existing account')}
            </button>
            <button type="button" role="tab" aria-selected={mode === 'new'}
              className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}>
              {tr('إدخال بيانات مستخدم جديد', 'Enter a new user')}
            </button>
          </div>
        )}
        {(isEdit || mode === 'existing') && (
          <>
            <h3 className="ui-form-section emp-section"><span>{tr('الموظف والفرع والوظيفة', 'Employee, Branch & Job')}</span></h3>
            <div className="form-grid emp-grid-3">
              {!isEdit && (
                <Field label={tr('حساب المستخدم', 'User Account')} name="user_id" errors={errors}>
                  <Select
                    name="user_id"
                    value={form.user_id}
                    onChange={set('user_id')}
                    placeholder={tr('اختر الحساب…', 'Select account…')}
                    options={optionsFromList(employeeUsers, 'id', (u) => `${u.full_name} — ${u.phone}`)}
                  />
                </Field>
              )}
              <Field label={tr('الفرع', 'Branch')} name="branch_id" errors={errors}>
                <Select
                  name="branch_id"
                  value={form.branch_id}
                  onChange={set('branch_id')}
                  placeholder={tr('اختر الفرع…', 'Select branch…')}
                  options={optionsFromList(branches, 'id', (b) => b.name)}
                />
              </Field>
              <Field label={tr('الوظيفة', 'Job Title')} name="job_id" errors={errors}>
                <Select
                  name="job_id"
                  value={form.job_id}
                  onChange={set('job_id')}
                  placeholder={tr('اختر الوظيفة', 'Select job title')}
                  options={optionsFromList(jobs, 'id', (j) => j.name)}
                />
              </Field>
              <Field label={tr('الرقم الوظيفي (اختياري)', 'Employee Number (Optional)')} name="employee_number" errors={errors}>
                <input name="employee_number" value={form.employee_number} onChange={set('employee_number')}
                  placeholder={tr('مثال: EMP-102', 'e.g. EMP-102')} />
              </Field>
            </div>
            {jobNote && <p className="emp-job-note" role="status">{jobNote}</p>}
          </>
        )}
        {!isEdit && mode === 'new' && (
          <>
            <h3 className="ui-form-section emp-section"><span>{tr('البيانات الشخصية والوظيفة', 'Personal Details & Job')}</span></h3>
            <div className="form-grid emp-grid-3">
              <Field label={tr('الاسم الكامل', 'Full Name')} name="full_name" errors={errors}>
                <input name="full_name" value={form.full_name} onChange={set('full_name')} required
                  placeholder={tr('أدخل الاسم الرباعي', 'Enter the full name')} autoComplete="name" />
              </Field>
              <Field label={tr('رقم الهاتف', 'Phone')} name="phone" errors={errors}>
                <input name="phone" value={form.phone} onChange={set('phone')} required
                  placeholder="77xxxxxxx" inputMode="tel" autoComplete="tel" dir="ltr" style={{ textAlign: 'right' }} />
              </Field>
              <Field label={tr('الجنس', 'Gender')} name="gender" errors={errors}>
                <Select name="gender" value={form.gender} onChange={set('gender')} required placeholder={tr('اختر الجنس', 'Select gender')}
                  options={Object.entries(GENDERS).map(([value, lbl]) => ({ value, label: label(GENDERS, value, lang) || lbl }))} />
              </Field>
              <Field label={tr('الفرع', 'Branch')} name="branch_id" errors={errors}>
                <Select
                  name="branch_id"
                  value={form.branch_id}
                  onChange={set('branch_id')}
                  placeholder={tr('اختر الفرع…', 'Select branch…')}
                  options={optionsFromList(branches, 'id', (b) => b.name)}
                />
              </Field>
              <Field label={tr('الوظيفة', 'Job Title')} name="job_id" errors={errors}>
                <Select
                  name="job_id"
                  value={form.job_id}
                  onChange={set('job_id')}
                  placeholder={tr('اختر الوظيفة', 'Select job title')}
                  options={optionsFromList(jobs, 'id', (j) => j.name)}
                />
              </Field>
              <Field label={tr('الرقم الوظيفي (اختياري)', 'Employee Number (Optional)')} name="employee_number" errors={errors}>
                <input name="employee_number" value={form.employee_number} onChange={set('employee_number')}
                  placeholder={tr('مثال: EMP-102', 'e.g. EMP-102')} />
              </Field>
            </div>
            {jobNote && <p className="emp-job-note" role="status">{jobNote}</p>}
            <div className="form-grid emp-grid-2">
              <Field label={tr('كلمة المرور', 'Password')} name="password" errors={errors}>
                <PasswordInput name="password" value={form.password} onChange={set('password')} autoComplete="new-password" required placeholder="••••••••" />
              </Field>
              <Field label={tr('تأكيد كلمة المرور', 'Confirm Password')} name="password_confirmation" errors={errors}
                hint={form.password_confirmation && form.password !== form.password_confirmation
                  ? tr('تأكيد كلمة المرور غير متطابق مع كلمة المرور', 'Password confirmation does not match the password')
                  : undefined}>
                <PasswordInput name="password_confirmation" value={form.password_confirmation} onChange={set('password_confirmation')} autoComplete="new-password" required placeholder="••••••••" />
              </Field>
            </div>
            <h3 className="ui-form-section emp-section"><span>{tr('بيانات الهوية والوثائق', 'Identity & Documents')}</span></h3>
            <div className="form-grid emp-grid-3">
              <Field label={tr('تاريخ انتهاء الهوية', 'ID Expiry Date')} name="identity_expiry_date" errors={errors}>
                <DatePicker name="identity_expiry_date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} required />
              </Field>
              <Field label={tr('رقم الهوية', 'ID Number')} name="identity_number" errors={errors}>
                <input name="identity_number" value={form.identity_number} onChange={set('identity_number')} required
                  placeholder={tr('أدخل رقم الهوية', 'Enter the ID number')} inputMode="numeric" />
              </Field>
              <Field label={tr('نوع الهوية', 'ID Type')} name="identity_type" errors={errors}>
                <Select name="identity_type" value={form.identity_type} onChange={set('identity_type')}
                  options={Object.entries(IDENTITY_TYPES).map(([value, lbl]) => ({ value, label: label(IDENTITY_TYPES, value, lang) || lbl }))} />
              </Field>
            </div>
            <div className="form-grid emp-grid-2">
              <Field label={tr('صورة الهوية (الوجه الخلفي)', 'ID Photo (Back)')} name="identity_back_image" errors={errors}>
                <IdentityUpload name="identity_back_image" file={back} onChange={setBack} />
              </Field>
              <Field label={tr('صورة الهوية (الوجه الأمامي)', 'ID Photo (Front)')} name="identity_front_image" errors={errors}>
                <IdentityUpload name="identity_front_image" file={front} onChange={setFront} />
              </Field>
            </div>
          </>
        )}
        </fieldset>
        {showProtection && (
          <ProtectionSwitch
            checked={form.is_protected}
            disabled={busy}
            error={protectionError}
            onChange={(v) => setForm((f) => ({ ...f, is_protected: v }))}
          />
        )}
        <div className="btn-row ui-form-actions emp-footer">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy
              ? tr('جارٍ الحفظ…', 'Saving…')
              : isEdit
                ? tr('حفظ التعديلات', 'Save Changes')
                : <>{tr('إنشاء الموظف', 'Create Employee')} <UserPlus size={17} aria-hidden="true" /></>}
          </button>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>{tr('إلغاء', 'Cancel')}</button>
          {isEdit && dirty && <span className="badge">{tr('تعديلات غير محفوظة', 'Unsaved changes')}</span>}
          {!isEdit && !busy && !canSave && (
            <span className="hint">
              {mode === 'existing'
                ? tr('اختر حساب المستخدم والفرع والوظيفة أولاً لإنشاء الموظف.', 'Pick the account, branch, and job first to create the employee.')
                : tr('أكمل الحقول المطلوبة أولاً لإنشاء الموظف.', 'Complete the required fields first to create the employee.')}
            </span>
          )}
        </div>
      </form>
    </Modal>
  );
}
