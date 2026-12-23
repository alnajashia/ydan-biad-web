import { api } from '../api/client';
import { uploadIdentityPairDirect } from '../../utils/directUpload';
import { useMemo, useState } from 'react';
import { Lock, UserPlus } from 'lucide-react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { authApi, employeesApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Field, Modal, Select, Spinner } from '../components/ui';
import { DatePicker, ImageUpload, PasswordInput } from '../components/inputs';
import { GENDERS, IDENTITY_TYPES, USER_STATUSES, fmtDate } from '../utils/labels';
import { filled } from '../../utils/formState';
import { useAuth } from '../auth/AuthContext';
import {
  PROTECTED_USER_MESSAGE_AR, isProtectedFromViewer, isProtectedUser,
} from '../../utils/permissions';
import { isSystemAdminEmployee, isSystemAdminJobName, normalizeJobName } from '../../utils/labels';
import { ShieldCheck } from 'lucide-react';

function ProtectedBadge({ target }) {
  // Protection is visible only to an admin with an explicit
  // permissions.manage grant; branch staff never see the badge
  // (and the API may omit is_protected for them entirely).
  const { canManageUserProtection } = useAuth();
  if (!canManageUserProtection || !isProtectedUser(target)) return null;
  return (
    <span className="badge amber" title={PROTECTED_USER_MESSAGE_AR} style={{ marginInlineStart: 8 }}>
      <ShieldCheck size={13} aria-hidden="true" /> محمي
    </span>
  );
}

