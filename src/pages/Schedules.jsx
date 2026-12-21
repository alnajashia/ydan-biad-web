import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { holidaysApi, locationsApi, workingDaysApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFromList } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { useAuth } from '../auth/AuthContext';
import { DatePicker } from '../components/fields';
import { WEEKDAYS, fmtDate, label } from '../utils/labels';
import { filled } from '../utils/formState';

export default function Schedules() {
  const { tr } = useLang();
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState('holidays');
  return (
    <div>
      <h1 className="page-title">{tr('العطل وأيام العمل', 'Holidays & Working Days')}</h1>
      <div className="page-sub">
        {tr(
          'أيام العطل (عامة أو لفرع محدد) وأيام الدوام الأسبوعية لكل فرع — تُستخدم في حساب التواريخ المتاحة للاستلام',
          'Global or branch-specific holidays and weekly operating hours per branch — used to compute available pickup dates',
        )}
      </div>
      <div className="tabs ui-segmented-tabs">
        <button className={tab === 'holidays' ? 'active' : ''} onClick={() => setTab('holidays')}>
          {tr('العطل', 'Holidays')}
        </button>
        <button className={tab === 'working-days' ? 'active' : ''} onClick={() => setTab('working-days')}>
          {tr('أيام العمل', 'Working Days')}
        </button>
      </div>
      {tab === 'holidays' ? <HolidaysTab /> : <WorkingDaysTab />}
    </div>
  );
}

function useBranches() {
  const branches = useFetch(() => locationsApi.branches(1, 100));
  const items = pageOf(branches.data).items;
  const byId = useMemo(() => new Map(items.map((b) => [b.id, b])), [items]);
  return { branches, items, byId };
}

