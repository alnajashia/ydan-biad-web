import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { warehouseApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Pagination, SearchBar, Select, Spinner, optionsFrom } from '../components/ui';
import {
  SHIPMENT_STATUSES, TRANSFER_STATUSES, WAREHOUSE_STATES, fmtDateTime, fmtMoney, fmtNum,
  label, shipmentPricePending, shipmentReceivedAtSource, shipmentWeightPending, statusBadgeClass, warehouseBadgeClass,
} from '../utils/labels';
import { localizeApiMessage } from '../utils/apiErrors';

// Confirmed transfers are kept for this browser session only: the backend's
// GET /warehouse/transfers returns PENDING transfers and nothing else —
// there is no endpoint that lists confirmed ones. So the "تم التحويل" tab
// shows transfers confirmed in this session (from the confirm responses),
// labelled as such.
const LS_CONFIRMED = 'yb_keeper_confirmed_transfers';

function loadConfirmed() {
  try { return JSON.parse(sessionStorage.getItem(LS_CONFIRMED) || '[]'); } catch { return []; }
}

function saveConfirmed(list) {
  try { sessionStorage.setItem(LS_CONFIRMED, JSON.stringify(list)); } catch { /* storage unavailable */ }
}

function ShipmentStateBadge({ shipment }) {
  const state = shipment?.warehouse_state || 'not_transferred';
  return <span className={`badge ${warehouseBadgeClass(state)}`}>{label(WAREHOUSE_STATES, state)}</span>;
}

