import { api } from '../api/client';
import { uploadIdentityPairDirect } from '../utils/directUpload';
import { useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeesApi, fetchAllBranches, fetchAllCities, fetchAllDistricts, fetchAllEmployees, fetchAllJobs, fetchAllUsers, usersApi } from '../api/endpoints';
import { UserPermissionsModal } from './UserPermissions';
import {
  EditUserModal, ProtectedBadge, ProtectionSwitch, UserDetailModal,
} from './Users';
import { isProtectedFromViewer, isProtectedUser } from '../utils/permissions';
import { protectionRefusalMessage } from '../utils/apiErrors';
import { GENDERS, IDENTITY_TYPES, USER_STATUSES, isSystemAdminEmployee, isSystemAdminJobName, label, statusBadgeClass } from '../utils/labels';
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
  const [detailEmp, setDetailEmp] = useState(null);
  const [editUser, setEditUser] = useState(null);
  const [permUser, setPermUser] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [search, setSearch] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const list = useFetch(() => fetchAllEmployees());
  // Only for the create form's «pick an existing account» dropdown.
  // Row display/actions use each employee's embedded user (the server
  // sends user.full_name/phone/status/is_protected with the employee);
  // matching against a users page rendered older staff as
  // «مستخدم غير معروف» once total accounts passed 100.
  const users = useFetch(() => fetchAllUsers());
  // Every page, never just the first 100: a branch/job past page one
  // would vanish from the filters and the form pickers.
  const branches = useFetch(() => fetchAllBranches());
  const jobs = useFetch(() => fetchAllJobs());
  const cities = useFetch(() => fetchAllCities());
  const districts = useFetch(() => fetchAllDistricts());

  const { items } = pageOf(list.data);
  const jobItems = pageOf(jobs.data).items;
  // Filter options = the jobs catalog plus any job actually carried
  // by a listed employee (so «مدير نظام» stays filterable even if
  // the catalog endpoint ever lags the employee rows).
  const jobFilterOptions = useMemo(() => {
    const byId = new Map(jobItems.map((j) => [String(j.id), j]));
    items.forEach((emp) => {
      if (emp.job_id != null && emp.job?.name && !byId.has(String(emp.job_id))) {
        byId.set(String(emp.job_id), { id: emp.job_id, name: emp.job.name });
      }
    });
    return [...byId.values()];
  }, [jobItems, items]);
  const branchById = useMemo(() => {
    const m = new Map();
    pageOf(branches.data).items.forEach((b) => m.set(b.id, b));
    return m;
  }, [branches.data]);

  const alignStart = lang === 'ar' ? 'right' : 'left';

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((emp) => {
      const u = emp.user;
      if (jobFilter && String(emp.job_id) !== jobFilter) return false;
      // «بدون فرع»: system admins may have no branch at all.
      if (branchFilter === 'none' && emp.branch_id) return false;
      if (branchFilter && branchFilter !== 'none' && String(emp.branch_id) !== branchFilter) return false;
      if (statusFilter && u?.status !== statusFilter) return false;
      if (!q) return true;
      return [u?.full_name, u?.phone, emp.job?.name,
        isSystemAdminEmployee(emp) ? 'مدير نظام' : '', emp.employee_number,
        emp.branch?.name || branchById.get(emp.branch_id)?.name]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [items, search, jobFilter, branchFilter, statusFilter, branchById]);

  const act = async (key, fn, msg) => {
    if (busyKey) return;
    setBusyKey(key);
    setActionError(null);
    try { await fn(); setNotice(msg); list.reload(); }
    catch (err) { setActionError(err); }
    finally { setBusyKey(null); }
  };

  const remove = async (emp, blocked) => {
    if (busyKey || blocked) return;
    const empLabel = emp.user?.full_name || emp.id;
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
        {tr('كل الموظفين وحساباتهم (حساب واحد لكل موظف)، ومدراء النظام منهم: وظيفتهم «مدير نظام» وقد لا يكون لهم فرع، وحساباتهم تُدار من هنا. العملاء في صفحة العملاء، ولا يستطيع أحد تعديل بيانات عميل إلا العميل نفسه وقبل تأكيد حسابه من مدير النظام فقط؛ فبعد التأكيد تُقفل بياناته عن التعديل.', 'All employees and their accounts (one account each), system admins included: their job is “System Admin”, they may have no branch, and their accounts are managed here. Customers are on the Customers page, and nobody can edit a customer’s data except the customer himself, and only before the system admin confirms his account; after confirmation his data is locked against editing.')}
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
            {jobFilterOptions.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="admin-employee-branch-filter">{tr('الفرع', 'Branch')}</label>
          <select id="admin-employee-branch-filter" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            <option value="">{tr('كل الفروع', 'All Branches')}</option>
            <option value="none">{tr('بدون فرع (مدراء النظام)', 'No Branch (System Admins)')}</option>
            {pageOf(branches.data).items.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="admin-employee-status-filter">{tr('حالة الحساب', 'Account Status')}</label>
          <select id="admin-employee-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{tr('كل الحالات', 'All Statuses')}</option>
            {Object.keys(USER_STATUSES).map((st) => <option key={st} value={st}>{label(USER_STATUSES, st, lang)}</option>)}
          </select>
        </div>
        {(search || jobFilter || branchFilter || statusFilter) && (
          <button type="button" className="btn" onClick={() => { setSearch(''); setJobFilter(''); setBranchFilter(''); setStatusFilter(''); }}>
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
                  const u = emp.user;
                  const blocked = isProtectedFromViewer(u, viewer)
                    || isProtectedFromViewer({ user_id: emp.user_id, is_protected: emp.is_protected }, viewer);
                  return (
                    <tr key={emp.id}>
                      <td>{u?.full_name || tr('موظف غير معروف', 'Unknown Employee')}<ProtectedBadge target={u || emp} /></td>
                      <td dir="ltr" style={{ textAlign: alignStart }}>{u?.phone || '—'}</td>
                      <td>{emp.branch?.name || branchById.get(emp.branch_id)?.name || (emp.branch_id ? tr('فرع غير معروف', 'Unknown Branch') : '—')}</td>
                      <td>{emp.job?.name || (isSystemAdminEmployee(emp) ? tr('مدير نظام', 'System Admin') : '—')}</td>
                      <td>{emp.employee_number || '—'}</td>
                      <td>{u ? <span className={`badge ${statusBadgeClass(u.status)}`}>{label(USER_STATUSES, u.status, lang)}</span> : '—'}</td>
                      <td>
                        <div className="btn-row emp-actions">
                          {!blocked && u && <button className="btn small" onClick={() => setDetailEmp(emp)}>{tr('تفاصيل', 'Details')}</button>}
                          {!blocked && hasPermission('employees.edit') && (
                            <button className="btn small" onClick={() => { setEditing(emp); setShowForm(true); }}>
                              {tr('تعديل ملف الموظف', 'Edit Profile')}
                            </button>
                          )}
                          {!blocked && u && canEditUsers && (
                            <button className="btn small" onClick={() => setEditUser(u)}>{tr('تعديل الحساب', 'Edit Account')}</button>
                          )}
                          {/* Never on oneself: nobody grants/denies his own
                              permissions or suspends his own account here
                              (the server refuses both as well). */}
                          {!blocked && u && String(u.id) !== String(viewer?.id) && canManagePermissions && (
                            <button className="btn small" onClick={() => setPermUser(u)}>{tr('الصلاحيات', 'Permissions')}</button>
                          )}
                          {!blocked && u && String(u.id) !== String(viewer?.id) && canActivateUsers && (u.status !== 'active'
                            ? (
                              <button className="btn small teal" disabled={!!busyKey} onClick={() => act(`activate-${u.id}`, () => usersApi.activate(u.id), tr(`تم تفعيل حساب ${u.full_name}`, `Activated account for ${u.full_name}`))}>{busyKey === `activate-${u.id}` ? tr('جارٍ التفعيل…', 'Activating…') : tr('تفعيل الحساب', 'Activate')}</button>
                            )
                            : (
                              <button className="btn small danger" disabled={!!busyKey} onClick={() => act(`suspend-${u.id}`, () => usersApi.suspend(u.id), tr(`تم إيقاف حساب ${u.full_name}`, `Suspended account for ${u.full_name}`))}>{busyKey === `suspend-${u.id}` ? tr('جارٍ الإيقاف…', 'Suspending…') : tr('إيقاف الحساب', 'Suspend')}</button>
                            ))}
                          {/* No profile-delete for a system admin: deleting
                              his employee record would undo «مدير النظام
                              أحد الموظفين». His account itself is managed
                              (activate/suspend/permissions/protection, and
                              account deletion in Details) like any employee. */}
                          {!blocked && !isSystemAdminEmployee(emp) && hasPermission('employees.delete') && (
                            <button className="btn small danger" disabled={!!busyKey} onClick={() => remove(emp, blocked)}>
                              {busyKey === `delete-${emp.id}` ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}
                            </button>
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

      {detailEmp?.user && (
        <UserDetailModal
          userId={detailEmp.user.id}
          employee={detailEmp}
          employeeBranchName={detailEmp.branch?.name || branchById.get(detailEmp.branch_id)?.name || null}
          cities={pageOf(cities.data).items}
          districts={pageOf(districts.data).items}
          onClose={() => setDetailEmp(null)}
          onChanged={() => { users.reload(); list.reload(); }}
          onEdit={(u) => { setDetailEmp(null); setEditUser(u); }}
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
          targetUser={editing ? editing.user : null}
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
  const blocked = isEdit && (isProtectedFromViewer(targetUser, viewer)
    || isProtectedFromViewer({ user_id: employee.user_id, is_protected: employee.is_protected }, viewer));
  // No actions at all on a protected account for anyone else — the
  // protection switch included (the owner still sees it).
  const showProtection = isEdit && canManageUserProtection && !blocked;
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
  // «مدير نظام» as a job (Ahmed, 2026-12-23): offered only to a
  // system admin creating/editing here — a branch manager never
  // sees it in his own interfaces, and the server likewise accepts
  // creating a second system admin only from a full admin. The
  // current job of the employee being edited always stays listed.
  const viewerIsAdmin = viewer?.role === 'admin';
  const visibleJobs = jobs.filter((j) => viewerIsAdmin
    || !isSystemAdminJobName(j.name)
    || String(j.id) === String(employee?.job_id));
  const chosenJob = jobs.find((j) => String(j.id) === String(form.job_id));
  const isAdminJob = isSystemAdminJobName(chosenJob?.name)
    || (isEdit && !chosenJob && isSystemAdminEmployee(employee));
  // Changing the job can make a picked existing account ineligible
  // (an admin account is only offered for the «مدير نظام» job, so a
  // system admin is never quietly demoted into a branch job here).
  const onJobChange = (e) => {
    const jobId = e.target.value;
    const job = jobs.find((j) => String(j.id) === String(jobId));
    setForm((f) => {
      const picked = users.find((u) => String(u.id) === String(f.user_id));
      const pickedIneligible = picked && picked.role === 'admin' && !isSystemAdminJobName(job?.name);
      return { ...f, job_id: jobId, ...(pickedIneligible ? { user_id: '' } : {}) };
    });
  };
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
  // A system admin is not forced into a branch (branch stays
  // required for every other job, exactly as before).
  const branchReady = isAdminJob || filled(form.branch_id);
  const canSave = isEdit
    ? dirty && !blocked && branchReady
    : mode === 'existing'
      ? filled(form.user_id, form.job_id) && branchReady
      : filled(form.full_name, form.phone, form.password, form.password_confirmation,
        form.gender, form.identity_number, form.identity_expiry_date, form.job_id) && branchReady;

  const submit = async (e) => {
    e.preventDefault();
    // A protected employee cannot be modified by anyone else at all.
    if (busy || blocked) return;
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      if (isEdit) {
        await employeesApi.update(employee.id, {
          // A record born from a staff account may have no branch
          // yet — omit it instead of sending branch 0. A system
          // admin may explicitly have NO branch: send null so
          // clearing his branch actually clears it.
          ...(isAdminJob
            ? { branch_id: form.branch_id ? Number(form.branch_id) : null }
            : (form.branch_id ? { branch_id: Number(form.branch_id) } : {})),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
        // Protection lives on the user account and flips only
        // through its dedicated endpoint, only when it changed and
        // only for an eligible admin (protectionChanged implies it).
        if (protectionChanged) {
          await usersApi.setProtection(employee.user_id, !!form.is_protected);
        }
      } else if (mode === 'existing') {
        await employeesApi.create({
          user_id: Number(form.user_id),
          branch_id: form.branch_id ? Number(form.branch_id) : null,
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

  // Existing-account picker: staff accounts for branch jobs; for
  // the «مدير نظام» job an existing admin account (one without an
  // employee record yet) is offered too, labelled as such. Customer
  // accounts are never offered here.
  const employeeUsers = users.filter((u) => (['employee', 'branch_manager', 'warehouse_keeper', 'courier', 'driver'].includes(u.role)
      || (isAdminJob && u.role === 'admin'))
    && !isProtectedFromViewer(u, viewer));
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
    if (isSystemAdminJobName(name)) {
      return tr('بهذه الوظيفة يصبح الموظف مدير نظام كاملاً، وحسابه يُدار من صفحة الموظفين هذه. الفرع اختياري له — اتركه «بدون فرع» إن لم يكن مرتبطاً بفرع. إنشاء مدير نظام آخر بيد مدير نظام فقط.',
        'With this job the employee becomes a full system admin, managed from this Employees page. Branch is optional for him — leave it “No branch” if he is not tied to one. Only a system admin can create another system admin.');
    }
    if (name === 'مدير فرع') {
      return tr('بهذه الوظيفة سيصبح الموظف مديراً للفرع المختار.',
        'With this job the employee becomes the manager of the chosen branch.');
    }
    return null;
  })();

  if (blocked) {
    return (
      <Modal title={tr('تعديل موظف', 'Edit Employee')} onClose={onClose} wide>
        <div className="btn-row">
          <button type="button" className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
        </div>
      </Modal>
    );
  }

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
        <fieldset disabled={blocked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {!isEdit && (
          <div className="ui-segmented emp-segmented" role="tablist" aria-label={tr('طريقة إضافة الموظف', 'How to add the employee')}>
            <button type="button" role="tab" aria-selected={mode === 'existing'}
              className={mode === 'existing' ? 'active' : ''} onClick={() => setMode('existing')}>
              {tr('اختيار حساب موجود', 'Pick an existing account')}
            </button>
            <button type="button" role="tab" aria-selected={mode === 'new'}
              className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}>
              {tr('إدخال بيانات موظف جديد', 'Enter a new employee')}
            </button>
          </div>
        )}
        {(isEdit || mode === 'existing') && (
          <>
            <h3 className="ui-form-section emp-section"><span>{tr('الموظف والفرع والوظيفة', 'Employee, Branch & Job')}</span></h3>
            <div className="form-grid emp-grid-3">
              {!isEdit && (
                <Field label={tr('الحساب', 'Account')} name="user_id" errors={errors}>
                  <Select
                    name="user_id"
                    value={form.user_id}
                    onChange={set('user_id')}
                    placeholder={tr('اختر الحساب…', 'Select account…')}
                    options={optionsFromList(employeeUsers, 'id', (u) => (u.role === 'admin' ? `${u.full_name} — ${u.phone} (${tr('مدير نظام', 'System Admin')})` : `${u.full_name} — ${u.phone}`))}
                  />
                </Field>
              )}
              <Field label={isAdminJob ? tr('الفرع (اختياري لمدير النظام)', 'Branch (Optional for a System Admin)') : tr('الفرع', 'Branch')} name="branch_id" errors={errors}
                hint={isAdminJob ? tr('مدير النظام لا يُجبر على فرع — اتركه «بدون فرع» أو اختر فرعاً إن كان مرتبطاً به.', 'A system admin is not forced into a branch — leave “No branch”, or pick one if he is tied to it.') : undefined}>
                <Select
                  name="branch_id"
                  value={form.branch_id}
                  onChange={set('branch_id')}
                  placeholder={isAdminJob ? tr('بدون فرع', 'No branch') : tr('اختر الفرع…', 'Select branch…')}
                  options={optionsFromList(branches, 'id', (b) => b.name)}
                />
              </Field>
              <Field label={tr('الوظيفة', 'Job Title')} name="job_id" errors={errors}>
                <Select
                  name="job_id"
                  value={form.job_id}
                  onChange={onJobChange}
                  placeholder={tr('اختر الوظيفة', 'Select job title')}
                  options={optionsFromList(visibleJobs, 'id', (j) => j.name)}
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
              <Field label={isAdminJob ? tr('الفرع (اختياري لمدير النظام)', 'Branch (Optional for a System Admin)') : tr('الفرع', 'Branch')} name="branch_id" errors={errors}
                hint={isAdminJob ? tr('مدير النظام لا يُجبر على فرع — اتركه «بدون فرع» أو اختر فرعاً إن كان مرتبطاً به.', 'A system admin is not forced into a branch — leave “No branch”, or pick one if he is tied to it.') : undefined}>
                <Select
                  name="branch_id"
                  value={form.branch_id}
                  onChange={set('branch_id')}
                  placeholder={isAdminJob ? tr('بدون فرع', 'No branch') : tr('اختر الفرع…', 'Select branch…')}
                  options={optionsFromList(branches, 'id', (b) => b.name)}
                />
              </Field>
              <Field label={tr('الوظيفة', 'Job Title')} name="job_id" errors={errors}>
                <Select
                  name="job_id"
                  value={form.job_id}
                  onChange={onJobChange}
                  placeholder={tr('اختر الوظيفة', 'Select job title')}
                  options={optionsFromList(visibleJobs, 'id', (j) => j.name)}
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
          {!blocked && (
          <button className="btn primary" disabled={busy || !canSave}>
            {busy
              ? tr('جارٍ الحفظ…', 'Saving…')
              : isEdit
                ? tr('حفظ التعديلات', 'Save Changes')
                : <>{tr('إنشاء الموظف', 'Create Employee')} <UserPlus size={17} aria-hidden="true" /></>}
          </button>
          )}
          <button type="button" className="btn" onClick={onClose} disabled={busy}>{tr('إلغاء', 'Cancel')}</button>
          {!isEdit && !busy && !canSave && (
            <span className="hint">
              {mode === 'existing'
                ? (isAdminJob
                  ? tr('اختر الحساب والوظيفة أولاً لإنشاء مدير النظام — الفرع اختياري له.', 'Pick the account and job first to create the system admin — branch is optional for him.')
                  : tr('اختر الحساب والفرع والوظيفة أولاً لإنشاء الموظف.', 'Pick the account, branch, and job first to create the employee.'))
                : tr('أكمل الحقول المطلوبة أولاً لإنشاء الموظف.', 'Complete the required fields first to create the employee.')}
            </span>
          )}
        </div>
      </form>
    </Modal>
  );
}
