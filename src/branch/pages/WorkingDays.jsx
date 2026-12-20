import { useEffect, useState } from 'react';
import { useFetch } from '../hooks/useFetch';
import { schedulesApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Field, Spinner } from '../components/ui';
import { WEEKDAYS } from '../utils/labels';

// Branch-manager working-days editor (own branch only).
// GET /working-days always returns the full 7-day week (weekday 0–6,
// 0 = Sunday), defaults filling missing rows: Saturday–Thursday open
// 08:00–16:00, Friday closed. Each day is saved with one upsert call.
const DEFAULT_DAY = { is_open: true, open_time: '08:00', close_time: '16:00' };

export default function WorkingDays() {
  const { branch, branchId, branchName } = useMyBranch();
  const [days, setDays] = useState(null);
  // Last saved snapshot per weekday: a day's save button stays grey
  // until that day differs from it, and returns to grey after saving.
  const [savedDays, setSavedDays] = useState(null);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [saving, setSaving] = useState(null);

  const list = useFetch(() => schedulesApi.workingDays(branchId), [branchId]);

  useEffect(() => {
    if (list.data?.working_days) {
      const map = {};
      list.data.working_days.forEach((d) => {
        map[d.weekday] = {
          is_open: !!d.is_open,
          open_time: d.open_time || '08:00',
          close_time: d.close_time || '16:00',
        };
      });
      setDays(map);
      setSavedDays(map);
    }
  }, [list.data]);

  const setDay = (weekday, patch) => {
    setDays((prev) => ({ ...prev, [weekday]: { ...prev[weekday], ...patch } }));
  };

  const save = async (weekday) => {
    if (saving !== null) return;
    const d = days[weekday] || DEFAULT_DAY;
    setSaving(weekday);
    setActionError(null);
    setNotice(null);
    setErrors((prev) => ({ ...prev, [weekday]: null }));
    try {
      await schedulesApi.upsertWorkingDay({
        branch_id: branchId,
        weekday,
        is_open: d.is_open,
        open_time: d.is_open ? d.open_time : null,
        close_time: d.is_open ? d.close_time : null,
      });
      setSavedDays((prev) => ({ ...prev, [weekday]: { ...d } }));
      setNotice(`تم حفظ يوم ${WEEKDAYS[weekday]}`);
      list.reload();
    } catch (err) {
      setErrors((prev) => ({ ...prev, [weekday]: err.errors || null }));
      if (!err.errors) setActionError(err);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div>
      <h1 className="page-title">أيام العمل</h1>
      <div className="page-sub">
        أيام ودوام فرعك{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}.
        الافتراضي: السبت–الخميس مفتوح 08:00–16:00، والجمعة مغلق.
      </div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && days && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>اليوم</th><th>مفتوح</th><th>من</th><th>إلى</th><th>إجراء</th></tr></thead>
              <tbody>
                {[0, 1, 2, 3, 4, 5, 6].map((w) => {
                  const d = days[w] || DEFAULT_DAY;
                  const saved = savedDays?.[w] || DEFAULT_DAY;
                  const dirty = d.is_open !== saved.is_open
                    || d.open_time !== saved.open_time
                    || d.close_time !== saved.close_time;
                  const errs = errors[w];
                  return (
                    <tr key={w}>
                      <td><strong>{WEEKDAYS[w]}</strong></td>
                      <td>
                        <input
                          type="checkbox" checked={d.is_open}
                          onChange={(e) => setDay(w, { is_open: e.target.checked })}
                          aria-label={`يوم ${WEEKDAYS[w]} مفتوح`}
                        />
                      </td>
                      <td>
                        <input
                          type="time" value={d.open_time} disabled={!d.is_open}
                          onChange={(e) => setDay(w, { open_time: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          type="time" value={d.close_time} disabled={!d.is_open}
                          onChange={(e) => setDay(w, { close_time: e.target.value })}
                        />
                      </td>
                      <td>
                        <button className="btn small primary" disabled={saving !== null || !dirty} onClick={() => save(w)}>
                          {saving === w ? 'جارٍ الحفظ…' : 'حفظ'}
                        </button>
                        {dirty && <span className="badge" style={{ marginInlineStart: 6 }}>تعديلات غير محفوظة</span>}
                        {errs && (
                          <div className="err" style={{ color: 'var(--danger)', fontSize: 12 }}>
                            {Object.values(errs).flat().join(' ')}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!list.loading && !days && <Empty text="تعذّر تحميل أيام العمل" />}
      </div>

      <p style={{ color: 'var(--muted)', fontSize: 13 }}>
        تُستخدم أيام العمل والعطل في حساب التواريخ المتاحة للاستلام في تطبيق العميل،
        مع استبعاد العطل وأيام الدوام المغلقة.
      </p>
    </div>
  );
}
