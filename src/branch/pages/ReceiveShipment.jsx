import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeeApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Field, Spinner } from '../components/ui';
import ShipmentDetail from '../components/ShipmentDetail';
import ShipmentActions from '../components/ShipmentActions';
import { SHIPMENT_STATUSES, label } from '../utils/labels';

// Stepped receive flow (ACTOR-SEQUENCE-SPEC §2 D2–D4):
// 1) search by shipment number → 2) shipment details →
// 3) receive action (enter the code taken from the courier — the
// customer's pickup code) → 4) success screen.
export default function ReceiveShipment() {
  const { branch, branchName } = useMyBranch();
  const [q, setQ] = useState('');
  const [qApplied, setQApplied] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const search = useFetch(
    () => (qApplied ? employeeApi.searchShipments({ search: qApplied, per_page: 10 }) : Promise.resolve(null)),
    [qApplied],
  );
  const { items } = pageOf(search.data);
  const detail = useFetch(() => (selectedId ? employeeApi.shipment(selectedId) : Promise.resolve(null)), [selectedId]);
  const shipment = detail.data?.shipment;

  const submitSearch = (e) => {
    e.preventDefault();
    setSelectedId(null);
    setQApplied(q.trim());
  };

  return (
    <div>
      <h1 className="page-title">استلام شحنة</h1>
      <div className="page-sub">
        استلام شحنة من الموصّل — ابحث برقم الشحنة، راجع التفاصيل، ثم أدخل رمز
        التحقق الذي يعطيك إياه الموصّل{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}
      </div>

      <form onSubmit={submitSearch} className="toolbar">
        <Field label="رقم الشحنة (رقم التتبع)">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="مثال: YB-2026-000123" dir="ltr" style={{ minWidth: 260, textAlign: 'right' }} />
        </Field>
        <button className="btn primary" disabled={search.loading}>{search.loading ? 'جارٍ البحث…' : 'بحث'}</button>
      </form>

      {qApplied && (
        <div className="card" style={{ marginBottom: 16 }}>
          {search.loading && <Spinner />}
          <ErrorBox error={search.error} onRetry={search.reload} />
          {!search.loading && items.length === 0 && <Empty text="لم يتم العثور على شحنة بهذا الرقم في فرعك" />}
          {items.map((s) => (
            <div key={s.id} className={`notif-item${selectedId === s.id ? ' unread' : ''}`} style={{ cursor: 'pointer' }} onClick={() => setSelectedId(s.id)}>
              <div style={{ flex: 1 }}>
                <div className="n-title" dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number}</div>
                <div className="n-body">{s.recipient_name} — <span dir="ltr">{s.recipient_phone}</span></div>
                <div className="n-date">{label(SHIPMENT_STATUSES, s.status)}</div>
              </div>
              <button className="btn small" type="button">اختيار</button>
            </div>
          ))}
        </div>
      )}

      {selectedId && detail.loading && <Spinner />}
      <ErrorBox error={detail.error} onRetry={detail.reload} />
      {shipment && (
        <ShipmentDetail
          shipment={shipment}
          onClose={() => setSelectedId(null)}
          actions={(
            <ShipmentActions shipment={shipment} onChanged={() => detail.reload()} />
          )}
        />
      )}
    </div>
  );
}
