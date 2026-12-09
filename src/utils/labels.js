// Arabic labels for backend enum values (values verified against the
// Laravel enums in ~/workspace/backend-phase1).

export const ROLES = {
  admin: 'مدير النظام',
  employee: 'موظف فرع',
  branch_manager: 'مدير فرع',
  warehouse_keeper: 'أمين مخزن',
  customer: 'عميل',
  courier: 'موصّل',
  driver: 'سائق',
};

export const USER_STATUSES = {
  active: 'مفعّل',
  inactive: 'غير مفعّل',
  suspended: 'موقوف / بانتظار التفعيل',
};

export const GENDERS = { male: 'ذكر', female: 'أنثى' };

export const IDENTITY_TYPES = { national_id: 'بطاقة وطنية', passport: 'جواز سفر' };

export const BRANCH_STATUSES = { active: 'نشط', inactive: 'غير نشط' };

export const VEHICLE_TYPES = {
  truck: 'شاحنة',
  van: 'فان',
  pickup: 'بيك أب',
  motorcycle: 'دراجة نارية',
};

export const VEHICLE_STATUSES = {
  active: 'نشطة',
  maintenance: 'في الصيانة',
  inactive: 'غير نشطة',
};

export const TRIP_STATUSES = {
  scheduled: 'مجدولة',
  in_progress: 'جارية',
  completed: 'مكتملة',
  cancelled: 'ملغاة',
};

export const SHIPMENT_STATUSES = {
  pending: 'قيد الانتظار',
  with_pickup_courier: 'عند الموصل (مدينة المرسل)',
  in_transit: 'في الطريق',
  at_branch: 'في الفرع',
  in_warehouse: 'في المخزن',
  out_for_delivery: 'خارجة للتوصيل',
  arrived_at_destination_branch: 'وصلت فرع الوجهة',
  awaiting_delivery: 'بانتظار التسليم',
  delivered: 'تم التسليم',
  rejected: 'مرفوضة',
  cancelled: 'ملغاة',
};

export const PICKUP_METHODS = {
  current_address: 'من العنوان الحالي',
  another_address: 'من عنوان آخر',
  branch_dropoff: 'تسليم في الفرع',
};

export const PICKUP_SLOTS = {
  morning: 'صباحاً',
  afternoon: 'ظهراً',
  evening: 'مساءً',
};

export const VERIFICATION_TYPES = {
  pickup_from_customer: 'الاستلام من العميل',
  branch_handover: 'تسليم الفرع',
  delivery_to_recipient: 'التسليم للمستلم',
};

// Carbon dayOfWeek numbering: 0 = Sunday … 5 = Friday … 6 = Saturday.
// The backend default week is Saturday–Thursday open 08:00–16:00,
// Friday closed (WorkingDay::defaultFor).
export const WEEKDAYS = {
  0: 'الأحد',
  1: 'الاثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
  6: 'السبت',
};

export const PARCEL_TYPE_REQUEST_STATUSES = {
  pending: 'بانتظار المراجعة',
  approved: 'معتمدة',
  rejected: 'مرفوضة',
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
    case 'suspended': case 'pending': case 'scheduled': case 'awaiting_delivery': return 'amber';
    case 'cancelled': case 'rejected': case 'inactive': return 'red';
    case 'in_transit': case 'in_progress': case 'out_for_delivery': return 'teal';
    case 'at_branch': case 'in_warehouse': case 'arrived_at_destination_branch': return 'orange';
    default: return 'gray';
  }
}
