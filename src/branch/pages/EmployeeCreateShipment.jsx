import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { customersApi, employeeApi, referenceApi } from '../api/endpoints';
import { ErrorBox, Field, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { DatePicker } from '../components/inputs';
import { PICKUP_METHODS, PICKUP_SLOTS, branchDisplayName, fmtMoney } from '../utils/labels';
import { filled } from '../../utils/formState';

// In-branch shipment creation: same payload as the customer wizard
// (StoreCustomerShipmentRequest) plus customer_id.
// NOTE: CustomerResource currently carries no name/phone (backend gap —
// it should add the customer's full_name/phone), so the picker shows
// the name/phone when present and otherwise the saved city/district.
// Raw customer/user ids are never shown (owner's rule). /users is
// admin-only.
export default function EmployeeCreateShipment() {
  const customers = useFetch(() => customersApi.list(1, 100));
  const branchesRef = useFetch(() => referenceApi.branches());
  const parcelTypes = useFetch(() => referenceApi.parcelTypes());
  // City/district names for the customer picker: resolved from the
  // reference data by id (customers carry only city_id/district_id).
  const citiesRef = useFetch(() => referenceApi.cities());

  const customerItems = pageOf(customers.data).items;
  const cityById = useMemo(() => {
    const m = new Map();
    pageOf(citiesRef.data).items.forEach((c) => m.set(c.id, c.name_ar));
    return m;
  }, [citiesRef.data]);
  const districtById = useMemo(() => {
    const m = new Map();
    pageOf(citiesRef.data).items.forEach((c) => (c.districts || []).forEach((d) => m.set(d.id, d.name_ar)));
    return m;
  }, [citiesRef.data]);

  const customerLabel = (c) => {
    const city = cityById.get(c.city_id);
    const district = districtById.get(c.district_id);
    const place = [city, district].filter(Boolean).join(' / ');
    const name = c.user?.full_name || c.full_name || c.name || null;
    const phone = c.user?.phone || c.phone || null;
    const address = c.address_details || c.address || null;
    const parts = [name, phone, place || null, !name && !phone ? address : null].filter(Boolean);
    return parts.length ? parts.join(' — ') : 'عميل مسجل';
  };

  const [form, setForm] = useState({
    customer_id: '',
    recipient_name: '', recipient_phone: '', recipient_alt_phone: '',
    sender_branch_id: '', receiver_branch_id: '',
    pickup_method: 'branch_dropoff', pickup_person: '', pickup_address: '', pickup_area_name: '',
    pickup_date: new Date().toISOString().slice(0, 10), pickup_slot: 'morning',
    pickup_note: '', notes: '',
  });
  const [parcels, setParcels] = useState([
    { type: '', description: '', item_count: 1, weight: '', is_fragile: false, has_chemicals: false },
  ]);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setParcel = (i, k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setParcels((ps) => ps.map((p, idx) => (idx === i ? { ...p, [k]: v } : p)));
  };
  // Grey until the required fields are filled: customer, receiver
  // branch, recipient name/phone, pickup date, and every parcel's
  // type, count and weight. Pickup method/slot have defaults; the
  // sender branch defaults to the current branch.
  const canSave = filled(form.customer_id, form.receiver_branch_id, form.recipient_name,
    form.recipient_phone, form.pickup_date)
    && parcels.length > 0
    && parcels.every((p) => filled(p.type, p.item_count, p.weight));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null); setCreated(null);
    const body = {
      customer_id: Number(form.customer_id),
      recipient_name: form.recipient_name,
      recipient_phone: form.recipient_phone,
      recipient_alt_phone: form.recipient_alt_phone || null,
      sender_branch_id: form.sender_branch_id === '' ? null : Number(form.sender_branch_id),
      receiver_branch_id: form.receiver_branch_id === '' ? null : Number(form.receiver_branch_id),
      pickup_method: form.pickup_method,
      pickup_person: form.pickup_person || null,
      pickup_address: form.pickup_address || null,
      pickup_area_name: form.pickup_area_name || null,
      pickup_date: form.pickup_date,
      pickup_slot: form.pickup_slot,
      pickup_note: form.pickup_note || null,
      notes: form.notes || null,
      parcels: parcels.map((p) => ({
        type: p.type,
        description: p.description || null,
        item_count: Number(p.item_count) || 1,
        weight: Number(p.weight),
        is_fragile: !!p.is_fragile,
        has_chemicals: !!p.has_chemicals,
      })),
    };
    try {
      const res = await employeeApi.createShipment(body);
      setCreated(res.shipment);
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div>
        <h1 className="page-title">تم إنشاء الشحنة</h1>
        <div className="card">
          <div className="alert ok">أُنشئت الشحنة بنجاح لحساب العميل.</div>
          <dl className="kv">
            <dt>رقم التتبع</dt><dd dir="ltr" style={{ textAlign: 'right' }}>{created.tracking_number}</dd>
            <dt>المستلم</dt><dd>{created.recipient_name} — <span dir="ltr">{created.recipient_phone}</span></dd>
            <dt>السعر الإجمالي</dt><dd>{created.total_price == null ? 'لم يحسب بعد' : fmtMoney(created.total_price)}</dd>
            <dt>الوزن الإجمالي</dt><dd>{Number(created.total_weight) > 0 ? `${created.total_weight} كغ` : 'لم يوزن بعد'}</dd>
          </dl>
          <div className="btn-row" style={{ marginTop: 14 }}>
            <button className="btn primary" onClick={() => { setCreated(null); window.location.hash = '#/branch/console'; }}>العودة إلى بحث الشحنات</button>
            <button className="btn" onClick={() => setCreated(null)}>إنشاء شحنة أخرى</button>
          </div>
        </div>
      </div>
    );
  }

  const typeOptions = (parcelTypes.data?.data || []).map((t) => ({
    value: t.code || t.name_ar || t.name || String(t.id),
    label: t.name_ar || t.name || t.code,
  }));

  return (
    <div>
      <h1 className="page-title">إنشاء شحنة في الفرع</h1>
      <div className="page-sub">إنشاء شحنة لعميل حضر إلى الفرع — تُحتسب الأسعار بنفس قواعد تطبيق العميل</div>

      {(customers.loading || branchesRef.loading) && <Spinner />}
      <ErrorBox error={customers.error || branchesRef.error} />

      <form className="card" onSubmit={submit}>
        <ErrorBox error={error} />
        <h3 style={{ marginTop: 0 }}>العميل والاستلام</h3>
        <div className="form-grid">
          <Field label="العميل" name="customer_id" errors={errors}>
            <Select
              name="customer_id" value={form.customer_id} onChange={set('customer_id')} placeholder="اختر العميل…"
              options={customerItems.map((c) => ({ value: c.id, label: customerLabel(c) }))}
            />
          </Field>
          <Field label="طريقة الاستلام" name="pickup_method" errors={errors}>
            <Select name="pickup_method" value={form.pickup_method} onChange={set('pickup_method')} options={optionsFrom(PICKUP_METHODS)} />
          </Field>
          <Field label="فرع الإرسال" name="sender_branch_id" errors={errors}>
            <Select name="sender_branch_id" value={form.sender_branch_id} onChange={set('sender_branch_id')} placeholder="الفرع الحالي (افتراضي)" options={optionsFromList(branchesRef.data?.data, 'id', (b) => branchDisplayName(b, (id) => cityById.get(id), (id) => districtById.get(id)))} />
          </Field>
          <Field label="فرع الاستلام" name="receiver_branch_id" errors={errors}>
            <Select name="receiver_branch_id" value={form.receiver_branch_id} onChange={set('receiver_branch_id')} placeholder="اختر فرع الوجهة…" options={optionsFromList(branchesRef.data?.data, 'id', (b) => branchDisplayName(b, (id) => cityById.get(id), (id) => districtById.get(id)))} />
          </Field>
          <Field label="تاريخ الاستلام" name="pickup_date" errors={errors}>
            <DatePicker name="pickup_date" value={form.pickup_date} onChange={set('pickup_date')} required />
          </Field>
          <Field label="فترة الاستلام" name="pickup_slot" errors={errors}>
            <Select name="pickup_slot" value={form.pickup_slot} onChange={set('pickup_slot')} options={optionsFrom(PICKUP_SLOTS)} />
          </Field>
          <Field label="شخص الاستلام (اختياري)" name="pickup_person" errors={errors}>
            <input name="pickup_person" value={form.pickup_person} onChange={set('pickup_person')} />
          </Field>
          <Field label="منطقة الاستلام (اختياري)" name="pickup_area_name" errors={errors}>
            <input name="pickup_area_name" value={form.pickup_area_name} onChange={set('pickup_area_name')} />
          </Field>
        </div>
        <Field label="عنوان الاستلام (اختياري)" name="pickup_address" errors={errors}>
          <input name="pickup_address" value={form.pickup_address} onChange={set('pickup_address')} />
        </Field>

        <h3>بيانات المستلم</h3>
        <div className="form-grid">
          <Field label="اسم المستلم" name="recipient_name" errors={errors}>
            <input name="recipient_name" value={form.recipient_name} onChange={set('recipient_name')} required />
          </Field>
          <Field label="هاتف المستلم" name="recipient_phone" errors={errors}>
            <input name="recipient_phone" value={form.recipient_phone} onChange={set('recipient_phone')} required />
          </Field>
          <Field label="هاتف بديل (اختياري)" name="recipient_alt_phone" errors={errors}>
            <input name="recipient_alt_phone" value={form.recipient_alt_phone} onChange={set('recipient_alt_phone')} />
          </Field>
        </div>

        <h3>الطرود</h3>
        {parcels.map((p, i) => (
          <div key={i} className="card" style={{ marginBottom: 12, background: '#fafafa' }}>
            <div className="form-grid">
              <Field label="نوع الطرد" name={`parcels.${i}.type`} errors={errors}>
                {typeOptions.length > 0 ? (
                  <Select name={`parcels.${i}.type`} value={p.type} onChange={setParcel(i, 'type')} placeholder="اختر النوع…" options={typeOptions} />
                ) : (
                  <input value={p.type} onChange={setParcel(i, 'type')} placeholder="نوع الطرد" required />
                )}
              </Field>
              <Field label="الوصف" name={`parcels.${i}.description`} errors={errors}>
                <input value={p.description} onChange={setParcel(i, 'description')} />
              </Field>
              <Field label="عدد القطع" name={`parcels.${i}.item_count`} errors={errors}>
                <input type="number" min="1" max="999" value={p.item_count} onChange={setParcel(i, 'item_count')} />
              </Field>
              <Field label="الوزن (كغ)" name={`parcels.${i}.weight`} errors={errors}>
                <input type="number" min="0.1" step="any" value={p.weight} onChange={setParcel(i, 'weight')} placeholder="الوزن الفعلي بعد وزن الطرد" />
              </Field>
            </div>
            <label className="checkbox-line">
              <input type="checkbox" checked={p.is_fragile} onChange={setParcel(i, 'is_fragile')} /> قابل للكسر
            </label>
            <label className="checkbox-line">
              <input type="checkbox" checked={p.has_chemicals} onChange={setParcel(i, 'has_chemicals')} /> يحتوي مواد كيميائية
            </label>
            {parcels.length > 1 && (
              <button type="button" className="btn small danger" onClick={() => setParcels((ps) => ps.filter((_, idx) => idx !== i))}>حذف الطرد</button>
            )}
          </div>
        ))}
        <button
          type="button" className="btn small"
          onClick={() => setParcels((ps) => [...ps, { type: '', description: '', item_count: 1, weight: '', is_fragile: false, has_chemicals: false }])}
        >
          + إضافة طرد
        </button>

        <div className="form-grid" style={{ marginTop: 16 }}>
          <Field label="ملاحظة الاستلام (اختياري)" name="pickup_note" errors={errors}>
            <input name="pickup_note" value={form.pickup_note} onChange={set('pickup_note')} />
          </Field>
          <Field label="ملاحظات (اختياري)" name="notes" errors={errors}>
            <input name="notes" value={form.notes} onChange={set('notes')} />
          </Field>
        </div>

        <div className="btn-row" style={{ marginTop: 10 }}>
          <button className="btn primary" disabled={busy || !canSave}>{busy ? 'جارٍ الإنشاء…' : 'إنشاء الشحنة'}</button>
          {!busy && !canSave && <span className="hint">أكمل الحقول المطلوبة أولاً لإنشاء الشحنة.</span>}
        </div>
      </form>
    </div>
  );
}
