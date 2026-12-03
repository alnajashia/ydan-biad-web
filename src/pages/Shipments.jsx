import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { referenceApi, reportsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import ShipmentTable from '../components/ShipmentTable';
import ShipmentDetail from '../components/ShipmentDetail';
import { SHIPMENT_STATUSES } from '../utils/labels';

// Admin shipment browsing. The backend exposes no admin-only shipment
// detail endpoint, so this page is built on GET /admin/reports/shipments
// (filterable list); the detail view shows everything that endpoint returns.
export default function Shipments() {
  const [filters, setFilters] = useState({ from: '', to: '', status: '', branch_id: '' });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const branchesRef = useFetch(() => referenceApi.branches());
  const list = useFetch(
    () => reportsApi.shipments({ ...filters, page }),
    [filters.from, filters.to, filters.status, filters.branch_id, page],
  );
  const { items, meta } = pageOf(list.data);
  const set = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); setPage(1); };

  return (
    <div>
      <h1 className="page-title">الشحنات</h1>
      <div className="page-sub">تصفح كل شحنات النظام مع فلاتر التاريخ والحالة والفرع</div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Field label="من تاريخ"><input type="date" value={filters.from} onChange={set('from')} /></Field>
          <Field label="إلى تاريخ"><input type="date" value={filters.to} onChange={set('to')} /></Field>
          <Field label="الحالة">
            <Select name="status" value={filters.status} onChange={set('status')} placeholder="كل الحالات" options={optionsFrom(SHIPMENT_STATUSES)} />
          </Field>
          <Field label="الفرع">
            <Select
              name="branch_id" value={filters.branch_id} onChange={set('branch_id')} placeholder="كل الفروع"
              options={optionsFromList(branchesRef.data?.data, 'id', (b) => b.name)}
            />
          </Field>
        </div>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && items.length === 0 && <Empty text="لا توجد شحنات مطابقة" />}
        <ShipmentTable items={items} onRowClick={setSelected} />
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {selected && <ShipmentDetail shipment={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
