import { useEffect, useMemo, useState } from 'react';
import { useFetch } from '../hooks/useFetch';
import { permissionsApi } from '../api/endpoints';
import { Empty, ErrorBox, Spinner } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import { ROLES, label } from '../utils/labels';
import { catalogOf, roleDefaultsOf } from './UserPermissions';
import { useAuth } from '../auth/AuthContext';
import {
  notifyPermissionsChanged, permissionDescription, permissionLabel,
} from '../utils/permissions';

/* الصلاحيات الافتراضية لكل دور — صفحة مستقلة قابلة للتعديل.
   ما يُحفظ هنا يسري على كل مستخدم يحمل الدور، ما لم يكن له
   تخصيص خاص به أو لوظيفته (التخصيص يتقدم على الافتراضي).
   مدير النظام غير موجود في القائمة لأنه يملك كل الصلاحيات دائماً. */

const EDITABLE_ROLES = ['branch_manager', 'employee', 'warehouse_keeper', 'courier', 'driver', 'customer'];

export default function RolePermissions() {
  const { lang, tr } = useLang();
  const { canManagePermissions, permissionsLoading } = useAuth();
  const catalogFetch = useFetch(
    () => (canManagePermissions ? permissionsApi.catalog() : Promise.resolve(null)),
    [canManagePermissions],
  );
  const catalog = useMemo(() => catalogOf(catalogFetch.data), [catalogFetch.data]);
  const savedDefaults = useMemo(() => roleDefaultsOf(catalogFetch.data), [catalogFetch.data]);

  const [role, setRole] = useState('branch_manager');
  const [granted, setGranted] = useState(null); // Set of codes for current role
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(''); // '' | 'granted' | 'denied'
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  // Load the selected role's saved defaults whenever data/role changes
  // and there are no unsaved edits for another role in flight.
  useEffect(() => {
    if (!catalogFetch.data) return;
    setGranted(new Set(savedDefaults[role] || []));
    setNotice(null);
    setError(null);
  }, [role, catalogFetch.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => [...new Set(catalog.map((p) => p.group).filter(Boolean))], [catalog]);
  const permLabel = (p) => permissionLabel(p, lang);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((p) => {
      if (groupFilter && p.group !== groupFilter) return false;
      if (statusFilter === 'granted' && !granted?.has(p.code)) return false;
      if (statusFilter === 'denied' && granted?.has(p.code)) return false;
      if (q && !permLabel(p).toLowerCase().includes(q) && !permissionDescription(p, lang).toLowerCase().includes(q) && !(p.group || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, search, groupFilter, statusFilter, granted, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const groupedVisible = useMemo(() => {
    const map = new Map();
    visible.forEach((p) => {
      const g = p.group || tr('عام', 'General');
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(p);
    });
    return [...map.entries()];
  }, [visible, tr]);

  const filtering = Boolean(search || groupFilter || statusFilter);
  const dirty = granted && catalogFetch.data && (() => {
    const saved = savedDefaults[role] || new Set();
    return granted.size !== saved.size || [...granted].some((c) => !saved.has(c));
  })();

  const toggle = (code) => {
    if (busy) return;
    setGranted((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code); else next.add(code);
      return next;
    });
  };
  const setCodes = (codes, on) => {
    if (busy) return;
    setGranted((prev) => {
      const next = new Set(prev);
      codes.forEach((c) => (on ? next.add(c) : next.delete(c)));
      return next;
    });
  };

  const save = async () => {
    if (busy || !granted || !canManagePermissions) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await permissionsApi.saveForRole(role, [...granted]);
      notifyPermissionsChanged();
      setNotice(tr(
        `تم حفظ الصلاحيات الافتراضية لدور «${label(ROLES, role, lang)}»`,
        `Saved default permissions for "${label(ROLES, role, lang)}"`,
      ));
      catalogFetch.reload();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  if (!canManagePermissions && !permissionsLoading) {
    return (
      <div>
        <h1 className="page-title">{tr('إدارة الصلاحيات', 'Manage Permissions')}</h1>
        <div className="alert error">
          {tr(
            'ليست لديك صلاحية «إدارة الصلاحيات»، لذلك هذه الصفحة غير متاحة لك. تواصل مع مدير النظام إذا كنت تحتاج هذه الصلاحية.',
            'You do not have the "Manage Permissions" permission, so this page is not available to you. Ask the system admin if you need it.',
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">{tr('الصلاحيات الافتراضية لكل دور', 'Default Permissions by Role')}</h1>
      <div className="page-sub">
        {tr(
          'اختر الدور ثم حدّد ما يستطيع أصحابه فعله افتراضياً. التخصيص الخاص بموظف أو وظيفة يتقدم على هذه الافتراضيات، والمنع الصريح يتقدم على كل منح. مدير النظام لا يظهر هنا لأن صلاحياته تُمنح أو تُمنع عنه شخصياً من صفحة المستخدمين.',
          'Pick a role and set what its members can do by default. Per-employee or per-job overrides take precedence, and an explicit deny beats every grant. The system admin is not listed because his permissions are granted or denied personally from the Users page.',
        )}
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={error} />
      <ErrorBox error={catalogFetch.error} onRetry={catalogFetch.reload} />
      {catalogFetch.loading && <Spinner />}

      {!catalogFetch.loading && catalog.length > 0 && granted && (
        <>
          <div className="btn-row" role="tablist" aria-label={tr('اختر الدور', 'Choose role')} style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            {EDITABLE_ROLES.map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={role === r}
                className={`btn small${role === r ? ' primary' : ''}`}
                disabled={busy}
                onClick={() => {
                  if (dirty && !window.confirm(tr('لديك تعديلات غير محفوظة، هل تريد تركها؟', 'You have unsaved changes. Leave them?'))) return;
                  setRole(r);
                }}
              >
                {label(ROLES, r, lang)}
              </button>
            ))}
          </div>

          <div className="toolbar ui-list-toolbar">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr('ابحث عن صلاحية…', 'Search permissions…')}
              aria-label={tr('ابحث عن صلاحية', 'Search permissions')}
            />
            <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} aria-label={tr('المجموعة', 'Group')}>
              <option value="">{tr('كل المجموعات', 'All groups')}</option>
              {groups.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={tr('الحالة', 'Status')}>
              <option value="">{tr('الكل', 'All')}</option>
              <option value="granted">{tr('ممنوحة', 'Granted')}</option>
              <option value="denied">{tr('ممنوعة', 'Denied')}</option>
            </select>
            <span className="muted">
              {tr(`النتائج: ${visible.length} من ${catalog.length} صلاحية`, `Results: ${visible.length} of ${catalog.length} permissions`)}
              {' · '}
              {tr(`الممنوحة لهذا الدور: ${granted.size}`, `Granted to this role: ${granted.size}`)}
            </span>
            {filtering && (
              <button type="button" className="btn small" onClick={() => { setSearch(''); setGroupFilter(''); setStatusFilter(''); }}>
                {tr('مسح البحث والفلترة', 'Clear search & filters')}
              </button>
            )}
          </div>

          <div className="btn-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn small teal" disabled={busy || granted.size === catalog.length}
              onClick={() => setCodes(catalog.map((p) => p.code), true)}>
              {tr('منح الكل لكل المجموعات', 'Grant All Groups')}
            </button>
            <button type="button" className="btn small" disabled={busy || granted.size === 0}
              onClick={() => setCodes(catalog.map((p) => p.code), false)}>
              {tr('منع الكل', 'Deny All')}
            </button>
            <button type="button" className="btn primary" disabled={busy || !dirty} onClick={save}>
              {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
            </button>
            {dirty && <span className="badge">{tr('تعديلات غير محفوظة', 'Unsaved changes')}</span>}
          </div>

          {visible.length === 0 && <Empty text={tr('لا توجد صلاحيات مطابقة للبحث أو الفلترة', 'No permissions match the search or filters')} />}

          {groupedVisible.map(([group, perms]) => (
            <div key={group} className="card" style={{ marginTop: 16 }}>
              <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{group}</strong>
                <button type="button" className="btn small teal" disabled={busy || perms.every((p) => granted.has(p.code))}
                  onClick={() => setCodes(perms.map((p) => p.code), true)}>
                  {tr('منح الكل', 'Grant All')}
                </button>
              </div>
              <div className="table-wrap perm-table-wrap" style={{ marginTop: 8 }}>
                <table className="tbl perm-table">
                  <thead>
                    <tr>
                      <th>{tr('الصلاحية', 'Permission')}</th>
                      <th>{tr('الحالة الافتراضية', 'Default')}</th>
                      <th>{tr('التعديل', 'Edit')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perms.map((p) => {
                      const on = granted.has(p.code);
                      return (
                        <tr key={p.code}>
                          <td className="perm-name">
                            {permLabel(p)}
                            {permissionDescription(p, lang) && (
                              <div className="muted" style={{ fontSize: 12, fontWeight: 400 }}>{permissionDescription(p, lang)}</div>
                            )}
                          </td>
                          <td data-label={tr('الحالة الافتراضية', 'Default')}>
                            <span className={`badge ${on ? 'green' : 'red'}`}>{on ? tr('ممنوحة', 'Granted') : tr('ممنوعة', 'Denied')}</span>
                          </td>
                          <td data-label={tr('التعديل', 'Edit')}>
                            <div className="btn-row perm-actions" role="group" aria-label={permLabel(p)}>
                              <button type="button" className={`btn small${on ? ' teal' : ''}`} disabled={busy} onClick={() => setCodes([p.code], true)}>
                                {tr('منح', 'Grant')}
                              </button>
                              <button type="button" className={`btn small${!on ? ' danger' : ''}`} disabled={busy} onClick={() => setCodes([p.code], false)}>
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
        </>
      )}
    </div>
  );
}
