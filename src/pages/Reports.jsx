import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { referenceApi, reportsApi } from '../api/endpoints';
import { BarChart, Empty, ErrorBox, Field, Pagination, Select, Spinner, optionsFrom, optionsFromList } from '../components/ui';
import ShipmentTable from '../components/ShipmentTable';
import ShipmentDetail from '../components/ShipmentDetail';
import { useLang } from '../i18n/LanguageContext';
import { DatePicker } from '../components/fields';
import { SHIPMENT_STATUSES, fmtMoney, fmtNum } from '../utils/labels';

export default function Reports() {
  const { lang, tr } = useLang();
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
      <h1 className="page-title">{tr('التقارير', 'Reports')}</h1>
      <div className="page-sub">
        {tr('تقرير الشحنات المفلتر مع الملخص، وسلسلة الإيرادات اليومية أو الشهرية', 'Filtered shipment reports with summary totals and daily or monthly revenue series')}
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
          <Field label={tr('الفرع (مرسل أو مستلم)', 'Branch (Origin or Destination)')}>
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

      {summary && (
        <div className="grid kpis ui-stat-grid" style={{ marginBottom: 16 }}>
          <div className="card kpi ui-stat">
            <div className="kpi-label ui-stat-label">{tr('عدد الشحنات المطابقة', 'Matching Shipments')}</div>
            <div className="kpi-value ui-stat-value">{fmtNum(summary.count)}</div>
          </div>
          <div className="card kpi ui-stat">
            <div className="kpi-label ui-stat-label">{tr('الوزن الإجمالي (كغ)', 'Total Weight (kg)')}</div>
            <div className="kpi-value ui-stat-value">{fmtNum(summary.total_weight)}</div>
          </div>
          <div className="card kpi ui-stat">
            <div className="kpi-label ui-stat-label">{tr('مجموع الأسعار', 'Total Revenue')}</div>
            <div className="kpi-value ui-stat-value">{fmtMoney(summary.total_price, lang)}</div>
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && items.length === 0 && (
          <Empty text={tr('لا توجد شحنات مطابقة للفلاتر', 'No shipments match the selected filters')} />
        )}
        <ShipmentTable items={items} onRowClick={setSelected} />
        <Pagination meta={meta} onPage={setPage} />
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 className="fy-card-title ui-card-heading">{tr('سلسلة الإيرادات', 'Revenue Series')}</h3>
          <div className="tabs ui-segmented-tabs" style={{ margin: 0 }}>
            <button className={groupBy === 'day' ? 'active' : ''} onClick={() => setGroupBy('day')}>
              {tr('يومي', 'Daily')}
            </button>
            <button className={groupBy === 'month' ? 'active' : ''} onClick={() => setGroupBy('month')}>
              {tr('شهري', 'Monthly')}
            </button>
          </div>
        </div>
        {revenue.loading && <Spinner />}
        <ErrorBox error={revenue.error} onRetry={revenue.reload} />
        {revenue.data && (
          <BarChart
            data={(revenue.data.data || []).map((p) => ({
              label: groupBy === 'day' ? String(p.period).slice(5) : p.period,
              value: p.revenue,
            }))}
            color="var(--fy-brand-primary)"
            formatValue={(v) => fmtNum(v)}
          />
        )}
      </div>

      {selected && <ShipmentDetail shipment={selected} onClose={() => setSelected(null)} onChanged={list.reload} />}
    </div>
  );
}
