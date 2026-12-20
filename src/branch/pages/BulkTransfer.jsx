import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeeApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Pagination, Spinner } from '../components/ui';
import { WAREHOUSE_STATES, label, shipmentWeightPending } from '../utils/labels';

// Bulk transfer to the warehouse (ACTOR-SEQUENCE-SPEC §2 D5–D8, Phase 8
// item 10): select held shipments → bulk transfer → PENDING transfers.
// The shipment STAYS at_source_branch (warehouse_state not_transferred)
// until the warehouse keeper confirms it; the pending state is shown
// clearly per row.
//
// NOTE — backend route-ordering bug (flagged in BRANCH-MANAGER-WEB-REPORT):
// POST /employee/shipments/transfer-to-warehouse (bulk) is registered
// AFTER POST /employee/shipments/{shipment}/transfer-to-warehouse, so the
// bulk URL is shadowed by the single route. If the bulk call fails, this
// page falls back to one-by-one single transfers and says so plainly.
export default function BulkTransfer() {
  const { branch, branchName } = useMyBranch();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set());
  const [notice, setNotice] = useState(null);
  const [warning, setWarning] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);

  const list = useFetch(
    () => employeeApi.searchShipments({ status: 'at_source_branch', page, per_page: 25 }),
    [page],
  );
  const { items, meta } = pageOf(list.data);

  // Un-transferred first (warehouse_state not_transferred), then the rest.
  const ordered = useMemo(
    () => [...items].sort((a, b) => (a.warehouse_state === 'not_transferred' ? 0 : 1) - (b.warehouse_state === 'not_transferred' ? 0 : 1)),
    [items],
  );

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const toggleAll = () => {
    setSelected((prev) => (prev.size === ordered.length ? new Set() : new Set(ordered.map((s) => s.id))));
  };

  const transfer = async () => {
    if (busy) return;
    const ids = [...selected];
    if (ids.length === 0) return;
    setBusy(true); setActionError(null); setNotice(null); setWarning(null);
    try {
      await employeeApi.bulkTransferToWarehouse(ids);
      setNotice(`تم إنشاء ${ids.length} طلب تحويل للمخزن — الشحنات تبقى «في الفرع» حتى يؤكد أمين المخزن استلامها.`);
    } catch (bulkErr) {
      // Bulk endpoint shadowed/broken on the backend — fall back to
      // one-by-one single transfers and say so.
      setWarning('تم تحويل الشحنات واحدةً تلو الأخرى.');
      try {
        for (const id of ids) {
          await employeeApi.transferToWarehouse(id);
        }
        setNotice(`تم إنشاء ${ids.length} طلب تحويل للمخزن — الشحنات تبقى «في الفرع» حتى يؤكد أمين المخزن استلامها.`);
      } catch (err) {
        setActionError(err);
      }
    } finally {
      setBusy(false);
      setSelected(new Set());
      list.reload();
    }
  };

  return (
    <div>
      <h1 className="page-title">تحويل للمخزن</h1>
      <div className="page-sub">
        شحنات فرعك الموجودة في الفرع (بحالة «في الفرع») — اختر الشحنات ثم «تحويل للمخزن».
        التحويل ينشئ طلباً <strong>بانتظار تأكيد أمين المخزن</strong>؛ الشحنة تبقى في الفرع حتى التأكيد.
        {branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}
      </div>
      {notice && <div className="alert ok">{notice}</div>}
      {warning && <div className="alert info">{warning}</div>}
      <ErrorBox error={actionError} />

      <div className="toolbar">
        <button className="btn primary" disabled={selected.size === 0 || busy} onClick={transfer}>
          {busy ? 'جارٍ التحويل…' : `تحويل للمخزن (${selected.size})`}
        </button>
        <button className="btn" onClick={toggleAll} disabled={ordered.length === 0}>
          {selected.size === ordered.length && ordered.length > 0 ? 'إلغاء تحديد الكل' : 'تحديد الكل'}
        </button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && ordered.length === 0 && <Empty text="لا توجد شحنات في الفرع حالياً" />}
        {ordered.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th><input type="checkbox" checked={selected.size === ordered.length && ordered.length > 0} onChange={toggleAll} aria-label="تحديد الكل" /></th>
                    <th>رقم التتبع</th>
                    <th>المستلم</th>
                    <th>الطرود</th>
                    <th>الوزن (كغ)</th>
                    <th>حالة المخزن</th>
                  </tr>
                </thead>
                <tbody>
                  {ordered.map((s) => (
                    <tr key={s.id}>
                      <td><input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} aria-label={`اختيار ${s.tracking_number}`} /></td>
                      <td dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number}</td>
                      <td>{s.recipient_name}</td>
                      <td>{s.parcels_count ?? '—'}</td>
                      <td>{shipmentWeightPending(s) ? 'لم يوزن بعد' : s.total_weight}</td>
                      <td>
                        <span className={`badge ${s.warehouse_state === 'transferred' ? 'green' : 'amber'}`}>
                          {label(WAREHOUSE_STATES, s.warehouse_state)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>كيف يعمل التحويل؟</h3>
        <p style={{ marginBottom: 0, fontSize: 14 }}>
          الخطوة 1 (هذه الصفحة): ينشئ الموظف طلب تحويل <strong>معلّق</strong> — الشحنة تبقى
          بحالة «في الفرع» وحالة المخزن «لم تُحوَّل». الخطوة 2: يؤكد أمين المخزن
          الاستلام من واجهته، وعندها فقط تصبح الشحنة «في المخزن». إشعار واحد يصل
          أمين المخزن عن كل دفعة تحويل.
        </p>
      </div>
    </div>
  );
}
