import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { fetchAllBranches, fetchAllDistricts, fetchAllEmployees, locationsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import MapPicker from '../components/MapPicker';
import {
  BRANCH_STATUSES, DEFAULT_SHIPMENT_PERMISSIONS, SHIPMENT_PERMISSION_ACTIONS,
  SHIPMENT_PERMISSION_SCOPES, fmtMoney, label, normalizeShipmentPermissions,
  actionDescription, scopeDescription, shipmentPermissionSummary, shipmentPermissionsEqual,
  isSystemAdminEmployee, normalizeJobName, statusBadgeClass,
} from '../utils/labels';
import { changed, filled } from '../utils/formState';
import { useAuth } from '../auth/AuthContext';

export default function Locations() {
  const { tr } = useLang();
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState('branches');
  // A denied permission removes its whole tab, not just its buttons.
  const tabs = [
    { key: 'branches', text: tr('الفروع', 'Branches'), permissions: ['branches.view', 'branches.manage'] },
    { key: 'cities', text: tr('المدن', 'Cities'), permissions: ['locations.manage'] },
    { key: 'districts', text: tr('المديريات', 'Districts'), permissions: ['locations.manage'] },
    { key: 'prices', text: tr('أسعار الشحن', 'Shipping Rates'), permissions: ['prices.manage'] },
  ].filter((t) => t.permissions.some((code) => hasPermission(code)));
  const activeTab = tabs.some((t) => t.key === tab) ? tab : tabs[0]?.key;

  return (
    <div>
      <h1 className="page-title">{tr('الفروع والمدن والتسعير', 'Branches, Cities & Pricing')}</h1>
      <div className="page-sub">
        {tr('إدارة الفروع والمدن والمديريات وأسعار الشحن بين المدن', 'Manage branches, cities, districts, and inter-city shipping prices')}
      </div>
      <div className="tabs ui-segmented-tabs">
        {tabs.map((t) => (
          <button key={t.key} className={activeTab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.text}
          </button>
        ))}
      </div>
      {activeTab === 'branches' && <BranchesTab />}
      {activeTab === 'cities' && <CitiesTab />}
      {activeTab === 'districts' && <DistrictsTab />}
      {activeTab === 'prices' && <PricesTab />}
    </div>
  );
}

function useCities() {
  const cities = useFetch(() => locationsApi.cities(1, 100));
  const items = pageOf(cities.data).items;
  const byId = useMemo(() => new Map(items.map((c) => [c.id, c])), [items]);
  return { ...cities, items, byId };
}

function CrudShell({ addLabel, list, columns, renderRow, onAdd, notice, actionError, items, filters, canAdd = true }) {
  const { tr } = useLang();
  return (
    <div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar ui-list-toolbar">
        {canAdd && <button className="btn primary" onClick={onAdd}>{addLabel}</button>}
        {filters}
      </div>
      {!list.loading && items && (
        <div className="page-sub" style={{ marginBottom: 8 }}>
          {tr(`النتائج: ${items.length} من ${pageOf(list.data).items.length}`, `Results: ${items.length} of ${pageOf(list.data).items.length}`)}
        </div>
      )}
      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && (items ?? pageOf(list.data).items).length === 0 && <Empty text={tr('لا توجد نتائج مطابقة للبحث أو الفلاتر', 'No results match the search or filters')} />}
        {(items ?? pageOf(list.data).items).length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  {columns.map((c) => <th key={c}>{c}</th>)}
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>{(items ?? pageOf(list.data).items).map(renderRow)}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const norm = (v) => String(v ?? '').toLowerCase().trim();
const matches = (q, ...fields) => !q || fields.some((f) => norm(f).includes(norm(q)));

function SearchBox({ value, onChange, placeholder }) {
  return (
    <Field label={placeholder}>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </Field>
  );
}

function ClearFilters({ onClear }) {
  const { tr } = useLang();
  return <button type="button" className="btn" onClick={onClear}>{tr('مسح الفلاتر', 'Clear Filters')}</button>;
}

/* ------------------------------ Branches ------------------------------ */
// A branch's permissions, normalized (legacy shipment_visibility is
// only a read fallback until the backend sends shipment_permissions).
const branchPermissions = (b) => normalizeShipmentPermissions(b?.shipment_permissions, b?.shipment_visibility);

// Permissions matrix: rows are the actions (عرض/إضافة/تعديل/حذف),
// columns are the scopes. Checking «كل الشحنات» in a row unchecks and
// disables the other scopes in that row; unchecking it re-enables them.
function ShipmentPermissionsMatrix({ value, onChange }) {
  const { lang, tr } = useLang();
  const permissions = normalizeShipmentPermissions(value);
  const toggle = (action, scope, checked) => {
    let scopes = permissions[action];
    if (scope === 'all') {
      scopes = checked ? ['all'] : [];
    } else if (checked) {
      scopes = [...scopes.filter((x) => x !== 'all'), scope];
    } else {
      scopes = scopes.filter((x) => x !== scope);
    }
    onChange({ ...permissions, [action]: scopes });
  };
  return (
    <div>
      <p className="perm-explain">
        {tr('هذه الصلاحيات تحدد أيّ شحنات يستطيع موظفو هذا الفرع التعامل معها. كل صف في الجدول إجراء واحد (عرض، إضافة، تعديل، حذف)، وكل عمود مجموعة شحنات. ضع علامة في الخانة التي تريد السماح بها.',
          'These permissions decide which shipments this branch staff can work with. Each row is one action (view, create, edit, delete) and each column is a group of shipments. Tick the boxes you want to allow.')}
      </p>
      <p className="perm-explain">
        {tr('يمكنك اختيار أكثر من مجموعة في الصف نفسه، فتُجمع معاً. مثال: إذا اخترت في صف «عرض» مجموعتي «شحنات الفرع» و«مخزن الفرع»، سيرى موظفو الفرع شحنات فرعهم والشحنات الموجودة في مخزنهم معاً. وإذا تركت صفاً بلا أي علامة، فلن يستطيع موظفو الفرع تنفيذ ذلك الإجراء أبداً.',
          'You can pick more than one group in the same row and they combine. Example: ticking "Branch Shipments" and "Branch Warehouse" in the View row lets staff see both their branch shipments and the shipments in their warehouse. A row with no tick means staff can never do that action.')}
      </p>
      <div className="table-wrap">
        <table className="tbl perm-matrix">
          <thead>
            <tr>
              <th>{tr('الإجراء — ماذا يستطيع موظفو الفرع أن يفعلوا؟', 'Action — what can branch staff do?')}</th>
              {Object.entries(SHIPMENT_PERMISSION_SCOPES).map(([scope, entry]) => (
                <th key={scope}>
                  <span className="perm-scope-name">{lang === 'en' ? entry.en : entry.ar}</span>
                  <span className="perm-scope-desc">{scopeDescription(scope, lang)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(SHIPMENT_PERMISSION_ACTIONS).map(([action, entry]) => {
              const allChecked = permissions[action].includes('all');
              return (
                <tr key={action}>
                  <td>
                    <strong>{lang === 'en' ? entry.en : entry.ar}</strong>
                    <span className="perm-action-desc">{actionDescription(action, lang)}</span>
                  </td>
                  {Object.keys(SHIPMENT_PERMISSION_SCOPES).map((scope) => {
                    const disabled = scope !== 'all' && allChecked;
                    return (
                      <td key={scope}>
                        <input
                          type="checkbox"
                          name={`shipment_permissions_${action}_${scope}`}
                          aria-label={`${lang === 'en' ? entry.en : entry.ar} — ${label(SHIPMENT_PERMISSION_SCOPES, scope, lang)}`}
                          checked={permissions[action].includes(scope)}
                          disabled={disabled}
                          onChange={(e) => toggle(action, scope, e.target.checked)}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="hint" style={{ marginTop: 8 }}>
        {tr('اختيار «كل الشحنات» في أي صف يلغي بقية المجموعات في ذلك الصف ويعطّلها، لأنها تشملها كلها. وإذا لم تكن متأكداً، اترك الاختيار المعتاد: «شحنات الفرع» في كل الصفوف.',
          'Choosing "All Shipments" in a row clears and disables the other groups in that row, because it already includes them all. If unsure, keep the usual choice: "Branch Shipments" in every row.')}
      </div>
      <div className="perm-summary" role="status">
        <strong>{tr('النتيجة باختيارك الحالي:', 'Result of your current choice:')}</strong>
        <ul>
          {Object.entries(SHIPMENT_PERMISSION_ACTIONS).map(([action, entry]) => (
            <li key={action}>
              {lang === 'en' ? entry.en : entry.ar}:{' '}
              {permissions[action].length === 0
                ? tr('لا شيء — لا يستطيع موظفو الفرع تنفيذ هذا الإجراء', 'None — branch staff cannot do this action')
                : shipmentPermissionSummary(permissions, lang, action)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function BranchesTab() {
  const { lang, tr, locName } = useLang();
  const { hasPermission } = useAuth();
  const list = useFetch(() => fetchAllBranches());
  const cities = useCities();
  const districts = useFetch(() => fetchAllDistricts());
  // Manager names come from each employee's embedded user; matching
  // against the first 100 users (customers included) rendered older
  // managers «موظف غير معروف» once accounts passed 100.
  const employees = useFetch(() => fetchAllEmployees());
  const [form, setForm] = useState(null);
  const [permissionsForm, setPermissionsForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [q, setQ] = useState('');
  const [fCity, setFCity] = useState('');
  const [fDistrict, setFDistrict] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fViewScope, setFViewScope] = useState('');

  const districtById = useMemo(() => new Map(pageOf(districts.data).items.map((d) => [d.id, d])), [districts.data]);
  const empName = (id) => {
    const emp = pageOf(employees.data).items.find((e) => e.id === id);
    if (!emp) return tr('موظف غير معروف', 'Unknown Employee');
    return emp.user?.full_name || tr('موظف غير معروف', 'Unknown Employee');
  };

  const filtered = pageOf(list.data).items.filter((b) => {
    const permissions = branchPermissions(b);
    const viewScopes = permissions.view;
    return matches(q, b.name, b.address_details, locName(cities.byId.get(b.city_id), ''), b.district_id ? locName(districtById.get(b.district_id), '') : '', b.manager_employee_id ? empName(b.manager_employee_id) : '',
      shipmentPermissionSummary(permissions, 'ar'),
      shipmentPermissionSummary(permissions, 'en'))
      && (!fCity || b.city_id === Number(fCity))
      && (!fDistrict || b.district_id === Number(fDistrict))
      && (!fStatus || b.status === fStatus)
      // «كل الشحنات» covers every scope, so it matches any scope filter.
      && (!fViewScope || viewScopes.includes('all') || viewScopes.includes(fViewScope));
  });
  const filterDistricts = pageOf(districts.data).items.filter((d) => !fCity || d.city_id === Number(fCity));

  const remove = async (b) => {
    if (busyId) return;
    if (!window.confirm(tr(
      `حذف الفرع «${b.name}»؟ قد لا يمكن حذفه إذا كان مرتبطاً ببيانات أخرى.`,
      `Delete branch "${b.name}"? It may not be deletable if linked to other records.`,
    ))) return;
    setBusyId(b.id);
    setActionError(null);
    try {
      await locationsApi.removeBranch(b.id);
      setNotice(tr('تم حذف الفرع', 'Branch deleted'));
      list.reload();
    } catch (err) { setActionError(err); } finally { setBusyId(null); }
  };

  return (
    <>
      <CrudShell
        canAdd={hasPermission('branches.manage')}
        addLabel={tr('+ فرع جديد', '+ New Branch')}
        list={list}
        items={filtered}
        filters={<>
          <SearchBox value={q} onChange={setQ} placeholder={tr('بحث بالاسم أو العنوان أو المدير…', 'Search by name, address, or manager…')} />
          <Field label={tr('المدينة', 'City')}>
            <Select name="f_city" value={fCity} onChange={(e) => { setFCity(e.target.value); setFDistrict(''); }} options={[{ value: '', label: tr('كل المدن', 'All Cities') }, ...optionsFromList(cities.items, 'id', (c) => locName(c))]} />
          </Field>
          <Field label={tr('المديرية', 'District')}>
            <Select name="f_district" value={fDistrict} onChange={(e) => setFDistrict(e.target.value)} options={[{ value: '', label: tr('كل المديريات', 'All Districts') }, ...optionsFromList(filterDistricts, 'id', (d) => locName(d))]} />
          </Field>
          <Field label={tr('الحالة', 'Status')}>
            <Select name="f_status" value={fStatus} onChange={(e) => setFStatus(e.target.value)} options={[{ value: '', label: tr('كل الحالات', 'All Statuses') }, ...optionsFrom(BRANCH_STATUSES, lang)]} />
          </Field>
          <Field label={tr('نطاق عرض الشحنات', 'Shipment View Scope')}>
            <Select name="f_view_scope" value={fViewScope} onChange={(e) => setFViewScope(e.target.value)} options={[{ value: '', label: tr('كل النطاقات', 'All Scopes') }, ...optionsFrom(SHIPMENT_PERMISSION_SCOPES, lang)]} />
          </Field>
          <ClearFilters onClear={() => { setQ(''); setFCity(''); setFDistrict(''); setFStatus(''); setFViewScope(''); }} />
        </>}
        notice={notice}
        actionError={actionError}
        onAdd={() => setForm({})}
        columns={[
          tr('الاسم', 'Name'),
          tr('الحالة', 'Status'),
          tr('صلاحيات الشحنات (العرض)', 'Shipment Permissions (View)'),
          tr('المدينة', 'City'),
          tr('المديرية', 'District'),
          tr('المدير', 'Manager'),
          tr('العنوان', 'Address'),
        ]}
        renderRow={(b) => (
          <tr key={b.id}>
            <td>{b.name}</td>
            <td><span className={`badge ${statusBadgeClass(b.status)}`}>{label(BRANCH_STATUSES, b.status, lang)}</span></td>
            <td>
              <span className="badge teal">
                {tr('العرض:', 'View:')} {shipmentPermissionSummary(branchPermissions(b), lang)}
              </span>
            </td>
            <td>{locName(cities.byId.get(b.city_id), tr('غير معروف', 'Unknown'))}</td>
            <td>{b.district_id ? locName(districtById.get(b.district_id), tr('غير معروف', 'Unknown')) : '—'}</td>
            <td>{b.manager_employee_id ? empName(b.manager_employee_id) : '—'}</td>
            <td>{b.address_details || '—'}</td>
            <td>
              <div className="btn-row">
                {hasPermission('branches.manage') && (<>
                <button className="btn small" onClick={() => setPermissionsForm(b)}>{tr('صلاحيات الشحنات', 'Shipment Permissions')}</button>
                <button className="btn small" onClick={() => setForm(b)}>{tr('تعديل', 'Edit')}</button>
                <button className="btn small danger" disabled={!!busyId} onClick={() => remove(b)}>{busyId === b.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}</button>
                </>)}
              </div>
            </td>
          </tr>
        )}
      />
      {form !== null && (
        <BranchForm
          branch={form.id ? form : null}
          branches={pageOf(list.data).items}
          cities={cities.items}
          employees={pageOf(employees.data).items}
          empName={empName}
          onClose={() => setForm(null)}
          onDone={(message) => { setForm(null); setNotice(message || tr('تم حفظ الفرع', 'Branch saved')); list.reload(); }}
        />
      )}
      {permissionsForm !== null && (
        <BranchShipmentPermissionsForm
          branch={permissionsForm}
          onClose={() => setPermissionsForm(null)}
          onDone={() => { setPermissionsForm(null); setNotice(tr('تم حفظ صلاحيات الشحنات للفرع', 'Branch shipment permissions saved')); list.reload(); }}
        />
      )}
    </>
  );
}

// Dedicated action: change only the branch's shipment permissions
// matrix, with the explanation of every scope.
function BranchShipmentPermissionsForm({ branch, onClose, onDone }) {
  const { tr } = useLang();
  const [initialPermissions] = useState(() => branchPermissions(branch));
  const [permissions, setPermissions] = useState(initialPermissions);
  // Grey until the matrix differs from what the branch already has.
  const dirty = !shipmentPermissionsEqual(normalizeShipmentPermissions(permissions), initialPermissions);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    try {
      await locationsApi.updateBranchShipmentPermissions(branch.id, normalizeShipmentPermissions(permissions));
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={`${tr('صلاحيات الشحنات:', 'Shipment Permissions:')} ${branch.name}`} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field
          label={tr('ما الشحنات التي يستطيع هذا الفرع عرضها وإضافتها وتعديلها وحذفها؟',
            'Which shipments can this branch view, create, edit, and delete?')}
          name="shipment_permissions"
          errors={errors}
        >
          <ShipmentPermissionsMatrix value={permissions} onChange={setPermissions} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !dirty}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}


function BranchForm({ branch, branches = [], cities, employees, empName, onClose, onDone }) {
  const { lang, tr, locName } = useLang();
  const [initialForm] = useState(() => ({
    name: branch?.name || '',
    status: branch?.status || 'active',
    address_details: branch?.address_details || '',
    latitude: branch?.latitude ?? '',
    longitude: branch?.longitude ?? '',
    city_id: branch?.city_id || '',
    district_id: branch?.district_id || '',
    manager_employee_id: branch?.manager_employee_id || '',
    shipment_permissions: branch ? branchPermissions(branch) : { ...DEFAULT_SHIPMENT_PERMISSIONS },
  }));
  const [f, setF] = useState(initialForm);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'city_id' ? { district_id: '' } : {}) }));

  const cityDistrictsFetch = useFetch(
    () => (f.city_id ? locationsApi.districts(1, 100, Number(f.city_id)) : Promise.resolve({ data: [] })),
    [f.city_id],
  );
  const cityDistricts = pageOf(cityDistrictsFetch.data).items;

  // Pickup delivery price comes from the district, else the city
  // (pickup-assignment redesign). A branch may still be created when
  // neither has a price — warn that the fee defaults to zero.
  const chosenCity = cities.find((c) => c.id === Number(f.city_id));
  const chosenDistrict = cityDistricts.find((d) => d.id === Number(f.district_id));
  const noDeliveryPrice = Boolean(f.city_id)
    && chosenCity?.delivery_price == null
    && chosenDistrict?.delivery_price == null;

  // Grey until ready (Ahmed, 2026-12-23): a branch MUST belong to a
  // city AND a district — neither is optional, on create or edit.
  // Create = name, city and district filled; edit = something
  // changed AND city and district both chosen (an existing branch
  // with no district cannot be saved at all until one is picked).
  // Manager, map and address stay optional.
  const { shipment_permissions: _initialPerms, ...initialScalars } = initialForm;
  const { shipment_permissions: _currentPerms, ...currentScalars } = f;
  const dirty = changed(initialScalars, currentScalars)
    || !shipmentPermissionsEqual(normalizeShipmentPermissions(f.shipment_permissions), initialForm.shipment_permissions);
  // One branch per district only (Ahmed, 2026-12-23): warn
  // BEFORE saving when the chosen district already has another
  // branch — any status counts, the branch being edited keeping
  // its own district is fine. The server refuses the same case
  // with its own Arabic message under the district field.
  const occupyingBranch = f.district_id
    ? branches.find((b) => b.district_id === Number(f.district_id) && b.id !== branch?.id)
    : null;
  const districtOccupied = Boolean(occupyingBranch)
    && Number(f.district_id) !== Number(branch?.district_id || 0);
  const canSave = filled(f.name, f.city_id, f.district_id)
    && (branch ? dirty : true) && !districtOccupied;
  // Existing branch opened for editing without a city/district
  // (created before the rule): say plainly that choosing both is
  // required to save. The list still shows such a branch with «—».
  const missingPlace = Boolean(branch) && (!f.city_id || !f.district_id);
  const currentManagerIsSystemAdmin = Boolean(branch?.manager_employee_id)
    && isSystemAdminEmployee(employees.find((emp) => emp.id === branch.manager_employee_id));

  const submit = async (e) => {
    e.preventDefault();
    // Same gate as the save button, so no path (Enter key included)
    // saves a branch without a city and district, or into an
    // occupied district.
    if (busy || !canSave) return;
    setBusy(true); setError(null); setErrors(null);
    const body = {
      name: f.name,
      status: f.status,
      city_id: Number(f.city_id),
      address_details: f.address_details || null,
      latitude: f.latitude === '' ? null : Number(f.latitude),
      longitude: f.longitude === '' ? null : Number(f.longitude),
      district_id: Number(f.district_id),
      manager_employee_id: f.manager_employee_id === '' ? null : Number(f.manager_employee_id),
    };
    try {
      const permissions = normalizeShipmentPermissions(f.shipment_permissions);
      if (branch) {
        await locationsApi.updateBranch(branch.id, body);
        // Permissions have their own endpoint; only call it when changed.
        if (!shipmentPermissionsEqual(permissions, branchPermissions(branch))) {
          await locationsApi.updateBranchShipmentPermissions(branch.id, permissions);
        }
        onDone();
      } else {
        const created = await locationsApi.createBranch(body);
        // Apply the chosen matrix through the permissions endpoint,
        // whatever default the new branch was created with.
        const createdId = created?.data?.id ?? created?.id;
        try {
          if (createdId == null) throw new Error('missing branch id');
          await locationsApi.updateBranchShipmentPermissions(createdId, permissions);
        } catch {
          // The branch exists now — close with a warning instead of
          // keeping the form open, where resubmitting would create
          // a duplicate branch. The admin can set the permissions from
          // the table's «صلاحيات الشحنات» action.
          onDone(tr(
            'تم إنشاء الفرع، لكن تعذّر ضبط صلاحيات الشحنات — اضبطها من زر «صلاحيات الشحنات» في الجدول.',
            'Branch created, but its shipment permissions could not be set — set them from the "Shipment Permissions" action in the table.',
          ));
          return;
        }
        onDone();
      }
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={branch ? `${tr('تعديل فرع:', 'Edit Branch:')} ${branch.name}` : tr('فرع جديد', 'New Branch')} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        {missingPlace && (
          <div className="alert error" role="alert">
            {tr(
              'هذا الفرع بلا مدينة أو مديرية محددة، وكل فرع يجب أن ينتمي إلى مدينة ومديرية. اختر المدينة والمديرية أولاً — لن تستطيع حفظ أي تعديل على هذا الفرع قبل اختيارهما.',
              'This branch has no city or district set, and every branch must belong to a city and a district. Choose the city and district first — no change to this branch can be saved before both are chosen.',
            )}
          </div>
        )}
        {districtOccupied && (
          <div className="alert error" role="alert">
            {tr(
              `مديرية «${locName(chosenDistrict, '')}» فيها فرع قائم بالفعل هو «${occupyingBranch.name}»، ولا يمكن أن يكون في المديرية الواحدة أكثر من فرع واحد. اختر مديرية أخرى لا فرع فيها.`,
              `The district "${locName(chosenDistrict, '')}" already has a branch, "${occupyingBranch.name}". A district can have only one branch — choose a district with no branch.`,
            )}
          </div>
        )}
        {noDeliveryPrice && (
          <div className="alert info">
            {tr('لا يوجد سعر توصيل لهذه المدينة/المديرية — سيُعتمد سعر التوصيل صفر حتى يُدخل سعر للمديرية أو المدينة.',
              'No delivery price for this city/district — the delivery fee will default to zero until a district or city price is set.')}
          </div>
        )}
        <div className="form-grid">
          <Field label={tr('اسم الفرع', 'Branch Name')} name="name" errors={errors}>
            <input name="name" value={f.name} onChange={set('name')} required />
          </Field>
          <Field label={tr('الحالة', 'Status')} name="status" errors={errors}>
            <Select name="status" value={f.status} onChange={set('status')} options={optionsFrom(BRANCH_STATUSES, lang)} />
          </Field>
          <Field label={tr('المدينة', 'City')} name="city_id" errors={errors}
            hint={tr('إجبارية — كل فرع ينتمي إلى مدينة ومديرية.', 'Required — every branch belongs to a city and a district.')}>
            <Select name="city_id" value={f.city_id} onChange={set('city_id')} required placeholder={tr('اختر المدينة…', 'Select city…')} options={optionsFromList(cities, 'id', (c) => locName(c))} />
          </Field>
          <Field label={tr('المديرية', 'District')} name="district_id" errors={errors}
            hint={!f.city_id
              ? tr('إجبارية — اختر المدينة أولاً، ثم اختر مديرية منها لا فرع فيها.', 'Required — choose the city first, then a district in it that has no branch.')
              : tr('إجبارية — مديرية واحدة لكل فرع، وفرع واحد فقط في المديرية.', 'Required — one district per branch, and only one branch per district.')}>
            <Select name="district_id" value={f.district_id} onChange={set('district_id')} required disabled={!f.city_id} placeholder={f.city_id ? tr('اختر المديرية…', 'Select district…') : tr('اختر المدينة أولاً…', 'Choose the city first…')} options={optionsFromList(cityDistricts, 'id', (d) => {
              const occupant = branches.find((b) => b.district_id === d.id && b.id !== branch?.id);
              return occupant
                ? `${locName(d)} — ${tr(`فيها فرع: ${occupant.name}`, `has branch: ${occupant.name}`)}`
                : locName(d);
            })} />
          </Field>
          <Field label={tr('مدير الفرع', 'Branch Manager')} name="manager_employee_id" errors={errors}
            hint={currentManagerIsSystemAdmin
              ? tr('مدير هذا الفرع الحالي مدير نظام، ومدير النظام لا يكون مدير فرع — اختر موظفاً وظيفته «مدير فرع» أو اتركه «بدون مدير».', 'This branch’s current manager is a system admin, and a system admin is not a branch manager — pick an employee whose job is “Branch Manager”, or leave it “No manager”.')
              : undefined}>
            {/* Only «مدير فرع» job holders — offering every employee
                put couriers in this list (Ahmed, 2026-12-22), and a
                system admin (an employee since 2026-12-23) must
                never appear here either. The current manager stays
                listed so editing never drops him — unless he is a
                system admin, who is excluded with the hint above. */}
            <Select
              name="manager_employee_id"
              value={f.manager_employee_id}
              onChange={set('manager_employee_id')}
              placeholder={tr('بدون مدير', 'No manager')}
              options={optionsFromList(
                employees.filter((emp) => !isSystemAdminEmployee(emp)
                  && ((branch?.manager_employee_id && emp.id === branch.manager_employee_id)
                    || normalizeJobName(emp.job?.name || emp.job_title) === normalizeJobName('مدير فرع'))),
                'id',
                (emp) => empName(emp.id),
              )}
            />
          </Field>
        </div>
        <Field
          label={tr('صلاحيات الشحنات — ما الشحنات التي يستطيع موظفو هذا الفرع عرضها وإضافتها وتعديلها وحذفها؟', 'Shipment Permissions — which shipments can this branch staff view, create, edit, and delete?')}
          name="shipment_permissions"
          errors={errors}
        >
          <ShipmentPermissionsMatrix
            value={f.shipment_permissions}
            onChange={(shipment_permissions) => setF((s) => ({ ...s, shipment_permissions }))}
          />
        </Field>
        <Field label={tr('موقع الفرع على الخريطة (اختياري)', 'Branch Location on Map (Optional)')} name="latitude" errors={errors}>
          <MapPicker
            value={{ latitude: f.latitude, longitude: f.longitude }}
            onChange={({ latitude, longitude }) => setF((s) => ({ ...s, latitude, longitude }))}
          />
        </Field>
        <Field label={tr('تفاصيل العنوان', 'Address Details')} name="address_details" errors={errors}>
          <textarea name="address_details" value={f.address_details} onChange={set('address_details')} rows={2} style={{ width: '100%' }} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------ Cities ------------------------------ */
function CitiesTab() {
  const { lang, tr, locName } = useLang();
  const { hasPermission } = useAuth();
  const list = useFetch(() => locationsApi.cities(1, 100));
  const [q, setQ] = useState('');
  const [fPrice, setFPrice] = useState('');
  const filtered = pageOf(list.data).items.filter((c) =>
    matches(q, c.name_ar, c.name_en, c.code)
    && (!fPrice || (fPrice === 'with' ? c.delivery_price != null : c.delivery_price == null)));
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const remove = async (c) => {
    if (busyId) return;
    if (!window.confirm(tr(`حذف مدينة «${c.name_ar}»؟`, `Delete city "${locName(c)}"?`))) return;
    setBusyId(c.id);
    setActionError(null);
    try {
      await locationsApi.removeCity(c.id);
      setNotice(tr('تم حذف المدينة', 'City deleted'));
      list.reload();
    } catch (err) { setActionError(err); } finally { setBusyId(null); }
  };

  return (
    <>
      <CrudShell
        canAdd={hasPermission('locations.manage')}
        addLabel={tr('+ مدينة جديدة', '+ New City')}
        list={list}
        items={filtered}
        filters={<>
          <SearchBox value={q} onChange={setQ} placeholder={tr('بحث بالاسم أو الكود…', 'Search by name or code…')} />
          <Field label={tr('سعر التوصيل', 'Delivery Fee')}>
            <Select name="f_price" value={fPrice} onChange={(e) => setFPrice(e.target.value)} options={[
              { value: '', label: tr('الكل', 'All') },
              { value: 'with', label: tr('لديها سعر توصيل', 'Has delivery fee') },
              { value: 'without', label: tr('بدون سعر توصيل', 'No delivery fee') },
            ]} />
          </Field>
          <ClearFilters onClear={() => { setQ(''); setFPrice(''); }} />
        </>}
        notice={notice}
        actionError={actionError}
        onAdd={() => setForm({})}
        columns={[tr('الاسم بالعربية', 'Arabic Name'), tr('الاسم بالإنجليزية', 'English Name'), tr('الكود', 'Code'), tr('سعر التوصيل داخل المدينة', 'In-City Delivery Fee')]}
        renderRow={(c) => (
          <tr key={c.id}>
            <td>{c.name_ar}</td>
            <td>{c.name_en}</td>
            <td dir="ltr" style={{ textAlign: 'right' }}>{c.code || '—'}</td>
            <td>{c.delivery_price != null ? fmtMoney(c.delivery_price, lang) : '—'}</td>
            <td>
              <div className="btn-row">
                {hasPermission('locations.manage') && (<>
                <button className="btn small" onClick={() => setForm(c)}>{tr('تعديل', 'Edit')}</button>
                <button className="btn small danger" disabled={!!busyId} onClick={() => remove(c)}>{busyId === c.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}</button>
                </>)}
              </div>
            </td>
          </tr>
        )}
      />
      {form !== null && (
        <SimpleForm
          isEdit={!!form.id}
          title={form.id ? `${tr('تعديل مدينة:', 'Edit City:')} ${locName(form)}` : tr('مدينة جديدة', 'New City')}
          fields={[
            { name: 'name_ar', label: tr('الاسم بالعربية', 'Arabic Name'), value: form.name_ar || '' },
            { name: 'name_en', label: tr('الاسم بالإنجليزية', 'English Name'), value: form.name_en || '' },
            { name: 'code', label: tr('الكود — أحرف إنجليزية صغيرة وشرطة سفلية، مثال: sanaa', 'Code — lowercase English + underscores, e.g. sanaa'), value: form.code || '', optional: true },
            { name: 'delivery_price', label: tr('سعر التوصيل داخل المدينة (اختياري — يُستخدم عند غياب سعر المديرية)', 'In-City Delivery Fee (optional — used when the district has no price)'), value: form.delivery_price ?? '', optional: true, type: 'number' },
          ]}
          onClose={() => setForm(null)}
          onSubmit={async (body) => {
            const payload = { ...body, code: body.code?.trim() || null, delivery_price: body.delivery_price === '' || body.delivery_price == null ? null : Number(body.delivery_price) };
            if (form.id) await locationsApi.updateCity(form.id, payload);
            else await locationsApi.createCity(payload);
            setForm(null); setNotice(tr('تم حفظ المدينة', 'City saved')); list.reload();
          }}
        />
      )}
    </>
  );
}

/* ------------------------------ Districts ------------------------------ */
function DistrictsTab() {
  const { lang, tr, locName } = useLang();
  const { hasPermission } = useAuth();
  const cities = useCities();
  const [cityId, setCityId] = useState('');
  const list = useFetch(
    () => (cityId ? locationsApi.districts(1, 100, Number(cityId)) : fetchAllDistricts()),
    [cityId],
  );
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [q, setQ] = useState('');
  const [fPrice, setFPrice] = useState('');
  const filtered = pageOf(list.data).items.filter((d) =>
    matches(q, d.name_ar, d.name_en, d.code, locName(cities.byId.get(d.city_id), ''))
    && (!fPrice || (fPrice === 'with' ? d.delivery_price != null : d.delivery_price == null)));

  const remove = async (d) => {
    if (busyId) return;
    if (!window.confirm(tr(`حذف مديرية «${d.name_ar}»؟`, `Delete district "${locName(d)}"?`))) return;
    setBusyId(d.id);
    setActionError(null);
    try {
      await locationsApi.removeDistrict(d.id);
      setNotice(tr('تم حذف المديرية', 'District deleted'));
      list.reload();
    } catch (err) { setActionError(err); } finally { setBusyId(null); }
  };

  return (
    <>
      <div className="toolbar ui-list-toolbar" style={{ marginBottom: 12 }}>
        <Field label={tr('المدينة', 'City')}>
          <Select
            name="city_id"
            value={cityId}
            onChange={(e) => setCityId(e.target.value)}
            options={[{ value: '', label: tr('كل المدن', 'All Cities') }, ...optionsFromList(cities.items, 'id', (c) => locName(c))]}
          />
        </Field>
      </div>
      <CrudShell
        canAdd={hasPermission('locations.manage')}
        addLabel={tr('+ مديرية جديدة', '+ New District')}
        list={list}
        items={filtered}
        filters={<>
          <SearchBox value={q} onChange={setQ} placeholder={tr('بحث بالاسم أو الكود…', 'Search by name or code…')} />
          <Field label={tr('سعر التوصيل', 'Delivery Fee')}>
            <Select name="f_price" value={fPrice} onChange={(e) => setFPrice(e.target.value)} options={[
              { value: '', label: tr('الكل', 'All') },
              { value: 'with', label: tr('لديها سعر توصيل', 'Has delivery fee') },
              { value: 'without', label: tr('بدون سعر توصيل', 'No delivery fee') },
            ]} />
          </Field>
          <ClearFilters onClear={() => { setQ(''); setFPrice(''); setCityId(''); }} />
        </>}
        notice={notice}
        actionError={actionError}
        onAdd={() => setForm({})}
        columns={[tr('المديرية', 'District (AR)'), tr('الاسم بالإنجليزية', 'English Name'), tr('الكود', 'Code'), tr('المدينة', 'City'), tr('سعر التوصيل', 'Delivery Fee')]}
        renderRow={(d) => (
          <tr key={d.id}>
            <td>{d.name_ar}</td>
            <td>{d.name_en || '—'}</td>
            <td dir="ltr" style={{ textAlign: 'right' }}>{d.code || '—'}</td>
            <td>{locName(cities.byId.get(d.city_id), tr('غير معروف', 'Unknown'))}</td>
            <td>{d.delivery_price != null ? fmtMoney(d.delivery_price, lang) : '—'}</td>
            <td>
              <div className="btn-row">
                {hasPermission('locations.manage') && (<>
                <button className="btn small" onClick={() => setForm(d)}>{tr('تعديل', 'Edit')}</button>
                <button className="btn small danger" disabled={!!busyId} onClick={() => remove(d)}>{busyId === d.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}</button>
                </>)}
              </div>
            </td>
          </tr>
        )}
      />
      {form !== null && (
        <DistrictForm
          district={form.id ? form : null}
          cities={cities.items}
          onClose={() => setForm(null)}
          onDone={() => { setForm(null); setNotice(tr('تم حفظ المديرية', 'District saved')); list.reload(); }}
        />
      )}
    </>
  );
}

function DistrictForm({ district, cities, onClose, onDone }) {
  const { tr, locName } = useLang();
  const [initialForm] = useState(() => ({ city_id: district?.city_id || '', name_ar: district?.name_ar || '', name_en: district?.name_en || '', code: district?.code || '', delivery_price: district?.delivery_price ?? '' }));
  const [f, setF] = useState(initialForm);
  // Grey until ready: edit = something changed; create = city and
  // Arabic name filled (English name, code, price are optional).
  const dirty = changed(initialForm, f);
  const canSave = district ? dirty : filled(f.city_id, f.name_ar);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    const body = { city_id: Number(f.city_id), name_ar: f.name_ar, name_en: f.name_en || null, code: f.code?.trim() || null, delivery_price: f.delivery_price === '' ? null : Number(f.delivery_price) };
    try {
      if (district) await locationsApi.updateDistrict(district.id, body);
      else await locationsApi.createDistrict(body);
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={district ? `${tr('تعديل مديرية:', 'Edit District:')} ${locName(district)}` : tr('مديرية جديدة', 'New District')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label={tr('المدينة', 'City')} name="city_id" errors={errors}>
          <Select name="city_id" value={f.city_id} onChange={set('city_id')} placeholder={tr('اختر المدينة…', 'Select city…')} options={optionsFromList(cities, 'id', (c) => locName(c))} />
        </Field>
        <Field label={tr('اسم المديرية بالعربية', 'District Name (Arabic)')} name="name_ar" errors={errors}>
          <input name="name_ar" value={f.name_ar} onChange={set('name_ar')} required />
        </Field>
        <Field label={tr('اسم المديرية بالإنجليزية (اختياري)', 'District Name (English, Optional)')} name="name_en" errors={errors}>
          <input name="name_en" value={f.name_en} onChange={set('name_en')} />
        </Field>
        <Field label={tr('الكود — أحرف إنجليزية صغيرة وشرطة سفلية، مثال: al_sabain', 'Code — lowercase English + underscores, e.g. al_sabain')} name="code" errors={errors}>
          <input name="code" value={f.code} onChange={set('code')} dir="ltr" style={{ textAlign: 'left' }} />
        </Field>
        <Field label={tr('سعر التوصيل داخل المديرية (اختياري — إن غاب اعتُمد سعر المدينة)', 'In-District Delivery Fee (optional — falls back to the city price)')} name="delivery_price" errors={errors}>
          <input name="delivery_price" type="number" min="0" step="any" value={f.delivery_price} onChange={set('delivery_price')} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------ Prices ------------------------------ */
function PricesTab() {
  const { lang, tr, locName } = useLang();
  const { hasPermission } = useAuth();
  const list = useFetch(() => locationsApi.prices(1, 100));
  const cities = useCities();
  const [q, setQ] = useState('');
  const [fSource, setFSource] = useState('');
  const [fDest, setFDest] = useState('');
  const filtered = pageOf(list.data).items.filter((p) =>
    matches(q, locName(cities.byId.get(p.source_city_id), ''), locName(cities.byId.get(p.destination_city_id), ''), p.price_per_kg)
    && (!fSource || p.source_city_id === Number(fSource))
    && (!fDest || p.destination_city_id === Number(fDest)));
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const remove = async (p) => {
    if (busyId) return;
    if (!window.confirm(tr('حذف سعر الشحن هذا؟', 'Delete this shipping rate?'))) return;
    setBusyId(p.id);
    setActionError(null);
    try {
      await locationsApi.removePrice(p.id);
      setNotice(tr('تم حذف السعر', 'Shipping rate deleted'));
      list.reload();
    } catch (err) { setActionError(err); } finally { setBusyId(null); }
  };

  return (
    <>
      <CrudShell
        canAdd={hasPermission('prices.manage')}
        addLabel={tr('+ سعر شحن جديد', '+ New Rate')}
        list={list}
        items={filtered}
        filters={<>
          <SearchBox value={q} onChange={setQ} placeholder={tr('بحث بمدينة المصدر أو الوجهة…', 'Search by origin or destination city…')} />
          <Field label={tr('من مدينة', 'From City')}>
            <Select name="f_source" value={fSource} onChange={(e) => setFSource(e.target.value)} options={[{ value: '', label: tr('كل المدن', 'All Cities') }, ...optionsFromList(cities.items, 'id', (c) => locName(c))]} />
          </Field>
          <Field label={tr('إلى مدينة', 'To City')}>
            <Select name="f_dest" value={fDest} onChange={(e) => setFDest(e.target.value)} options={[{ value: '', label: tr('كل المدن', 'All Cities') }, ...optionsFromList(cities.items, 'id', (c) => locName(c))]} />
          </Field>
          <ClearFilters onClear={() => { setQ(''); setFSource(''); setFDest(''); }} />
        </>}
        notice={notice}
        actionError={actionError}
        onAdd={() => setForm({})}
        columns={[
          tr('من مدينة', 'From City'),
          tr('إلى مدينة', 'To City'),
          tr('السعر لكل كغ', 'Price per kg'),
        ]}
        renderRow={(p) => (
          <tr key={p.id}>
            <td>{locName(cities.byId.get(p.source_city_id), tr('غير معروف', 'Unknown'))}</td>
            <td>{locName(cities.byId.get(p.destination_city_id), tr('غير معروف', 'Unknown'))}</td>
            <td>{p.price_per_kg != null ? fmtMoney(p.price_per_kg, lang) : '—'}</td>
            <td>
              <div className="btn-row">
                {hasPermission('prices.manage') && (<>
                <button className="btn small" onClick={() => setForm(p)}>{tr('تعديل', 'Edit')}</button>
                <button className="btn small danger" disabled={!!busyId} onClick={() => remove(p)}>{busyId === p.id ? tr('جارٍ الحذف…', 'Deleting…') : tr('حذف', 'Delete')}</button>
                </>)}
              </div>
            </td>
          </tr>
        )}
      />
      {form !== null && (
        <PriceForm
          price={form.id ? form : null}
          cities={cities.items}
          onClose={() => setForm(null)}
          onDone={() => { setForm(null); setNotice(tr('تم حفظ السعر', 'Shipping rate saved')); list.reload(); }}
        />
      )}
    </>
  );
}

function PriceForm({ price, cities, onClose, onDone }) {
  const { tr, locName } = useLang();
  const [initialForm] = useState(() => ({
    source_city_id: price?.source_city_id || '',
    destination_city_id: price?.destination_city_id || '',
    price_per_kg: price?.price_per_kg ?? '',
  }));
  const [f, setF] = useState(initialForm);
  // Grey until ready: edit = something changed; create = both
  // cities and the per-kg price filled.
  const dirty = changed(initialForm, f);
  const canSave = price ? dirty : filled(f.source_city_id, f.destination_city_id, f.price_per_kg);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    const body = {
      source_city_id: Number(f.source_city_id),
      destination_city_id: Number(f.destination_city_id),
      price_per_kg: Number(f.price_per_kg),
    };
    try {
      if (price) await locationsApi.updatePrice(price.id, body);
      else await locationsApi.createPrice(body);
      onDone();
    } catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={price ? tr('تعديل سعر شحن', 'Edit Shipping Rate') : tr('سعر شحن جديد', 'New Shipping Rate')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label={tr('مدينة المصدر', 'Origin City')} name="source_city_id" errors={errors}>
          <Select name="source_city_id" value={f.source_city_id} onChange={set('source_city_id')} placeholder={tr('اختر…', 'Select…')} options={optionsFromList(cities, 'id', (c) => locName(c))} />
        </Field>
        <Field label={tr('مدينة الوجهة', 'Destination City')} name="destination_city_id" errors={errors}>
          <Select name="destination_city_id" value={f.destination_city_id} onChange={set('destination_city_id')} placeholder={tr('اختر…', 'Select…')} options={optionsFromList(cities, 'id', (c) => locName(c))} />
        </Field>
        <Field label={tr('السعر لكل كغ', 'Price per kg')} name="price_per_kg" errors={errors}>
          <input name="price_per_kg" type="number" min="0" step="any" value={f.price_per_kg} onChange={set('price_per_kg')} required />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

function SimpleForm({ title, fields, isEdit = false, onClose, onSubmit }) {
  const { tr } = useLang();
  const [initialValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, f.value])));
  const [values, setValues] = useState(initialValues);
  // Grey until ready: edit = something changed; create = every
  // non-optional field filled.
  const dirty = changed(initialValues, values);
  const canSave = isEdit ? dirty : filled(...fields.filter((f) => !f.optional).map((f) => values[f.name]));
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    try { await onSubmit(values); }
    catch (err) { setErrors(err.errors || null); setError(err.errors ? null : err); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        {fields.map((f) => (
          <Field key={f.name} label={f.label} name={f.name} errors={errors}>
            <input name={f.name} type={f.type || 'text'} min={f.type === 'number' ? '0' : undefined} step={f.type === 'number' ? 'any' : undefined} value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} required={!f.optional} dir={f.name === 'code' ? 'ltr' : undefined} style={f.name === 'code' ? { textAlign: 'left' } : undefined} />
          </Field>
        ))}
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !canSave}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
