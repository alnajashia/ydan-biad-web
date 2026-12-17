import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Field } from '../components/ui';
import { PasswordInput } from '../components/fields';
import { useLang } from '../i18n/LanguageContext';
import {
  ACCOUNT_SUSPENDED_EVENT, API_ERROR_MESSAGES, consumeAccountSuspendedNotice,
  loginErrorPresentation,
} from '../utils/apiErrors';

export default function Login() {
  const { login } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState(null);
  const [busy, setBusy] = useState(false);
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

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuspendedNotice(false);
    setFieldErrors(null);
    try {
      await login(phone, password);
      window.location.hash = '#/dashboard';
    } catch (err) {
      // Arabic UI never shows raw English errors; wrong phone/password
      // is one generic message, suspended accounts say so (apiErrors).
      const presentation = loginErrorPresentation(err, lang, t('login.errorFallback'));
      setFieldErrors(presentation.fieldErrors);
      setError(presentation.message);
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

      <div className="login-card">
        <div className="brand">
          <img src="/logo-ydan-biad.png" alt={t('brandFull')} className="logo-img" />
          <div className="logo">{t('brandFull')}</div>
          <div className="fy-text-secondary" style={{ fontSize: '0.86rem' }}>
            {t('login.subtitle')}
          </div>
        </div>

        <form className="fy-card" onSubmit={submit}>
          {error && <div className="alert error">{error}</div>}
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
          <p className="fy-text-secondary mt-3 mb-0" style={{ fontSize: '0.78rem', lineHeight: 1.6 }}>
            {t('login.adminOnlyNote')}
          </p>
        </form>
      </div>
    </div>
  );
}
