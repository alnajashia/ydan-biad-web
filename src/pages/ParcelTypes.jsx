import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { parcelTypesApi, parcelTypeRequestsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Pagination, Select, Spinner, optionsFrom } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { PARCEL_TYPE_REQUEST_STATUSES, fmtDateTime, label, statusBadgeClass } from '../utils/labels';

// Parcel types catalog (add / edit / delete) plus customer requests
// for new types: approving a request inserts it into the catalog
// above, so the types list reloads after a review.
export default function ParcelTypes() {
  const { tr } = useLang();
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [form, setForm] = useState(null); // null | {} (new) | type (edit)
  const [busyId, setBusyId] = useState(null);

  const types = useFetch(() => parcelTypesApi.list());
  const typeItems = types.data?.data || [];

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
        <button className="btn primary" onClick={() => setForm({})}>{tr('+ نوع طرد جديد', '+ New Parcel Type')}</button>
      </div>

      <div className="card">
        {types.loading && <Spinner />}
        <ErrorBox error={types.error} onRetry={types.reload} />
        {!types.loading && typeItems.length === 0 && <Empty text={tr('لا توجد أنواع طرود بعد', 'No parcel types yet')} />}
        {typeItems.length > 0 && (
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
                {typeItems.map((type) => (
                  <tr key={type.id}>
                    <td>{type.name_ar}</td>
                    <td>{type.name_en || '—'}</td>
                    <td dir="ltr" style={{ textAlign: 'right' }}>{type.code || '—'}</td>
                    <td>
                      <div className="btn-row">
                        <button className="btn small" onClick={() => setForm(type)}>{tr('تعديل', 'Edit')}</button>
                        <button className="btn small danger" disabled={!!busyId} onClick={() => removeType(type)}>{busyId === type.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}</button>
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
        onApproved={() => types.reload()}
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
  const [f, setF] = useState({
    name_ar: type?.name_ar || '',
    name_en: type?.name_en || '',
    code: type?.code || '',
  });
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
          <button className="btn primary" disabled={busy}>{busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}</button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

function RequestsSection({ onNotice, onError, onApproved }) {
  const { lang, tr } = useLang();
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
      list.reload();
      if (approve) onApproved();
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
                          <button className="btn small teal" disabled={!!busyId} onClick={() => review(r, true)}>{busyId === r.id ? tr('جارٍ التنفيذ…', 'Working…') : tr('اعتماد', 'Approve')}</button>
                          <button className="btn small danger" disabled={!!busyId} onClick={() => review(r, false)}>{busyId === r.id ? tr('جارٍ التنفيذ…', 'Working…') : tr('رفض', 'Reject')}</button>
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