export function TransfersList() {
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all'); // all | pending | confirmed
  const [search, setSearch] = useState('');
  const [warehouseState, setWarehouseState] = useState('');
  const [selected, setSelected] = useState([]);
  const [confirmed, setConfirmed] = useState(loadConfirmed);
  const [confirming, setConfirming] = useState(false);
  const [confirmResults, setConfirmResults] = useState(null); // {ok:[], failed:[{id,msg}]}
  const [actionError, setActionError] = useState(null);

  const list = useFetch(() => warehouseApi.listTransfers(page, 25), [page]);
  const { items: pending, meta } = pageOf(list.data);

  const confirmedIds = useMemo(() => new Set(confirmed.map((t) => t.id)), [confirmed]);
  // "all" = pending + confirmed-not-already-in-pending (a just-confirmed
  // transfer may still appear in the pending page until reload).
  const allItems = useMemo(() => {
    const pendingIds = new Set(pending.map((t) => t.id));
    return [...pending, ...confirmed.filter((t) => !pendingIds.has(t.id))];
  }, [pending, confirmed]);

  const byFilter = filter === 'all' ? allItems : filter === 'pending' ? pending : confirmed;
  const q = search.trim().toLowerCase();
  const shown = byFilter.filter((t) => {
    if (warehouseState && (t.shipment?.warehouse_state || 'not_transferred') !== warehouseState) return false;
    if (q === '') return true;
    return [
      t.shipment?.tracking_number, t.shipment?.recipient_name,
      t.shipment?.recipient_phone, t.initiated_by_name,
    ].some((v) => (v || '').toLowerCase().includes(q));
  });

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  // V4 / D7: confirm several transfers at once. The backend has no bulk
  // confirm endpoint — one POST per transfer, in sequence, with a per-item
  // result so a single failure does not hide the others.
  const confirmSelected = async () => {
    if (confirming || selected.length === 0) return;
    setConfirming(true);
    setConfirmResults(null);
    setActionError(null);
    const ok = [];
    const failed = [];
    for (const id of selected) {
      try {
        const res = await warehouseApi.confirmTransfer(id);
        const t = res.warehouse_transfer || res.data || null;
        if (t) ok.push(t);
        else ok.push({ id, status: 'confirmed' });
      } catch (err) {
        failed.push({ id, tracking: shown.find((x) => x.id === id)?.shipment?.tracking_number, msg: localizeApiMessage(err.message || '', 'ar', { status: err.status, code: err.code }) });
      }
    }
    if (ok.length > 0) {
      const merged = [...confirmed, ...ok.filter((t) => !confirmedIds.has(t.id))];
      setConfirmed(merged);
      saveConfirmed(merged);
    }
    setConfirmResults({ ok, failed });
    setSelected([]);
    setConfirming(false);
    list.reload();
  };

  const pendingCount = list.data?.meta?.total ?? pending.length;

  return (
    <div>
      <h1 className="page-title">تحويلات المخزن المعلّقة</h1>
      <div className="page-sub">
        تحويلات بانتظار تأكيدك — {pendingCount} معلّقة. كل تحويل يخص شحنة واحدة؛ الدفعة التي حوّلها موظف واحد تظهر كتحويلات منفصلة هنا.
      </div>

      <div className="tabs">
        <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>الكل</button>
        <button className={filter === 'pending' ? 'active' : ''} onClick={() => setFilter('pending')}>لم يحول ({pendingCount})</button>
        <button className={filter === 'confirmed' ? 'active' : ''} onClick={() => setFilter('confirmed')}>تم التحويل ({confirmed.length})</button>
      </div>
      {filter === 'confirmed' && (
        <div className="alert info">
          هذه قائمة التحويلات التي أكّدتها.
        </div>
      )}

      {confirmResults && (
        <div className={`alert ${confirmResults.failed.length === 0 ? 'ok' : 'error'}`}>
          تم تأكيد {confirmResults.ok.length} تحويلة.
          {confirmResults.failed.length > 0 && (
            <> تعذّر تأكيد {confirmResults.failed.length}: {confirmResults.failed.map((f) => `${f.tracking || 'شحنة'} (${f.msg})`).join('، ')}.</>
          )}
        </div>
      )}
      <ErrorBox error={actionError} />

      <div className="toolbar">
        <SearchBar
          value={search} onChange={setSearch} count={shown.length}
          onClear={() => { setSearch(''); setWarehouseState(''); }}
          placeholder="رقم التتبع أو المستلم أو الموظف"
        />
        <Field label="حالة المخزن">
          <Select
            name="warehouse_state" value={warehouseState}
            onChange={(e) => setWarehouseState(e.target.value)}
            placeholder="الكل"
            options={optionsFrom(WAREHOUSE_STATES)}
          />
        </Field>
        <button
          className="btn primary"
          disabled={selected.length === 0 || confirming}
          onClick={confirmSelected}
        >
          {confirming ? 'جارٍ التأكيد…' : `تأكيد تحويل الشحنات (${selected.length})`}
        </button>
        <button className="btn" onClick={() => list.reload()}>تحديث</button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && shown.length === 0 && (
          <Empty text={filter === 'confirmed' ? 'لا توجد تحويلات مؤكدة بعد' : 'لا توجد تحويلات معلّقة'} />
        )}
        {shown.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th></th>
                  <th>الشحنة</th>
                  <th>حالة الشحنة</th>
                  <th>حالة المخزن</th>
                  <th>الموظف المحوِّل</th>
                  <th>التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t) => {
                  const s = t.shipment || {};
                  const isConfirmed = t.status === 'confirmed' || confirmedIds.has(t.id);
                  return (
                    <tr key={t.id} className="clickable" onClick={() => { window.location.hash = `#/warehouse/transfers/${t.id}`; }}>
                      <td onClick={(e) => e.stopPropagation()}>
                        {!isConfirmed && (
                          <input
                            type="checkbox" checked={selected.includes(t.id)}
                            onChange={() => toggle(t.id)} aria-label={`اختيار شحنة ${s.tracking_number || ''}`}
                          />
                        )}
                      </td>
                      <td dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number || '—'}</td>
                      <td><span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status)}</span></td>
                      <td><ShipmentStateBadge shipment={s} /></td>
                      <td>{t.initiated_by_name || '—'}</td>
                      <td>{fmtDateTime(t.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {filter !== 'confirmed' && <Pagination meta={meta} onPage={setPage} />}
      </div>
    </div>
  );
}

