import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { schedulesApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Field, Spinner } from '../components/ui';
import { DatePicker } from '../components/inputs';
import { fmtDate } from '../utils/labels';
import { filled } from '../../utils/formState';

// Branch-manager holidays (own branch only).
// Create: branch_id is omitted → the backend defaults to the manager's
// own branch; naming another branch is a 403. Delete: own-branch rows
// only. Global holidays (branch_id null) are admin-only for create/delete
// AND are not returned to managers by the list endpoint (ListHolidaysUseCase
// filters branch_id = own branch for managers) — so they are not shown
// here at all; see the report.
export default function Holidays() {
  const { branch, branchId, branchName } = useMyBranch();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const list = useFetch(() => schedulesApi.holidays(branchId), [branchId]);
  const { items } = pageOf(list.data);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null); setNotice(null);
    try {
      await schedulesApi.createHoliday({ date, name });
      setNotice('تمت إضافة العطلة');
      setDate(''); setName('');
      list.reload();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  const remove = async (h) => {
    if (busyId) return;
    if (!window.confirm(`حذف عطلة «${h.name}» بتاريخ ${h.date}؟`)) return;
    setBusyId(h.id);
    setActionError(null);
    try {
      await schedulesApi.removeHoliday(h.id);
      setNotice('تم حذف العطلة');
      list.reload();
    } catch (err) { setActionError(err); }
    finally { setBusyId(null); }
  };

  return (
    <div>
      <h1 className="page-title">العطل</h1>
      <div className="page-sub">
        عطل فرعك فقط{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}.
        العطل العامة (كل الفروع) يديرها مدير النظام ولا تظهر هنا.
      </div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <form className="card" onSubmit={submit} style={{ marginBottom: 16 }}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="التاريخ" name="date" errors={errors}>
            <DatePicker name="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="اسم العطلة" name="name" errors={errors}>
            <input name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: عيد الفطر" required />
          </Field>
        </div>
        <button className="btn primary" disabled={busy || !branchId || !filled(date, name)}>{busy ? 'جارٍ الحفظ…' : '+ إضافة عطلة'}</button>
      </form>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا توجد عطل مسجلة لفرعك" />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>التاريخ</th><th>العطلة</th><th>إجراء</th></tr></thead>
              <tbody>
                {items.map((h) => (
                  <tr key={h.id}>
                    <td>{fmtDate(h.date)}</td>
                    <td>{h.name}</td>
                    <td><button className="btn small danger" disabled={!!busyId} onClick={() => remove(h)}>{busyId === h.id ? 'جارٍ الحذف…' : 'حذف'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
