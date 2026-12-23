import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeeApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Field, Pagination, Spinner } from '../components/ui';
import ShipmentTable from '../components/ShipmentTable';
import ShipmentDetail from '../components/ShipmentDetail';
import ShipmentActions from '../components/ShipmentActions';
import { SHIPMENT_STATUSES, label } from '../utils/labels';

// Branch-employee shipment search: branch-scoped server-side (only
// shipments whose sender or receiver branch is my branch), with
// per-status counts.
export default function EmployeeConsole() {
  const [q, setQ] = useState('');
  const [qApplied, setQApplied] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState(null);

  const { branch, branchId, branchName } = useMyBranch();
  const list = useFetch(
    () => employeeApi.searchShipments({ search: qApplied || undefined, status: status || undefined, page }),
    [qApplied, status, page],
  );
  const { items, meta } = pageOf(list.data);
  const counts = list.data?.counts || {};

  const applySearch = (e) => { e.preventDefault(); setQApplied(q); setPage(1); };

  return (
    <div>
      <h1 className="page-title">بحث شحنات الفرع</h1>
      <div className="page-sub">
        {branch
          ? <>فرعك: <strong>{branchName}</strong> — تظهر فقط الشحنات التي فرعك طرف فيها (مرسِل أو مستلم)</>
          : 'الشحنات المرتبطة بفرعك فقط'}
      </div>

      <form onSubmit={applySearch} className="toolbar">
        <Field label="بحث برقم التتبع أو هاتف/اسم المستلم أو هاتف العميل">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث…" style={{ minWidth: 300 }} />
        </Field>
        <button className="btn primary">بحث</button>
      </form>

      <div className="chips">
        <button className={status === '' ? 'active' : ''} onClick={() => { setStatus(''); setPage(1); }}>
          الكل ({counts.all ?? '…'})
        </button>
        {Object.keys(SHIPMENT_STATUSES).map((s) => (
          <button key={s} className={status === s ? 'active' : ''} onClick={() => { setStatus(s); setPage(1); }}>
            {label(SHIPMENT_STATUSES, s)} ({counts[s] ?? 0})
          </button>
        ))}
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && items.length === 0 && (
          <Empty text={qApplied || status ? 'لا توجد شحنات مطابقة لبحثك في فرعك' : 'لا توجد شحنات في فرعك حالياً'} />
        )}
        <ShipmentTable items={items} onRowClick={(s) => setDetailId(s.id)} showCustomer />
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {detailId && (
        <EmployeeShipmentDetail
          shipmentId={detailId}
          onClose={() => setDetailId(null)}
          onChanged={() => list.reload()}
        />
      )}
    </div>
  );
}

export function EmployeeShipmentDetail({ shipmentId, onClose, onChanged }) {
  const detail = useFetch(() => employeeApi.shipment(shipmentId), [shipmentId]);
  const shipment = detail.data?.shipment;

  if (detail.loading) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal" onClick={(e) => e.stopPropagation()}><Spinner /></div>
      </div>
    );
  }
  if (detail.error) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <ErrorBox error={detail.error} />
          <button className="btn" onClick={onClose}>إغلاق</button>
        </div>
      </div>
    );
  }
  if (!shipment) return null;

  return (
    <ShipmentDetail
      shipment={shipment}
      onClose={onClose}
      actions={(
        <ShipmentActions
          shipment={shipment}
          onChanged={async () => { await detail.reload(); onChanged?.(); }}
        />
      )}
    />
  );
}
