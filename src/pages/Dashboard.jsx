import { useFetch } from '../hooks/useFetch';
import { reportsApi } from '../api/endpoints';
import { BarChart, ErrorBox, Spinner } from '../components/ui';
import { ROLES, SHIPMENT_STATUSES, fmtMoney, fmtNum, label, statusBadgeClass } from '../utils/labels';

export default function Dashboard() {
  const dash = useFetch(() => reportsApi.dashboard());
  const branches = useFetch(() => reportsApi.branches());
  const revenue = useFetch(() => reportsApi.revenue({ group_by: 'day' }));

  const d = dash.data?.dashboard;

  return (
    <div>
      <h1 className="page-title">لوحة المؤشرات</h1>
      <div className="page-sub">نظرة عامة على النظام: المستخدمون، الفروع، الشحنات، والإيرادات</div>

      {dash.loading && <Spinner />}
      <ErrorBox error={dash.error} onRetry={dash.reload} />
      {d && (
        <>
          <div className="grid kpis" style={{ marginBottom: 16 }}>
            <div className="card kpi accent">
              <div className="kpi-label">إجمالي المستخدمين</div>
              <div className="kpi-value">{fmtNum(d.users?.total)}</div>
              <div className="kpi-hint">
                {Object.entries(d.users?.by_role || {}).map(([r, c]) => `${label(ROLES, r)}: ${c}`).join(' — ')}
              </div>
            </div>
            <div className="card kpi">
              <div className="kpi-label">حسابات بانتظار التفعيل</div>
              <div className="kpi-value">{fmtNum(d.users?.pending_activations)}</div>
              <div className="kpi-hint">حسابات موقوفة (suspended)</div>
            </div>
            <div className="card kpi teal">
              <div className="kpi-label">الفروع النشطة</div>
              <div className="kpi-value">{fmtNum(d.branches?.active)}</div>
            </div>
            <div className="card kpi accent">
              <div className="kpi-label">إجمالي الشحنات</div>
              <div className="kpi-value">{fmtNum(d.shipments?.total)}</div>
              <div className="kpi-hint">تم تسليمها: {fmtNum(d.shipments?.delivered)}</div>
            </div>
            <div className="card kpi teal">
              <div className="kpi-label">إجمالي الإيرادات</div>
              <div className="kpi-value">{fmtMoney(d.revenue?.total)}</div>
              <div className="kpi-hint">اليوم: {fmtMoney(d.revenue?.today)} — هذا الشهر: {fmtMoney(d.revenue?.this_month)}</div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ marginTop: 0 }}>الشحنات حسب الحالة</h3>
            <div className="chips" style={{ marginBottom: 0 }}>
              {Object.entries(d.shipments?.by_status || {}).map(([s, c]) => (
                <span key={s} className={`badge ${statusBadgeClass(s)}`}>{label(SHIPMENT_STATUSES, s)}: {fmtNum(c)}</span>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="grid two">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>إيرادات هذا الشهر — يومياً</h3>
          {revenue.loading && <Spinner />}
          <ErrorBox error={revenue.error} onRetry={revenue.reload} />
          {revenue.data && (
            <BarChart
              data={(revenue.data.data || []).map((p) => ({ label: String(p.period).slice(5), value: p.revenue }))}
              formatValue={(v) => fmtNum(v)}
            />
          )}
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>أداء الفروع</h3>
          {branches.loading && <Spinner />}
          <ErrorBox error={branches.error} onRetry={branches.reload} />
          {branches.data && (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr><th>الفرع</th><th>مرسلة</th><th>مستلمة</th><th>سُلّمت</th><th>قيد التنفيذ</th><th>الإيرادات</th><th>موظفون نشطون</th></tr>
                </thead>
                <tbody>
                  {(branches.data.data || []).map((b) => (
                    <tr key={b.branch_id}>
                      <td>{b.branch_name}</td>
                      <td>{fmtNum(b.shipments_sent)}</td>
                      <td>{fmtNum(b.shipments_received)}</td>
                      <td>{fmtNum(b.delivered_shipments)}</td>
                      <td>{fmtNum(b.in_progress_shipments)}</td>
                      <td>{fmtMoney(b.revenue)}</td>
                      <td>{fmtNum(b.active_employees)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