// Branch-manager employee management (own branch only).
//
// Creation is ONE merged form like the admin user creation: full name,
// phone, password, gender, identity (type/number/expiry + front/back
// images) and a job dropdown — the backend creates the user account and
// the employee profile in the manager's own branch. The manager never
// sees or types a raw user/job id (Ahmed, 2026-12-17). Delete stays
// admin-only: no delete button here.
export default function BranchEmployees() {
  const { user: viewer, hasPermission } = useAuth();
  const { branch, branchName } = useMyBranch();
  const [showForm, setShowForm] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [noticeError, setNoticeError] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [jobFilter, setJobFilter] = useState('');

  // Every page of the branch roster, not just the first 100.
  // System admins are employees managed ONLY from the admin
  // Employees page (Ahmed, 2026-12-23): even if one is tied to
  // this branch he never appears in the branch manager's list.
  const list = useFetch(async () => {
    const all = [];
    let page = 1;
    for (;;) {
      const res = await employeesApi.list(page, 100);
      const rows = res.data || [];
      all.push(...rows);
      if (rows.length < 100 || all.length >= (res.meta?.total ?? all.length)) break;
      page += 1;
    }
    return { data: all.filter((emp) => !isSystemAdminEmployee(emp)) };
  });
  const { items } = pageOf(list.data);
  const jobNames = useMemo(
    () => [...new Set(items.map((e) => e.job?.name || e.job_name).filter(Boolean))],
    [items],
  );
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((emp) => {
      const job = emp.job?.name || emp.job_name || '';
      if (jobFilter && job !== jobFilter) return false;
      if (!q) return true;
      return [
        emp.user?.full_name || emp.full_name || emp.name,
        emp.user?.phone || emp.phone,
        job, emp.employee_number,
      ].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [items, search, jobFilter]);

  const resetPassword = async (emp) => {
    if (resetBusy || isProtectedFromViewer(emp?.user || emp, viewer)) return;
    const phone = emp.user?.phone || emp.phone;
    if (!phone) return;
    setResetBusy(true);
    try {
      await authApi.forgotPassword(phone);
      setNoticeError(false);
      setNotice('تم إنشاء رمز إعادة تعيين كلمة المرور للموظف');
    } catch {
      setNoticeError(true);
      setNotice('تعذّر إنشاء رمز إعادة التعيين — حاول مرة أخرى');
    } finally { setResetBusy(false); }
  };

  return (
    <div>
      <h1 className="page-title">الموظفون</h1>
      <div className="page-sub">
        موظفو فرعك فقط{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}.
      </div>

      {notice && <div className={`alert ${noticeError ? 'error' : 'ok'}`} role="status">{notice}</div>}
      <div className="toolbar ui-list-toolbar">
        <div className="field ui-search-field">
          <label htmlFor="employee-search">بحث</label>
          <input
            id="employee-search" type="search" value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو رقم الهاتف أو الرقم الوظيفي…"
          />
        </div>
        <div className="field">
          <label htmlFor="employee-job-filter">الوظيفة</label>
          <select id="employee-job-filter" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
            <option value="">كل الوظائف</option>
            {jobNames.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
        </div>
        {(search || jobFilter) && (
          <button type="button" className="btn" onClick={() => { setSearch(''); setJobFilter(''); }}>
            مسح البحث والفلترة
          </button>
        )}
        <span className="hint" role="status">{visible.length} من {items.length} موظف</span>
        {hasPermission('employees.create') && <button className="btn primary ui-toolbar-end" onClick={() => setShowForm(true)}>+ موظف جديد</button>}
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا يوجد موظفون في فرعك بعد — أضف أول موظف من زر «موظف جديد»" />}
        {!list.loading && items.length > 0 && visible.length === 0 && (
          <Empty text="لا موظفون مطابقون لبحثك — جرّب كلمة أخرى أو امسح البحث والفلترة" />
        )}
        {visible.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>الاسم</th><th>رقم الهاتف</th><th>الوظيفة</th><th>الفرع</th><th>الرقم الوظيفي</th><th>حالة الحساب</th><th>إجراءات</th></tr></thead>
              <tbody>
                {visible.map((emp) => {
                  const blocked = isProtectedFromViewer(emp.user || emp, viewer)
                    || isProtectedFromViewer({ user_id: emp.user_id, is_protected: emp.is_protected }, viewer);
                  return (
                  <tr key={emp.id}>
                    <td>{emp.user?.full_name || emp.full_name || emp.name || '—'}<ProtectedBadge target={emp.user || emp} /></td>
                    <td dir="ltr">{emp.user?.phone || emp.phone || '—'}</td>
                    <td>{emp.job?.name || emp.job_name || '—'}</td>
                    <td>{emp.branch?.name || branch?.name || '—'}</td>
                    <td>{emp.employee_number || '—'}</td>
                    <td>
                      <span className={`badge ${emp.user?.status === 'active' ? 'green' : 'gray'}`}>
                        {USER_STATUSES[emp.user?.status] || '—'}
                      </span>
                    </td>
                    <td>
                      {!blocked && hasPermission('employees.view') && <button className="btn small" onClick={() => setViewing(emp)}>عرض</button>}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <EmployeeFormModal
          branchName={branchName}
          onClose={() => setShowForm(false)}
          onDone={() => { setShowForm(false); setNoticeError(false); setNotice('تم إنشاء الموظف'); list.reload(); }}
        />
      )}
      {viewing && (
        <Modal title="بيانات الموظف" onClose={() => setViewing(null)}>
          {(isProtectedFromViewer(viewing.user || viewing, viewer)
            || isProtectedFromViewer({ user_id: viewing.user_id, is_protected: viewing.is_protected }, viewer)) ? (
            <div className="btn-row">
              <button type="button" className="btn" onClick={() => setViewing(null)}>إغلاق</button>
            </div>
          ) : (<>
          <dl className="detail-list">
            <dt>الاسم</dt><dd>{viewing.user?.full_name || viewing.full_name || viewing.name || '—'}<ProtectedBadge target={viewing.user || viewing} /></dd>
            <dt>رقم الهاتف</dt><dd dir="ltr">{viewing.user?.phone || viewing.phone || '—'}</dd>
            <dt>الوظيفة</dt><dd>{viewing.job?.name || viewing.job_name || '—'}</dd>
            <dt>الفرع</dt><dd>{viewing.branch?.name || branchName || '—'}</dd>
            <dt>الرقم الوظيفي</dt><dd>{viewing.employee_number || '—'}</dd>
            <dt>الجنس</dt><dd>{GENDERS[viewing.user?.gender] || '—'}</dd>
            <dt>حالة الحساب</dt><dd>{USER_STATUSES[viewing.user?.status] || '—'}</dd>
            <dt>نوع الهوية</dt><dd>{IDENTITY_TYPES[viewing.user?.identity_type] || '—'}</dd>
            <dt>رقم الهوية</dt><dd dir="ltr">{viewing.user?.identity_number || '—'}</dd>
            <dt>تاريخ انتهاء الهوية</dt><dd>{viewing.user?.identity_expiry_date ? fmtDate(viewing.user.identity_expiry_date) : '—'}</dd>
          </dl>
          <p className="fy-text-secondary" style={{ fontSize: '0.85rem' }}>
            بيانات الموظف للعرض فقط؛ تعديلها من صلاحيات مدير النظام.
          </p>
          {hasPermission('users.edit') && (
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button className="btn" disabled={resetBusy} onClick={() => resetPassword(viewing)}>{resetBusy ? 'جارٍ الإرسال…' : 'إعادة تعيين كلمة المرور'}</button>
            </div>
          )}
          </>)}
        </Modal>
      )}
    </div>
  );
}

function EmployeeFormModal({ branchName, onClose, onDone }) {
  const { user: viewer } = useAuth();
  const isEdit = false;
  // Two modes in one form (Ahmed, 2026-12-17): pick an existing user
  // account, or enter a new person's data here. Jobs offered exclude
  // «مدير فرع» — a manager adds keeper/driver/courier/branch staff only.
  const [mode, setMode] = useState('new');
  const [existingUserId, setExistingUserId] = useState('');
  const availableFetch = useFetch(() => employeesApi.availableUsers());
  const availableUsers = (availableFetch.data?.users || [])
    .filter((u) => u.role !== 'admin' && u.role !== 'customer'
      && !isProtectedFromViewer(u, viewer));
  const user = {};
  const [form, setForm] = useState({
    full_name: user.full_name || user.name || '',
    phone: user.phone || '',
    password: '',
    password_confirmation: '',
    gender: user.gender || '',
    identity_type: user.identity_type || 'national_id',
    identity_number: user.identity_number || '',
    identity_expiry_date: (user.identity_expiry_date || '').slice(0, 10),
    job_id: '',
    employee_number: '',
  });
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const jobsFetch = useFetch(() => employeesApi.jobs());
  // «مدير نظام» and «مدير فرع» are never offered here, whatever the
  // jobs endpoint returns: a branch manager adds keeper/driver/
  // courier/branch staff only, and creating a system admin is a
  // system admin's alone (from the admin Employees page).
  const jobs = (pageOf(jobsFetch.data).items.length
    ? pageOf(jobsFetch.data).items
    : (jobsFetch.data?.jobs || jobsFetch.data?.data || []))
    .filter((j) => !isSystemAdminJobName(j.name)
      && normalizeJobName(j.name) !== normalizeJobName('مدير فرع'));

  // Grey until the chosen mode's required fields are filled
  // (identity photos stay optional, exactly as the form marks them).
  const canSave = mode === 'existing'
    ? filled(existingUserId, form.job_id)
    : filled(form.full_name, form.phone, form.password, form.password_confirmation,
      form.gender, form.job_id, form.identity_number, form.identity_expiry_date);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (mode === 'existing') {
      setBusy(true);
      setError(null);
      setErrors(null);
      try {
        await employeesApi.createExisting({
          user_id: Number(existingUserId),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
        onDone();
      } catch (err) {
        setErrors(err.errors || null);
        setError(err.errors ? null : err);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (form.password !== form.password_confirmation) {
      setErrors({ password_confirmation: ['تأكيد كلمة المرور غير متطابق'] });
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
        Object.entries(form).forEach(([k, v]) => {
          if (k === 'password_confirmation') return;
          if (v !== '' && v !== null && v !== undefined) payload[k] = v;
        });
        if (uploaded.frontPath) payload.identity_front_image = uploaded.frontPath;
        if (uploaded.backPath) payload.identity_back_image = uploaded.backPath;
      } else {
        payload = new FormData();
        Object.entries(form).forEach(([k, v]) => {
          if (k === 'password_confirmation') return;
          if (v !== '' && v !== null && v !== undefined) payload.append(k, v);
        });
        if (front) payload.append('identity_front_image', front);
        if (back) payload.append('identity_back_image', back);
      }
      await employeesApi.create(payload);
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isEdit ? 'تعديل موظف' : 'موظف جديد'} onClose={onClose} wide
      className="emp-modal" icon={<UserPlus size={22} className="emp-modal-icon" aria-hidden="true" />}
      subtitle={`إضافة موظف جديد لفرع ${branchName || 'فرعك'}`}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <ErrorBox error={jobsFetch.error} onRetry={jobsFetch.reload} />
        <div className="ui-segmented emp-segmented" role="tablist" aria-label="طريقة إضافة الموظف">
          <button type="button" role="tab" aria-selected={mode === 'existing'}
            className={mode === 'existing' ? 'active' : ''} onClick={() => setMode('existing')}>
            اختيار حساب مستخدم موجود
          </button>
          <button type="button" role="tab" aria-selected={mode === 'new'}
            className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}>
            إدخال بيانات مستخدم جديد
          </button>
        </div>
        {mode === 'existing' && (
          <div className="form-grid emp-grid-3">
            <Field label="حساب المستخدم" name="user_id" errors={errors}>
              <Select name="user_id" value={existingUserId} onChange={(e) => setExistingUserId(e.target.value)}
                placeholder="اختر الحساب…"
                options={availableUsers.map((u) => ({ value: u.id, label: `${u.full_name} — ${u.phone}` }))} />
            </Field>
            <Field label="الوظيفة" name="job_id" errors={errors}>
              <Select name="job_id" value={form.job_id} onChange={set('job_id')} placeholder="اختر الوظيفة"
                options={jobs.map((j) => ({ value: j.id, label: j.name }))} />
            </Field>
            <Field label="الفرع" name="branch" errors={errors}>
              <div className="emp-locked-field">
                <input name="branch" value={branchName || 'فرعك'} readOnly />
                <Lock size={16} aria-hidden="true" />
              </div>
            </Field>
            <Field label="الرقم الوظيفي (اختياري)" name="employee_number" errors={errors}>
              <input name="employee_number" value={form.employee_number} onChange={set('employee_number')} />
            </Field>
          </div>
        )}
        {mode === 'new' && (
        <>
        <h3 className="ui-form-section emp-section"><span>البيانات الشخصية والوظيفة</span></h3>
        <div className="form-grid emp-grid-3">
          <Field label="الاسم الكامل" name="full_name" errors={errors}>
            <input name="full_name" value={form.full_name} onChange={set('full_name')} required
              placeholder="أدخل الاسم الرباعي" autoComplete="name" />
          </Field>
          <Field label="رقم الهاتف" name="phone" errors={errors}>
            <input name="phone" value={form.phone} onChange={set('phone')} required
              placeholder="77xxxxxxx" inputMode="tel" autoComplete="tel" dir="ltr" style={{ textAlign: 'right' }} />
          </Field>
          <Field label="الجنس" name="gender" errors={errors}>
            <Select name="gender" value={form.gender} onChange={set('gender')} required placeholder="اختر الجنس"
              options={Object.entries(GENDERS).map(([value, lbl]) => ({ value, label: lbl }))} />
          </Field>
          <Field label="الوظيفة" name="job_id" errors={errors}>
            <Select name="job_id" value={form.job_id} onChange={set('job_id')} placeholder="اختر الوظيفة"
              options={jobs.map((j) => ({ value: j.id, label: j.name }))} />
          </Field>
          <Field label="الرقم الوظيفي (اختياري)" name="employee_number" errors={errors}>
            <input name="employee_number" value={form.employee_number} onChange={set('employee_number')} placeholder="مثال: EMP-102" />
          </Field>
          <Field label="الفرع" name="branch" errors={errors}>
            <div className="emp-locked-field">
              <input name="branch" value={branchName || 'فرعك'} readOnly />
              <Lock size={16} aria-hidden="true" />
            </div>
          </Field>
        </div>
        <div className="form-grid emp-grid-2">
          <Field label={isEdit ? 'كلمة المرور (اتركها فارغة للإبقاء عليها)' : 'كلمة المرور'} name="password" errors={errors}>
            <PasswordInput name="password" value={form.password} onChange={set('password')} required={!isEdit} autoComplete="new-password" placeholder="••••••••" />
          </Field>
          <Field label="تأكيد كلمة المرور" name="password_confirmation" errors={errors}
            hint={form.password_confirmation && form.password !== form.password_confirmation
              ? 'تأكيد كلمة المرور غير متطابق مع كلمة المرور'
              : undefined}>
            <PasswordInput name="password_confirmation" value={form.password_confirmation} onChange={set('password_confirmation')} required={!isEdit} autoComplete="new-password" placeholder="••••••••" />
          </Field>
        </div>
        <h3 className="ui-form-section emp-section"><span>بيانات الهوية والوثائق</span></h3>
        <div className="form-grid emp-grid-3">
          <Field label="تاريخ انتهاء الهوية" name="identity_expiry_date" errors={errors}>
            <DatePicker name="identity_expiry_date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} required placeholder="YYYY-MM-DD" />
          </Field>
          <Field label="رقم الهوية" name="identity_number" errors={errors}>
            <input name="identity_number" value={form.identity_number} onChange={set('identity_number')} required placeholder="أدخل رقم الهوية" inputMode="numeric" />
          </Field>
          <Field label="نوع الهوية" name="identity_type" errors={errors}>
            <Select name="identity_type" value={form.identity_type} onChange={set('identity_type')}
              options={Object.entries(IDENTITY_TYPES).map(([value, lbl]) => ({ value, label: lbl }))} />
          </Field>
        </div>
        <div className="form-grid emp-grid-2 emp-upload-grid">
          <Field label="صورة الهوية (الوجه الخلفي)" name="identity_back_image" errors={errors}>
            <ImageUpload name="identity_back_image" file={back} onChange={setBack} existingUrl={user.identity_back_image_url || user.identity_back_image} />
          </Field>
          <Field label="صورة الهوية (الوجه الأمامي)" name="identity_front_image" errors={errors}>
            <ImageUpload name="identity_front_image" file={front} onChange={setFront} existingUrl={user.identity_front_image_url || user.identity_front_image} />
          </Field>
        </div>
        </>
        )}
        <div className="btn-row ui-form-actions emp-footer">
          <button className="btn primary"
            disabled={busy || jobsFetch.loading || !canSave}>
            {busy ? 'جارٍ الحفظ…' : (isEdit ? 'حفظ التعديلات' : <>إنشاء الموظف <UserPlus size={17} aria-hidden="true" /></>)}
          </button>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>إلغاء</button>
          {jobsFetch.loading && <span className="hint">جارٍ تحميل قائمة الوظائف…</span>}
          {mode === 'existing' && !busy && (!existingUserId || !form.job_id) && (
            <span className="hint">اختر حساب المستخدم والوظيفة أولاً لإنشاء الموظف.</span>
          )}
          {mode === 'new' && !busy && !canSave && (
            <span className="hint">أكمل الحقول المطلوبة أولاً لإنشاء الموظف.</span>
          )}
        </div>
      </form>
    </Modal>
  );
}
