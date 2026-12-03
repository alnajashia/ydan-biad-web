import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Field } from '../components/ui';

export default function Login() {
  const { login } = useAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors(null);
    try {
      const user = await login(phone, password);
      window.location.hash = user.role === 'admin' ? '#/dashboard' : '#/console';
    } catch (err) {
      setFieldErrors(err.errors || null);
      setError(err.message || 'تعذر تسجيل الدخول');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="brand">
          <div className="logo">يداً <span>بيد</span></div>
          <div style={{ color: 'var(--muted)', fontSize: 14 }}>لوحة تحكم الإدارة وموظفي الفروع</div>
        </div>
        <form className="card" onSubmit={submit}>
          {error && <div className="alert error">{error}</div>}
          <Field label="رقم الهاتف" name="phone" errors={fieldErrors}>
            <input
              name="phone" value={phone} onChange={(e) => setPhone(e.target.value)}
              placeholder="7xxxxxxxx" dir="ltr" style={{ textAlign: 'right' }} required
            />
          </Field>
          <Field label="كلمة المرور" name="password" errors={fieldErrors}>
            <input
              name="password" type="password" value={password}
              onChange={(e) => setPassword(e.target.value)} required
            />
          </Field>
          <button className="btn primary" style={{ width: '100%' }} disabled={busy}>
            {busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}
          </button>
          <p style={{ color: 'var(--muted)', fontSize: 12.5, marginBottom: 0 }}>
            هذه اللوحة مخصصة لمدير النظام وموظفي الفروع. حسابات العملاء والموصّلين والسائقين تستخدم تطبيقات الجوال الخاصة بها.
          </p>
        </form>
      </div>
    </div>
  );
}
