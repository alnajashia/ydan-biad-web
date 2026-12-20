import { SHIPMENT_STATUSES, branchDisplayName, fmtMoney, fmtNum, label, shipmentPricePending, shipmentReceivedAtSource, shipmentWeightPending, statusBadgeClass } from '../utils/labels';

// Shared shipments table used by Reports, admin Shipments and the employee console.
export default function ShipmentTable({ items, onRowClick, showCustomer = false }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>رقم التتبع</th>
            <th>الحالة</th>
            <th>المستلم</th>
            <th>من فرع</th>
            <th>إلى فرع</th>
            <th>الطرود</th>
            <th>الوزن (كغ)</th>
            <th>السعر الإجمالي</th>
            {showCustomer && <th>العميل</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.id} className={onRowClick ? 'clickable' : ''} onClick={() => onRowClick?.(s)}>
              <td dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number}</td>
              <td><span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status)}</span></td>
              <td>{s.recipient_name}<div style={{ color: 'var(--muted)', fontSize: 12 }} dir="ltr">{s.recipient_phone}</div></td>
              <td>{shipmentReceivedAtSource(s) && s.sender_branch ? branchDisplayName(s.sender_branch) : 'لم تصل إلى فرع الإرسال بعد'}</td>
              <td>{s.receiver_branch ? branchDisplayName(s.receiver_branch) : '—'}</td>
              <td>{fmtNum(s.parcels_count)}</td>
              <td>{shipmentWeightPending(s) ? 'لم يوزن بعد' : fmtNum(s.total_weight)}</td>
              <td>{shipmentPricePending(s) ? 'لم يحسب بعد' : fmtMoney(s.total_price)}</td>
              {showCustomer && <td>{s.customer?.name || '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
