import { Download } from 'lucide-react';
import { useFetch } from '../hooks/useFetch';
import { reportsApi } from '../api/endpoints';
import { BarChart, ErrorBox, Spinner } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';
import {
  ROLES,
  SHIPMENT_STATUSES,
  fmtMoney,
  fmtNum,
  label,
  statusBadgeClass,
} from '../utils/labels';

export default function Dashboard() {
  const { lang, t } = useLang();
  const dash = useFetch(() => reportsApi.dashboard());
  const branches = useFetch(() => reportsApi.branches());
  const revenue = useFetch(() => reportsApi.revenue({ group_by: 'day' }));

  const d = dash.data?.dashboard;

  const totalShipments = Number(d?.shipments?.total) || 0;
  const deliveredShipments = Number(d?.shipments?.delivered) || 0;
  const pendingShipments = Math.max(0, totalShipments - deliveredShipments);
  const deliveryRate =
    totalShipments > 0 ? Math.round((deliveredShipments / totalShipments) * 100) : 0;

  const gaugeRadius = 40;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeArc = gaugeCirc * 0.75;
  const gaugeFill = gaugeArc * (deliveryRate / 100);

  const totalUsers = Number(d?.users?.total) || 0;
  const roleEntries = Object.entries(d?.users?.by_role || {});
  const statusEntries = Object.entries(d?.shipments?.by_status || {});
  const branchRows = branches.data?.data || [];

  const handleExportBranches = () => {
    if (!branchRows.length) return;
    const headers = [
      t('dashboard.cols.branch'),
      t('dashboard.cols.sent'),
      t('dashboard.cols.received'),
      t('dashboard.cols.delivered'),
      t('dashboard.cols.inProgress'),
      t('dashboard.cols.revenue'),
      t('dashboard.cols.activeEmployees'),
    ];
    const rows = branchRows.map((b) =>
      [
        `"${b.branch_name}"`,
        b.shipments_sent,
        b.shipments_received,
        b.delivered_shipments,
        b.in_progress_shipments,
        b.revenue,
        b.active_employees,
      ].join(','),
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ydan-biad-branches-report-${lang}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      {/* Header Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <h1 className="page-title">{t('dashboard.title')}</h1>
          <div className="page-sub mb-0">{t('dashboard.subtitle')}</div>
        </div>

        <button
          type="button"
          className="fy-btn-export"
          onClick={handleExportBranches}
          disabled={!branchRows.length}
        >
          <Download size={15} />
          <span>{t('dashboard.exportReport')}</span>
        </button>
      </div>

      {dash.loading && <Spinner />}
      <ErrorBox error={dash.error} onRetry={dash.reload} />

      {/* Row 1: FleetYu 3-Column Equal Grid */}
      {d && (
        <div className="row g-3 mb-3">
          {/* Card 1: Pastel 2x2 Revenue & Branches Overview */}
          <div className="col-12 col-lg-4">
            <div className="fy-card h-100 d-flex flex-column justify-content-between">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div>
                  <h2 className="fy-card-title ui-card-heading">{t('dashboard.revenueBranchesTitle')}</h2>
                  <p className="fy-card-subtitle mt-1">{t('dashboard.revenueBranchesSub')}</p>
                </div>
                <span className="fy-pill-badge">{t('dashboard.liveBadge')}</span>
              </div>

              <div className="row g-2">
                <div className="col-6">
                  <div
                    className="fy-pastel-tile"
                    style={{ backgroundColor: 'var(--fy-pastel-mint)' }}
                  >
                    <div className="fy-text-secondary" style={{ fontSize: '0.74rem' }}>
                      {t('dashboard.totalRevenue')}
                    </div>
                    <div className="fw-bold fy-tabular mt-1" style={{ fontSize: '1.05rem' }}>
                      {fmtMoney(d.revenue?.total, lang)}
                    </div>
                  </div>
                </div>

                <div className="col-6">
                  <div
                    className="fy-pastel-tile"
                    style={{ backgroundColor: 'var(--fy-pastel-yellow)' }}
                  >
                    <div className="fy-text-secondary" style={{ fontSize: '0.74rem' }}>
                      {t('dashboard.monthRevenue')}
                    </div>
                    <div className="fw-bold fy-tabular mt-1" style={{ fontSize: '1.05rem' }}>
                      {fmtMoney(d.revenue?.this_month, lang)}
                    </div>
                  </div>
                </div>

                <div className="col-6">
                  <div
                    className="fy-pastel-tile"
                    style={{ backgroundColor: 'var(--fy-pastel-lavender)' }}
                  >
                    <div className="fy-text-secondary" style={{ fontSize: '0.74rem' }}>
                      {t('dashboard.todayRevenue')}
                    </div>
                    <div className="fw-bold fy-tabular mt-1" style={{ fontSize: '1.05rem' }}>
                      {fmtMoney(d.revenue?.today, lang)}
                    </div>
                  </div>
                </div>

                <div className="col-6">
                  <div
                    className="fy-pastel-tile"
                    style={{ backgroundColor: 'var(--fy-pastel-pink)' }}
                  >
                    <div className="fy-text-secondary" style={{ fontSize: '0.74rem' }}>
                      {t('dashboard.activeBranches')}
                    </div>
                    <div className="fw-bold fy-tabular mt-1" style={{ fontSize: '1.15rem' }}>
                      {fmtNum(d.branches?.active)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Shipment Success Donut Gauge */}
          <div className="col-12 col-lg-4">
            <div className="fy-card h-100 d-flex flex-column justify-content-between">
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div>
                  <h2 className="fy-card-title ui-card-heading">{t('dashboard.deliveryRateTitle')}</h2>
                  <p className="fy-card-subtitle mt-1">
                    {t('dashboard.totalShipments')}: {fmtNum(totalShipments)}
                  </p>
                </div>
                <span className="fy-pill-badge">{t('dashboard.shipmentsBadge')}</span>
              </div>

              <div className="d-flex align-items-center justify-content-around my-2">
                <div
                  className="position-relative d-flex align-items-center justify-content-center"
                  style={{ width: 108, height: 108 }}
                >
                  <svg width="108" height="108" viewBox="0 0 108 108">
                    <circle
                      cx="54"
                      cy="54"
                      r={gaugeRadius}
                      fill="none"
                      stroke="var(--fy-chart-track)"
                      strokeWidth="9"
                      strokeDasharray={`${gaugeArc} ${gaugeCirc}`}
                      strokeLinecap="round"
                      transform="rotate(135 54 54)"
                    />
                    <circle
                      cx="54"
                      cy="54"
                      r={gaugeRadius}
                      fill="none"
                      stroke="var(--fy-brand-primary)"
                      strokeWidth="9"
                      strokeDasharray={`${gaugeFill} ${gaugeCirc}`}
                      strokeLinecap="round"
                      transform="rotate(135 54 54)"
                    />
                  </svg>
                  <div className="position-absolute text-center lh-sm fy-tabular">
                    <div className="fw-bold" style={{ fontSize: '1.25rem' }}>
                      {deliveryRate}%
                    </div>
                    <div className="fw-bold" style={{ fontSize: '0.72rem', color: '#10B981' }}>
                      {t('dashboard.completed')}
                    </div>
                  </div>
                </div>

                <div className="d-flex flex-column gap-2 fy-tabular">
                  <div>
                    <div className="fy-text-secondary" style={{ fontSize: '0.74rem' }}>
                      {t('dashboard.delivered')}
                    </div>
                    <div className="fw-bold fs-5 fy-text-brand">
                      {fmtNum(deliveredShipments)}
                    </div>
                  </div>
                  <div>
                    <div className="fy-text-secondary" style={{ fontSize: '0.74rem' }}>
                      {t('dashboard.inProgressRemaining')}
                    </div>
                    <div className="fw-bold fs-6">{fmtNum(pendingShipments)}</div>
                  </div>
                </div>
              </div>

              <div
                className="d-flex align-items-center justify-content-center gap-4 mt-2 fy-tabular"
                style={{ fontSize: '0.76rem' }}
              >
                <span className="d-inline-flex align-items-center gap-2 fy-text-secondary">
                  <span
                    className="fy-dot"
                    style={{ backgroundColor: 'var(--fy-brand-primary)' }}
                  />
                  {t('dashboard.delivered')}{' '}
                  <strong className="text-body">{fmtNum(deliveredShipments)}</strong>
                </span>
                <span className="d-inline-flex align-items-center gap-2 fy-text-secondary">
                  <span
                    className="fy-dot"
                    style={{ backgroundColor: 'var(--fy-chart-bar-muted)' }}
                  />
                  {t('dashboard.other')}{' '}
                  <strong className="text-body">{fmtNum(pendingShipments)}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: Users & Roles Breakdown */}
          <div className="col-12 col-lg-4">
            <div className="fy-card h-100 d-flex flex-column justify-content-between">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div>
                  <h2 className="fy-card-title ui-card-heading">{t('dashboard.usersActivationTitle')}</h2>
                  <p className="fy-card-subtitle mt-1">
                    {t('common.total')}: {fmtNum(totalUsers)} —{' '}
                    {t('dashboard.pendingActivation')}:{' '}
                    {fmtNum(d.users?.pending_activations)}
                  </p>
                </div>
                <span className="fy-pill-badge">{t('dashboard.rolesBadge')}</span>
              </div>

              <div className="d-flex flex-column gap-2 my-auto">
                {roleEntries.map(([roleKey, count]) => {
                  const pct =
                    totalUsers > 0 ? Math.round((Number(count) / totalUsers) * 100) : 0;
                  return (
                    <div key={roleKey} className="d-flex align-items-center gap-2">
                      <span
                        className="fy-text-secondary text-truncate"
                        style={{ width: 92, fontSize: '0.76rem' }}
                      >
                        {label(ROLES, roleKey, lang)}
                      </span>
                      <div className="flex-grow-1 fy-capacity-track">
                        <div className="fy-capacity-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span
                        className="fw-bold text-end fy-tabular"
                        style={{ width: 38, fontSize: '0.76rem' }}
                      >
                        {fmtNum(count)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                className="d-flex align-items-center justify-content-between mt-3 pt-2 border-top fy-tabular"
                style={{ fontSize: '0.75rem' }}
              >
                <span className="d-inline-flex align-items-center gap-2 fy-text-secondary">
                  <span
                    className="fy-dot"
                    style={{ backgroundColor: 'var(--fy-brand-primary)' }}
                  />
                  {t('dashboard.totalAccounts')}:{' '}
                  <strong className="text-body">{fmtNum(totalUsers)}</strong>
                </span>
                <span className="d-inline-flex align-items-center gap-2 fy-text-secondary">
                  <span
                    className="fy-dot"
                    style={{ backgroundColor: 'var(--fy-brand-accent)' }}
                  />
                  {t('dashboard.suspended')}:{' '}
                  <strong className="text-body">
                    {fmtNum(d.users?.pending_activations)}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Row 2: Daily Revenue Chart & Shipments by Status */}
      <div className="row g-3 mb-3">
        <div className="col-12 col-xl-7">
          <div className="fy-card h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div>
                <h2 className="fy-card-title ui-card-heading">{t('dashboard.dailyRevenueTitle')}</h2>
                <p className="fy-card-subtitle mt-1">{t('dashboard.dailyRevenueSub')}</p>
              </div>
              <span className="fy-pill-badge">{t('dashboard.dailyBadge')}</span>
            </div>

            {revenue.loading && <Spinner />}
            <ErrorBox error={revenue.error} onRetry={revenue.reload} />
            {revenue.data && (
              <BarChart
                data={(revenue.data.data || []).map((p) => ({
                  label: String(p.period).slice(5),
                  value: p.revenue,
                }))}
                formatValue={(v) => fmtNum(v)}
              />
            )}
          </div>
        </div>

        <div className="col-12 col-xl-5">
          <div className="fy-card h-100 d-flex flex-column justify-content-between">
            <div>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div>
                  <h2 className="fy-card-title ui-card-heading">{t('dashboard.shipmentsByStatusTitle')}</h2>
                  <p className="fy-card-subtitle mt-1">{t('dashboard.shipmentsByStatusSub')}</p>
                </div>
                <span className="fy-pill-badge fy-tabular">
                  {fmtNum(totalShipments)} {t('dashboard.shipmentUnit')}
                </span>
              </div>

              {d ? (
                <div className="d-flex flex-column gap-3">
                  {statusEntries.map(([statusKey, count]) => {
                    const pct =
                      totalShipments > 0
                        ? Math.round((Number(count) / totalShipments) * 100)
                        : 0;
                    return (
                      <div key={statusKey}>
                        <div className="d-flex align-items-center justify-content-between mb-1">
                          <span className={`badge ${statusBadgeClass(statusKey)}`}>
                            {label(SHIPMENT_STATUSES, statusKey, lang)}
                          </span>
                          <span className="fw-bold fy-tabular" style={{ fontSize: '0.8rem' }}>
                            {fmtNum(count)}{' '}
                            <span className="fy-text-muted fw-normal">({pct}%)</span>
                          </span>
                        </div>
                        <div className="fy-capacity-track" style={{ height: 8 }}>
                          <div className="fy-capacity-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                !dash.loading && <div className="empty">{t('dashboard.noStatusData')}</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Branch Performance Table */}
      <div className="fy-card">
        <div className="d-flex align-items-center justify-content-between mb-3">
          <div>
            <h2 className="fy-card-title ui-card-heading">{t('dashboard.branchPerformanceTitle')}</h2>
            <p className="fy-card-subtitle mt-1">{t('dashboard.branchPerformanceSub')}</p>
          </div>
          <span className="fy-pill-badge fy-tabular">
            {fmtNum(branchRows.length)} {t('dashboard.branchUnit')}
          </span>
        </div>

        {branches.loading && <Spinner />}
        <ErrorBox error={branches.error} onRetry={branches.reload} />
        {branches.data && (
          <div className="table-wrap">
            <table className="tbl fy-tabular">
              <thead>
                <tr>
                  <th>{t('dashboard.cols.branch')}</th>
                  <th>{t('dashboard.cols.sent')}</th>
                  <th>{t('dashboard.cols.received')}</th>
                  <th>{t('dashboard.cols.delivered')}</th>
                  <th>{t('dashboard.cols.inProgress')}</th>
                  <th>{t('dashboard.cols.revenue')}</th>
                  <th>{t('dashboard.cols.activeEmployees')}</th>
                </tr>
              </thead>
              <tbody>
                {branchRows.map((b) => (
                  <tr key={b.branch_id}>
                    <td className="fw-bold">{b.branch_name}</td>
                    <td>{fmtNum(b.shipments_sent)}</td>
                    <td>{fmtNum(b.shipments_received)}</td>
                    <td>
                      <span className="badge green">{fmtNum(b.delivered_shipments)}</span>
                    </td>
                    <td>
                      <span className="badge amber">{fmtNum(b.in_progress_shipments)}</span>
                    </td>
                    <td className="fw-bold fy-text-brand">{fmtMoney(b.revenue, lang)}</td>
                    <td>
                      <span className="badge teal">{fmtNum(b.active_employees)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
