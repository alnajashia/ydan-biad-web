// Arabic labels for backend enum values (values verified against the
// Laravel enums in ~/workspace/backend-phase1).

export const ROLES = {
  admin: 'مدير النظام',
  branch_manager: 'مدير فرع',
  warehouse_keeper: 'أمين مخزن',
  employee: 'موظف فرع',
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

// Owner's 7 journey states (2026-12-13 status list); the 4 exception
// states (cancelled / on_hold) are not
// journey steps.
export const CUSTOMER_SHIPMENT_STATES = [
  'awaiting_pickup',
  'to_source_branch',
  'at_source_branch',
  'in_transit',
  'at_destination_branch',
  'out_for_delivery',
  'delivered',
];

export const WAREHOUSE_STATES = {
  not_transferred: 'لم تُحوَّل للمخزن',
  transferred: 'تم التحويل للمخزن',
};

export const WEEKDAYS = {
  0: 'الأحد',
  1: 'الاثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
  6: 'السبت',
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


// Arabic display name for a branch. Branch rows are sometimes named
// with a machine code (e.g. «taiz-city») — the UI must never show that
// code. An Arabic stored name wins; otherwise the name is built from
// the branch's Arabic city/district (resolved by the caller from the
// reference data, or carried on the payload), falling back to the
// governorate named in the code itself.
const GOVERNORATE_NAMES_AR = {
  abyan: 'أبين', amanat_al_asimah: 'أمانة العاصمة', ibb: 'إب',
  al_bayda: 'البيضاء', taiz: 'تعز', al_jawf: 'الجوف',
  al_hudaydah: 'الحديدة', hadramawt: 'حضرموت', hajjah: 'حجة',
  dhamar: 'ذمار', raymah: 'ريمة', socotra: 'سقطرى', shabwah: 'شبوة',
  saada: 'صعدة', sanaa: 'صنعاء', al_dhalee: 'الضالع', aden: 'عدن',
  amran: 'عمران', lahij: 'لحج', marib: 'مأرب', al_mahwit: 'المحويت',
  al_mahrah: 'المهرة',
};
const hasArabic = (v) => typeof v === 'string' && /[\u0600-\u06FF]/.test(v);

export function branchDisplayName(branch, cityName, districtName) {
  if (!branch) return '—';
  const raw = branch.name_ar || branch.name || '';
  if (hasArabic(raw)) return raw;
  const cityAr = [branch.city?.name_ar, branch.city_name, cityName?.(branch.city_id)]
    .find(hasArabic);
  const districtAr = [branch.district?.name_ar, branch.district_name, districtName?.(branch.district_id)]
    .find(hasArabic);
  if (cityAr) {
    return districtAr && districtAr !== cityAr ? `فرع ${cityAr} — ${districtAr}` : `فرع ${cityAr}`;
  }
  if (districtAr) return `فرع ${districtAr}`;
  const slug = String(raw).toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_+|_+$/g, '');
  const code = Object.keys(GOVERNORATE_NAMES_AR)
    .sort((a, b) => b.length - a.length)
    .find((c) => slug === c || slug.startsWith(`${c}_`) || slug.endsWith(`_${c}`) || slug.includes(`_${c}_`));
  if (code) return `فرع ${GOVERNORATE_NAMES_AR[code]}`;
  return 'فرع';
}

export function currentLang(lang) {
  if (lang === 'ar' || lang === 'en') return lang;
  try { return localStorage.getItem('yb-lang') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
}

export function label(map, value, lang) {
  if (value === null || value === undefined || value === '') return '—';
  const entry = map[value];
  if (entry && typeof entry === 'object') return entry[currentLang(lang)] ?? entry.ar ?? entry.en ?? value;
  return entry || value;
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
