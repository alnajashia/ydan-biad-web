// «إدارة الصلاحيات» (permissions.manage) — the permission that lets a
// staff member open the permission-management screens (role defaults
// + per-employee / per-job overrides). NO role bypasses an explicit
// deny in the UI: another system admin can explicitly deny
// «إدارة الصلاحيات» / «إدارة الإعدادات» to a fellow admin and every
// menu, page, button and action for it must disappear (2026-12-21).
// The backend effective map (GET /me/permissions) is authoritative;
// the backend catalog is the source of truth once it serves
// the code; until then the entry below guarantees the permission is
// visible, labelled in plain Arabic and grantable/withholdable in
// every permissions UI instead of leaking a raw code to the user.

export const PERMISSIONS_MANAGE_CODE = 'permissions.manage';
export const SETTINGS_MANAGE_CODE = 'settings.manage';

// «تعديل الحسابات» and «تفعيل/إيقاف الحسابات» are two separate
// permissions (Ahmed, 2026-12-21): holding one never implies the
// other. The edit button needs users.edit; the activate/suspend
// action needs users.activate. The entries below guarantee both are
// visible, plainly labelled and grantable / withholdable separately
// in role defaults and employee/job overrides, exactly like
// «إدارة الصلاحيات» above.
//
// Naming (Ahmed, 2026-12-23): the page formerly «المستخدمون» is now
// «العملاء» (customers only), but every users.* PERMISSION keeps the
// «الحسابات» name — never «العملاء» and never «المستخدمين» — because
// these permissions govern staff accounts too. The labels below are
// therefore forced in the UI even when the backend catalog serves an
// older «المستخدمين» wording (see ensurePermissionEntries and
// permissionLabel): the catalog decides which codes exist, this file
// decides how users.* codes are named on screen.
export const USERS_EDIT_CODE = 'users.edit';
export const USERS_ACTIVATE_CODE = 'users.activate';

export const PERMISSIONS_MANAGE_ENTRY = {
  code: PERMISSIONS_MANAGE_CODE,
  label_ar: 'إدارة الصلاحيات',
  label_en: 'Manage Permissions',
  description_ar: 'فتح صفحات الصلاحيات وتعديل الصلاحيات الافتراضية لكل دور، ومنح الصلاحيات أو منعها عن موظف أو وظيفة.',
  description_en: 'Open the permission screens and edit role defaults, and grant or deny permissions for an employee or a job title.',
  group: 'الإشراف',
};

export const USERS_EDIT_ENTRY = {
  code: USERS_EDIT_CODE,
  label_ar: 'تعديل الحسابات',
  label_en: 'Edit Accounts',
  description_ar: 'فتح نموذج تعديل حساب موظف (ومدير النظام منهم) وتغيير بياناته وكلمة مروره. لا تشمل تفعيل الحساب أو إيقافه، ولا يستطيع أحد بها تعديل بيانات عميل — العميل وحده يعدّل حسابه، وقبل تأكيد حسابه من مدير النظام فقط؛ فبعد التأكيد تُقفل بياناته عن التعديل.',
  description_en: 'Open the staff account edit form and change account details and password. Does not include activating or suspending the account, and nobody can use it to edit a customer: only the customer himself edits his account, and only before the system admin confirms it — after confirmation his data is locked against editing.',
  group: 'الحسابات والموظفون',
};

export const USERS_ACTIVATE_ENTRY = {
  code: USERS_ACTIVATE_CODE,
  label_ar: 'تفعيل/إيقاف الحسابات',
  label_en: 'Activate/Suspend Accounts',
  description_ar: 'تفعيل الحساب أو إيقافه. لا تشمل تعديل بيانات الحساب.',
  description_en: 'Activate or suspend a user account. Does not include editing account details.',
  group: 'الحسابات والموظفون',
};

// Every permission the UI guarantees in the catalog, in display order.
export const SETTINGS_MANAGE_ENTRY = {
  code: SETTINGS_MANAGE_CODE,
  label_ar: 'إدارة الإعدادات',
  label_en: 'Manage Settings',
  description_ar: 'فتح صفحات الإعدادات، ومنها إعدادات رسائل الهاتف النصية وأجهزتها.',
  description_en: 'Open the settings screens, including text-message (SMS) settings and devices.',
  group: 'الإشراف',
};

export const GUARANTEED_PERMISSION_ENTRIES = [
  PERMISSIONS_MANAGE_ENTRY,
  SETTINGS_MANAGE_ENTRY,
  USERS_EDIT_ENTRY,
  USERS_ACTIVATE_ENTRY,
];

