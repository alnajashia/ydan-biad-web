import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeesApi, employeeApi, referenceApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Pagination, Spinner } from '../components/ui';
import ShipmentTable from '../components/ShipmentTable';
import ShipmentDetail from '../components/ShipmentDetail';
import { SHIPMENT_STATUSES, label } from '../utils/labels';

export default function EmployeeConsole() {
  const [q, setQ] = useState('');
  const [qApplied, setQApplied] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState(null);

  const profile = useFetch(() => employeesApi.myProfile());
  const branchesRef = useFetch(() => referenceApi.branches());
  const list = useFetch(
    () => employeeApi.searchShipments({ q: qApplied || undefined, status: status || undefined, page }),
    [qApplied, status, page],
  );
  const { items, meta } = pageOf(list.data);
  const counts = list.data?.counts || {};
  const myBranch = (branchesRef.data?.data || []).find((b) => b.id === profile.data?.employee?.branch_id);

  const applySearch = (e) => { e.preventDefault(); setQApplied(q); setPage(1); };

  return (
    <div>
      <h1 className="page-title">بحث شحنات الفرع</h1>
      <div className="page-sub">
        {profile.data?.employee
          ? <>فرعك: <strong>{myBranch?.name || `#${profile.data.employee.branch_id}`}</strong> — تظهر فقط الشحنات التي فرعك طرف فيها (مرسِل أو مستلم)</>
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
        {!list.loading && items.length === 0 && <Empty text="لا توجد شحنات مطابقة في فرعك" />}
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

function EmployeeShipmentDetail({ shipmentId, onClose, onChanged }) {
  const detail = useFetch(() => employeeApi.shipment(shipmentId), [shipmentId]);
  const [code, setCode] = useState('');
  const [codeErrors, setCodeErrors] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const shipment = detail.data?.shipment;

  const transfer = async () => {
    setBusy(true); setActionError(null); setNotice(null);
    try {
      await employeeApi.transferToWarehouse(shipmentId);
      setNotice('تم تحويل الشحنة إلى المخزن');
      await detail.reload();
      onChanged();
    } catch (err) { setActionError(err); }
    finally { setBusy(false); }
  };

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true); setActionError(null); setNotice(null); setCodeErrors(null);
    try {
      await employeeApi.verifyBranchHandover(shipmentId, code);
      setCode('');
      setNotice('تم التحقق من رمز تسليم الفرع بنجاح');
      await detail.reload();
      onChanged();
    } catch (err) {
      setCodeErrors(err.errors || null);
      if (!err.errors) setActionError(err);
    } finally { setBusy(false); }
  };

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

  const actions = (
    <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="btn-row" style={{ marginBottom: 14 }}>
        {shipment.status === 'at_branch' && (
          <button className="btn teal" disabled={busy} onClick={transfer}>تحويل إلى المخزن</button>
        )}
      </div>
      <form onSubmit={verify}>
        <Field label="رمز تسليم الفرع (من الموصّل أو السائق المسلِّم)" name="code" errors={codeErrors}>
          <input name="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="أدخل الرمز" required style={{ maxWidth: 260 }} />
        </Field>
        <button className="btn primary" disabled={busy}>{busy ? 'جارٍ التحقق…' : 'تحقق من الرمز'}</button>
      </form>
    </div>
  );

  return <ShipmentDetail shipment={shipment} onClose={onClose} actions={actions} />;
}
