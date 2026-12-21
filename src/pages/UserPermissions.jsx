import { useEffect, useMemo, useState } from 'react';
import { useFetch } from '../hooks/useFetch';
import { permissionsApi } from '../api/endpoints';
import { Empty, ErrorBox, Modal, Spinner } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { ROLES, label } from '../utils/labels';
import { useAuth } from '../auth/AuthContext';
import {
  PROTECTED_USER_MESSAGE_AR, PROTECTED_USER_MESSAGE_EN,
  ensurePermissionEntries, isProtectedFromViewer, notifyPermissionsChanged,
  permissionDescription, permissionLabel,
} from '../utils/permissions';

/* Permissions UI (approved 2026-12-16): role defaults + per-employee
   overrides. Each permission is three-state per employee:
   افتراضي للدور (null) / منح (true) / منع (false).
   Response shapes are read defensively — the backend contract is
   GET /admin/permissions (catalog + role defaults),
   GET /admin/users/{id}/permissions (effective + overrides),
   PUT /admin/users/{id}/permissions {overrides:{code:true|false|null}}. */

function unwrap(res) {
  return res?.data && !Array.isArray(res.data) ? { ...res, ...res.data } : (res || {});
}

export function catalogOf(res) {
  if (!res) return [];
  const r = unwrap(res);
  const list = r.permissions || r.catalog || (Array.isArray(res?.data) ? res.data : []);
  // «إدارة الصلاحيات», «تعديل المستخدمين» and «تفعيل/إيقاف
  // المستخدمين» (two separate permissions) are always present and
  // plainly labelled, even before the backend catalog serves them
  // (see utils/permissions). This one catalog feeds role defaults,
  // per-employee overrides and per-job overrides alike.
  return ensurePermissionEntries(Array.isArray(list) ? list : []);
}

export function roleDefaultsOf(res) {
  const r = unwrap(res);
  const defaults = r.role_defaults || r.defaults || r.roles || {};
  const out = {};
  Object.entries(defaults || {}).forEach(([role, codes]) => {
    out[role] = new Set(Array.isArray(codes) ? codes : Object.keys(codes || {}).filter((c) => codes[c]));
  });
  return out;
}

function overridesOf(res) {
  const r = unwrap(res);
  const raw = r.overrides || {};
  const out = {};
  if (Array.isArray(raw)) {
    raw.forEach((o) => { if (o?.code) out[o.code] = o.granted ?? o.value ?? true; });
  } else {
    Object.entries(raw).forEach(([code, v]) => { if (v !== null && v !== undefined) out[code] = !!v; });
  }
  return out;
}

function groupCatalog(catalog, tr) {
  const groups = new Map();
  catalog.forEach((p) => {
    const g = p.group || tr('عام', 'General');
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(p);
  });
  return [...groups.entries()];
}

const permLabel = permissionLabel;

/* ---------------- Permissions modal (employee / job) ---------------- */
/* Three-state per permission: افتراضي (null) / منح (true) / منع (false).
   For an employee the default is the role default; for a job title the
   default falls through to the employee role default, so the effective
   state is only known when an override exists (or the backend returns
   an effective map). */
