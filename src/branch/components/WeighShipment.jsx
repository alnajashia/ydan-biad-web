import { useState } from 'react';
import { employeeApi } from '../api/endpoints';
import { ErrorBox, Field } from './ui';
import { fmtMoney, fmtNum } from '../utils/labels';

// Actual-weight entry at the branch (backend: POST
// /shipments/{id}/actual-weight { actual_weight } in kg, 0.01–50000).
// The price is calculated from this weight only — before it is recorded
// the shipment honestly shows «لم يوزن بعد» / «لم يحسب بعد». Weighing
// never assigns the sender branch; that happens only at branch receipt.
// Allowed while the shipment is still pre-departure (awaiting_pickup /
// to_source_branch / at_source_branch); once it leaves the source
// branch the weight and price are locked server-side.
export const WEIGHABLE_STATUSES = ['awaiting_pickup', 'to_source_branch', 'at_source_branch'];

// Returns the parsed kg value, or null when empty/invalid. Mirrors the
// backend validation (numeric, min 0.01, max 50000) so the button can
// stay grey until the entry is valid.
export function parseActualWeight(value) {
  if (value === '' || value == null) return null;
  const n = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0.01 || n > 50000) return null;
  return n;
}

export default function WeighShipment({ shipment, onChanged }) {
  const [weight, setWeight] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const s = shipment;
  if (!WEIGHABLE_STATUSES.includes(s.status)) return null;

  const alreadyWeighed = Number(s.total_weight) > 0;
  const parsed = parseActualWeight(weight);

  const submit = async (e) => {
    e.preventDefault();
    if (busy || parsed == null) return; // single-press
    setBusy(true); setError(null); setErrors(null); setNotice(null);
    try {
      const res = await employeeApi.recordActualWeight(s.id, parsed);
      const updated = res?.shipment;
      setWeight('');
      setNotice(updated && updated.total_price != null
        ? `تم تسجيل الوزن الفعلي ${fmtNum(updated.total_weight)} كغ — السعر الإجمالي ${fmtMoney(updated.total_price)}.`
        : 'تم تسجيل الوزن الفعلي وحساب السعر.');
      await onChanged?.();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} style={{ marginBottom: 16 }}>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={error} />
      <Field
        label={alreadyWeighed ? 'تصحيح الوزن الفعلي (كغ)' : 'وزن الشحنة — الوزن الفعلي (كغ)'}
        name="actual_weight"
        errors={errors}
        hint={alreadyWeighed
          ? `الوزن المسجل حالياً ${fmtNum(s.total_weight)} كغ${s.total_price != null ? ` والسعر ${fmtMoney(s.total_price)}` : ' والسعر لم يحسب بعد'}. أدخل وزناً جديداً لتصحيحه وإعادة حساب السعر — التصحيح متاح قبل مغادرة الشحنة فرع الإرسال فقط.`
          : 'لم يوزن بعد — زن الشحنة وأدخل وزنها الفعلي بالكيلوغرام، وسيُحسب السعر منه. قبل إدخال الوزن يبقى السعر: لم يحسب بعد.'}
      >
        <input
          name="actual_weight" type="number" min="0.01" max="50000" step="any"
          inputMode="decimal" dir="ltr" style={{ maxWidth: 220, textAlign: 'center' }}
          value={weight} onChange={(e) => setWeight(e.target.value)}
          placeholder={alreadyWeighed ? String(s.total_weight) : 'مثال: 2.5'}
          disabled={busy}
        />
      </Field>
      <button className="btn primary" disabled={busy || parsed == null}>
        {busy ? 'جارٍ الحفظ…' : alreadyWeighed ? 'حفظ الوزن المصحح وحساب السعر' : 'حفظ الوزن وحساب السعر'}
      </button>
    </form>
  );
}
