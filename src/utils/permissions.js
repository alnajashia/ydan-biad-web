// «إدارة الصلاحيات» (permissions.manage) — the permission that lets a
// non-admin staff member open the permission-management screens
// (role defaults + per-employee / per-job overrides). The admin always
// has it. The backend catalog is the source of truth once it serves
// the code; until then the entry below guarantees the permission is
// visible, labelled in plain Arabic and grantable/withholdable in
// every permissions UI instead of leaking a raw code to the user.

export const PERMISSIONS_MANAGE_CODE = 'permissions.manage';

// «تعديل المستخدمين» and «تفعيل/إيقاف المستخدمين» are two separate
// permissions (Ahmed, 2026-12-21): holding one never implies the
// other. The edit button needs users.edit; the activate/suspend
// action needs users.activate. The backend catalog is the source of
// truth once it serves these codes; until then the entries below
// guarantee both are visible, plainly labelled and grantable /
// withholdable separately in role defaults and employee/job
// overrides, exactly like «إدارة الصلاحيات» above.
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
  label_ar: 'تعديل المستخدمين',
  label_en: 'Edit Users',
  description_ar: 'فتح نموذج تعديل حساب المستخدم وتغيير بياناته وكلمة مروره. لا تشمل تفعيل الحساب أو إيقافه.',
  description_en: 'Open the user edit form and change account details and password. Does not include activating or suspending the account.',
  group: 'المستخدمون',
};

export const USERS_ACTIVATE_ENTRY = {
  code: USERS_ACTIVATE_CODE,
  label_ar: 'تفعيل/إيقاف المستخدمين',
  label_en: 'Activate/Suspend Users',
  description_ar: 'تفعيل حساب المستخدم أو إيقافه. لا تشمل تعديل بيانات الحساب.',
  description_en: 'Activate or suspend a user account. Does not include editing account details.',
  group: 'المستخدمون',
};

// Every permission the UI guarantees in the catalog, in display order.
export const GUARANTEED_PERMISSION_ENTRIES = [
  PERMISSIONS_MANAGE_ENTRY,
  USERS_EDIT_ENTRY,
  USERS_ACTIVATE_ENTRY,
];

// Fired after any permission save so AuthContext can refresh the
// signed-in user's own effective permissions without a page reload.
export const PERMISSIONS_CHANGED_EVENT = 'yb:permissions-changed';

export function notifyPermissionsChanged() {
  try { window.dispatchEvent(new CustomEvent(PERMISSIONS_CHANGED_EVENT)); } catch { /* no window */ }
}

// Return the catalog with every guaranteed permission present and
// fully labelled («إدارة الصلاحيات», «تعديل المستخدمين»,
// «تفعيل/إيقاف المستخدمين» — each separate). A backend entry keeps
// its own group/label; missing label/description fields are filled
// from the entries above. An entry the backend has not served yet is
// marked `_synthetic` so save payloads can omit it while it is still
// at its default (null) — older backends must not reject an
// unrelated permission save over a code they do not know yet; an
// explicit grant/deny is always sent.
export function ensurePermissionEntries(catalog) {
  const list = Array.isArray(catalog) ? catalog.filter((p) => p && p.code) : [];
  const byCode = new Map(GUARANTEED_PERMISSION_ENTRIES.map((e) => [e.code, e]));
  const seen = new Set();
  const merged = list.map((p) => {
    const entry = byCode.get(p.code);
    if (!entry) return p;
    seen.add(p.code);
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

// Plain-language label — never a raw permission code.
export function permissionLabel(p, lang) {
  if (!p) return '';
  const ar = p.label_ar && p.label_ar !== p.code ? p.label_ar : null;
  const en = p.label_en && p.label_en !== p.code ? p.label_en : null;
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
  if (lang === 'en') return p.description_en || guaranteed?.description_en || '';
  return p.description_ar || p.description || guaranteed?.description_ar || '';
}

// Parse GET /me/permissions (and any permissions field riding on the
// user object) defensively. Known backend shape:
//   { role, permissions: { 'shipments.view': true, ... } }  (effective map)
// Also accepted: a list of codes, a list of {code, granted}, an
// `effective` map, or the same wrapped in `data`.
export function effectivePermissionCodes(res) {
  const codes = new Set();
  const collect = (value) => {
    if (!value) return;
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (typeof item === 'string') codes.add(item);
        else if (item && typeof item.code === 'string' && item.granted !== false && item.value !== false) codes.add(item.code);
      });
      return;
    }
    if (typeof value === 'object') {
      Object.entries(value).forEach(([code, granted]) => {
        if (granted === true) codes.add(code);
      });
    }
  };
  const root = res && typeof res === 'object' ? res : {};
  collect(root.permissions);
  collect(root.effective);
  if (root.data && typeof root.data === 'object' && !Array.isArray(root.data)) {
    collect(root.data.permissions);
    collect(root.data.effective);
  } else {
    collect(root.data);
  }
  return codes;
}

export function canManagePermissions(user, myCodes) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (myCodes && typeof myCodes.has === 'function' && myCodes.has(PERMISSIONS_MANAGE_CODE)) return true;
  // A permissions field on the user object itself (login / me payload).
  return effectivePermissionCodes(user).has(PERMISSIONS_MANAGE_CODE);
}

// Generic permission check: the admin bypasses every permission; a
// non-admin needs the exact code in their effective permissions
// (GET /me/permissions) or on the user object itself. Holding
// users.edit never implies users.activate, and vice versa.
export function hasPermission(user, myCodes, code) {
  if (!user || !code) return false;
  if (user.role === 'admin') return true;
  if (myCodes && typeof myCodes.has === 'function' && myCodes.has(code)) return true;
  return effectivePermissionCodes(user).has(code);
}

// ---------- Protected users («حماية هذا المستخدم») ----------
// A protected user cannot be edited, activated/suspended, deleted,
// have their permissions changed, or have their password changed by
// anyone else — only the protected user themself may act on their
// own account (including turning the protection off).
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
