import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { jobsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Spinner } from '../components/ui';

// Job-title management (the `jobs` table backing employee profiles).
// Delete is guarded server-side: a job linked to any employee returns 422
// with a `job` field error, surfaced here as a plain message.
export default function Jobs() {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const list = useFetch(() => jobsApi.list(1, 100));
  const { items } = pageOf(list.data);

  const remove = async (job) => {
    if (!window.confirm(`حذف وظيفة «${job.name}»؟`)) return;
    setActionError(null);
    setNotice(null);
    try {
      await jobsApi.remove(job.id);
      setNotice('تم حذف الوظيفة');
      list.reload();
    } catch (err) {
      // The 422 guard ("linked to current employees") arrives as a field
      // error under `job`; show its message instead of the generic one.
      const guard = err.errors?.job?.[0];
      setActionError(guard ? new Error(guard) : err);
    }
  };

  return (
    <div>
      <h1 className="page-title">الوظائف</h1>
      <div className="page-sub">المسميات الوظيفية المتاحة لملفات الموظفين — تُدار من هنا وتظهر في نموذج الموظف</div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <button className="btn primary" onClick={() => { setEditing(null); setShowForm(true); }}>+ وظيفة جديدة</button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا توجد وظائف بعد" />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>الوظيفة</th><th>إجراءات</th></tr></thead>
              <tbody>
                {items.map((job) => (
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
          onDone={() => { setShowForm(false); setNotice(editing ? 'تم تحديث الوظيفة' : 'تمت إضافة الوظيفة'); list.reload(); }}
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
