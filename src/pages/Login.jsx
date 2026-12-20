import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { useAuth, homeRouteForRole } from '../auth/AuthContext';
import { Field } from '../components/ui';
import { PasswordInput } from '../components/fields';
import { useLang } from '../i18n/LanguageContext';
import { ForgotPasswordForm } from '../components/PasswordFlows';
import {
  ACCOUNT_SUSPENDED_EVENT, API_ERROR_MESSAGES, consumeAccountSuspendedNotice,
  formatWaitDuration, loginErrorPresentation,
} from '../utils/apiErrors';

export default function Login() {
  const { login } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState(null);
  const [busy, setBusy] = useState(false);
  // 429 wait stated by the server, ticked down live under the error.
  const [retryRemaining, setRetryRemaining] = useState(null);
  const [retryDeadline, setRetryDeadline] = useState(null);
  const [forgot, setForgot] = useState(false);
  // «تم إيقاف حسابك» notice after a mid-session suspension redirect.
  const [suspendedNotice, setSuspendedNotice] = useState(false);

  useEffect(() => {
    if (consumeAccountSuspendedNotice()) setSuspendedNotice(true);
    const onSuspended = () => {
      consumeAccountSuspendedNotice();
      setSuspendedNotice(true);
    };
    window.addEventListener(ACCOUNT_SUSPENDED_EVENT, onSuspended);
    return () => window.removeEventListener(ACCOUNT_SUSPENDED_EVENT, onSuspended);
  }, []);

  useEffect(() => {
    if (!retryDeadline) return undefined;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((retryDeadline - Date.now()) / 1000));
      setRetryRemaining(left);
      if (left <= 0) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [retryDeadline]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setRetryRemaining(null);
    setRetryDeadline(null);
    setSuspendedNotice(false);
    setFieldErrors(null);
    try {
      const signedIn = await login(phone, password);
      window.location.hash = homeRouteForRole(signedIn?.role);
    } catch (err) {
      // Arabic UI never shows raw English errors; wrong phone/password
      // is one generic message, suspended accounts say so (apiErrors).
      const presentation = loginErrorPresentation(err, lang, t('login.errorFallback'));
      setFieldErrors(presentation.fieldErrors);
      setError(presentation.message);
      setRetryRemaining(presentation.retryAfterSeconds || null);
      setRetryDeadline(presentation.retryAfterSeconds
        ? Date.now() + presentation.retryAfterSeconds * 1000
        : null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <button
        type="button"
        className="fy-icon-btn w-auto px-3 gap-1 fw-bold position-fixed top-0 end-0 m-3"
        style={{ fontSize: '0.8rem' }}
        onClick={toggleLang}
        title={t('switchLangTitle')}
        aria-label={t('switchLangTitle')}
      >
        <Globe size={15} />
        <span>{t('switchLangBadge')}</span>
      </button>

      <div className="login-shell">
        <section className="login-hero">
          <div className="brand">
            <img src="/logo-ydan-biad.png" alt={t('brandFull')} className="logo-img" />
            <div className="logo">{t('brandFull')}</div>
            <div className="fy-text-secondary" style={{ fontSize: '0.86rem' }}>
              {t('login.subtitle')}
            </div>
          </div>
        </section>

        <div className="login-card">
        {forgot ? <ForgotPasswordForm onBack={() => setForgot(false)} /> : (
        <form className="fy-card" onSubmit={submit}>
          {error && (
            <div className="alert error">
              {error}
              {retryRemaining !== null && (
                <div>
                  {retryRemaining > 0
                    ? (lang === 'en'
                      ? `Time remaining: ${formatWaitDuration(retryRemaining, lang)}`
                      : `الوقت المتبقي: ${formatWaitDuration(retryRemaining, lang)}`)
                    : (lang === 'en' ? 'You can try again now.' : 'يمكنك المحاولة الآن.')}
                </div>
              )}
            </div>
          )}
          {!error && suspendedNotice && (
            <div className="alert error">{API_ERROR_MESSAGES[lang].suspendedSession}</div>
          )}
          <Field label={t('login.phoneLabel')} name="phone" errors={fieldErrors}>
            <input
              name="phone"
              className="form-control shadow-none"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="7xxxxxxxx"
              dir="ltr"
              style={{ textAlign: lang === 'ar' ? 'right' : 'left' }}
              required
            />
          </Field>
          <Field label={t('login.passwordLabel')} name="password" errors={fieldErrors}>
            <PasswordInput
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <button
            type="submit"
            className="btn primary w-100 py-2 mt-1"
            disabled={busy}
          >
            {busy ? t('login.submitting') : t('login.submit')}
          </button>
          <button type="button" className="btn w-100 mt-2" onClick={() => setForgot(true)}>
            نسيت كلمة المرور؟
          </button>
        </form>
        )}
        </div>
      </div>
    </div>
  );
}
