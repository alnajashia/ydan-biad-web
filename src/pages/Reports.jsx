import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { referenceApi, reportsApi } from '../api/endpoints';
import { BarChart, Empty, ErrorBox, Field, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import ShipmentTable from '../components/ShipmentTable';
import ShipmentDetail from '../components/ShipmentDetail';
import { SHIPMENT_STATUSES, fmtMoney, fmtNum } from '../utils/labels';

export default function Reports() {
  const [filters, setFilters] = useState({ from: '', to: '', status: '', branch_id: '' });
  const [page, setPage] = useState(1);
  const [groupBy, setGroupBy] = useState('day');
  const [selected, setSelected] = useState(null);

  const branchesRef = useFetch(() => referenceApi.branches());
  const list = useFetch(
    () => reportsApi.shipments({ ...filters, page }),
    [filters.from, filters.to, filters.status, filters.branch_id, page],
  );
  const revenue = useFetch(
    () => reportsApi.revenue({ group_by: groupBy, from: filters.from || undefined, to: filters.to || undefined }),
    [groupBy, filters.from, filters.to],
  );

  const { items, meta } = pageOf(list.data);
  const summary = list.data?.summary;
  const set = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); setPage(1); };

  return (
    <div>
      <h1 className="page-title">التقارير</h1>
      <div className="page-sub">تقرير الشحنات المفلتر مع الملخص، وسلسلة الإيرادات اليومية أو الشهرية</div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <Field label="من تاريخ"><input type="date" value={filters.from} onChange={set('from')} /></Field>
          <Field label="إلى تاريخ"><input type="date" value={filters.to} onChange={set('to')} /></Field>
          <Field label="الحالة">
            <Select name="status" value={filters.status} onChange={set('status')} placeholder="كل الحالات" options={optionsFrom(SHIPMENT_STATUSES)} />
          </Field>
          <Field label="الفرع (مرسل أو مستلم)">
            <Select
              name="branch_id" value={filters.branch_id} onChange={set('branch_id')} placeholder="كل الفروع"
              options={optionsFromList(branchesRef.data?.data, 'id', (b) => b.name)}
            />
          </Field>
        </div>
      </div>

      {summary && (
        <div className="grid kpis" style={{ marginBottom: 16 }}>
          <div className="card kpi accent"><div className="kpi-label">عدد الشحنات المطابقة</div><div className="kpi-value">{fmtNum(summary.count)}</div></div>
          <div className="card kpi"><div className="kpi-label">الوزن الإجمالي (كغ)</div><div className="kpi-value">{fmtNum(summary.total_weight)}</div></div>
          <div className="card kpi teal"><div className="kpi-label">مجموع الأسعار</div><div className="kpi-value">{fmtMoney(summary.total_price)}</div></div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && items.length === 0 && <Empty text="لا توجد شحنات مطابقة للفلاتر" />}
        <ShipmentTable items={items} onRowClick={setSelected} />
        <Pagination meta={meta} onPage={setPage} />
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>سلسلة الإيرادات</h3>
          <div className="tabs" style={{ margin: 0 }}>
            <button className={groupBy === 'day' ? 'active' : ''} onClick={() => setGroupBy('day')}>يومي</button>
            <button className={groupBy === 'month' ? 'active' : ''} onClick={() => setGroupBy('month')}>شهري</button>
          </div>
        </div>
        {revenue.loading && <Spinner />}
        <ErrorBox error={revenue.error} onRetry={revenue.reload} />
        {revenue.data && (
          <BarChart
            data={(revenue.data.data || []).map((p) => ({ label: groupBy === 'day' ? String(p.period).slice(5) : p.period, value: p.revenue }))}
            color="#21c7b1"
            formatValue={(v) => fmtNum(v)}
          />
        )}
      </div>

      {selected && <ShipmentDetail shipment={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
