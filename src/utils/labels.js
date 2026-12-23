// Bilingual (Arabic & English) labels for backend enum values
// (keys verified against the Laravel enums in ~/workspace/backend-phase1).

export function currentLang(lang) {
  if (lang === 'ar' || lang === 'en') return lang;
  if (typeof document !== 'undefined' && document.documentElement.lang === 'en') {
    return 'en';
  }
  return 'ar';
}

export const ROLES = {
  admin: { ar: 'مدير النظام', en: 'System Admin' },
  employee: { ar: 'موظف فرع', en: 'Branch Staff' },
  branch_manager: { ar: 'مدير فرع', en: 'Branch Manager' },
  warehouse_keeper: { ar: 'أمين مخزن', en: 'Warehouse Keeper' },
  customer: { ar: 'عميل', en: 'Customer' },
  courier: { ar: 'موصّل', en: 'Courier' },
  driver: { ar: 'سائق', en: 'Driver' },
};

export const USER_STATUSES = {
  active: { ar: 'مفعّل', en: 'Active' },
  inactive: { ar: 'غير مفعّل', en: 'Inactive' },
  suspended: { ar: 'موقوف / بانتظار التفعيل', en: 'Suspended / Pending' },
};

export const GENDERS = {
  male: { ar: 'ذكر', en: 'Male' },
  female: { ar: 'أنثى', en: 'Female' },
};

export const IDENTITY_TYPES = {
  national_id: { ar: 'بطاقة وطنية', en: 'National ID' },
  passport: { ar: 'جواز سفر', en: 'Passport' },
};

export const BRANCH_STATUSES = {
  active: { ar: 'نشط', en: 'Active' },
  inactive: { ar: 'غير نشط', en: 'Inactive' },
  suspended: { ar: 'موقوف', en: 'Suspended' },
};

// Per-branch shipment permissions (branches.shipment_permissions):
// { view: [scopes], create: [scopes], edit: [scopes], delete: [scopes] }
// where each scope is one of all|branch|warehouse|district|city.
// `ar`/`en` are the short labels; `arDesc`/`enDesc` explain the scope.
export const SHIPMENT_PERMISSION_ACTIONS = {
  view: {
    ar: 'عرض', en: 'View',
    arDesc: 'رؤية الشحنات وفتح تفاصيلها', enDesc: 'See shipments and open their details',
  },
  create: {
    ar: 'إضافة', en: 'Create',
    arDesc: 'إنشاء شحنة جديدة', enDesc: 'Create a new shipment',
  },
  edit: {
    ar: 'تعديل', en: 'Edit',
    arDesc: 'تغيير بيانات شحنة موجودة', enDesc: 'Change an existing shipment',
  },
  delete: {
    ar: 'حذف', en: 'Delete',
    arDesc: 'حذف شحنة نهائياً', enDesc: 'Permanently delete a shipment',
  },
};

export const SHIPMENT_PERMISSION_SCOPES = {
  all: {
    ar: 'كل الشحنات', en: 'All Shipments',
    arDesc: 'كل الشحنات في النظام كله، أياً كان فرعها أو مدينتها — اختيارها يغني عن بقية المجموعات في نفس الصف',
    enDesc: 'Every shipment in the whole system, whatever its branch or city',
  },
  branch: {
    ar: 'شحنات الفرع', en: 'Branch Shipments',
    arDesc: 'الشحنات المرسلة من هذا الفرع أو القادمة إليه — وهي الاختيار المعتاد لمعظم الفروع',
    enDesc: 'Shipments sent from and received by this branch',
  },
  warehouse: {
    ar: 'مخزن الفرع', en: 'Branch Warehouse',
    arDesc: 'الشحنات الموجودة الآن فعلياً داخل مخزن هذا الفرع فقط، لا كل شحنات الفرع',
    enDesc: 'Only shipments currently in this branch\'s warehouse',
  },
  district: {
    ar: 'شحنات المديرية', en: 'District Shipments',
    arDesc: 'كل شحنات المديرية التي يقع فيها هذا الفرع، بما فيها شحنات فروع أخرى في نفس المديرية',
    enDesc: 'Shipments of the district this branch is in',
  },
  city: {
    ar: 'شحنات المدينة', en: 'City Shipments',
    arDesc: 'كل شحنات المدينة التي يقع فيها هذا الفرع، بما فيها شحنات فروع أخرى في نفس المدينة',
    enDesc: 'Shipments of the city this branch is in',
  },
};

// Default for a new branch: its own shipments for every action.
export const DEFAULT_SHIPMENT_PERMISSIONS = {
  view: ['branch'], create: ['branch'], edit: ['branch'], delete: ['branch'],
};

