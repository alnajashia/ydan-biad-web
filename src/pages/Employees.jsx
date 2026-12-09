import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeesApi, jobsApi, locationsApi, usersApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFromList } from '../components/ui';

export default function Employees() {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const list = useFetch(() => employeesApi.list(1, 100));
  const users = useFetch(() => usersApi.list(1, 100));
  const branches = useFetch(() => locationsApi.branches(1, 100));
  const jobs = useFetch(() => jobsApi.list(1, 100));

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

  const remove = async (emp) => {
    if (!window.confirm(`حذف ملف الموظف ${userById.get(emp.user_id)?.full_name || emp.id}؟`)) return;
    setActionError(null);
    try {
      await employeesApi.remove(emp.id);
      setNotice('تم حذف ملف الموظف');
      list.reload();
    } catch (err) { setActionError(err); }
  };

  return (
    <div>
      <h1 className="page-title">الموظفون</h1>
      <div className="page-sub">ملفات موظفي الفروع المرتبطة بحسابات المستخدمين (حساب واحد لكل موظف)</div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <button className="btn primary" onClick={() => { setEditing(null); setShowForm(true); }}>+ موظف جديد</button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا يوجد موظفون بعد" />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>الموظف</th><th>الهاتف</th><th>الفرع</th><th>الوظيفة</th><th>الرقم الوظيفي</th><th>إجراءات</th></tr></thead>
              <tbody>
                {items.map((emp) => {
                  const u = userById.get(emp.user_id);
                  return (
                    <tr key={emp.id}>
                      <td>{u?.full_name || `مستخدم #${emp.user_id}`}</td>
                      <td dir="ltr" style={{ textAlign: 'right' }}>{u?.phone || '—'}</td>
                      <td>{branchById.get(emp.branch_id)?.name || `#${emp.branch_id}`}</td>
                      <td>{emp.job?.name || '—'}</td>
                      <td>{emp.employee_number || '—'}</td>
                      <td>
                        <div className="btn-row">
                          <button className="btn small" onClick={() => { setEditing(emp); setShowForm(true); }}>تعديل</button>
                          <button className="btn small danger" onClick={() => remove(emp)}>حذف</button>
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

      <JobsSection
        jobs={jobItems}
        loading={jobs.loading}
        error={jobs.error}
        onReload={jobs.reload}
      />

      {showForm && (
        <EmployeeFormModal
          employee={editing}
          users={pageOf(users.data).items}
          branches={pageOf(branches.data).items}
          jobs={jobItems}
          onClose={() => setShowForm(false)}
          onDone={() => { setShowForm(false); setNotice(editing ? 'تم تحديث الموظف' : 'تم إنشاء ملف الموظف'); list.reload(); }}
        />
      )}
    </div>
  );
}

function JobsSection({ jobs, loading, error, onReload }) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const remove = async (job) => {
    if (!window.confirm(`حذف وظيفة «${job.name}»؟`)) return;
    setActionError(null);
    try {
      await jobsApi.remove(job.id);
      setNotice('تم حذف الوظيفة');
      onReload();
    } catch (err) { setActionError(err); }
  };

  return (
    <div style={{ marginTop: 24 }}>
      <h2 className="page-title" style={{ fontSize: 20 }}>الوظائف</h2>
      <div className="page-sub">المسميات الوظيفية المتاحة لملفات الموظفين — تُدار من هنا وتظهر في نموذج الموظف</div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <button className="btn primary" onClick={() => { setEditing(null); setShowForm(true); }}>+ وظيفة جديدة</button>
      </div>

      <div className="card">
        {loading && <Spinner />}
        <ErrorBox error={error} onRetry={onReload} />
        {!loading && jobs.length === 0 && <Empty text="لا توجد وظائف بعد" />}
        {jobs.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>الوظيفة</th><th>إجراءات</th></tr></thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td>{job.name}</td>
                    <td>
                      <div className="btn-row">
                        <button className="btn small" onClick={() => { setEditing(job); setShowForm(true); }}>تعديل الاسم</button>
                        <button className="btn small danger" onClick={() => remove(job)}>حذف</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <JobFormModal
          job={editing}
          onClose={() => setShowForm(false)}
          onDone={() => { setShowForm(false); setNotice(editing ? 'تم تحديث الوظيفة' : 'تمت إضافة الوظيفة'); onReload(); }}
        />
      )}
    </div>
  );
}

function JobFormModal({ job, onClose, onDone }) {
  const isEdit = !!job;
  const [name, setName] = useState(job?.name || '');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      if (isEdit) {
        await jobsApi.update(job.id, { name });
      } else {
        await jobsApi.create({ name });
      }
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isEdit ? 'تعديل وظيفة' : 'وظيفة جديدة'} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="اسم الوظيفة" name="name" errors={errors}>
          <input name="name" value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

function EmployeeFormModal({ employee, users, branches, jobs, onClose, onDone }) {
  const isEdit = !!employee;
  const [form, setForm] = useState({
    user_id: employee?.user_id || '',
    branch_id: employee?.branch_id || '',
    job_id: employee?.job_id || '',
    employee_number: employee?.employee_number || '',
  });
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
      if (isEdit) {
        await employeesApi.update(employee.id, {
          branch_id: Number(form.branch_id),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
      } else {
        await employeesApi.create({
          user_id: Number(form.user_id),
          branch_id: Number(form.branch_id),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
      }
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  const employeeUsers = users.filter((u) => u.role === 'employee');

  return (
    <Modal title={isEdit ? 'تعديل موظف' : 'موظف جديد'} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        {!isEdit && (
          <Field label="حساب المستخدم (بدور موظف)" name="user_id" errors={errors} hint={employeeUsers.length === 0 ? 'لا توجد حسابات بدور «موظف» بعد — أنشئ الحساب أولاً من صفحة المستخدمين' : undefined}>
            <Select
              name="user_id" value={form.user_id} onChange={set('user_id')} placeholder="اختر الحساب…"
              options={optionsFromList(employeeUsers, 'id', (u) => `${u.full_name} — ${u.phone}`)}
            />
          </Field>
        )}
        <Field label="الفرع" name="branch_id" errors={errors}>
          <Select name="branch_id" value={form.branch_id} onChange={set('branch_id')} placeholder="اختر الفرع…" options={optionsFromList(branches, 'id', (b) => b.name)} />
        </Field>
        <Field label="الوظيفة" name="job_id" errors={errors} hint={jobs.length === 0 ? 'لا توجد وظائف بعد — أضف وظيفة أولاً من قسم «الوظائف» بالأسفل' : undefined}>
          <Select name="job_id" value={form.job_id} onChange={set('job_id')} placeholder="اختر الوظيفة…" options={optionsFromList(jobs, 'id', (j) => j.name)} />
        </Field>
        <Field label="الرقم الوظيفي (اختياري)" name="employee_number" errors={errors}>
          <input name="employee_number" value={form.employee_number} onChange={set('employee_number')} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
