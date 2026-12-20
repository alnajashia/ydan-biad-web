import { useEffect, useMemo, useState } from 'react';
import { useFetch } from '../hooks/useFetch';
import { permissionsApi } from '../api/endpoints';
import { Empty, ErrorBox, Modal, Spinner } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { ROLES, label } from '../utils/labels';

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
  const r = unwrap(res);
  const list = r.permissions || r.catalog || (Array.isArray(res?.data) ? res.data : []);
  return Array.isArray(list) ? list : [];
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

const permLabel = (p, lang) => (lang === 'ar' ? (p.label_ar || p.label || p.code) : (p.label_en || p.label || p.label_ar || p.code));

/* ---------------- Permissions modal (employee / job) ---------------- */
/* Three-state per permission: افتراضي (null) / منح (true) / منع (false).
   For an employee the default is the role default; for a job title the
   default falls through to the employee role default, so the effective
   state is only known when an override exists (or the backend returns
   an effective map). */
export function PermissionsModal({ title, subtitle, fetchOverrides, saveOverrides, defaultSet, defaultLabel, onClose, onDone, doneMessage }) {
  const { lang, tr } = useLang();
  const catalogFetch = useFetch(() => permissionsApi.catalog());
  const overridesFetch = useFetch(fetchOverrides);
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

  const save = async () => {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await saveOverrides(state);
      onDone(doneMessage);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const loading = catalogFetch.loading || overridesFetch.loading;
  const loadError = catalogFetch.error || overridesFetch.error;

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
      {!loading && state && groupCatalog(catalog, tr).map(([group, perms]) => (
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
                    <td className="perm-name">{permLabel(p, lang)}</td>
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
        <button type="button" className="btn" onClick={onClose}>{tr('إغلاق', 'Close')}</button>
      </div>
    </Modal>
  );
}

export function UserPermissionsModal({ user, onClose, onDone }) {
  const { lang, tr } = useLang();
  const catalogFetch = useFetch(() => permissionsApi.catalog());
  const defaults = useMemo(() => roleDefaultsOf(catalogFetch.data), [catalogFetch.data]);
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

/* ---------------- Role defaults (read-only) ---------------- */
export function RoleDefaultsSection() {
  const { lang, tr } = useLang();
  const [open, setOpen] = useState(false);
  const catalogFetch = useFetch(() => (open ? permissionsApi.catalog() : Promise.resolve(null)), [open]);
  const catalog = useMemo(() => catalogOf(catalogFetch.data), [catalogFetch.data]);
  const defaults = useMemo(() => roleDefaultsOf(catalogFetch.data), [catalogFetch.data]);
  const roles = Object.keys(ROLES).filter((r) => r !== 'customer');

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>{tr('الصلاحيات الافتراضية لكل دور', 'Default Permissions by Role')}</strong>
        <button className="btn small" onClick={() => setOpen((o) => !o)}>
          {open ? tr('إخفاء', 'Hide') : tr('عرض', 'Show')}
        </button>
      </div>
      {open && (
        <>
          {catalogFetch.loading && <Spinner />}
          <ErrorBox error={catalogFetch.error} onRetry={catalogFetch.reload} />
          {!catalogFetch.loading && catalog.length === 0 && !catalogFetch.error && (
            <Empty text={tr('لا توجد صلاحيات معرفة بعد', 'No permissions defined yet')} />
          )}
          {catalog.length > 0 && (
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{tr('الصلاحية', 'Permission')}</th>
                    {roles.map((r) => <th key={r}>{label(ROLES, r, lang)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {groupCatalog(catalog, tr).flatMap(([group, perms]) => [
                    <tr key={`g-${group}`}><td colSpan={roles.length + 1}><strong>{group}</strong></td></tr>,
                    ...perms.map((p) => (
                      <tr key={p.code}>
                        <td className="perm-name">{permLabel(p, lang)}</td>
                        {roles.map((r) => (
                          <td key={r} aria-label={`${label(ROLES, r, lang)}: ${defaults[r]?.has(p.code) ? tr('ممنوحة', 'Granted') : tr('ممنوعة', 'Denied')}`}>
                            {defaults[r]?.has(p.code) ? '✓' : '—'}
                          </td>
                        ))}
                      </tr>
                    )),
                  ])}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
