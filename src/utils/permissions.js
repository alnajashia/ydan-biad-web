// «إدارة الصلاحيات» (permissions.manage) — the permission that lets a
// non-admin staff member open the permission-management screens
// (role defaults + per-employee / per-job overrides). The admin always
// has it. The backend catalog is the source of truth once it serves
// the code; until then the entry below guarantees the permission is
// visible, labelled in plain Arabic and grantable/withholdable in
// every permissions UI instead of leaking a raw code to the user.

export const PERMISSIONS_MANAGE_CODE = 'permissions.manage';

export const PERMISSIONS_MANAGE_ENTRY = {
  code: PERMISSIONS_MANAGE_CODE,
  label_ar: 'إدارة الصلاحيات',
  label_en: 'Manage Permissions',
  description_ar: 'فتح صفحات الصلاحيات وتعديل الصلاحيات الافتراضية لكل دور، ومنح الصلاحيات أو منعها عن موظف أو وظيفة.',
  description_en: 'Open the permission screens and edit role defaults, and grant or deny permissions for an employee or a job title.',
  group: 'الإشراف',
};

// Fired after any permission save so AuthContext can refresh the
// signed-in user's own effective permissions without a page reload.
export const PERMISSIONS_CHANGED_EVENT = 'yb:permissions-changed';

export function notifyPermissionsChanged() {
  try { window.dispatchEvent(new CustomEvent(PERMISSIONS_CHANGED_EVENT)); } catch { /* no window */ }
}

// Return the catalog with «إدارة الصلاحيات» guaranteed present and
// fully labelled. A backend entry keeps its own group/label; missing
// label/description fields are filled from the entry above. An entry
// the backend has not served yet is marked `_synthetic` so save
// payloads can omit it while it is still at its default (null) —
// older backends must not reject an unrelated permission save over a
// code they do not know yet; an explicit grant/deny is always sent.
export function ensurePermissionsManageEntry(catalog) {
  const list = Array.isArray(catalog) ? catalog.filter((p) => p && p.code) : [];
  const existing = list.find((p) => p.code === PERMISSIONS_MANAGE_CODE);
  if (!existing) return [...list, { ...PERMISSIONS_MANAGE_ENTRY, _synthetic: true }];
  return list.map((p) => (p.code !== PERMISSIONS_MANAGE_CODE ? p : {
    ...PERMISSIONS_MANAGE_ENTRY,
    ...p,
    label_ar: p.label_ar && p.label_ar !== p.code ? p.label_ar : PERMISSIONS_MANAGE_ENTRY.label_ar,
    label_en: p.label_en || PERMISSIONS_MANAGE_ENTRY.label_en,
    description_ar: p.description_ar || p.description || PERMISSIONS_MANAGE_ENTRY.description_ar,
    description_en: p.description_en || PERMISSIONS_MANAGE_ENTRY.description_en,
    group: p.group || p.group_name || PERMISSIONS_MANAGE_ENTRY.group,
  }));
}

// Plain-language label — never a raw permission code.
export function permissionLabel(p, lang) {
  if (!p) return '';
  const ar = p.label_ar && p.label_ar !== p.code ? p.label_ar : null;
  const en = p.label_en && p.label_en !== p.code ? p.label_en : null;
  if (p.code === PERMISSIONS_MANAGE_CODE) {
    return lang === 'en' ? (en || PERMISSIONS_MANAGE_ENTRY.label_en) : (ar || PERMISSIONS_MANAGE_ENTRY.label_ar);
  }
  if (lang === 'en') return en || ar || 'Additional permission';
  return ar || 'صلاحية إضافية';
}

export function permissionDescription(p, lang) {
  if (!p) return '';
  if (lang === 'en') return p.description_en || '';
  return p.description_ar || p.description || '';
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
