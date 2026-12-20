import { useCallback, useEffect, useRef, useState } from 'react';
import { smsGatewayApi } from '../api/endpoints';
import { clearApiCache } from '../api/client';
import { useLang } from '../i18n/LanguageContext';
import { Empty, ErrorBox, Field, Pagination, Select, Spinner } from '../components/ui';

// Plain-language page: the system writes text messages (verification
// codes, shipment updates…) and a company phone sends them. This page
// lets the admin turn sending on/off, choose which phone line to use,
// try a test message, and see what was sent.
const STATUS_BADGES = {
  queued: { ar: 'بانتظار الإرسال', en: 'Waiting to be sent', cls: 'badge amber' },
  sending: { ar: 'جارٍ إرسالها الآن', en: 'Sending now', cls: 'badge teal' },
  sent: { ar: 'أُرسلت', en: 'Sent', cls: 'badge green' },
  failed: { ar: 'لم تُرسل', en: 'Not sent', cls: 'badge red' },
};

// Why each message was written, in everyday words (never raw codes).
const PURPOSE_LABELS = {
  otp: ['رمز تحقق', 'Verification code'],
  registration_otp: ['رمز تحقق للتسجيل', 'Registration code'],
  password_reset: ['رمز استعادة كلمة المرور', 'Password reset code'],
  forgot_password: ['رمز استعادة كلمة المرور', 'Password reset code'],
  account_activated: ['تفعيل الحساب', 'Account activated'],
  shipment_created: ['إنشاء شحنة', 'Shipment created'],
  shipment_status: ['تحديث حالة شحنة', 'Shipment update'],
  courier_assignment: ['تكليف موصل باستلام شحنة', 'Courier pickup assignment'],
  delivery_otp: ['رمز تسليم الشحنة', 'Delivery code'],
  test: ['رسالة تجريبية', 'Test message'],
};