export function PermissionsModal({ title, subtitle, fetchOverrides, saveOverrides, defaultSet, defaultLabel, onClose, onDone, doneMessage }) {
  const { lang, tr } = useLang();
  const { canManagePermissions } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(''); // '' | 'grant' | 'deny' | 'default'
  const catalogFetch = useFetch(
    () => (canManagePermissions ? permissionsApi.catalog() : Promise.resolve(null)),
    [canManagePermissions],
  );
  const overridesFetch = useFetch(
    () => (canManagePermissions ? fetchOverrides() : Promise.resolve(null)),
    [canManagePermissions],
  );
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const catalog = useMemo(() => catalogOf(catalogFetch.data), [catalogFetch.data]);

  useEffect(() => {
    if (!catalogFetch.data || !overridesFetch.data || state) return;
    const overrides = overridesOf(overridesFetch.data);
    const initial = {};
    catalog.forEach((p) => { initial[p.code] = p.code in overrides ? overrides[p.code] : null; });
    setState(initial);
  }, [catalogFetch.data, overridesFetch.data, catalog, state]);

  const backendEffective = useMemo(() => {
    const r = unwrap(overridesFetch.data);
    return r.effective && typeof r.effective === 'object' ? r.effective : null;
  }, [overridesFetch.data]);

  const effective = (code) => {
    if (state?.[code] !== null && state?.[code] !== undefined) return state[code];
    if (defaultSet) return defaultSet.has(code);
    if (backendEffective && code in backendEffective) return !!backendEffective[code];
    return null; // حسب الدور
  };
  const dirty = state && catalog.some((p) => {
    const overrides = overridesOf(overridesFetch.data);
    const before = p.code in overrides ? overrides[p.code] : null;
    return state[p.code] !== before;
  });

  const grantCodes = (codes) => {
    if (busy || !state) return;
    setState((prev) => {
      const next = { ...prev };
      codes.forEach((code) => { next[code] = true; });
      return next;
    });
  };
  const allGranted = state && catalog.length > 0 && catalog.every((p) => state[p.code] === true);

  const visibleCatalog = useMemo(() => {
    if (!state) return catalog;
    const q = search.trim().toLowerCase();
    return catalog.filter((p) => {
      if (statusFilter === 'grant' && state[p.code] !== true) return false;
      if (statusFilter === 'deny' && state[p.code] !== false) return false;
      if (statusFilter === 'default' && state[p.code] !== null) return false;
      if (!q) return true;
      return [permLabel(p, lang), permissionDescription(p, lang), p.group || '']
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [catalog, search, statusFilter, state, lang]);
  const filtering = Boolean(search || statusFilter);

  const save = async () => {
    if (busy || !canManagePermissions) return;
    setBusy(true); setError(null);
    try {
      // A synthetic guaranteed entry (e.g. «تعديل المستخدمين»)
      // still at its default is omitted so an older backend never
      // rejects this save over a code it does not serve yet; an
      // explicit grant/deny is always sent, per permission.
      const payload = { ...state };
      catalog.forEach((p) => {
        if (p._synthetic && payload[p.code] === null) delete payload[p.code];
      });
      await saveOverrides(payload);
      notifyPermissionsChanged();
      onDone(doneMessage);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const loading = catalogFetch.loading || overridesFetch.loading;
  const loadError = catalogFetch.error || overridesFetch.error;

  if (!canManagePermissions) {
    return (
      <Modal title={title} onClose={onClose} wide>
        <div className="alert error">
          {tr(
            'ليست لديك صلاحية «إدارة الصلاحيات»، لذلك هذه الصفحة غير متاحة لك. تواصل مع مدير النظام إذا كنت تحتاج هذه الصلاحية.',
            'You do not have the "Manage Permissions" permission, so this page is not available to you. Ask the system admin if you need it.',
          )}
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button type="button" className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={title} onClose={onClose} wide>
      <div className="page-sub">{subtitle}</div>
      {loading && <Spinner />}
      <ErrorBox error={loadError} onRetry={() => { catalogFetch.reload(); overridesFetch.reload(); }} />
      <ErrorBox error={error} />
      {!loading && !loadError && catalog.length === 0 && (
        <Empty text={tr('لا توجد صلاحيات معرفة بعد', 'No permissions defined yet')} />
      )}
      {!loading && state && catalog.length > 0 && (
        <div className="toolbar ui-list-toolbar" style={{ marginTop: 8 }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('ابحث عن صلاحية…', 'Search permissions…')}
            aria-label={tr('ابحث عن صلاحية', 'Search permissions')}
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={tr('الحالة', 'Status')}>
            <option value="">{tr('كل الحالات', 'All states')}</option>
            <option value="grant">{tr('منح صريح', 'Explicit grant')}</option>
            <option value="deny">{tr('منع صريح', 'Explicit deny')}</option>
            <option value="default">{tr('افتراضي', 'Default')}</option>
          </select>
          <span className="muted">
            {tr(`النتائج: ${visibleCatalog.length} من ${catalog.length} صلاحية`, `Results: ${visibleCatalog.length} of ${catalog.length} permissions`)}
          </span>
          {filtering && (
            <button type="button" className="btn small" onClick={() => { setSearch(''); setStatusFilter(''); }}>
              {tr('مسح البحث والفلترة', 'Clear search & filters')}
            </button>
          )}
        </div>
      )}
      {!loading && state && catalog.length > 0 && visibleCatalog.length === 0 && (
        <Empty text={tr('لا توجد صلاحيات مطابقة للبحث أو الفلترة', 'No permissions match the search or filters')} />
      )}
      {!loading && state && catalog.length > 0 && (
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="btn small teal"
            disabled={busy || allGranted}
            onClick={() => grantCodes(catalog.map((p) => p.code))}
          >
            {tr('منح الكل لكل المجموعات', 'Grant All Groups')}
          </button>
        </div>
      )}
      {!loading && state && groupCatalog(visibleCatalog, tr).map(([group, perms]) => (
        <div key={group} style={{ marginBottom: 16 }}>
          <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 className="mt-3 mb-2 fs-6 fw-bold">{group}</h4>
            <button
              type="button"
              className="btn small teal"
              disabled={busy || perms.every((p) => state[p.code] === true)}
              onClick={() => grantCodes(perms.map((p) => p.code))}
            >
              {tr('منح الكل', 'Grant All')}
            </button>
          </div>
          <div className="table-wrap perm-table-wrap">
            <table className="tbl perm-table">
              <thead>
                <tr>
                  <th>{tr('الصلاحية', 'Permission')}</th>
                  <th>{defaultLabel}</th>
                  <th>{tr('الحالة الفعلية', 'Effective')}</th>
                  <th>{tr('التخصيص', 'Override')}</th>
                </tr>
              </thead>
              <tbody>
                {perms.map((p) => {
                  const eff = effective(p.code);
                  return (
                  <tr key={p.code}>
                    <td className="perm-name">
                      {permLabel(p, lang)}
                      {permissionDescription(p, lang) && (
                        <div className="muted" style={{ fontSize: 12, fontWeight: 400 }}>{permissionDescription(p, lang)}</div>
                      )}
                    </td>
                    <td data-label={defaultLabel}>{defaultSet ? (defaultSet.has(p.code) ? tr('ممنوحة', 'Granted') : tr('ممنوعة', 'Denied')) : tr('حسب الدور', 'By Role')}</td>
                    <td data-label={tr('الحالة الفعلية', 'Effective')}>
                      {eff === null
                        ? <span className="badge">{tr('حسب الدور', 'By Role')}</span>
                        : <span className={`badge ${eff ? 'green' : 'red'}`}>{eff ? tr('ممنوحة', 'Granted') : tr('ممنوعة', 'Denied')}</span>}
                    </td>
                    <td data-label={tr('التخصيص', 'Override')}>
                      <div className="btn-row perm-actions" role="group" aria-label={permLabel(p, lang)}>
                        <button type="button" className={`btn small${state[p.code] === null ? ' primary' : ''}`} onClick={() => setState((s) => ({ ...s, [p.code]: null }))}>
                          {tr('افتراضي', 'Default')}
                        </button>
                        <button type="button" className={`btn small${state[p.code] === true ? ' teal' : ''}`} onClick={() => setState((s) => ({ ...s, [p.code]: true }))}>
                          {tr('منح', 'Grant')}
                        </button>
                        <button type="button" className={`btn small${state[p.code] === false ? ' danger' : ''}`} onClick={() => setState((s) => ({ ...s, [p.code]: false }))}>
                          {tr('منع', 'Deny')}
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <div className="btn-row" style={{ marginTop: 8 }}>
        <button className="btn primary" disabled={busy || !state || !dirty} onClick={save}>
          {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ الصلاحيات', 'Save Permissions')}
        </button>
        {dirty && <span className="badge">{tr('تعديلات غير محفوظة', 'Unsaved changes')}</span>}
        <button type="button" className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
      </div>
    </Modal>
  );
}

export function UserPermissionsModal({ user, onClose, onDone }) {
  const { lang, tr } = useLang();
  const { user: viewer, canManagePermissions } = useAuth();
  // A protected user's permissions cannot be changed by anyone else.
  const blocked = isProtectedFromViewer(user, viewer);
  const catalogFetch = useFetch(
    () => (canManagePermissions && !blocked ? permissionsApi.catalog() : Promise.resolve(null)),
    [canManagePermissions, blocked],
  );
  const defaults = useMemo(() => roleDefaultsOf(catalogFetch.data), [catalogFetch.data]);
  if (blocked) {
    return (
      <Modal title={`${tr('صلاحيات:', 'Permissions:')} ${user.full_name} — ${label(ROLES, user.role, lang)}`} onClose={onClose} wide>
        <div className="alert error">{tr(PROTECTED_USER_MESSAGE_AR, PROTECTED_USER_MESSAGE_EN)}</div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button type="button" className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
        </div>
      </Modal>
    );
  }
  return (
    <PermissionsModal
      title={`${tr('صلاحيات:', 'Permissions:')} ${user.full_name} — ${label(ROLES, user.role, lang)}`}
      subtitle={tr(
        'لكل صلاحية ثلاث حالات: افتراضي للدور، أو منح صريح لهذا الموظف، أو منع صريح.',
        'Each permission is three-state: role default, explicit grant, or explicit deny for this employee.',
      )}
      fetchOverrides={() => permissionsApi.forUser(user.id)}
      saveOverrides={(state) => permissionsApi.saveForUser(user.id, state)}
      defaultSet={catalogFetch.data ? (defaults[user.role] || new Set()) : null}
      defaultLabel={tr('افتراضي الدور', 'Role Default')}
      onClose={onClose}
      onDone={onDone}
      doneMessage={tr(`تم حفظ صلاحيات ${user.full_name}`, `Saved permissions for ${user.full_name}`)}
    />
  );
}

export function JobPermissionsModal({ job, onClose, onDone }) {
  const { tr } = useLang();
  return (
    <PermissionsModal
      title={`${tr('صلاحيات وظيفة:', 'Job Permissions:')} ${job.name}`}
      subtitle={tr(
        'صلاحيات هذه الوظيفة تسري على كل موظف يحملها: افتراضي يعني حسب دور الموظف، أو منح صريح، أو منع صريح. تخصيص الموظف نفسه يتقدم على تخصيص الوظيفة.',
        'These permissions apply to every employee holding this job: default means by employee role, or explicit grant/deny. Per-employee overrides take precedence.',
      )}
      fetchOverrides={() => permissionsApi.forJob(job.id)}
      saveOverrides={(state) => permissionsApi.saveForJob(job.id, state)}
      defaultSet={null}
      defaultLabel={tr('الافتراضي', 'Default')}
      onClose={onClose}
      onDone={onDone}
      doneMessage={tr(`تم حفظ صلاحيات وظيفة «${job.name}»`, `Saved permissions for job "${job.name}"`)}
    />
  );
}