// Old single-mode values, only to read branches from a backend that has
// not sent shipment_permissions yet ('own' is the new 'branch').
const LEGACY_VISIBILITY_SCOPES = { all: 'all', own: 'branch', warehouse: 'warehouse', district: 'district' };

// Always returns all four actions with valid, de-duplicated scopes.
// 'all' swallows the rest of its row. A missing/invalid value falls
// back to the legacy shipment_visibility mode for viewing (default
// 'branch'), with the other actions limited to the branch itself.
export function normalizeShipmentPermissions(value, legacyVisibility) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  if (!source) {
    const viewScope = LEGACY_VISIBILITY_SCOPES[legacyVisibility] || 'branch';
    return { view: [viewScope], create: ['branch'], edit: ['branch'], delete: ['branch'] };
  }
  const out = {};
  for (const action of Object.keys(SHIPMENT_PERMISSION_ACTIONS)) {
    const scopes = Array.isArray(source[action])
      ? [...new Set(source[action].filter((scope) => scope in SHIPMENT_PERMISSION_SCOPES))]
      : [];
    out[action] = scopes.includes('all') ? ['all'] : scopes;
  }
  return out;
}

export function shipmentPermissionsEqual(a, b) {
  const left = normalizeShipmentPermissions(a);
  const right = normalizeShipmentPermissions(b);
  return Object.keys(SHIPMENT_PERMISSION_ACTIONS).every((action) =>
    left[action].length === right[action].length
    && left[action].every((scope) => right[action].includes(scope)));
}

// Compact text of one action's scopes, e.g. «شحنات الفرع + مخزن الفرع».
export function shipmentPermissionSummary(permissions, lang, action = 'view') {
  const scopes = normalizeShipmentPermissions(permissions)[action] || [];
  if (scopes.length === 0) return currentLang(lang) === 'en' ? 'None' : 'لا شيء';
  return scopes.map((scope) => label(SHIPMENT_PERMISSION_SCOPES, scope, lang)).join(' + ');
}

export function actionDescription(action, lang) {
  const entry = SHIPMENT_PERMISSION_ACTIONS[action];
  if (!entry) return String(action);
  return currentLang(lang) === 'en' ? entry.enDesc : entry.arDesc;
}

export function scopeDescription(scope, lang) {
  const entry = SHIPMENT_PERMISSION_SCOPES[scope];
  if (!entry) return String(scope);
  return currentLang(lang) === 'en' ? entry.enDesc : entry.arDesc;
}

// Fallback labels only — the live catalog comes from
// GET /admin/vehicle-types (شاحنة / هيلوكس / دراجة نارية + added).
export const VEHICLE_TYPES = {
  truck: { ar: 'شاحنة', en: 'Truck' },
  hilux: { ar: 'هيلوكس', en: 'Hilux' },
  motorcycle: { ar: 'دراجة نارية', en: 'Motorcycle' },
  van: { ar: 'فان', en: 'Van' },
  pickup: { ar: 'بيك أب', en: 'Pickup' },
};

export const VEHICLE_STATUSES = {
  active: { ar: 'نشطة', en: 'Active' },
  maintenance: { ar: 'في الصيانة', en: 'Maintenance' },
  inactive: { ar: 'غير نشطة', en: 'Inactive' },
};

export const TRIP_STATUSES = {
  scheduled: { ar: 'مجدولة', en: 'Scheduled' },
  in_progress: { ar: 'جارية', en: 'In Progress' },
  completed: { ar: 'مكتملة', en: 'Completed' },
  cancelled: { ar: 'ملغاة', en: 'Cancelled' },
};

// Ahmed's 9 shipment statuses (2026-12-13) — Arabic labels verbatim.
export const SHIPMENT_STATUSES = {
  awaiting_pickup: { ar: 'بانتظار مندوب استلام الشحنة', en: 'Awaiting Pickup Courier' },
  to_source_branch: { ar: 'في طريقها إلى فرع الإرسال', en: 'On Its Way to Origin Branch' },
  at_source_branch: { ar: 'في فرع الإرسال', en: 'At Origin Branch' },
  in_transit: { ar: 'في الطريق إلى فرع الوجهة', en: 'In Transit to Destination Branch' },
  at_destination_branch: { ar: 'في فرع الوجهة', en: 'At Destination Branch' },
  out_for_delivery: { ar: 'في طريقها إلى المستلم', en: 'Out for Delivery' },
  delivered: { ar: 'تم التسليم', en: 'Delivered' },
  cancelled: { ar: 'ملغاة', en: 'Cancelled' },
  on_hold: { ar: 'معلقة', en: 'On Hold' },
};

