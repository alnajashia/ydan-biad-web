import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { referenceApi, reportsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import ShipmentTable from '../components/ShipmentTable';
import ShipmentDetail from '../components/ShipmentDetail';
import { useLang } from '../i18n/LanguageContext';
import { DatePicker } from '../components/fields';
import { SHIPMENT_STATUSES } from '../utils/labels';

export default function Shipments() {
  const { lang, tr } = useLang();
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
      <h1 className="page-title">{tr('الشحنات', 'Shipments')}</h1>
      <div className="page-sub">
        {tr('تصفح كل شحنات النظام مع فلاتر التاريخ والحالة والفرع', 'Browse all system shipments filtered by date, status, and branch')}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="toolbar ui-list-toolbar" style={{ marginBottom: 0 }}>
          <Field label={tr('من تاريخ', 'From Date')}>
            <DatePicker name="from" value={filters.from} onChange={set('from')} />
          </Field>
          <Field label={tr('إلى تاريخ', 'To Date')}>
            <DatePicker name="to" value={filters.to} onChange={set('to')} />
          </Field>
          <Field label={tr('الحالة', 'Status')}>
            <Select
              name="status"
              value={filters.status}
              onChange={set('status')}
              placeholder={tr('كل الحالات', 'All Statuses')}
              options={optionsFrom(SHIPMENT_STATUSES, lang)}
            />
          </Field>
          <Field label={tr('الفرع', 'Branch')}>
            <Select
              name="branch_id"
              value={filters.branch_id}
              onChange={set('branch_id')}
              placeholder={tr('كل الفروع', 'All Branches')}
              options={optionsFromList(branchesRef.data?.data, 'id', (b) => b.name)}
            />
          </Field>
        </div>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && items.length === 0 && (
          <Empty text={tr('لا توجد شحنات مطابقة', 'No matching shipments')} />
        )}
        <ShipmentTable items={items} onRowClick={setSelected} />
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {selected && <ShipmentDetail shipment={selected} onClose={() => setSelected(null)} onChanged={list.reload} />}
    </div>
  );
}