// Screen names for every users.* permission (Ahmed, 2026-12-23):
// always «الحسابات», never «العملاء» (that is only the customers
// page name) and never «المستخدمين». Forced over whatever wording
// the backend catalog serves, on every surface that renders the
// catalog (role defaults, per-employee and per-job overrides) and in
// blocked-route messages (PERMISSION_LABELS below mirrors this map).
export const ACCOUNT_PERMISSION_LABELS = {
  'users.view': ['عرض الحسابات', 'View Accounts'],
  'users.create': ['إنشاء الحسابات', 'Create Accounts'],
  'users.edit': ['تعديل الحسابات', 'Edit Accounts'],
  'users.activate': ['تفعيل/إيقاف الحسابات', 'Activate/Suspend Accounts'],
  'users.delete': ['حذف الحسابات', 'Delete Accounts'],
};

const ACCOUNT_PERMISSION_GROUP = 'الحسابات والموظفون';

// A users.* code this file does not know yet still keeps the
// «الحسابات» naming: swap the old nouns in its served label/group
// instead of showing «المستخدمين» or «العملاء» for an account power.
function accountWording(text) {
  return typeof text === 'string'
    ? text.replace(/المستخدمين|المستخدمون|العملاء/g, 'الحسابات')
      .replace(/\bUsers\b/g, 'Accounts').replace(/\bCustomers\b/g, 'Accounts')
    : text;
}

function isAccountPermission(code) {
  return typeof code === 'string' && code.startsWith('users.');
}

// Fired after any permission save so AuthContext can refresh the
// signed-in user's own effective permissions without a page reload.
export const PERMISSIONS_CHANGED_EVENT = 'yb:permissions-changed';

export function notifyPermissionsChanged() {
  try { window.dispatchEvent(new CustomEvent(PERMISSIONS_CHANGED_EVENT)); } catch { /* no window */ }
}

// Return the catalog with every guaranteed permission present and
// fully labelled («إدارة الصلاحيات», «تعديل الحسابات»,
// «تفعيل/إيقاف الحسابات» — each separate). A backend entry keeps
// its own group/label EXCEPT users.* permissions, whose «الحسابات»
// name/group (and the users.edit explanation, with the customer
// pre-confirmation lock) is forced over any older served wording;
// missing label/description fields are filled from the entries
// above. An entry the backend has not served yet is marked
// `_synthetic` so save payloads can omit it while it is still at
// its default (null) — older backends must not reject an unrelated
// permission save over a code they do not know yet; an explicit
// grant/deny is always sent.
export function ensurePermissionEntries(catalog) {
  const list = Array.isArray(catalog) ? catalog.filter((p) => p && p.code) : [];
  const byCode = new Map(GUARANTEED_PERMISSION_ENTRIES.map((e) => [e.code, e]));
  const seen = new Set();
  const merged = list.map((p) => {
    const entry = byCode.get(p.code);
    if (!entry) {
      if (!isAccountPermission(p.code)) return p;
      const forced = ACCOUNT_PERMISSION_LABELS[p.code];
      return {
        ...p,
        label_ar: forced ? forced[0] : accountWording(p.label_ar),
        label_en: forced ? forced[1] : accountWording(p.label_en),
        group: ACCOUNT_PERMISSION_GROUP,
      };
    }
    seen.add(p.code);
    if (isAccountPermission(p.code)) {
      // users.edit / users.activate: name, group and explanation are
      // this file's, whatever the catalog served.
      return { ...p, ...entry };
    }
    return {
      ...entry,
      ...p,
      label_ar: p.label_ar && p.label_ar !== p.code ? p.label_ar : entry.label_ar,
      label_en: p.label_en && p.label_en !== p.code ? p.label_en : entry.label_en,
      description_ar: p.description_ar || p.description || entry.description_ar,
      description_en: p.description_en || entry.description_en,
      group: p.group || p.group_name || entry.group,
    };
  });
  GUARANTEED_PERMISSION_ENTRIES.forEach((entry) => {
    if (!seen.has(entry.code)) merged.push({ ...entry, _synthetic: true });
  });
  return merged;
}

// Backwards-compatible name (the first guaranteed entry).
export const ensurePermissionsManageEntry = ensurePermissionEntries;

