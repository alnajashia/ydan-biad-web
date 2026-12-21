import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { courierAssignmentApi, employeeApi } from '../api/endpoints';
import { ErrorBox, Field } from './ui';
import { CourierSelect } from './roster';
import WeighShipment, { parseActualWeight } from './WeighShipment';
import { SHIPMENT_STATUSES, WAREHOUSE_STATES, fmtMoney, fmtNum, label } from '../utils/labels';

// Shared branch-employee actions for one shipment, with the owner's
// guard applied in the UI: shipment actions are only available while the
// shipment is physically in this branch. The backend enforces the same
// rules server-side (status + branch scoping) — the disabled states here
// are only the UI layer.
//
// - «استلام الشحنة»: verify-branch-handover with the code taken from the
//   courier — the customer's pickup code, one code end-to-end.
//   Enabled while the shipment is with the pickup courier, or while a
//   branch-dropoff shipment is still awaiting receipt at the counter.
//   The actual weight (kg) is entered here: REQUIRED when the shipment
//   has not been weighed yet (لم يوزن بعد — the price is calculated
//   from it, until then لم يحسب بعد), OPTIONAL correction when the
//   courier already recorded a weight at pickup.
// - «وزن الشحنة»: standalone actual-weight entry/correction while the
//   shipment is at the source branch, before it departs.
// - «تسليم الشحنة»: assign the delivery courier. Enabled only while the
//   shipment is in this branch as destination (at_destination_branch);
//   DISABLED/grey otherwise.
// - «إسناد موصّل استلام»: assign the pickup courier, only while
//   awaiting_pickup (still with the sender).
// - «تحويل إلى المخزن»: step 1 of 2 — creates a PENDING transfer; the
//   shipment stays at_source_branch until the keeper confirms it.
export default function ShipmentActions({ shipment, onChanged }) {
  const { hasPermission } = useAuth();
  const [code, setCode] = useState('');
  const [codeErrors, setCodeErrors] = useState(null);
  const [receiptWeight, setReceiptWeight] = useState('');
  const [courierId, setCourierId] = useState('');
  const [courierErrors, setCourierErrors] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [received, setReceived] = useState(null);

  const s = shipment;
  const inBranchAsDestination = s.status === 'at_destination_branch';
  const isDropoff = s.pickup_method === 'branch_dropoff';
  const canReceive = s.status === 'to_source_branch'
    || (s.status === 'awaiting_pickup' && isDropoff);
  const canAssignPickup = s.status === 'awaiting_pickup' && !isDropoff;
  const canTransfer = s.status === 'at_source_branch';
  // Weight already recorded (e.g. by the courier at pickup) vs not yet:
  // required at receipt only when nobody has weighed it.
  const alreadyWeighed = Number(s.total_weight) > 0;
  const parsedReceiptWeight = parseActualWeight(receiptWeight);
  const receiptWeightInvalid = receiptWeight !== '' && parsedReceiptWeight == null;
  const canSubmitReceipt = canReceive && !busy && code.length === 6
    && !receiptWeightInvalid
    && (alreadyWeighed || parsedReceiptWeight != null);

  const run = async (fn, okMsg, after, setFieldErrors) => {
    if (busy) return;
    setBusy(true); setActionError(null); setNotice(null);
    try {
      const res = await fn();
      if (okMsg) setNotice(okMsg);
      if (after) after(res);
      await onChanged?.();
      return res;
    } catch (err) {
      if (setFieldErrors && err.errors) setFieldErrors(err.errors);
      else setActionError(err);
      return null;
    } finally { setBusy(false); }
  };

  const verify = (e) => {
    e.preventDefault();
    if (!canSubmitReceipt) return; // single-press; grey until valid
    setCodeErrors(null);
    run(
      () => employeeApi.verifyBranchHandover(s.id, code, parsedReceiptWeight),
      null,
      (res) => { setCode(''); setReceiptWeight(''); setReceived(res?.shipment || {}); },
      setCodeErrors,
    );
  };

  const assign = (kind) => async (e) => {
    e.preventDefault();
    setCourierErrors(null);
    const fn = kind === 'pickup'
      ? () => courierAssignmentApi.assignPickup(s.id, Number(courierId))
      : () => courierAssignmentApi.assignDelivery(s.id, Number(courierId));
    const res = await run(fn, kind === 'pickup' ? 'تم إسناد موصّل الاستلام' : 'تم إسناد موصّل التوصيل — الشحنة جاهزة للتسليم');
    if (res) setCourierId('');
  };

  if (received) {
    return (
      <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
        <div className="alert ok" style={{ marginBottom: 0 }}>
          ✓ تم استلام الشحنة بنجاح — الشحنة الآن في الفرع
          ({label({ at_source_branch: 'في فرع الإرسال' }, 'at_source_branch')}).
          {Number(received.total_weight) > 0
            ? <> الوزن الفعلي {fmtNum(received.total_weight)} كغ{received.total_price != null ? <> — السعر الإجمالي {fmtMoney(received.total_price)}</> : ' — السعر لم يحسب بعد'}.</>
            : ' لم يوزن بعد — السعر لم يحسب بعد، ويمكن وزنها من «وزن الشحنة» قبل مغادرتها الفرع.'}
        </div>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--muted)' }}>
        حالة المخزن: <strong>{label(WAREHOUSE_STATES, s.warehouse_state)}</strong>
        {s.warehouse_state === 'not_transferred' && s.status === 'at_source_branch' && ' — لم يُطلب تحويلها للمخزن بعد'}
      </div>

      {/* Receive from the courier, or from the customer at the counter
          for a branch dropoff. The actual weight is entered here so
          the price is calculated at receipt. */}
      {hasPermission('shipments.custody') && (
      <form onSubmit={verify} style={{ marginBottom: 16 }}>
        <Field
          label={isDropoff && s.status === 'awaiting_pickup'
            ? 'استلام الشحنة — رمز التحقق من العميل'
            : 'استلام الشحنة — رمز التحقق من الموصّل'}
          name="code"
          errors={codeErrors}
          hint={canReceive
            ? (isDropoff && s.status === 'awaiting_pickup'
              ? 'أدخل الرمز الذي يعطيك إياه العميل عند تسليم الشحنة في الفرع — وهو رمز الاستلام نفسه الذي حصل عليه عند إنشاء الشحنة.'
              : 'أدخل الرمز الذي يعطيك إياه الموصّل — وهو رمز الاستلام نفسه الذي حصل عليه العميل المرسل عند إنشاء الشحنة (رمز واحد من العميل حتى الفرع).')
            : 'الاستلام متاح فقط عندما تكون الشحنة عند موصّل الاستلام (بانتظار وصولها إلى الفرع)، أو عند تسليمها في الفرع.'}
        >
          <input
            name="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••••" dir="ltr" style={{ maxWidth: 260, textAlign: 'center', letterSpacing: 6, fontSize: 18 }}
            maxLength={6} disabled={!canReceive || busy} required={canReceive}
          />
        </Field>
        <Field
          label={alreadyWeighed
            ? 'الوزن الفعلي (كغ) — اختياري'
            : 'الوزن الفعلي (كغ) — مطلوب'}
          name="actual_weight"
          errors={codeErrors}
          hint={!canReceive
            ? 'يُدخل الوزن الفعلي عند استلام الشحنة في الفرع.'
            : alreadyWeighed
              ? `الوزن المسجل حالياً ${fmtNum(s.total_weight)} كغ${s.total_price != null ? ` والسعر ${fmtMoney(s.total_price)}` : ''}. اترك الحقل فارغاً للإبقاء عليه، أو أدخل وزناً جديداً لتصحيحه وإعادة حساب السعر.`
              : 'لم يوزن بعد — زن الشحنة وأدخل وزنها الفعلي بالكيلوغرام، وسيُحسب السعر منه عند الاستلام. قبل إدخال الوزن يبقى السعر: لم يحسب بعد.'}
        >
          <input
            name="actual_weight" type="number" min="0.01" max="50000" step="any"
            inputMode="decimal" dir="ltr" style={{ maxWidth: 220, textAlign: 'center' }}
            value={receiptWeight} onChange={(e) => setReceiptWeight(e.target.value)}
            placeholder={alreadyWeighed ? String(s.total_weight) : 'مثال: 2.5'}
            disabled={!canReceive || busy} required={canReceive && !alreadyWeighed}
          />
        </Field>
        <button className="btn primary" disabled={!canSubmitReceipt}>
          {busy ? 'جارٍ التحقق…' : 'استلام الشحنة'}
        </button>
        {canReceive && !alreadyWeighed && parsedReceiptWeight == null && (
          <p style={{ color: 'var(--muted)', fontSize: 12.5, marginTop: 6, marginBottom: 0 }}>
            زر «استلام الشحنة» معطّل حتى تُدخل الوزن الفعلي الصحيح بالكيلوغرام ورمز التحقق.
          </p>
        )}
      </form>
      )}

      {/* Standalone weighing/correction while the shipment is in this
          branch, before it departs (e.g. received earlier unweighed). */}
      {canTransfer && (
        <WeighShipment shipment={s} onChanged={onChanged} />
      )}

      {/* Hand over to the delivery courier — enabled only while the
          shipment is physically in this branch as destination. */}
      {!hasPermission('shipments.assign_courier') ? null : inBranchAsDestination ? (
        <form onSubmit={assign('delivery')} style={{ marginBottom: 16 }}>
          <CourierSelect
            label="تسليم الشحنة — إسناد موصّل توصيل" name="delivery_courier_id"
            value={courierId} onChange={(e) => setCourierId(e.target.value)}
            errors={courierErrors}
            hint="بعد الإسناد يستلم الموصّل الشحنة من الفرع ويوصّلها للمستلم"
          />
          <button className="btn teal" disabled={busy || !courierId}>تسليم الشحنة</button>
        </form>
      ) : (
        <div style={{ marginBottom: 16 }}>
          <button className="btn teal" disabled title="الشحنة ليست في الفرع حالياً — التسليم متاح فقط عندما تكون في فرع الوجهة">
            تسليم الشحنة
          </button>
          <p style={{ color: 'var(--muted)', fontSize: 12.5, marginTop: 6, marginBottom: 0 }}>
            زر «تسليم الشحنة» معطّل لأن الشحنة ليست في الفرع حالياً (حالتها: {label(SHIPMENT_STATUSES, s.status)}).
          </p>
        </div>
      )}

      {canTransfer && hasPermission('warehouse.transfer') && (
        <div style={{ marginBottom: 16 }}>
          <button
            className="btn"
            disabled={busy}
            onClick={() => run(
              () => employeeApi.transferToWarehouse(s.id),
              'تم إنشاء طلب تحويل للمخزن — الشحنة تبقى «في فرع الإرسال» حتى يؤكد أمين المخزن الاستلام.',
            )}
          >
            تحويل إلى المخزن
          </button>
        </div>
      )}

      {/* Courier assignment: pickup (sender side) */}
      {canAssignPickup && hasPermission('shipments.assign_courier') && (
        <form onSubmit={assign('pickup')} style={{ marginBottom: 14 }}>
          <CourierSelect
            label="إسناد موصّل استلام (الشحنة عند المرسل)" name="pickup_courier_id"
            value={courierId} onChange={(e) => setCourierId(e.target.value)}
            errors={courierErrors}
          />
          <button className="btn" disabled={busy || !courierId}>إسناد موصّل الاستلام</button>
        </form>
      )}
    </div>
  );
}