// Modern switch matching the system identity (flat brand orange,
// pill track, sliding knob, visible on/off state). Replaces the
// default Bootstrap switch on this page.
function ModernSwitch({ id, checked, onChange, label, hint, onText, offText }) {
  return (
    <div className="ui-switch-row">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`ui-switch${checked ? ' is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="ui-switch-knob" aria-hidden="true" />
      </button>
      <div className="ui-switch-text">
        <label className="ui-switch-label" htmlFor={id}>
          {label}
          <span className={`ui-switch-state${checked ? ' is-on' : ''}`}>{checked ? onText : offText}</span>
        </label>
        {hint && <div className="hint">{hint}</div>}
      </div>
    </div>
  );
}

export default function SmsGateway() {
  const { lang, tr } = useLang();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [retryingId, setRetryingId] = useState(null);
  const [togglingBlock, setTogglingBlock] = useState(false);

  const [settings, setSettings] = useState(null);
  const [stats, setStats] = useState({ queued: 0, sending: 0, sent: 0, failed: 0, sent_today: 0 });
  const [form, setForm] = useState({
    enabled: true,
    preferred_sim_slot: 1,
    lock_sim_selection: false,
    poll_interval_seconds: 5,
    send_delay_seconds: 1.5,
  });
  const [savedForm, setSavedForm] = useState(null);

  const [messages, setMessages] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState(null);

  const [testPhone, setTestPhone] = useState('');
  const [testBody, setTestBody] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  const liveRevisionRef = useRef(null);
  const liveBusyRef = useRef(false);

  const applySettings = useCallback((s, updateForm = true) => {
    setSettings(s);
    if (!updateForm) return;
    const nextForm = {
      enabled: Boolean(s.enabled),
      preferred_sim_slot: s.preferred_sim_slot ?? '',
      lock_sim_selection: Boolean(s.lock_sim_selection),
      poll_interval_seconds: s.poll_interval_seconds ?? 5,
      send_delay_seconds: (s.send_delay_ms ?? 1500) / 1000,
    };
    setForm(nextForm);
    setSavedForm(nextForm);
  }, []);

  const loadAll = useCallback(async (force = false, silent = false) => {
    if (force) clearApiCache();
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const [cfgRes, msgRes] = await Promise.all([
        smsGatewayApi.settings(silent ? { noCache: true } : {}),
        smsGatewayApi.messages(
          { status: statusFilter || undefined, page, per_page: 20 },
          silent ? { noCache: true } : {},
        ),
      ]);
      // Silent live refreshes must never overwrite settings the admin
      // is currently editing in the form.
      applySettings(cfgRes.settings, !silent);
      setStats(cfgRes.stats || {});
      setMessages(msgRes.data || []);
      setMeta(msgRes.meta || null);
    } catch (err) {
      if (!silent) {
        setError(err?.message
          ? err
          : new Error(tr('تعذر تحميل صفحة الرسائل، حاول مرة أخرى.', 'Could not load the messages page, please try again.')));
      }
    } finally {
      if (!silent) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, page, lang, applySettings]);

  useEffect(() => { loadAll(false); }, [loadAll]);

  // Near-real-time updates without a separate WebSocket server:
  // poll a tiny revision probe every 2 seconds while the page is
  // visible, and reload the log/stats silently only on change.
  // This makes queued -> sending -> sent appear on its own.
  useEffect(() => {
    let cancelled = false;

    const checkLive = async () => {
      if (cancelled || liveBusyRef.current || document.hidden) return;
      liveBusyRef.current = true;
      try {
        const live = await smsGatewayApi.live();
        if (cancelled || !live?.revision) return;
        if (liveRevisionRef.current === null) {
          liveRevisionRef.current = live.revision;
          return;
        }
        if (live.revision !== liveRevisionRef.current) {
          liveRevisionRef.current = live.revision;
          await loadAll(false, true);
        }
      } catch {
        // Keep the last shown state; the next tick retries quietly.
      } finally {
        liveBusyRef.current = false;
      }
    };

    checkLive();
    const timer = window.setInterval(checkLive, 5000);
    const onVisible = () => { if (!document.hidden) checkLive(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadAll]);

  const settingsDirty = savedForm !== null && (
    form.enabled !== savedForm.enabled
    || String(form.preferred_sim_slot) !== String(savedForm.preferred_sim_slot)
    || form.lock_sim_selection !== savedForm.lock_sim_selection
    || Number(form.poll_interval_seconds) !== Number(savedForm.poll_interval_seconds)
    || Number(form.send_delay_seconds) !== Number(savedForm.send_delay_seconds)
  );

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving || !settingsDirty) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await smsGatewayApi.updateSettings({
        enabled: form.enabled,
        preferred_sim_slot: form.preferred_sim_slot === '' ? null : Number(form.preferred_sim_slot),
        lock_sim_selection: form.lock_sim_selection,
        poll_interval_seconds: Number(form.poll_interval_seconds),
        send_delay_ms: Math.round(Number(form.send_delay_seconds) * 1000),
      });
      applySettings(res.settings);
      setStats(res.stats || {});
      setNotice(tr('تم حفظ الإعدادات، وسيعمل بها هاتف الإرسال مباشرة.', 'Settings saved; the sending phone will use them right away.'));
    } catch (err) {
      setError(err?.message ? err : new Error(tr('تعذر حفظ الإعدادات، حاول مرة أخرى.', 'Could not save the settings, please try again.')));
    } finally {
      setSaving(false);
    }
  };

  // Total stop: unlike turning sending off (the phone still connects),
  // blocking the connection makes the server refuse the app entirely —
  // no connection, no messages, no heartbeat — until allowed again.
  const handleToggleConnectionBlock = async () => {
    if (togglingBlock || !settings) return;
    const blocking = !settings.connection_blocked;
    const confirmed = window.confirm(blocking
      ? tr('سيُمنع تطبيق الرسائل من الاتصال بالنظام نهائياً ولن تخرج أي رسالة. هل أنت متأكد؟', 'The messages app will be completely blocked from connecting and no message will go out. Are you sure?')
      : tr('سيُسمح لتطبيق الرسائل بالاتصال بالنظام من جديد. هل أنت متأكد؟', 'The messages app will be allowed to connect again. Are you sure?'));
    if (!confirmed) return;
    setTogglingBlock(true);
    setError(null);
    setNotice(null);
    try {
      const res = await smsGatewayApi.updateSettings({ connection_blocked: blocking });
      applySettings(res.settings);
      setStats(res.stats || {});
      setNotice(blocking
        ? tr('تم إيقاف الاتصال بالتطبيق نهائياً. لن يستطيع الاتصال أو إرسال أي رسالة حتى تسمح له من جديد.', 'The app connection is fully stopped. It cannot connect or send any message until you allow it again.')
        : tr('تم السماح للتطبيق بالاتصال من جديد. اضغط «بدء الإرسال» في الهاتف ليعمل.', 'The app may connect again. Tap “Start sending” on the phone to resume.'));
    } catch (err) {
      setError(err?.message ? err : new Error(tr('تعذر تغيير حالة الاتصال، حاول مرة أخرى.', 'Could not change the connection state, please try again.')));
    } finally {
      setTogglingBlock(false);
    }
  };

  const handleSendTest = async (e) => {
    e.preventDefault();
    if (!testPhone.trim() || sendingTest) return;
    setSendingTest(true);
    setError(null);
    setNotice(null);
    try {
      await smsGatewayApi.sendTest({ phone: testPhone.trim(), body: testBody.trim() || undefined });
      setNotice(tr('أُضيفت الرسالة التجريبية، وستصل إلى الرقم خلال لحظات إذا كان هاتف الإرسال يعمل.', 'Test message added; it should arrive within moments if the sending phone is on.'));
      setTestBody('');
      await loadAll(true);
    } catch (err) {
      setError(err?.message ? err : new Error(tr('تعذر إرسال الرسالة التجريبية، تأكد من الرقم وحاول مرة أخرى.', 'Could not send the test message; check the number and try again.')));
    } finally {
      setSendingTest(false);
    }
  };

  const handleRetry = async (id) => {
    if (retryingId) return;
    setRetryingId(id);
    setError(null);
    try {
      await smsGatewayApi.retry(id);
      setNotice(tr('أُعيدت الرسالة إلى قائمة الإرسال.', 'The message was put back in line to be sent.'));
      await loadAll(true);
    } catch (err) {
      setError(err?.message ? err : new Error(tr('تعذر إعادة إرسال الرسالة، حاول مرة أخرى.', 'Could not resend the message, please try again.')));
    } finally {
      setRetryingId(null);
    }
  };

  const purposeLabel = (purpose) => {
    const entry = PURPOSE_LABELS[purpose];
    if (!entry) return tr('رسالة من النظام', 'System message');
    return lang === 'en' ? entry[1] : entry[0];
  };

  const lineLabel = (slot) => (slot === 2
    ? tr('الشريحة الثانية', 'Second line')
    : tr('الشريحة الأولى', 'First line'));

  return (
    <div>
      <h1 className="page-title">{tr('رسائل الهاتف النصية', 'Text Messages')}</h1>
      <div className="page-sub">
        {tr(
          'الرسائل التي يرسلها النظام إلى العملاء والموظفين — مثل رموز التحقق وتحديثات الشحنات — وتخرج من هاتف الشركة.',
          'Messages the system sends to customers and staff — such as verification codes and shipment updates — sent from the company phone.',
        )}
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={error} onRetry={() => loadAll(true)} />

      {settings && !settings.gateway_key_configured && (
        <div className="alert error">
          {tr(
            'لم يتم الاتصال بالهاتف — لن تخرج الرسائل حتى يتصل.',
            'The phone is not connected — messages will not go out until it connects.',
          )}
        </div>
      )}

      {settings?.connection_blocked && (
        <div className="alert error">
          {tr(
            'الاتصال بالتطبيق موقوف من مدير النظام — التطبيق لا يستطيع الاتصال أو إرسال أي رسالة.',
            'The app connection is stopped by the system admin — it cannot connect or send any message.',
          )}
        </div>
      )}

      <div className="ui-stat-grid">
        <div className="ui-stat">
          <span className="ui-stat-label">{tr('هاتف الإرسال', 'Sending phone')}</span>
          <span className="ui-stat-value ui-stat-value-sm">
            {settings?.connection_blocked
              ? tr('موقوف من مدير النظام', 'Stopped by the system admin')
              : settings?.online
                ? tr('يعمل ومتصل الآن', 'On and connected')
                : tr('غير متصل حالياً', 'Not connected now')}
          </span>
          <span className="ui-stat-note">
            {settings?.connection_blocked
              ? tr('لن يتصل التطبيق حتى تسمح له من جديد', 'The app will not connect until you allow it again')
              : settings?.online && settings.device_name
                ? settings.device_name
                : tr('تأكد أن الهاتف مشغّل ومتصل بالإنترنت', 'Make sure the phone is on and online')}
          </span>
        </div>
        {[
          { label: tr('بانتظار الإرسال', 'Waiting to be sent'), val: stats.queued ?? 0, note: tr('رسائل لم تخرج بعد', 'Not sent yet') },
          { label: tr('أُرسلت اليوم', 'Sent today'), val: stats.sent_today ?? stats.sent ?? 0, note: tr('رسائل وصلت بنجاح', 'Delivered successfully') },
          { label: tr('لم تُرسل', 'Not sent'), val: stats.failed ?? 0, note: tr('يمكنك إعادة إرسالها من السجل بالأسفل', 'You can resend them from the list below') },
        ].map((k) => (
          <div key={k.label} className="ui-stat">
            <span className="ui-stat-label">{k.label}</span>
            <span className="ui-stat-value">{k.val}</span>
            <span className="ui-stat-note">{k.note}</span>
          </div>
        ))}
      </div>

      <div className="grid two" style={{ marginBottom: 16 }}>
        <form onSubmit={handleSave} className="card">
          <h2 className="fy-card-title ui-card-heading">{tr('إعدادات الإرسال', 'Sending settings')}</h2>

          <div style={{ marginBottom: 16 }}>
            <ModernSwitch
              id="sms-connection-blocked"
              checked={Boolean(settings?.connection_blocked)}
              onChange={handleToggleConnectionBlock}
              label={tr('إيقاف الاتصال بالتطبيق نهائياً', 'Stop the app connection completely')}
              onText={tr('موقوف', 'Stopped')}
              offText={tr('مسموح', 'Allowed')}
              hint={settings?.connection_blocked
                ? tr('التطبيق ممنوع من الاتصال بالنظام كلياً، كأنه غير موجود. أطفئ هذا الخيار للسماح له من جديد.', 'The app is completely blocked from connecting, as if it did not exist. Turn this off to allow it again.')
                : tr('عند تفعيله يُمنع التطبيق من الاتصال بالنظام نهائياً ولن تخرج أي رسالة، حتى تسمح له من جديد.', 'When on, the app is completely blocked from connecting and no message will go out, until you allow it again.')}
            />
            {togglingBlock && <span className="hint">{tr('جارٍ التنفيذ…', 'Working…')}</span>}
          </div>

          <div style={{ marginBottom: 16 }}>
            <ModernSwitch
              id="sms-enabled"
              checked={form.enabled}
              onChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
              label={tr('إرسال الرسائل', 'Sending messages')}
              onText={tr('مفعّل', 'On')}
              offText={tr('متوقف', 'Off')}
              hint={form.enabled
                ? tr('الرسائل الجديدة تخرج تلقائياً من هاتف الشركة.', 'New messages go out automatically from the company phone.')
                : tr('الرسائل الجديدة ستبقى بانتظار الإرسال حتى تفعّل الإرسال من جديد.', 'New messages will wait until you turn sending back on.')}
            />
          </div>

          <Field
            label={tr('من أي شريحة تُرسل الرسائل؟', 'Which line should messages be sent from?')}
            hint={Array.isArray(settings?.available_sims) && settings.available_sims.length > 0
              ? `${tr('الشرائح الموجودة في الهاتف:', 'Lines found in the phone:')} ${settings.available_sims.map((s) => `${lineLabel(s.slot)}${s.carrier || s.display_name ? ` (${s.carrier || s.display_name})` : ''}`).join('، ')}`
              : undefined}
          >
            <div className="chips">
              {[
                { value: 1, label: tr('الشريحة الأولى', 'First line') },
                { value: 2, label: tr('الشريحة الثانية', 'Second line') },
                { value: '', label: tr('يختارها الهاتف تلقائياً', 'Let the phone choose') },
              ].map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  className={form.preferred_sim_slot === opt.value ? 'active' : ''}
                  disabled={opt.value === '' && form.lock_sim_selection}
                  onClick={() => setForm((f) => ({ ...f, preferred_sim_slot: opt.value }))}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </Field>

          <div style={{ margin: '16px 0' }}>
            <ModernSwitch
              id="sms-lock-line"
              checked={form.lock_sim_selection}
              onChange={(locked) => setForm((f) => ({
                ...f,
                lock_sim_selection: locked,
                preferred_sim_slot: locked && f.preferred_sim_slot === '' ? 1 : f.preferred_sim_slot,
              }))}
              label={tr('منع تغيير الشريحة من الهاتف', 'Do not allow changing the line from the phone')}
              onText={tr('مفعّل', 'On')}
              offText={tr('متوقف', 'Off')}
              hint={form.lock_sim_selection
                ? tr('لن يستطيع من يحمل الهاتف تغيير الشريحة، وستخرج الرسائل دائماً من الشريحة المختارة أعلاه.', 'Whoever holds the phone cannot change the line; messages will always use the line chosen above.')
                : tr('يستطيع من يحمل الهاتف اختيار الشريحة من داخل التطبيق.', 'Whoever holds the phone can choose the line inside the app.')}
            />
          </div>

          <div className="form-grid">
            <Field
              label={tr('كل كم ثانية يتحقق الهاتف من وجود رسائل جديدة؟', 'How often should the phone check for new messages (seconds)?')}
              hint={tr('رقم أصغر يعني وصولاً أسرع، و5 ثوانٍ مناسبة عادة.', 'A smaller number means faster delivery; 5 seconds is usually fine.')}
            >
              <input
                type="number"
                min={3}
                max={60}
                className="form-control shadow-none"
                value={form.poll_interval_seconds}
                onChange={(e) => setForm((f) => ({ ...f, poll_interval_seconds: e.target.value }))}
              />
            </Field>
            <Field
              label={tr('الانتظار بين كل رسالة وأخرى (بالثواني)', 'Wait between one message and the next (seconds)')}
              hint={tr('مهلة قصيرة بين الرسائل حتى لا يرفضها مشغّل الاتصالات.', 'A short pause between messages so the carrier does not block them.')}
            >
              <input
                type="number"
                min={0.5}
                max={10}
                step={0.1}
                className="form-control shadow-none"
                value={form.send_delay_seconds}
                onChange={(e) => setForm((f) => ({ ...f, send_delay_seconds: e.target.value }))}
              />
            </Field>
          </div>

          <button type="submit" className="btn primary" disabled={saving || !settingsDirty} style={{ marginTop: 16 }}>
            {saving ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ الإعدادات', 'Save settings')}
          </button>
          {settingsDirty && (
            <span className="badge" style={{ marginInlineStart: 8 }}>
              {tr('تعديلات غير محفوظة', 'Unsaved changes')}
            </span>
          )}
        </form>

        <form onSubmit={handleSendTest} className="card">
          <h2 className="fy-card-title ui-card-heading">{tr('تجربة الإرسال', 'Try sending')}</h2>
          <div className="page-sub" style={{ marginBottom: 12 }}>
            {tr('أرسل رسالة إلى رقمك للتأكد أن كل شيء يعمل.', 'Send a message to your own number to make sure everything works.')}
          </div>
          <Field label={tr('رقم الهاتف', 'Phone number')} hint={tr('رقم يمني من 9 أرقام يبدأ بـ 7، مثال: 771234567', 'A 9-digit Yemeni number starting with 7, e.g. 771234567')}>
            <input
              type="tel"
              inputMode="numeric"
              className="form-control shadow-none"
              placeholder="771234567"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              required
            />
          </Field>
          <Field label={tr('نص الرسالة (اختياري)', 'Message text (optional)')} hint={tr('اتركه فارغاً وستُرسل رسالة تجريبية جاهزة.', 'Leave it empty and a ready-made test message will be sent.')}>
            <textarea
              rows={3}
              className="form-control shadow-none"
              value={testBody}
              onChange={(e) => setTestBody(e.target.value)}
            />
          </Field>
          <button type="submit" className="btn primary" disabled={sendingTest || !testPhone.trim() || settings?.connection_blocked} style={{ marginTop: 16 }}>
            {sendingTest ? tr('جارٍ الإرسال…', 'Sending…') : tr('إرسال الرسالة التجريبية', 'Send test message')}
          </button>
        </form>
      </div>

      <div className="card">
        <h2 className="fy-card-title ui-card-heading">{tr('سجل الرسائل', 'Message history')}</h2>

        <div className="toolbar ui-list-toolbar">
          <Field label={tr('حالة الرسالة', 'Message status')}>
            <Select
              name="statusFilter"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              placeholder={tr('كل الحالات', 'All statuses')}
              options={[
                { value: 'queued', label: tr('بانتظار الإرسال', 'Waiting to be sent') },
                { value: 'sending', label: tr('جارٍ إرسالها الآن', 'Sending now') },
                { value: 'sent', label: tr('أُرسلت', 'Sent') },
                { value: 'failed', label: tr('لم تُرسل', 'Not sent') },
              ]}
            />
          </Field>
          {statusFilter && (
            <button type="button" className="btn" onClick={() => { setStatusFilter(''); setPage(1); }}>
              {tr('مسح الفلترة', 'Clear filter')}
            </button>
          )}
          <span className="hint" role="status">
            {tr('يُحدّث تلقائياً كل 5 ثوانٍ', 'Updates automatically every 5 seconds')}
            {meta ? ' · ' : ''}
            {meta
              ? tr(`النتائج: ${messages.length} من ${meta.total} رسالة`, `Results: ${messages.length} of ${meta.total} messages`)
              : ''}
          </span>
          <button type="button" className="btn ui-toolbar-end" onClick={() => loadAll(true)} disabled={loading}>
            {loading ? tr('جارٍ التحديث…', 'Refreshing…') : tr('تحديث القائمة', 'Refresh list')}
          </button>
        </div>

        {loading && messages.length === 0 && <Spinner />}
        {!loading && messages.length === 0 && (
          <Empty text={statusFilter
            ? tr('لا توجد رسائل بهذه الحالة — جرّب حالة أخرى أو امسح الفلترة', 'No messages with this status — try another status or clear the filter')
            : tr('لا توجد رسائل بعد، ستظهر هنا أول رسالة يرسلها النظام', 'No messages yet; the first message the system sends will appear here')} />
        )}
        {messages.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('إلى رقم', 'To number')}</th>
                  <th>{tr('نص الرسالة', 'Message')}</th>
                  <th>{tr('سبب الرسالة', 'Reason')}</th>
                  <th>{tr('الحالة', 'Status')}</th>
                  <th>{tr('الشريحة', 'Line')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {messages.map((m) => {
                  const badge = STATUS_BADGES[m.status] || { ar: 'غير معروفة', en: 'Unknown', cls: 'badge gray' };
                  return (
                    <tr key={m.id}>
                      <td dir="ltr" style={{ textAlign: 'right' }}>{m.recipient_phone}</td>
                      <td style={{ maxWidth: 320 }}>
                        <div>{m.body}</div>
                        {m.status === 'failed' && (
                          <div className="hint">
                            {tr('لم تصل الرسالة — تأكد أن هاتف الإرسال يعمل ومتصل، ثم أعد إرسالها.', 'The message did not go through — make sure the sending phone is on and connected, then resend it.')}
                          </div>
                        )}
                      </td>
                      <td>{purposeLabel(m.purpose)}</td>
                      <td><span className={badge.cls}>{lang === 'en' ? badge.en : badge.ar}</span></td>
                      <td>{m.sim_slot_used ? lineLabel(m.sim_slot_used) : '—'}</td>
                      <td>
                        {m.status === 'failed' && (
                          <button
                            type="button"
                            className="btn small"
                            disabled={retryingId === m.id}
                            onClick={() => handleRetry(m.id)}
                          >
                            {retryingId === m.id ? tr('جارٍ الإرسال…', 'Sending…') : tr('إعادة الإرسال', 'Resend')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination meta={meta} onPage={setPage} />
      </div>
    </div>
  );
}