// Plain-language label — never a raw permission code. users.*
// permissions always read «الحسابات» here too, even for a catalog
// entry that never passed through ensurePermissionEntries.
export function permissionLabel(p, lang) {
  if (!p) return '';
  const forced = ACCOUNT_PERMISSION_LABELS[p.code];
  if (forced) return lang === 'en' ? forced[1] : forced[0];
  const ar = p.label_ar && p.label_ar !== p.code ? p.label_ar : null;
  const en = p.label_en && p.label_en !== p.code ? p.label_en : null;
  if (isAccountPermission(p.code)) {
    return lang === 'en'
      ? (accountWording(en) || accountWording(ar) || 'Additional permission')
      : (accountWording(ar) || 'صلاحية إضافية');
  }
  const guaranteed = GUARANTEED_PERMISSION_ENTRIES.find((e) => e.code === p.code);
  if (guaranteed) {
    return lang === 'en' ? (en || guaranteed.label_en) : (ar || guaranteed.label_ar);
  }
  if (lang === 'en') return en || ar || 'Additional permission';
  return ar || 'صلاحية إضافية';
}

export function permissionDescription(p, lang) {
  if (!p) return '';
  const guaranteed = GUARANTEED_PERMISSION_ENTRIES.find((e) => e.code === p.code);
  // users.edit / users.activate explanations are this file's (the
  // customer pre-confirmation lock lives in the users.edit text).
  if (guaranteed && isAccountPermission(p.code)) {
    return lang === 'en' ? guaranteed.description_en : guaranteed.description_ar;
  }
  if (lang === 'en') return p.description_en || guaranteed?.description_en || '';
  return p.description_ar || p.description || guaranteed?.description_ar || '';
}

// Parse GET /me/permissions (and any permissions field riding on the
// user object) defensively. Backend contract (authoritative):
//   { role, permissions: { 'settings.manage': false, ... } }
// where the map is the EFFECTIVE result for every role — including
// admin: all catalog codes true EXCEPT an explicit per-user/job deny,
// which is false and wins over role defaults and job grants. Also
// accepted: `effective` map, `overrides`/`denied` (explicit denies),
// a list of codes, a list of {code, granted}, wrapped in `data`.
// An explicit deny ALWAYS wins over any grant in the same payload.
export function parseEffectivePermissions(res) {
  const granted = new Set();
  const denied = new Set();
  const known = new Set();
  // Explicit grants (a grant written for this person, as opposed to a
  // role default): dedicated explicit fields are authoritative when
  // the backend sends them; per-user overrides count as positive /
  // negative evidence. «حماية هذا المستخدم» requires an explicit
  // permissions.manage grant, never the admin role alone.
  const explicitGranted = new Set();
  const explicitDenied = new Set();
  let hasExplicitData = false;
  const collect = (value, denyOnly = false) => {
    if (!value) return;
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (typeof item === 'string') {
          known.add(item);
          if (denyOnly) denied.add(item); else granted.add(item);
        } else if (item && typeof item.code === 'string') {
          known.add(item.code);
          if (denyOnly || item.granted === false || item.value === false) denied.add(item.code);
          else granted.add(item.code);
        }
      });
      return;
    }
    if (typeof value === 'object') {
      Object.entries(value).forEach(([code, value2]) => {
        if (value2 === true) { known.add(code); if (denyOnly) denied.add(code); else granted.add(code); }
        else if (value2 === false) { known.add(code); denied.add(code); }
      });
    }
  };
  const collectExplicit = (value) => {
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (typeof item === 'string') explicitGranted.add(item);
        else if (item && typeof item.code === 'string') {
          if (item.granted === false || item.value === false) explicitDenied.add(item.code);
          else explicitGranted.add(item.code);
        }
      });
      return;
    }
    if (value && typeof value === 'object') {
      Object.entries(value).forEach(([code, v]) => {
        if (v === true) explicitGranted.add(code);
        else if (v === false) explicitDenied.add(code);
      });
    }
  };
  const collectRoot = (root) => {
    if (!root || typeof root !== 'object') return;
    collect(root.permissions);
    collect(root.effective);
    collect(root.overrides, false); // false entries land in denied
    collect(root.denied, true);
    collect(root.denied_permissions, true);
    // Dedicated explicit-grant fields: when present (even empty) they
    // are the authority on what was explicitly granted to this user.
    ['explicit_permissions', 'explicit_grants', 'explicit_permission_grants', 'explicit']
      .forEach((key) => {
        if (key in root) { hasExplicitData = true; collectExplicit(root[key]); }
      });
    // A direct eligibility flag from the backend is explicit data too.
    ['can_manage_protection', 'can_manage_user_protection',
      'permissions_manage_explicit', 'explicit_permissions_manage']
      .forEach((key) => {
        if (typeof root[key] === 'boolean') {
          hasExplicitData = true;
          if (root[key]) explicitGranted.add(PERMISSIONS_MANAGE_CODE);
          else explicitDenied.add(PERMISSIONS_MANAGE_CODE);
        }
      });
    // Per-user overrides are explicit grants/denies written for this
    // person; they are evidence, but their absence alone does not
    // negate an effective grant (the grant may come via the job).
    collectExplicit(root.overrides);
    collectExplicit(root.permission_overrides);
    collectExplicit(root.user_permissions);
  };
  const root = res && typeof res === 'object' ? res : {};
  collectRoot(root);
  if (root.data && typeof root.data === 'object' && !Array.isArray(root.data)) collectRoot(root.data);
  else collect(root.data);
  denied.forEach((code) => granted.delete(code)); // deny wins, always
  explicitDenied.forEach((code) => explicitGranted.delete(code));
  return {
    granted, denied, known,
    explicitGranted, explicitDenied, hasExplicitData,
  };
}

