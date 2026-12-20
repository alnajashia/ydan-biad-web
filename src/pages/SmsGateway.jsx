import { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw, Send, Smartphone, Unlock } from 'lucide-react';
import { smsGatewayApi } from '../api/endpoints';
import { clearApiCache } from '../api/client';
import { useLang } from '../i18n/LanguageContext';

const STATUS_BADGES = {
  queued: { ar: 'في الانتظار', en: 'Queued', cls: 'bg-warning-subtle text-warning-emphasis' },
  sending: { ar: 'قيد الإرسال', en: 'Sending', cls: 'bg-info-subtle text-info-emphasis' },
  sent: { ar: 'تم الإرسال', en: 'Sent', cls: 'bg-success-subtle text-success-emphasis' },
  failed: { ar: 'فشل', en: 'Failed', cls: 'bg-danger-subtle text-danger-emphasis' },
};

export default function SmsGateway() {
  const { lang } = useLang();
  const tr = (ar, en) => (lang === 'en' ? en : ar);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [settings, setSettings] = useState(null);
  const [stats, setStats] = useState({ queued: 0, sending: 0, sent: 0, failed: 0, sent_today: 0 });
  const [form, setForm] = useState({
    enabled: true,
    preferred_sim_slot: 1,
    lock_sim_selection: false,
    poll_interval_seconds: 5,
    send_delay_ms: 1500,
  });

  const [messages, setMessages] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState(null);

  const [testPhone, setTestPhone] = useState('');
  const [testBody, setTestBody] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  const loadAll = useCallback(async (force = false) => {
    if (force) clearApiCache();
    setLoading(true);
    setError(null);
    try {
      const [cfgRes, msgRes] = await Promise.all([
        smsGatewayApi.settings(),
        smsGatewayApi.messages({ status: statusFilter || undefined, page, per_page: 20 }),
      ]);
      const s = cfgRes.settings;
      setSettings(s);
      setStats(cfgRes.stats || {});
      setForm({
        enabled: Boolean(s.enabled),
        preferred_sim_slot: s.preferred_sim_slot ?? '',
        lock_sim_selection: Boolean(s.lock_sim_selection),
        poll_interval_seconds: s.poll_interval_seconds ?? 5,
        send_delay_ms: s.send_delay_ms ?? 1500,
      });
      setMessages(msgRes.data || []);
      setMeta(msgRes.meta || null);
    } catch (err) {
      setError(err?.message || tr('تعذر تحميل بيانات بوابة الرسائل.', 'Failed to load SMS gateway data.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, lang]);

  useEffect(() => { loadAll(false); }, [loadAll]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        enabled: form.enabled,
        preferred_sim_slot: form.preferred_sim_slot === '' ? null : Number(form.preferred_sim_slot),
        lock_sim_selection: form.lock_sim_selection,
        poll_interval_seconds: Number(form.poll_interval_seconds),
        send_delay_ms: Number(form.send_delay_ms),
      };
      const res = await smsGatewayApi.updateSettings(payload);
      setSettings(res.settings);
      setStats(res.stats || {});
      setForm({
        enabled: Boolean(res.settings.enabled),
        preferred_sim_slot: res.settings.preferred_sim_slot ?? '',
        lock_sim_selection: Boolean(res.settings.lock_sim_selection),
        poll_interval_seconds: res.settings.poll_interval_seconds ?? 5,
        send_delay_ms: res.settings.send_delay_ms ?? 1500,
      });
      setNotice(tr('تم حفظ إعدادات بوابة الرسائل وتطبيقها على جهاز الإرسال.', 'SMS gateway settings saved and applied.'));
    } catch (err) {
      setError(err?.message || tr('تعذر حفظ الإعدادات.', 'Failed to save settings.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async (e) => {
    e.preventDefault();
    if (!testPhone.trim()) return;
    setSendingTest(true);
    setError(null);
    setNotice(null);
    try {
      await smsGatewayApi.sendTest({ phone: testPhone.trim(), body: testBody.trim() || undefined });
      setNotice(tr('تمت إضافة الرسالة التجريبية إلى طابور الإرسال.', 'Test SMS queued for delivery.'));
      setTestBody('');
      await loadAll(true);
    } catch (err) {
      setError(err?.message || tr('تعذر إرسال الرسالة التجريبية.', 'Failed to queue test SMS.'));
    } finally {
      setSendingTest(false);
    }
  };

  const handleRetry = async (id) => {
    setError(null);
    try {
      await smsGatewayApi.retry(id);
      await loadAll(true);
    } catch (err) {
      setError(err?.message || tr('تعذر إعادة المحاولة.', 'Retry failed.'));
    }
  };

  return (
    <div className="container-fluid px-0">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h4 className="mb-1 d-flex align-items-center gap-2">
            <Smartphone size={22} />
            {tr('بوابة رسائل SMS (يد بيد SMS Sender)', 'SMS Gateway (Ydan Biad SMS Sender)')}
          </h4>
          <div className="text-muted small">
            {settings?.online ? (
              <span className="badge bg-success-subtle text-success-emphasis">
                ● {tr('جهاز الإرسال متصل الآن', 'Gateway Device Online')}
                {settings.device_name ? ` — ${settings.device_name}` : ''}
              </span>
            ) : (
              <span className="badge bg-secondary-subtle text-secondary-emphasis">
                ● {tr('جهاز الإرسال غير متصل حالياً', 'Gateway Device Offline')}
              </span>
            )}
            {settings && !settings.gateway_key_configured && (
              <span className="badge bg-danger-subtle text-danger-emphasis ms-2">
                {tr('تنبيه: SMS_GATEWAY_KEY غير مضبوط في السيرفر', 'Warning: SMS_GATEWAY_KEY not set')}
              </span>
            )}
          </div>
        </div>
        <button type="button" className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1" onClick={() => loadAll(true)} disabled={loading}>
          <RefreshCw size={15} />
          {tr('تحديث', 'Refresh')}
        </button>
      </div>

      {error && <div className="alert alert-danger py-2">{error}</div>}
      {notice && <div className="alert alert-success py-2">{notice}</div>}

      <div className="row g-3 mb-3">
        {[
          { label: tr('في الانتظار', 'Queued'), val: stats.queued ?? 0, cls: 'text-warning' },
          { label: tr('قيد الإرسال', 'Sending'), val: stats.sending ?? 0, cls: 'text-info' },
          { label: tr('مرسلة بنجاح', 'Sent'), val: stats.sent ?? 0, cls: 'text-success' },
          { label: tr('فاشلة', 'Failed'), val: stats.failed ?? 0, cls: 'text-danger' },
        ].map((k) => (
          <div key={k.label} className="col-6 col-md-3">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-body py-3">
                <div className="text-muted small">{k.label}</div>
                <div className={`fs-4 fw-bold ${k.cls}`}>{k.val}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="row g-3 mb-4">
        <div className="col-lg-7">
          <form onSubmit={handleSave} className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <h6 className="fw-bold mb-3">{tr('التحكم بالشريحة وإعدادات الإرسال', 'SIM & Gateway Control')}</h6>

              <div className="form-check form-switch mb-3">
                <input
                  id="gw-enabled"
                  type="checkbox"
                  className="form-check-input"
                  checked={form.enabled}
                  onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                />
                <label className="form-check-label fw-semibold" htmlFor="gw-enabled">
                  {tr('تفعيل إرسال الرسائل عبر تطبيق الهاتف', 'Enable SMS Gateway Sending')}
                </label>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold">{tr('الشريحة المختارة من السيرفر (SIM)', 'Preferred SIM Slot')}</label>
                <div className="d-flex flex-wrap gap-2">
                  {[
                    { value: 1, label: 'SIM 1' },
                    { value: 2, label: 'SIM 2' },
                    { value: '', label: tr('تلقائي (حسب الجهاز)', 'Device Default') },
                  ].map((opt) => (
                    <button
                      key={String(opt.value)}
                      type="button"
                      className={`btn btn-sm ${form.preferred_sim_slot === opt.value ? 'btn-primary' : 'btn-outline-secondary'}`}
                      disabled={opt.value === '' && form.lock_sim_selection}
                      onClick={() => setForm((f) => ({ ...f, preferred_sim_slot: opt.value }))}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {Array.isArray(settings?.available_sims) && settings.available_sims.length > 0 && (
                  <div className="small text-muted mt-2">
                    {tr('الشرائح المكتشفة في الجهاز:', 'Detected SIMs on device:')}{' '}
                    {settings.available_sims.map((s) => `SIM ${s.slot}: ${s.carrier || s.display_name || '—'}`).join(' | ')}
                  </div>
                )}
              </div>

              <div className="p-3 rounded border bg-body-tertiary mb-3">
                <div className="form-check form-switch mb-1">
                  <input
                    id="gw-lock-sim"
                    type="checkbox"
                    className="form-check-input"
                    checked={form.lock_sim_selection}
                    onChange={(e) => {
                      const locked = e.target.checked;
                      setForm((f) => ({
                        ...f,
                        lock_sim_selection: locked,
                        preferred_sim_slot: locked && f.preferred_sim_slot === '' ? 1 : f.preferred_sim_slot,
                      }));
                    }}
                  />
                  <label className="form-check-label fw-bold d-inline-flex align-items-center gap-1" htmlFor="gw-lock-sim">
                    {form.lock_sim_selection ? <Lock size={15} className="text-danger" /> : <Unlock size={15} className="text-success" />}
                    {tr('قفل اختيار الشريحة على الهاتف (تحكم حصري من الباك إند)', 'Lock SIM selection on phone app (Backend Master Override)')}
                  </label>
                </div>
                <div className="small text-muted">
                  {form.lock_sim_selection
                    ? tr('مُفعّل: سيتم تعطيل زر اختيار الشريحة داخل تطبيق الهاتف وفرض الشريحة المختارة أعلاه.', 'Locked: Phone app SIM picker is disabled and forced to the backend SIM slot above.')
                    : tr('مفتوح: يستطيع صاحب الهاتف اختيار SIM 1 أو SIM 2 بحرية من داخل التطبيق.', 'Unlocked: Phone app user can freely choose SIM 1 or SIM 2.')}
                </div>
              </div>

              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label className="form-label small">{tr('فترة الفحص (ثوانٍ)', 'Poll Interval (sec)')}</label>
                  <input
                    type="number"
                    min={3}
                    max={60}
                    className="form-control form-control-sm"
                    value={form.poll_interval_seconds}
                    onChange={(e) => setForm((f) => ({ ...f, poll_interval_seconds: e.target.value }))}
                  />
                </div>
                <div className="col-6">
                  <label className="form-label small">{tr('فاصل بين الرسائل (ملّي ثانية)', 'Delay Between SMS (ms)')}</label>
                  <input
                    type="number"
                    min={500}
                    max={10000}
                    step={100}
                    className="form-control form-control-sm"
                    value={form.send_delay_ms}
                    onChange={(e) => setForm((f) => ({ ...f, send_delay_ms: e.target.value }))}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? tr('جاري الحفظ...', 'Saving...') : tr('حفظ الإعدادات', 'Save Settings')}
              </button>
            </div>
          </form>
        </div>

        <div className="col-lg-5">
          <form onSubmit={handleSendTest} className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <h6 className="fw-bold mb-3 d-flex align-items-center gap-2">
                <Send size={16} />
                {tr('إرسال رسالة تجريبية', 'Send Test SMS')}
              </h6>
              <div className="mb-2">
                <label className="form-label small">{tr('رقم الهاتف اليمني (9 أرقام تبدأ بـ 7)', 'Yemeni Phone (9 digits starting with 7)')}</label>
                <input
                  type="tel"
                  className="form-control form-control-sm"
                  placeholder="771234567"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  required
                />
              </div>
              <div className="mb-3">
                <label className="form-label small">{tr('نص الرسالة (اختياري)', 'Message Body (Optional)')}</label>
                <textarea
                  rows={3}
                  className="form-control form-control-sm"
                  placeholder={tr('اتركه فارغاً لاستخدام الرسالة التجريبية الافتراضية', 'Leave empty for default test message')}
                  value={testBody}
                  onChange={(e) => setTestBody(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-success btn-sm" disabled={sendingTest}>
                {sendingTest ? tr('جاري الإضافة...', 'Queuing...') : tr('إرسال إلى الطابور', 'Queue Test SMS')}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-body">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <h6 className="fw-bold mb-0">{tr('سجل رسائل SMS', 'SMS Messages Log')}</h6>
            <select
              className="form-select form-select-sm"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="">{tr('كل الحالات', 'All statuses')}</option>
              <option value="queued">{tr('في الانتظار', 'Queued')}</option>
              <option value="sending">{tr('قيد الإرسال', 'Sending')}</option>
              <option value="sent">{tr('تم الإرسال', 'Sent')}</option>
              <option value="failed">{tr('فشل', 'Failed')}</option>
            </select>
          </div>

          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{tr('الهاتف', 'Phone')}</th>
                  <th>{tr('النص', 'Body')}</th>
                  <th>{tr('الغرض', 'Purpose')}</th>
                  <th>{tr('الحالة', 'Status')}</th>
                  <th>SIM</th>
                  <th>{tr('إجراء', 'Action')}</th>
                </tr>
              </thead>
              <tbody>
                {messages.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center text-muted py-4">
                      {loading ? tr('جاري التحميل...', 'Loading...') : tr('لا توجد رسائل بعد.', 'No messages yet.')}
                    </td>
                  </tr>
                ) : messages.map((m) => {
                  const badge = STATUS_BADGES[m.status] || { ar: m.status, en: m.status, cls: 'bg-secondary-subtle' };
                  return (
                    <tr key={m.id}>
                      <td>{m.id}</td>
                      <td dir="ltr">{m.recipient_phone}</td>
                      <td style={{ maxWidth: 320 }} className="small">
                        <div>{m.body}</div>
                        {m.error_message && <div className="text-danger">{m.error_message}</div>}
                      </td>
                      <td className="small text-muted">{m.purpose}</td>
                      <td><span className={`badge ${badge.cls}`}>{lang === 'en' ? badge.en : badge.ar}</span></td>
                      <td>{m.sim_slot_used ? `SIM ${m.sim_slot_used}` : '—'}</td>
                      <td>
                        {m.status === 'failed' && (
                          <button type="button" className="btn btn-outline-primary btn-sm py-0" onClick={() => handleRetry(m.id)}>
                            {tr('إعادة', 'Retry')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {meta && meta.last_page > 1 && (
            <div className="d-flex justify-content-between align-items-center mt-3 small">
              <span>{tr(`صفحة ${meta.current_page} من ${meta.last_page}`, `Page ${meta.current_page} of ${meta.last_page}`)}</span>
              <div className="btn-group btn-group-sm">
                <button type="button" className="btn btn-outline-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  {tr('السابق', 'Prev')}
                </button>
                <button type="button" className="btn btn-outline-secondary" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>
                  {tr('التالي', 'Next')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
