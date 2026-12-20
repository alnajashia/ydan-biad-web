// Arabic labels for backend enum values (values verified against the
// Laravel enums in ~/workspace/backend-phase1).

export const ROLES = {
  admin: 'مدير النظام',
  employee: 'موظف فرع',
  branch_manager: 'مدير فرع',
  warehouse_keeper: 'أمين المخزن',
  customer: 'عميل',
  courier: 'موصّل',
  driver: 'سائق',
};

export const USER_STATUSES = {
  active: 'مفعّل',
  inactive: 'غير مفعّل',
  suspended: 'موقوف / بانتظار التفعيل',
};

export const TRIP_STATUSES = {
  scheduled: 'مجدولة',
  in_progress: 'جارية',
  completed: 'مكتملة',
  cancelled: 'ملغاة',
};

export const SHIPMENT_STATUSES = {
  awaiting_pickup: 'بانتظار مندوب استلام الشحنة',
  to_source_branch: 'في طريقها إلى فرع الإرسال',
  at_source_branch: 'في فرع الإرسال',
  in_transit: 'في الطريق إلى فرع الوجهة',
  at_destination_branch: 'في فرع الوجهة',
  out_for_delivery: 'في طريقها إلى المستلم',
  delivered: 'تم التسليم',
  cancelled: 'ملغاة',
  on_hold: 'معلقة',
};

// حالتا المخزن (V6 — مستقلتان عن ShipmentStatus): حقل warehouse_state
// في الشحنة، وقيمه not_transferred / transferred.
export const WAREHOUSE_STATES = {
  not_transferred: 'لم يحول',
  transferred: 'تم التحويل',
};

export const VEHICLE_TYPES = {
  truck: 'شاحنة',
  van: 'فان',
  pickup: 'هيلوكس',
  motorcycle: 'دراجة نارية',
};

export const TRANSFER_STATUSES = {
  pending: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
};

export function label(map, value) {
  if (value === null || value === undefined || value === '') return '—';
  return map[value] || value;
}

export function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '—';
  const num = Number(n);
  if (Number.isNaN(num)) return String(n);
  return num.toLocaleString('en-US');
}

export function fmtMoney(n) {
  if (n === null || n === undefined) return '—';
  return `${fmtNum(n)} ر.ي`;
}

// A shipment has a sender (origin) branch, an actual weight and a
// calculated price only after it is received at the origin branch
// (at_source_branch onward). Before that — awaiting the pickup courier
// or on its way to the branch — any branch name / weight / price in the
// payload is the customer's estimate or the assigned branch, and must
// not be shown as fact: show the plain pending text instead.
const POST_RECEIPT_STATUSES = ['at_source_branch', 'in_transit', 'at_destination_branch', 'out_for_delivery', 'delivered'];
export function shipmentReceivedAtSource(s) {
  const status = (s?.status === 'on_hold' || s?.status === 'cancelled')
    ? (s?.previous_status || s?.status) : s?.status;
  return POST_RECEIPT_STATUSES.includes(status);
}
export function shipmentWeightPending(s) {
  return !shipmentReceivedAtSource(s) || !(Number(s?.total_weight ?? s?.weight) > 0);
}
export function shipmentPricePending(s) {
  return !shipmentReceivedAtSource(s) || (s?.total_price ?? s?.price) == null;
}

export function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('ar-YE', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function fmtDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('ar-YE', { dateStyle: 'medium', timeStyle: 'short' });
}

export function statusBadgeClass(status) {
  switch (status) {
    case 'active': case 'delivered': case 'completed': return 'green';
    case 'suspended': case 'pending': case 'scheduled': case 'awaiting_pickup': case 'on_hold': return 'amber';
    case 'cancelled': case 'rejected': case 'inactive': return 'red';
    case 'to_source_branch': case 'in_transit': case 'in_progress': case 'out_for_delivery': return 'teal';
    case 'at_source_branch': case 'at_destination_branch': return 'orange';
    default: return 'gray';
  }
}

// Badge colour for the two warehouse states (V6): not transferred = amber,
// transferred = green.
export function warehouseBadgeClass(state) {
  if (state === 'transferred') return 'green';
  if (state === 'not_transferred') return 'amber';
  return 'gray';
}