export function effectivePermissionCodes(res) {
  return parseEffectivePermissions(res).granted;
}

export function deniedPermissionCodes(res) {
  return parseEffectivePermissions(res).denied;
}

// Permission check with NO admin bypass over an explicit deny:
//  - explicit deny (effective map false / overrides false) -> false
//    for every role, admin included, whatever role/job grants say;
//  - explicit grant in the backend effective map -> true;
//  - code absent from a loaded effective map: admin keeps access
//    (catalog may lag the UI), non-admin does not;
//  - permissions not loaded yet (myCodes == null): admin fallback so
//    the shell can render, but AuthContext blocks gated rendering
//    until the first load settles, so nothing denied flashes.
export function hasPermission(user, myCodes, code, deniedCodes, knownCodes) {
  if (!user || !code) return false;
  const fromUser = parseEffectivePermissions(user);
  if (deniedCodes?.has?.(code) || fromUser.denied.has(code)) return false;
  if (myCodes?.has?.(code)) return true;
  if (knownCodes?.has?.(code)) return false; // present but not granted
  if (fromUser.granted.has(code)) return true;
  // Absent hides too once the backend serves the full effective map
  // (every catalog code present): a code missing from a complete map
  // is not granted, admin included. Only a missing/partial map (old
  // backend) falls back to the admin role so the console still opens.
  if (myCodes != null && knownCodes && knownCodes.size >= 10) return false;
  return user.role === 'admin';
}

export function canManagePermissions(user, myCodes, deniedCodes, knownCodes) {
  return hasPermission(user, myCodes, PERMISSIONS_MANAGE_CODE, deniedCodes, knownCodes);
}

export function canManageSettings(user, myCodes, deniedCodes, knownCodes) {
  return hasPermission(user, myCodes, SETTINGS_MANAGE_CODE, deniedCodes, knownCodes);
}

// «حماية هذا المستخدم» eligibility (Ahmed, 2026-12-22): ONLY an
// admin who was EXPLICITLY granted «إدارة الصلاحيات»
// (permissions.manage) may see or use the protection option —
// turning it on AND stopping it. Everyone else (non-admins, admins
// without the explicit grant, the protected user themself) must not
// see it at all: absent from the DOM, no disabled placeholder.
// Unlike hasPermission there is NO admin-role fallback here and no
// self exception: before the permissions load settles, or when the
// grant is not proven, the answer is false (fail closed, no flash).
// An explicit deny always wins, exactly like every other surface.
export function canManageUserProtection(user, myCodes, deniedCodes, knownCodes, explicitState) {
  if (!user || user.role !== 'admin') return false;
  const code = PERMISSIONS_MANAGE_CODE;
  const fromUser = parseEffectivePermissions(user);
  if (deniedCodes?.has?.(code) || fromUser.denied.has(code)) return false;
  if (explicitState?.denied?.has?.(code) || fromUser.explicitDenied.has(code)) return false;
  // Effective map says the code is present but not granted (explicit
  // deny or no explicit grant on the backend): not eligible, even if
  // a stale explicit flag rode along on the user object.
  if (knownCodes?.has?.(code) && !myCodes?.has?.(code)) return false;
  const explicitGranted = explicitState?.granted?.has?.(code) || fromUser.explicitGranted.has(code);
  if (explicitGranted) return true;
  // The backend sent dedicated explicit-grant data and this code is
  // not in it: the effective true (if any) is only a role default,
  // which is not enough for protection.
  if (explicitState?.hasExplicitData || fromUser.hasExplicitData) return false;
  // No explicit data in the payload: the loaded effective map is the
  // authority (the backend serves permissions.manage true only for
  // an explicit grant). Require it to be actually present and true —
  // never infer it from the admin role.
  return myCodes?.has?.(code) === true;
}