// Single-shipment detail (D8): order data + parcel summary + confirm.
export function TransferDetail({ transferId }) {
  const list = useFetch(() => warehouseApi.listTransfers(1, 100), []);
  const { items } = pageOf(list.data);
  const [confirmedList, setConfirmedList] = useState(loadConfirmed);
  const transfer = items.find((t) => t.id === transferId)
    || confirmedList.find((t) => t.id === transferId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await warehouseApi.confirmTransfer(transferId);
      const t = res.warehouse_transfer || res.data || transfer;
      setDone(t);
      const merged = [...confirmedList.filter((x) => x.id !== transferId), { ...t, status: 'confirmed' }];
      setConfirmedList(merged);
      saveConfirmed(merged);
    } catch (err) { setError(err); }
    finally { setBusy(false); }
  };

  const shipment = (done?.shipment || transfer?.shipment || {});
  const isConfirmed = done || transfer?.status === 'confirmed';

  return (
    <div>
      <div style={{ marginBottom: 10 }}><a href="#/warehouse/transfers">→ عودة إلى تحويلات المخزن</a></div>
      <h1 className="page-title">تفاصيل الشحنة {shipment.tracking_number || ''}</h1>
      {list.loading && <Spinner />}
      <ErrorBox error={list.error} onRetry={list.reload} />
      {!list.loading && !transfer && !done && <Empty text="لا توجد تحويلة مطابقة — قد تكون مؤكدة مسبقاً" />}

      {isConfirmed && done && (
        <div className="alert ok">تم تأكيد تحويل الشحنة إلى المخزن — حالة المخزن الآن «تم التحويل».</div>
      )}
      <ErrorBox error={error} />

      {(transfer || done) && (
        <>
          <div className="card" style={{ marginBottom: 16 }}>
            <dl className="kv">
              <dt>رقم التتبع</dt><dd dir="ltr" style={{ textAlign: 'right' }}>{shipment.tracking_number || '—'}</dd>
              <dt>حالة الشحنة</dt><dd><span className={`badge ${statusBadgeClass(shipment.status)}`}>{label(SHIPMENT_STATUSES, shipment.status)}</span></dd>
              <dt>حالة المخزن</dt><dd><ShipmentStateBadge shipment={isConfirmed ? { ...shipment, warehouse_state: 'transferred' } : shipment} /></dd>
              <dt>المستلم</dt><dd>{shipment.recipient_name || '—'} — {shipment.recipient_phone || ''}</dd>
              <dt>فرع الإرسال</dt><dd>{shipmentReceivedAtSource(shipment) ? (shipment.sender_branch?.name || shipment.pickup_branch_name || '—') : 'لم تصل إلى فرع الإرسال بعد'}</dd>
              <dt>عدد الطرود</dt><dd>{fmtNum(shipment.parcels_count)}</dd>
              <dt>الوزن الإجمالي</dt><dd>{shipmentWeightPending(shipment) ? 'لم يوزن بعد' : `${fmtNum(shipment.total_weight)} كغ`}</dd>
              <dt>السعر الإجمالي</dt><dd>{shipmentPricePending(shipment) ? 'لم يحسب بعد' : fmtMoney(shipment.total_price)}</dd>
              <dt>الموظف المحوِّل</dt><dd>{transfer.initiated_by_name || '—'}</dd>
              <dt>تاريخ التحويل</dt><dd>{fmtDateTime(transfer.created_at)}</dd>
              <dt>حالة التحويلة</dt><dd>{label(TRANSFER_STATUSES, transfer.status)}</dd>
            </dl>
            {!isConfirmed && (
              <div className="btn-row" style={{ marginTop: 14 }}>
                <button className="btn primary" disabled={busy} onClick={confirm}>
                  {busy ? 'جارٍ التأكيد…' : 'تأكيد تحويل الشحنة'}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