export const PICKUP_METHODS = {
  current_address: { ar: 'من العنوان الحالي', en: 'Current Address' },
  another_address: { ar: 'من عنوان آخر', en: 'Another Address' },
  branch_dropoff: { ar: 'تسليم في الفرع', en: 'Branch Drop-off' },
};

export const PICKUP_SLOTS = {
  morning: { ar: 'صباحاً', en: 'Morning' },
  afternoon: { ar: 'ظهراً', en: 'Afternoon' },
  evening: { ar: 'مساءً', en: 'Evening' },
};

export const VERIFICATION_TYPES = {
  pickup_from_customer: { ar: 'الاستلام من العميل', en: 'Pickup from Customer' },
  branch_handover: { ar: 'تسليم الفرع', en: 'Branch Handover' },
  delivery_to_recipient: { ar: 'التسليم للمستلم', en: 'Delivery to Recipient' },
};

// Carbon dayOfWeek numbering: 0 = Sunday … 5 = Friday … 6 = Saturday.
export const WEEKDAYS = {
  0: { ar: 'الأحد', en: 'Sunday' },
  1: { ar: 'الاثنين', en: 'Monday' },
  2: { ar: 'الثلاثاء', en: 'Tuesday' },
  3: { ar: 'الأربعاء', en: 'Wednesday' },
  4: { ar: 'الخميس', en: 'Thursday' },
  5: { ar: 'الجمعة', en: 'Friday' },
  6: { ar: 'السبت', en: 'Saturday' },
};

export const PARCEL_TYPE_REQUEST_STATUSES = {
  pending: { ar: 'بانتظار المراجعة', en: 'Pending Review' },
  approved: { ar: 'معتمدة', en: 'Approved' },
  rejected: { ar: 'مرفوضة', en: 'Rejected' },
};

export function label(map, value, lang) {
  if (value === null || value === undefined || value === '') return '—';
  const entry = map?.[value];
  if (!entry) return String(value);
  if (typeof entry === 'object') {
    const active = currentLang(lang);
    return entry[active] ?? entry.ar ?? entry.en ?? String(value);
  }
  return entry;
}

export function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '—';
  const num = Number(n);
  if (Number.isNaN(num)) return String(n);
  return num.toLocaleString('en-US');
}

export function fmtMoney(n, lang) {
  if (n === null || n === undefined) return '—';
  const unit = currentLang(lang) === 'en' ? 'YER' : 'ر.ي';
  return `${fmtNum(n)} ${unit}`;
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

export function fmtDate(value, lang) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  const locale = currentLang(lang) === 'en' ? 'en-US' : 'ar-YE';
  return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function fmtDateTime(value, lang) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const locale = currentLang(lang) === 'en' ? 'en-US' : 'ar-YE';
  return d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

export function statusBadgeClass(status) {
  switch (status) {
    case 'active': case 'delivered': case 'completed': case 'approved': return 'green';
    case 'suspended': case 'pending': case 'scheduled': case 'awaiting_pickup': case 'on_hold': return 'amber';
    case 'cancelled': case 'rejected': case 'inactive': return 'red';
    case 'in_transit': case 'in_progress': case 'out_for_delivery': case 'to_source_branch': return 'teal';
    case 'at_source_branch': case 'at_destination_branch': return 'orange';
    default: return 'gray';
  }
}

// ---------- Job titles («مدير نظام» is an employee job) ----------
// Ahmed (2026-12-23): «دار حسابات النظام في واجهة الموظفين باعتبار
// ان مدير النظام يعتبر احد الموظفين» — a system admin is one of the
// employees: an employee record with job «مدير نظام», account role
// admin, branch optional. Job names are compared the way a person
// reads them («موصّل» = «موصل», «أمين» = «امين»).
export function normalizeJobName(name) {
  return String(name || '')
    .trim()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

export const SYSTEM_ADMIN_JOB_NAME = 'مدير نظام';

export function isSystemAdminJobName(name) {
  return normalizeJobName(name) === normalizeJobName(SYSTEM_ADMIN_JOB_NAME);
}

// An employee row is a system admin by its job (source of truth) or,
// defensively, by its embedded account role — either signal means
// «manage him on the Employees page, nowhere else».
export function isSystemAdminEmployee(emp) {
  if (!emp) return false;
  return isSystemAdminJobName(emp.job?.name || emp.job_name || emp.job_title)
    || emp.user?.role === 'admin' || emp.role === 'admin';
}
