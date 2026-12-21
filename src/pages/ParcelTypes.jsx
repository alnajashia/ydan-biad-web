import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { parcelTypesApi, parcelTypeRequestsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Pagination, Select, Spinner, optionsFrom } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { useAuth } from '../auth/AuthContext';
import { PARCEL_TYPE_REQUEST_STATUSES, fmtDateTime, label, statusBadgeClass } from '../utils/labels';
import { changed, filled } from '../utils/formState';

// Parcel types catalog (add / edit / delete) plus customer requests
// for new types: approving a request inserts it into the catalog
// above, so the types list reloads after a review.
export default function ParcelTypes() {
  const { tr } = useLang();
  const { hasPermission } = useAuth();
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [form, setForm] = useState(null); // null | {} (new) | type (edit)
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState('');
  const [codeFilter, setCodeFilter] = useState(''); // '' | 'with' | 'without'

  const types = useFetch(() => parcelTypesApi.list());
  const typeItems = types.data?.data || [];
  const visibleTypes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return typeItems.filter((type) => {
      if (codeFilter === 'with' && !type.code) return false;
      if (codeFilter === 'without' && type.code) return false;
      if (!q) return true;
      return [type.name_ar, type.name_en, type.code]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [typeItems, search, codeFilter]);
  const filtering = Boolean(search || codeFilter);

  const removeType = async (type) => {
    if (busyId) return;
    if (!window.confirm(tr(`حذف نوع الطرد «${type.name_ar}»؟`, `Delete parcel type "${type.name_en || type.name_ar}"?`))) return;
    setBusyId(type.id);
    setActionError(null);
    setNotice(null);
    try {
      await parcelTypesApi.remove(type.id);
      setNotice(tr(`تم حذف نوع الطرد «${type.name_ar}»`, `Parcel type "${type.name_en || type.name_ar}" deleted`));
      types.reload();
    } catch (err) {
      // In-use types come back 422 with the reason — show it as-is.
      setActionError(err);
    } finally { setBusyId(null); }
  };

  return (
    <div>
      <h1 className="page-title">{tr('أنواع الطرود', 'Parcel Types')}</h1>
      <div className="page-sub">
        {tr('أنواع الطرود المتاحة في التطبيق، وطلبات العملاء لإضافة أنواع جديدة', 'Parcel types available in the app, and customer requests for new types')}
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div className="toolbar ui-list-toolbar">
        <div className="field ui-search-field">
          <label htmlFor="parcel-type-search">{tr('بحث', 'Search')}</label>
          <input
            id="parcel-type-search" type="search" value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('ابحث بالاسم العربي أو الإنجليزي أو الكود…', 'Search by Arabic name, English name or code…')}
          />
        </div>
        <Field label={tr('الكود', 'Code')}>
          <Select
            name="codeFilter" value={codeFilter}
            onChange={(e) => setCodeFilter(e.target.value)}
            placeholder={tr('الكل', 'All')}
            options={[
              { value: 'with', label: tr('له كود', 'Has a code') },
              { value: 'without', label: tr('بلا كود', 'No code') },
            ]}
          />
        </Field>
        {filtering && (
          <button type="button" className="btn" onClick={() => { setSearch(''); setCodeFilter(''); }}>
            {tr('مسح البحث والفلترة', 'Clear search & filters')}
          </button>
        )}
        <span className="hint" role="status">
          {tr(`النتائج: ${visibleTypes.length} من ${typeItems.length} نوع طرد`, `Results: ${visibleTypes.length} of ${typeItems.length} parcel types`)}
        </span>
        {hasPermission('parcel_types.manage') && <button className="btn primary ui-toolbar-end" onClick={() => setForm({})}>{tr('+ نوع طرد جديد', '+ New Parcel Type')}</button>}
      </div>

      <div className="card">
        {types.loading && <Spinner />}
        <ErrorBox error={types.error} onRetry={types.reload} />
        {!types.loading && typeItems.length === 0 && <Empty text={tr('لا توجد أنواع طرود بعد', 'No parcel types yet')} />}
        {!types.loading && typeItems.length > 0 && visibleTypes.length === 0 && (
          <Empty text={tr('لا أنواع طرود مطابقة لبحثك — جرّب كلمة أخرى أو امسح البحث والفلترة', 'No parcel types match your search — try another word or clear the search & filters')} />
        )}
        {visibleTypes.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('الاسم بالعربية', 'Arabic Name')}</th>
                  <th>{tr('الاسم بالإنجليزية', 'English Name')}</th>
                  <th>{tr('الكود', 'Code')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {visibleTypes.map((type) => (
                  <tr key={type.id}>
                    <td>{type.name_ar}</td>
                    <td>{type.name_en || '—'}</td>
                    <td dir="ltr" style={{ textAlign: 'right' }}>{type.code || '—'}</td>
                    <td>
                      <div className="btn-row">
                        {hasPermission('parcel_types.manage') && (<>
                        <button className="btn small" onClick={() => setForm(type)}>{tr('تعديل', 'Edit')}</button>
                        <button className="btn small danger" disabled={!!busyId} onClick={() => removeType(type)}>{busyId === type.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}</button>
                        </>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <RequestsSection
        onNotice={setNotice}
        onError={setActionError}
        onApproved={(req) => {
          // Immediate UI: the approved name joins the catalog above
          // at once; the reload right after reconciles with the
          // server (real id/code) and the mutation already cleared
          // every cached reference list in the console.
          types.setData((prev) => {
            const items = prev?.data || [];
            if (!req || items.some((t) => t.name_ar === req.requested_name)) return prev;
            return {
              ...(prev || {}),
              data: [...items, { id: `approved-${req.id}`, name_ar: req.requested_name, name_en: null, code: null }],
            };
          });
          types.reload().catch(() => {});
        }}
      />

      {form !== null && (
        <ParcelTypeForm
          type={form.id ? form : null}
          onClose={() => setForm(null)}
          onDone={(msg) => { setForm(null); setNotice(msg); types.reload(); }}
        />
      )}
    </div>
  );
}

function ParcelTypeForm({ type, onClose, onDone }) {
  const { tr } = useLang();
  const [initialForm] = useState(() => ({
    name_ar: type?.name_ar || '',
    name_en: type?.name_en || '',
    code: type?.code || '',
  }));
  const [f, setF] = useState(initialForm);
  // Grey until ready: edit = something changed; create = Arabic
  // name filled (English name and code are optional).
  const dirty = changed(initialForm, f);
  const canSave = type ? dirty : filled(f.name_ar);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    const body = {
      name_ar: f.name_ar.trim(),
      name_en: f.name_en.trim() || null,
      code: f.code.trim() || null,
    };
    try {
      if (type) {
        await parcelTypesApi.update(type.id, body);
        onDone(tr(`تم تحديث نوع الطرد «${body.name_ar}»`, `Parcel type "${body.name_en || body.name_ar}" updated`));
      } else {
        await parcelTypesApi.create(body);
        onDone(tr(`تمت إضافة نوع الطرد «${body.name_ar}»`, `Parcel type "${body.name_en || body.name_ar}" added`));
      }
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={type ? `${tr('تعديل نوع الطرد:', 'Edit Parcel Type:')} ${type.name_ar}` : tr('نوع طرد جديد', 'New Parcel Type')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label={tr('الاسم بالعربية', 'Arabic Name')} name="name_ar" errors={errors}>
          <input name="name_ar" value={f.name_ar} onChange={set('name_ar')} required />
        </Field>
        <Field label={tr('الاسم بالإنجليزية (اختياري)', 'English Name (Optional)')} name="name_en" errors={errors}>
          <input name="name_en" value={f.name_en} onChange={set('name_en')} dir="ltr" style={{ textAlign: 'left' }} />
        </Field>
        <Field label={tr('الكود — أحرف إنجليزية صغيرة وشرطة سفلية، مثال: documents', 'Code — lowercase English + underscores, e.g. documents')} name="code" errors={errors}>
          <input name="code" value={f.code} onChange={set('code')} dir="ltr" style={{ textAlign: 'left' }} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>{busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}</button>
          {type && dirty && <span className="badge">{tr('تعديلات غير محفوظة', 'Unsaved changes')}</span>}
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

function RequestsSection({ onNotice, onError, onApproved }) {
  const { lang, tr } = useLang();
  const { hasPermission } = useAuth();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);

  const list = useFetch(
    () => parcelTypeRequestsApi.list({ status: status || undefined, page }),
    [status, page],
  );
  const { items, meta } = pageOf(list.data);

  const review = async (req, approve) => {
    if (busyId) return;
    const question = approve
      ? tr(`اعتماد طلب نوع الطرد «${req.requested_name}»؟`, `Approve parcel type request "${req.requested_name}"?`)
      : tr(`رفض طلب نوع الطرد «${req.requested_name}»؟`, `Reject parcel type request "${req.requested_name}"?`);
    if (!window.confirm(question)) return;
    setBusyId(req.id);
    onError(null);
    onNotice(null);
    try {
      if (approve) await parcelTypeRequestsApi.approve(req.id);
      else await parcelTypeRequestsApi.reject(req.id);
      onNotice(approve
        ? tr(`تم اعتماد «${req.requested_name}» وإضافته إلى قائمة أنواع الطرود`, `"${req.requested_name}" approved and added to the parcel types list`)
        : tr(`تم رفض طلب «${req.requested_name}»`, `Request "${req.requested_name}" rejected`));
      // Immediate UI: the request row shows its new status now; the
      // reload reconciles counts/order with the server.
      list.setData((prev) => (prev?.data
        ? { ...prev, data: prev.data.map((r) => (r.id === req.id ? { ...r, status: approve ? 'approved' : 'rejected' } : r)) }
        : prev));
      list.reload().catch(() => {});
      if (approve) onApproved(req);
    } catch (err) {
      onError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <h2 className="page-title" style={{ marginTop: 28, fontSize: 20 }}>{tr('طلبات إضافة أنواع جديدة', 'New Type Requests')}</h2>
      <div className="page-sub">
        {tr('طلبات العملاء لإضافة نوع طرد جديد — الاعتماد يضيف الاسم إلى قائمة الأنواع أعلاه', 'Customer requests for a new parcel type — approving adds the name to the list above')}
      </div>

      <div className="toolbar ui-list-toolbar">
        <Field label={tr('الحالة', 'Status')}>
          <Select
            name="status" value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            placeholder={tr('كل الحالات', 'All Statuses')} options={optionsFrom(PARCEL_TYPE_REQUEST_STATUSES, lang)}
          />
        </Field>
        {status && (
          <button type="button" className="btn" onClick={() => { setStatus(''); setPage(1); }}>
            {tr('مسح الفلترة', 'Clear filter')}
          </button>
        )}
        <span className="hint" role="status">
          {tr(`النتائج: ${meta?.total ?? items.length} طلب`, `Results: ${meta?.total ?? items.length} requests`)}
        </span>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text={tr('لا توجد طلبات مطابقة', 'No matching requests')} />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('النوع المطلوب', 'Requested Type')}</th>
                  <th>{tr('الوصف', 'Description')}</th>
                  <th>{tr('العميل', 'Customer')}</th>
                  <th>{tr('الحالة', 'Status')}</th>
                  <th>{tr('طُلب في', 'Requested At')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td>{r.requested_name}</td>
                    <td>{r.description || '—'}</td>
                    <td>
                      {r.customer_name || tr('عميل غير معروف', 'Unknown Customer')}
                      {r.customer_phone && <div style={{ color: 'var(--muted)', fontSize: 12 }} dir="ltr">{r.customer_phone}</div>}
                    </td>
                    <td><span className={`badge ${statusBadgeClass(r.status)}`}>{label(PARCEL_TYPE_REQUEST_STATUSES, r.status, lang)}</span></td>
                    <td>{fmtDateTime(r.created_at, lang)}</td>
                    <td>
                      {r.status === 'pending' && (
                        <div className="btn-row">
                          {hasPermission('parcel_types.manage') && (<>
                          <button className="btn small teal" disabled={!!busyId} onClick={() => review(r, true)}>{busyId === r.id ? tr('جارٍ التنفيذ…', 'Working…') : tr('اعتماد', 'Approve')}</button>
                          <button className="btn small danger" disabled={!!busyId} onClick={() => review(r, false)}>{busyId === r.id ? tr('جارٍ التنفيذ…', 'Working…') : tr('رفض', 'Reject')}</button>
                          </>)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>
    </>
  );
}
