import { api } from '../api/client';
import { uploadIdentityPairDirect } from '../utils/directUpload';
import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeesApi, fetchAllDistricts, jobsApi, locationsApi, usersApi } from '../api/endpoints';
import { UserPermissionsModal } from './UserPermissions';
import { EditUserModal, UserDetailModal } from './Users';
import { GENDERS, IDENTITY_TYPES, USER_STATUSES, label, statusBadgeClass } from '../utils/labels';
import { DatePicker, IdentityUpload, PasswordInput } from '../components/fields';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFromList } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { changed, filled } from '../utils/formState';

export default function Employees() {
  const { lang, tr } = useLang();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [editUser, setEditUser] = useState(null);
  const [permUser, setPermUser] = useState(null);
  const [busyKey, setBusyKey] = useState(null);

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

  const act = async (key, fn, msg) => {
    if (busyKey) return;
    setBusyKey(key);
    setActionError(null);
    try { await fn(); setNotice(msg); users.reload(); list.reload(); }
    catch (err) { setActionError(err); }
    finally { setBusyKey(null); }
  };

  const remove = async (emp) => {
    if (busyKey) return;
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
        <button className="btn primary" onClick={() => { setEditing(null); setShowForm(true); }}>
          {tr('+ موظف جديد', '+ New Employee')}
        </button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text={tr('لا يوجد موظفون بعد', 'No employees yet')} />}
        {items.length > 0 && (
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
                {items.map((emp) => {
                  const u = userById.get(emp.user_id);
                  return (
                    <tr key={emp.id}>
                      <td>{u?.full_name || tr('مستخدم غير معروف', 'Unknown User')}</td>
                      <td dir="ltr" style={{ textAlign: alignStart }}>{u?.phone || '—'}</td>
                      <td>{branchById.get(emp.branch_id)?.name || (emp.branch_id ? tr('فرع غير معروف', 'Unknown Branch') : '—')}</td>
                      <td>{emp.job?.name || '—'}</td>
                      <td>{emp.employee_number || '—'}</td>
                      <td>{u ? <span className={`badge ${statusBadgeClass(u.status)}`}>{label(USER_STATUSES, u.status, lang)}</span> : '—'}</td>
                      <td>
                        <div className="btn-row">
                          {u && <button className="btn small" onClick={() => setDetailUser(u)}>{tr('تفاصيل', 'Details')}</button>}
                          <button className="btn small" onClick={() => { setEditing(emp); setShowForm(true); }}>
                            {tr('تعديل ملف الموظف', 'Edit Profile')}
                          </button>
                          {u && <button className="btn small" onClick={() => setEditUser(u)}>{tr('تعديل الحساب', 'Edit Account')}</button>}
                          {u && <button className="btn small" onClick={() => setPermUser(u)}>{tr('الصلاحيات', 'Permissions')}</button>}
                          {u && (u.status !== 'active'
                            ? <button className="btn small teal" disabled={!!busyKey} onClick={() => act(`activate-${u.id}`, () => usersApi.activate(u.id), tr(`تم تفعيل حساب ${u.full_name}`, `Activated account for ${u.full_name}`))}>{busyKey === `activate-${u.id}` ? tr('جارٍ التفعيل…', 'Activating…') : tr('تفعيل الحساب', 'Activate')}</button>
                            : <button className="btn small danger" disabled={!!busyKey} onClick={() => act(`suspend-${u.id}`, () => usersApi.suspend(u.id), tr(`تم إيقاف حساب ${u.full_name}`, `Suspended account for ${u.full_name}`))}>{busyKey === `suspend-${u.id}` ? tr('جارٍ الإيقاف…', 'Suspending…') : tr('إيقاف الحساب', 'Suspend')}</button>)}
                          <button className="btn small danger" disabled={!!busyKey} onClick={() => remove(emp)}>
                            {busyKey === `delete-${emp.id}` ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}
                          </button>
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

function EmployeeFormModal({ employee, users, branches, jobs, onClose, onDone }) {
  const { lang, tr } = useLang();
  const isEdit = !!employee;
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
  const canSave = isEdit
    ? dirty
    : mode === 'existing'
      ? filled(form.user_id, form.branch_id, form.job_id)
      : filled(form.full_name, form.phone, form.password, form.password_confirmation,
        form.gender, form.identity_number, form.identity_expiry_date, form.branch_id, form.job_id);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      if (isEdit) {
        await employeesApi.update(employee.id, {
          branch_id: Number(form.branch_id),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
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

  const employeeUsers = users.filter((u) => u.role === 'employee' || u.role === 'branch_manager' || u.role === 'warehouse_keeper');

  return (
    <Modal title={isEdit ? tr('تعديل موظف', 'Edit Employee') : tr('موظف جديد', 'New Employee')} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        {!isEdit && (
          <div className="btn-row" style={{ marginBottom: 12 }}>
            <button type="button" className={`btn small${mode === 'existing' ? ' primary' : ''}`} onClick={() => setMode('existing')}>
              {tr('اختيار حساب مستخدم موجود', 'Pick an existing account')}
            </button>
            <button type="button" className={`btn small${mode === 'new' ? ' primary' : ''}`} onClick={() => setMode('new')}>
              {tr('إدخال بيانات مستخدم جديد', 'Enter a new user')}
            </button>
          </div>
        )}
        {!isEdit && mode === 'existing' && (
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
        {!isEdit && mode === 'new' && (
          <div className="form-grid">
            <Field label={tr('الاسم الكامل', 'Full Name')} name="full_name" errors={errors}>
              <input name="full_name" value={form.full_name} onChange={set('full_name')} required />
            </Field>
            <Field label={tr('رقم الهاتف', 'Phone')} name="phone" errors={errors}>
              <input name="phone" value={form.phone} onChange={set('phone')} required />
            </Field>
            <Field label={tr('كلمة المرور', 'Password')} name="password" errors={errors}>
              <PasswordInput name="password" value={form.password} onChange={set('password')} autoComplete="new-password" required />
            </Field>
            <Field label={tr('تأكيد كلمة المرور', 'Confirm Password')} name="password_confirmation" errors={errors}>
              <PasswordInput name="password_confirmation" value={form.password_confirmation} onChange={set('password_confirmation')} autoComplete="new-password" required />
            </Field>
            <Field label={tr('الجنس', 'Gender')} name="gender" errors={errors}>
              <Select name="gender" value={form.gender} onChange={set('gender')} required placeholder={tr('اختر الجنس', 'Select gender')}
                options={Object.entries(GENDERS).map(([value, lbl]) => ({ value, label: label(GENDERS, value, lang) || lbl }))} />
            </Field>
            <Field label={tr('نوع الهوية', 'ID Type')} name="identity_type" errors={errors}>
              <Select name="identity_type" value={form.identity_type} onChange={set('identity_type')}
                options={Object.entries(IDENTITY_TYPES).map(([value, lbl]) => ({ value, label: label(IDENTITY_TYPES, value, lang) || lbl }))} />
            </Field>
            <Field label={tr('رقم الهوية', 'ID Number')} name="identity_number" errors={errors}>
              <input name="identity_number" value={form.identity_number} onChange={set('identity_number')} required />
            </Field>
            <Field label={tr('تاريخ انتهاء الهوية', 'ID Expiry Date')} name="identity_expiry_date" errors={errors}>
              <DatePicker name="identity_expiry_date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} required />
            </Field>
            <Field label={tr('صورة الهوية (الوجه الأمامي)', 'ID Photo (Front)')} name="identity_front_image" errors={errors}>
              <IdentityUpload name="identity_front_image" file={front} onChange={setFront} />
            </Field>
            <Field label={tr('صورة الهوية (الوجه الخلفي)', 'ID Photo (Back)')} name="identity_back_image" errors={errors}>
              <IdentityUpload name="identity_back_image" file={back} onChange={setBack} />
            </Field>
          </div>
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
            placeholder={tr('اختر الوظيفة…', 'Select job title…')}
            options={optionsFromList(jobs, 'id', (j) => j.name)}
          />
        </Field>
        <Field label={tr('الرقم الوظيفي (اختياري)', 'Employee Number (Optional)')} name="employee_number" errors={errors}>
          <input name="employee_number" value={form.employee_number} onChange={set('employee_number')} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          {isEdit && dirty && <span className="badge">{tr('تعديلات غير محفوظة', 'Unsaved changes')}</span>}
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
