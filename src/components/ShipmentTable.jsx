import { useLang } from '../i18n/LanguageContext';
import { SHIPMENT_STATUSES, fmtMoney, fmtNum, label, shipmentPricePending, shipmentReceivedAtSource, shipmentWeightPending, statusBadgeClass } from '../utils/labels';

// Shared shipments table used by Reports and admin Shipments.
export default function ShipmentTable({ items, onRowClick, showCustomer = false }) {
  const { lang, tr } = useLang();
  if (!items || items.length === 0) return null;
  const alignStart = lang === 'ar' ? 'right' : 'left';

  return (
    <div className="table-wrap">
      <table className="tbl fy-tabular">
        <thead>
          <tr>
            <th>{tr('رقم التتبع', 'Tracking #')}</th>
            <th>{tr('الحالة', 'Status')}</th>
            <th>{tr('المستلم', 'Recipient')}</th>
            <th>{tr('من فرع', 'From Branch')}</th>
            <th>{tr('إلى فرع', 'To Branch')}</th>
            <th>{tr('الطرود', 'Parcels')}</th>
            <th>{tr('الوزن (كغ)', 'Weight (kg)')}</th>
            <th>{tr('السعر الإجمالي', 'Total Price')}</th>
            {showCustomer && <th>{tr('العميل', 'Customer')}</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.id} className={onRowClick ? 'clickable' : ''} onClick={() => onRowClick?.(s)}>
              <td dir="ltr" style={{ textAlign: alignStart }}>{s.tracking_number}</td>
              <td><span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status, lang)}</span></td>
              <td>
                {s.recipient_name}
                <div style={{ color: 'var(--muted)', fontSize: 12 }} dir="ltr">{s.recipient_phone}</div>
              </td>
              <td>{shipmentReceivedAtSource(s) && s.sender_branch?.name ? s.sender_branch.name : tr('لم تصل إلى فرع الإرسال بعد', 'Not yet at origin branch')}</td>
              <td>{s.receiver_branch?.name || '—'}</td>
              <td>{fmtNum(s.parcels_count)}</td>
              <td>{shipmentWeightPending(s) ? tr('لم يوزن بعد', 'Not weighed yet') : fmtNum(s.total_weight)}</td>
              <td>{shipmentPricePending(s) ? tr('لم يحسب بعد', 'Not calculated yet') : fmtMoney(s.total_price, lang)}</td>
              {showCustomer && <td>{s.customer?.name || '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
