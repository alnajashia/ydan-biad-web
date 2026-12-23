import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { jobsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Spinner } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { JobPermissionsModal } from './UserPermissions';
import { filled } from '../utils/formState';
import { useAuth } from '../auth/AuthContext';
import { isSystemAdminJobName } from '../utils/labels';

export default function Jobs() {
  const { tr } = useLang();
  const { canManagePermissions, hasPermission } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [permissionsJob, setPermissionsJob] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const list = useFetch(() => jobsApi.list(1, 100));
  const { items } = pageOf(list.data);

  const remove = async (job) => {
    if (busyId) return;
    if (!window.confirm(tr(`حذف وظيفة «${job.name}»؟`, `Delete job title "${job.name}"?`))) return;
    setBusyId(job.id);
    setActionError(null);
    setNotice(null);
    try {
      await jobsApi.remove(job.id);
      setNotice(tr('تم حذف الوظيفة', 'Job title deleted'));
      list.reload();
    } catch (err) {
      const guard = err.errors?.job?.[0];
      setActionError(guard ? new Error(guard) : err);
    } finally { setBusyId(null); }
  };

  return (
    <div>
      <h1 className="page-title">{tr('الوظائف', 'Job Titles')}</h1>
      <div className="page-sub">
        {tr('المسميات الوظيفية المتاحة لملفات الموظفين — تُدار من هنا وتظهر في نموذج الموظف', 'Available job titles for employee profiles — managed here and selectable in the employee form')}
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar ui-list-toolbar">
        {hasPermission('jobs.manage') && (
          <button className="btn primary" onClick={() => { setEditing(null); setShowForm(true); }}>
            {tr('+ وظيفة جديدة', '+ New Job')}
          </button>
        )}
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text={tr('لا توجد وظائف بعد', 'No job titles yet')} />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('الوظيفة', 'Job Title')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((job) => (
                  <tr key={job.id}>
                    <td>{job.name}
                      {isSystemAdminJobName(job.name) && (
                        <span className="hint" style={{ display: 'block' }}>
                          {tr('وظيفة مدراء النظام — حساباتهم تُدار من صفحة الموظفين، ولا تُعاد تسميتها ولا تُحذف.', 'The system admins’ job — their accounts are managed on the Employees page; it cannot be renamed or deleted.')}
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="btn-row">
                        {hasPermission('jobs.manage') && !isSystemAdminJobName(job.name) && (
                          <button className="btn small" onClick={() => { setEditing(job); setShowForm(true); }}>
                            {tr('تعديل الاسم', 'Rename')}
                          </button>
                        )}
                        {canManagePermissions && (
                          <button className="btn small" onClick={() => setPermissionsJob(job)}>
                            {tr('الصلاحيات', 'Permissions')}
                          </button>
                        )}
                        {hasPermission('jobs.manage') && !isSystemAdminJobName(job.name) && (
                          <button className="btn small danger" disabled={!!busyId} onClick={() => remove(job)}>
                            {busyId === job.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}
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
      </div>

      {permissionsJob && (
        <JobPermissionsModal
          job={permissionsJob}
          onClose={() => setPermissionsJob(null)}
          onDone={(msg) => { setPermissionsJob(null); setNotice(msg); }}
        />
      )}

      {showForm && (
        <JobFormModal
          job={editing}
          onClose={() => setShowForm(false)}
          onDone={() => {
            setShowForm(false);
            setNotice(editing ? tr('تم تحديث الوظيفة', 'Job title updated') : tr('تمت إضافة الوظيفة', 'Job title added'));
            list.reload();
          }}
        />
      )}
    </div>
  );
}

function JobFormModal({ job, onClose, onDone }) {
  const { tr } = useLang();
  const isEdit = !!job;
  const [initialName] = useState(job?.name || '');
  const [name, setName] = useState(initialName);
  // Grey until ready: edit = name changed; create = name filled.
  const dirty = name !== initialName;
  const canSave = isEdit ? dirty : filled(name);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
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
    <Modal title={isEdit ? tr('تعديل وظيفة', 'Edit Job Title') : tr('وظيفة جديدة', 'New Job Title')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label={tr('اسم الوظيفة', 'Job Title Name')} name="name" errors={errors}>
          <input name="name" value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