/* ------------------------------ Holidays ------------------------------ */
function HolidaysTab() {
  const { lang, tr } = useLang();
  const { hasPermission } = useAuth();
  const { items: branches, byId } = useBranches();
  const [branchFilter, setBranchFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const list = useFetch(
    () => holidaysApi.list(branchFilter && branchFilter !== 'global' ? { branch_id: branchFilter } : {}),
    [branchFilter],
  );
  const all = pageOf(list.data).items;
  const items = branchFilter === 'global' ? all.filter((h) => h.branch_id == null) : all;

  const remove = async (h) => {
    if (busyId) return;
    if (!window.confirm(tr(`حذف عطلة «${h.name}» في ${fmtDate(h.date, lang)}؟`, `Delete holiday "${h.name}" on ${fmtDate(h.date, lang)}?`))) return;
    setBusyId(h.id);
    setActionError(null);
    try {
      await holidaysApi.remove(h.id);
      setNotice(tr('تم حذف العطلة', 'Holiday deleted'));
      list.reload();
    } catch (err) { setActionError(err); }
    finally { setBusyId(null); }
  };

  return (
    <div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar ui-list-toolbar">
        <Field label={tr('الفرع', 'Branch')}>
          <Select
            name="branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            options={[
              { value: '', label: tr('كل الفروع + العامة', 'All Branches + Global') },
              { value: 'global', label: tr('عامة (كل الفروع)', 'Global (All Branches)') },
              ...optionsFromList(branches, 'id', (b) => b.name),
            ]}
          />
        </Field>
        {hasPermission('schedules.manage') && (
          <button className="btn primary" onClick={() => setShowForm(true)}>
            {tr('+ عطلة جديدة', '+ New Holiday')}
          </button>
        )}
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text={tr('لا توجد عطل مطابقة', 'No matching holidays')} />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('التاريخ', 'Date')}</th>
                  <th>{tr('الاسم', 'Name')}</th>
                  <th>{tr('الفرع', 'Branch')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((h) => (
                  <tr key={h.id}>
                    <td>{fmtDate(h.date, lang)}</td>
                    <td>{h.name}</td>
                    <td>
                      {h.branch_id == null
                        ? tr('عامة — كل الفروع', 'Global — All Branches')
                        : (byId.get(h.branch_id)?.name || tr('فرع غير معروف', 'Unknown Branch'))}
                    </td>
                    <td>
                      {hasPermission('schedules.manage') && (
                        <button className="btn small danger" disabled={!!busyId} onClick={() => remove(h)}>
                          {busyId === h.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <HolidayFormModal
          branches={branches}
          onClose={() => setShowForm(false)}
          onDone={() => { setShowForm(false); setNotice(tr('تمت إضافة العطلة', 'Holiday added')); list.reload(); }}
        />
      )}
    </div>
  );
}

function HolidayFormModal({ branches, onClose, onDone }) {
  const { tr } = useLang();
  const [f, setF] = useState({ branch_id: '', date: '', name: '' });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const today = new Date().toISOString().slice(0, 10);
  // Grey until date and name are filled (branch is optional:
  // empty means a global holiday).
  const canSave = filled(f.date, f.name);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    try {
      await holidaysApi.create({
        branch_id: f.branch_id === '' ? null : Number(f.branch_id),
        date: f.date,
        name: f.name,
      });
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={tr('عطلة جديدة', 'New Holiday')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field
          label={tr('الفرع', 'Branch')}
          name="branch_id"
          errors={errors}
          hint={tr('اتركه فارغاً لعطلة عامة تشمل كل الفروع', 'Leave empty for a global holiday across all branches')}
        >
          <Select
            name="branch_id"
            value={f.branch_id}
            onChange={set('branch_id')}
            placeholder={tr('عامة — كل الفروع', 'Global — All Branches')}
            options={optionsFromList(branches, 'id', (b) => b.name)}
          />
        </Field>
        <Field label={tr('التاريخ', 'Date')} name="date" errors={errors}>
          <DatePicker name="date" min={today} value={f.date} onChange={set('date')} required />
        </Field>
        <Field label={tr('اسم العطلة', 'Holiday Name')} name="name" errors={errors}>
          <input name="name" value={f.name} onChange={set('name')} placeholder={tr('مثال: عيد الفطر', 'e.g., Eid Al-Fitr')} required />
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

/* ------------------------------ Working days ------------------------------ */
function WorkingDaysTab() {
  const { tr } = useLang();
  const { items: branches } = useBranches();
  const [branchId, setBranchId] = useState('');

  const week = useFetch(
    () => (branchId ? workingDaysApi.list(branchId) : Promise.resolve(null)),
    [branchId],
  );
  const days = week.data?.working_days || [];

  return (
    <div>
      <div className="toolbar ui-list-toolbar">
        <Field label={tr('الفرع', 'Branch')} hint={tr('اختر فرعاً لعرض وتعديل أسبوع دوامه', 'Select a branch to view and edit its weekly schedule')}>
          <Select
            name="branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            placeholder={tr('اختر الفرع…', 'Select branch…')}
            options={optionsFromList(branches, 'id', (b) => b.name)}
          />
        </Field>
      </div>

      {!branchId && <Empty text={tr('اختر فرعاً أولاً — أيام العمل تُدار لكل فرع على حدة', 'Select a branch first — working days are managed per branch')} />}
      {branchId && week.loading && <Spinner />}
      <ErrorBox error={week.error} onRetry={week.reload} />
      {branchId && !week.loading && !week.error && days.length > 0 && (
        <div className="card">
          <div className="page-sub" style={{ marginBottom: 12 }}>
            {tr(
              'الأسبوع الافتراضي: السبت–الخميس مفتوح 08:00–16:00، والجمعة مغلقة.',
              'Default week: Saturday–Thursday open 08:00–16:00, Friday closed.',
            )}
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('اليوم', 'Day')}</th>
                  <th>{tr('مفتوح؟', 'Open?')}</th>
                  <th>{tr('من', 'From')}</th>
                  <th>{tr('إلى', 'To')}</th>
                  <th>{tr('إجراء', 'Action')}</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <WorkingDayRow key={`${branchId}-${d.weekday}`} branchId={Number(branchId)} day={d} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function WorkingDayRow({ branchId, day }) {
  const { lang, tr } = useLang();
  const { hasPermission } = useAuth();
  const [isOpen, setIsOpen] = useState(!!day.is_open);
  const [openTime, setOpenTime] = useState(day.open_time || '08:00');
  const [closeTime, setCloseTime] = useState(day.close_time || '16:00');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(() => ({
    isOpen: !!day.is_open,
    openTime: day.open_time || '08:00',
    closeTime: day.close_time || '16:00',
  }));
  const dirty = isOpen !== saved.isOpen || openTime !== saved.openTime || closeTime !== saved.closeTime;

  const save = async () => {
    if (busy) return;
    setBusy(true); setError(null); setErrors(null); setNotice(null);
    try {
      await workingDaysApi.save({
        branch_id: branchId,
        weekday: day.weekday,
        is_open: isOpen,
        open_time: isOpen ? openTime : null,
        close_time: isOpen ? closeTime : null,
      });
      setSaved({ isOpen, openTime, closeTime });
      setNotice(tr('تم الحفظ', 'Saved'));
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  return (
    <tr>
      <td><strong>{label(WEEKDAYS, day.weekday, lang)}</strong></td>
      <td>
        <label className="checkbox-line" style={{ marginBottom: 0 }}>
          <input type="checkbox" checked={isOpen} onChange={(e) => setIsOpen(e.target.checked)} />{' '}
          {isOpen ? tr('مفتوح', 'Open') : tr('مغلق', 'Closed')}
        </label>
      </td>
      <td>
        <input type="time" value={openTime} disabled={!isOpen} onChange={(e) => setOpenTime(e.target.value)} style={{ maxWidth: 120 }} />
        {errors?.open_time?.[0] && <div className="err" style={{ color: 'var(--danger)', fontSize: 12 }}>{errors.open_time[0]}</div>}
      </td>
      <td>
        <input type="time" value={closeTime} disabled={!isOpen} onChange={(e) => setCloseTime(e.target.value)} style={{ maxWidth: 120 }} />
        {errors?.close_time?.[0] && <div className="err" style={{ color: 'var(--danger)', fontSize: 12 }}>{errors.close_time[0]}</div>}
      </td>
      <td>
        <div className="btn-row">
          {hasPermission('schedules.manage') && (
          <button className="btn small primary" disabled={busy || !dirty} onClick={save}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          )}
          {dirty && <span className="badge">{tr('تعديلات غير محفوظة', 'Unsaved changes')}</span>}
          {notice && !dirty && <span style={{ color: 'var(--ok)', fontSize: 12.5 }}>{notice}</span>}
        </div>
        {error && <div style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 4 }}>{error.message}</div>}
      </td>
    </tr>
  );
}