// Plain Arabic/English names for blocked-route messages — never codes.
export const PERMISSION_LABELS = {
  'reports.view': ['عرض التقارير ولوحة المعلومات', 'View Reports & Dashboard'],
  'shipments.view': ['عرض الشحنات', 'View Shipments'],
  // users.* names mirror ACCOUNT_PERMISSION_LABELS («الحسابات»).
  'users.view': ['عرض الحسابات', 'View Accounts'],
  'users.create': ['إنشاء الحسابات', 'Create Accounts'],
  'users.edit': ['تعديل الحسابات', 'Edit Accounts'],
  'users.activate': ['تفعيل/إيقاف الحسابات', 'Activate/Suspend Accounts'],
  'users.delete': ['حذف الحسابات', 'Delete Accounts'],
  'employees.view': ['عرض الموظفين', 'View Employees'],
  'jobs.manage': ['إدارة الوظائف', 'Manage Job Titles'],
  'branches.view': ['عرض الفروع', 'View Branches'],
  'branches.manage': ['إدارة الفروع', 'Manage Branches'],
  'locations.manage': ['إدارة المدن والمديريات', 'Manage Cities & Districts'],
  'prices.manage': ['إدارة أسعار الشحن', 'Manage Shipping Prices'],
  'vehicles.manage': ['إدارة المركبات', 'Manage Vehicles'],
  'vehicle_types.manage': ['إدارة أنواع المركبات', 'Manage Vehicle Types'],
  'drivers.view': ['عرض السائقين', 'View Drivers'],
  'trips.manage': ['إدارة الرحلات', 'Manage Trips'],
  'parcel_types.manage': ['إدارة أنواع الطرود', 'Manage Parcel Types'],
  'schedules.manage': ['إدارة مواعيد الفروع والإجازات', 'Manage Branch Schedules'],
  'permissions.manage': ['إدارة الصلاحيات', 'Manage Permissions'],
  'settings.manage': ['إدارة الإعدادات', 'Manage Settings'],
};

// Which permission(s) open each admin page (any-of). A denied code
// hides the menu entry AND blocks the direct route. Notifications
// have no catalog code and stay role-gated.
export const ADMIN_ROUTE_PERMISSIONS = {
  '/dashboard': ['reports.view'],
  '/reports': ['reports.view'],
  '/shipments': ['shipments.view'],
  '/users': ['users.view'],
  '/employees': ['employees.view'],
  '/jobs': ['jobs.manage'],
  '/locations': ['branches.view', 'branches.manage', 'locations.manage', 'prices.manage'],
  '/fleet': ['vehicles.manage', 'vehicle_types.manage', 'drivers.view'],
  '/trips': ['trips.manage'],
  '/parcel-types': ['parcel_types.manage'],
  '/schedules': ['schedules.manage'],
  '/sms-gateway': ['settings.manage'],
  '/role-permissions': ['permissions.manage'],
};

export function permissionDeniedMessage(code, lang) {
  const label = PERMISSION_LABELS[code];
  if (lang === 'en') {
    return `You do not have the "${label ? label[1] : 'required'}" permission, so this page is not available to you. Ask the system admin if you need it.`;
  }
  return `ليست لديك صلاحية «${label ? label[0] : 'الوصول إلى هذه الصفحة'}»، لذلك هذه الصفحة غير متاحة لك. تواصل مع مدير النظام إذا كنت تحتاج هذه الصلاحية.`;
}

// ---------- Protected users («حماية هذا المستخدم») ----------
// A protected user cannot be edited, activated/suspended, deleted,
// have their permissions changed, or have their password changed by
// anyone else. The protection option itself (on and off) belongs
// only to an admin with an explicit permissions.manage grant — see
// canManageUserProtection above; for everyone else it does not
// exist in the UI, and the API may omit is_protected entirely.
export const PROTECTED_USER_MESSAGE_AR = 'هذا المستخدم محمي، لا يمكن التعديل عليه';
export const PROTECTED_USER_MESSAGE_EN = 'This user is protected and cannot be modified';

export function isProtectedUser(target) {
  if (!target) return false;
  const value = target.is_protected ?? target.user?.is_protected;
  return value === true || value === 1 || value === '1' || value === 'true';
}

// True when `target` is protected AND the viewer is someone else:
// every modifying action on that user must be disabled/hidden.
export function isProtectedFromViewer(target, viewer) {
  if (!isProtectedUser(target)) return false;
  // user_id wins when present (employee record); plain user objects carry id.
  const targetId = target.user_id ?? target.id ?? target.user?.id;
  if (viewer && targetId != null && String(viewer.id) === String(targetId)) return false;
  return true;
}
