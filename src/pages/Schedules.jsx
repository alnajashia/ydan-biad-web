import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { holidaysApi, locationsApi, workingDaysApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFromList } from '../components/ui';
import { WEEKDAYS, fmtDate, label } from '../utils/labels';

// Branch schedules: global + per-branch holidays, and the 7-day working
// week per branch. Admins manage any branch (branch_id empty = global
// holiday). The working-days endpoint requires a branch_id (422 without
// one), so the week editor stays behind a branch picker.
export default function Schedules() {
  const [tab, setTab] = useState('holidays');
  return (
    <div>
      <h1 className="page-title">العطل وأيام العمل</h1>
      <div className="page-sub">أيام العطل (عامة أو لفرع محدد) وأيام الدوام الأسبوعية لكل فرع — تُستخدم في حساب التواريخ المتاحة للاستلام</div>
      <div className="tabs">
        <button className={tab === 'holidays' ? 'active' : ''} onClick={() => setTab('holidays')}>العطل</button>
        <button className={tab === 'working-days' ? 'active' : ''} onClick={() => setTab('working-days')}>أيام العمل</button>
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
  const { items: branches, byId } = useBranches();
  const [branchFilter, setBranchFilter] = useState(''); // '' = all, 'global' = global only, id = one branch
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const list = useFetch(
    () => holidaysApi.list(branchFilter && branchFilter !== 'global' ? { branch_id: branchFilter } : {}),
    [branchFilter],
  );
  const all = pageOf(list.data).items;
  const items = branchFilter === 'global' ? all.filter((h) => h.branch_id == null) : all;

  const remove = async (h) => {
    if (!window.confirm(`حذف عطلة «${h.name}» في ${fmtDate(h.date)}؟`)) return;
    setActionError(null);
    try {
      await holidaysApi.remove(h.id);
      setNotice('تم حذف العطلة');
      list.reload();
    } catch (err) { setActionError(err); }
  };

  return (
    <div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <Field label="الفرع">
          <Select
            name="branch" value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            options={[{ value: '', label: 'كل الفروع + العامة' }, { value: 'global', label: 'عامة (كل الفروع)' }, ...optionsFromList(branches, 'id', (b) => b.name)]}
          />
        </Field>
        <button className="btn primary" onClick={() => setShowForm(true)}>+ عطلة جديدة</button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا توجد عطل مطابقة" />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>التاريخ</th><th>الاسم</th><th>الفرع</th><th>إجراءات</th></tr></thead>
              <tbody>
                {items.map((h) => (
                  <tr key={h.id}>
                    <td>{fmtDate(h.date)}</td>
                    <td>{h.name}</td>
                    <td>{h.branch_id == null ? 'عامة — كل الفروع' : (byId.get(h.branch_id)?.name || `#${h.branch_id}`)}</td>
                    <td>
                      <button className="btn small danger" onClick={() => remove(h)}>حذف</button>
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
          onDone={() => { setShowForm(false); setNotice('تمت إضافة العطلة'); list.reload(); }}
        />
      )}
    </div>
  );
}

function HolidayFormModal({ branches, onClose, onDone }) {
  const [f, setF] = useState({ branch_id: '', date: '', name: '' });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const today = new Date().toISOString().slice(0, 10);

  const submit = async (e) => {
    e.preventDefault();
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
    <Modal title="عطلة جديدة" onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="الفرع" name="branch_id" errors={errors} hint="اتركه فارغاً لعطلة عامة تشمل كل الفروع">
          <Select name="branch_id" value={f.branch_id} onChange={set('branch_id')} placeholder="عامة — كل الفروع" options={optionsFromList(branches, 'id', (b) => b.name)} />
        </Field>
        <Field label="التاريخ" name="date" errors={errors}>
          <input name="date" type="date" min={today} value={f.date} onChange={set('date')} required />
        </Field>
        <Field label="اسم العطلة" name="name" errors={errors}>
          <input name="name" value={f.name} onChange={set('name')} placeholder="مثال: عيد الفطر" required />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------ Working days ------------------------------ */
function WorkingDaysTab() {
  const { items: branches } = useBranches();
  const [branchId, setBranchId] = useState('');

  const week = useFetch(
    () => (branchId ? workingDaysApi.list(branchId) : Promise.resolve(null)),
    [branchId],
  );
  const days = week.data?.working_days || [];

  return (
    <div>
      <div className="toolbar">
        <Field label="الفرع" hint="اختر فرعاً لعرض وتعديل أسبوع دوامه">
          <Select
            name="branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}
            placeholder="اختر الفرع…" options={optionsFromList(branches, 'id', (b) => b.name)}
          />
        </Field>
      </div>

      {!branchId && <Empty text="اختر فرعاً أولاً — أيام العمل تُدار لكل فرع على حدة" />}
      {branchId && week.loading && <Spinner />}
      <ErrorBox error={week.error} onRetry={week.reload} />
      {branchId && !week.loading && !week.error && days.length > 0 && (
        <div className="card">
          <div className="page-sub" style={{ marginBottom: 12 }}>
            الأسبوع الافتراضي: السبت–الخميس مفتوح 08:00–16:00، والجمعة مغلقة. أي يوم بلا صف محفوظ يظهر بهذه القيم الافتراضية.
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>اليوم</th><th>مفتوح؟</th><th>من</th><th>إلى</th><th>إجراء</th></tr></thead>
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
  const [isOpen, setIsOpen] = useState(!!day.is_open);
  const [openTime, setOpenTime] = useState(day.open_time || '08:00');
  const [closeTime, setCloseTime] = useState(day.close_time || '16:00');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const dirty = isOpen !== !!day.is_open || openTime !== (day.open_time || '08:00') || closeTime !== (day.close_time || '16:00');

  const save = async () => {
    setBusy(true); setError(null); setErrors(null); setNotice(null);
    try {
      await workingDaysApi.save({
        branch_id: branchId,
        weekday: day.weekday,
        is_open: isOpen,
        open_time: isOpen ? openTime : null,
        close_time: isOpen ? closeTime : null,
      });
      setNotice('تم الحفظ');
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  return (
    <tr>
      <td><strong>{label(WEEKDAYS, day.weekday)}</strong></td>
      <td>
        <label className="checkbox-line" style={{ marginBottom: 0 }}>
          <input type="checkbox" checked={isOpen} onChange={(e) => setIsOpen(e.target.checked)} /> {isOpen ? 'مفتوح' : 'مغلق'}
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
          <button className="btn small primary" disabled={busy || !dirty} onClick={save}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          {notice && <span style={{ color: 'var(--ok)', fontSize: 12.5 }}>{notice}</span>}
        </div>
        {error && <div style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 4 }}>{error.message}</div>}
      </td>
    </tr>
  );
}
