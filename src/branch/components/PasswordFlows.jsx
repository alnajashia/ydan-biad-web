import { useState } from 'react';
import { authApi } from '../api/endpoints';
import { Field } from './ui';
import { PasswordInput } from './inputs';
import LottieAnimation from '../../components/LottieAnimation';
import successAnimation from '../../assets/lottie/success_confirmation.json';
import phoneAnimation from '../../assets/lottie/phone_verification.json';

// Forgot-password flow (Ahmed 2026-12-17): phone -> SMS code + new
// password. The code is stored in sms_messages (sending is a later
// step); UI tells the user a code was sent by SMS.
export function ForgotPasswordForm({ onBack }) {
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const sendCode = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null);
    try {
      await authApi.forgotPassword(phone);
      setStep(2);
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : (err.message || 'تعذر إرسال الرمز'));
    } finally { setBusy(false); }
  };

  const reset = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (password !== confirm) {
      setErrors({ new_password_confirmation: ['تأكيد كلمة المرور غير متطابق'] });
      return;
    }
    setBusy(true); setError(null); setErrors(null);
    try {
      await authApi.resetPassword(phone, code, password, confirm);
      setDone(true);
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : (err.message || 'تعذر تغيير كلمة المرور'));
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="fy-card">
        <LottieAnimation animationData={successAnimation} loop={false} style={{ width: 150 }} />
        <div className="alert ok">تم تغيير كلمة المرور بنجاح، يمكنك تسجيل الدخول الآن.</div>
        <button type="button" className="btn primary w-100 py-2" onClick={onBack}>العودة لتسجيل الدخول</button>
      </div>
    );
  }

  return step === 1 ? (
    <form className="fy-card" onSubmit={sendCode}>
      {error && <div className="alert error">{error}</div>}
      <p className="fy-text-secondary" style={{ fontSize: '0.9rem' }}>
        أدخل رقم هاتفك وسنرسل لك رمزاً برسالة SMS لإعادة تعيين كلمة المرور.
      </p>
      <Field label="رقم الهاتف" name="phone" errors={errors}>
        <input name="phone" className="form-control shadow-none" value={phone}
          onChange={(e) => setPhone(e.target.value)} placeholder="7xxxxxxxx" dir="ltr" required />
      </Field>
      <button type="submit" className="btn primary w-100 py-2 mt-1" disabled={busy}>
        {busy ? 'جارٍ الإرسال…' : 'إرسال الرمز'}
      </button>
      <button type="button" className="btn w-100 mt-2" onClick={onBack}>العودة لتسجيل الدخول</button>
    </form>
  ) : (
    <form className="fy-card" onSubmit={reset}>
      {error && <div className="alert error">{error}</div>}
      <LottieAnimation animationData={phoneAnimation} style={{ width: 120 }} />
      <div className="alert ok">أُرسل رمز التحقق برسالة SMS إلى رقمك.</div>
      <Field label="رمز التحقق" name="code" errors={errors}>
        <input name="code" className="form-control shadow-none" value={code}
          onChange={(e) => setCode(e.target.value)} dir="ltr" required />
      </Field>
      <Field label="كلمة المرور الجديدة" name="new_password" errors={errors}>
        <PasswordInput name="new_password" value={password} onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password" required />
      </Field>
      <Field label="تأكيد كلمة المرور" name="new_password_confirmation" errors={errors}>
        <PasswordInput name="new_password_confirmation" value={confirm} onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password" required />
      </Field>
      <button type="submit" className="btn primary w-100 py-2 mt-1" disabled={busy || !code.trim() || !password || !confirm}>
        {busy ? 'جارٍ الحفظ…' : 'تغيير كلمة المرور'}
      </button>
      <button type="button" className="btn w-100 mt-2" onClick={onBack}>العودة لتسجيل الدخول</button>
    </form>
  );
}

// Change own password: the ONLY personal-data change staff may make
// (Ahmed 2026-12-17); everything else is read-only for staff.
export function ChangePasswordForm() {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (password !== confirm) {
      setErrors({ new_password_confirmation: ['تأكيد كلمة المرور غير متطابق'] });
      return;
    }
    setBusy(true); setError(null); setErrors(null); setDone(false);
    try {
      await authApi.changePassword(current, password, confirm);
      setDone(true);
      setCurrent(''); setPassword(''); setConfirm('');
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : (err.message || 'تعذر تغيير كلمة المرور'));
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit}>
      {done && (
        <>
          <LottieAnimation animationData={successAnimation} loop={false} style={{ width: 110 }} />
          <div className="alert ok">تم تغيير كلمة المرور بنجاح.</div>
        </>
      )}
      {error && <div className="alert error">{error}</div>}
      <Field label="كلمة المرور الحالية" name="current_password" errors={errors}>
        <PasswordInput name="current_password" value={current} onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password" required />
      </Field>
      <Field label="كلمة المرور الجديدة" name="new_password" errors={errors}>
        <PasswordInput name="new_password" value={password} onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password" required />
      </Field>
      <Field label="تأكيد كلمة المرور" name="new_password_confirmation" errors={errors}>
        <PasswordInput name="new_password_confirmation" value={confirm} onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password" required />
      </Field>
      <button type="submit" className="btn primary" disabled={busy || !current || !password || !confirm}>
        {busy ? 'جارٍ الحفظ…' : 'تغيير كلمة المرور'}
      </button>
    </form>
  );
}
