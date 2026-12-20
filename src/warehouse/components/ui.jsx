import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import {
  formatWaitDuration, localizeApiMessage, retryAfterSecondsOf,
} from '../utils/apiErrors';

export function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-wrap">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-eye"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        title={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export function Spinner({ text = 'جارٍ التحميل…' }) {
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
      <div>{text}</div>
    </div>
  );
}


// Live 429 countdown: when the server stated a wait (Retry-After /
// retry_after_seconds, carried on the ApiError), tick it down each
// second so the user sees exactly when retrying makes sense.
function useRetryCountdown(error) {
  const initial = retryAfterSecondsOf(error);
  const [remaining, setRemaining] = useState(initial);
  useEffect(() => {
    setRemaining(initial);
    if (!initial) return undefined;
    const deadline = Date.now() + initial * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
    // A new error object restarts the countdown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  return initial ? remaining : null;
}

export function ErrorBox({ error, onRetry }) {
  const remaining = useRetryCountdown(error);
  if (!error) return null;
  return (
    <div className="alert error">
      <div>
        {localizeApiMessage(error.message || '', 'ar', {
          status: error.status, code: error.code, errors: error.errors,
          retryAfterSeconds: retryAfterSecondsOf(error),
          fallback: 'حدث خطأ غير متوقع',
        })}
        {remaining !== null && (
          <div>
            {remaining > 0
              ? `الوقت المتبقي: ${formatWaitDuration(remaining, 'ar')}`
              : 'يمكنك المحاولة الآن.'}
          </div>
        )}
      </div>
      {onRetry && (
        <button className="btn small" style={{ marginTop: 8 }} onClick={onRetry}>
          إعادة المحاولة
        </button>
      )}
    </div>
  );
}

export function Empty({ text = 'لا توجد بيانات لعرضها' }) {
  return <div className="empty">{text}</div>;
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.last_page <= 1) return null;
  return (
    <div className="pagination">
      <button className="btn small" disabled={meta.current_page <= 1} onClick={() => onPage(meta.current_page - 1)}>
        السابق
      </button>
      <span>صفحة {meta.current_page} من {meta.last_page} — الإجمالي {meta.total}</span>
      <button className="btn small" disabled={meta.current_page >= meta.last_page} onClick={() => onPage(meta.current_page + 1)}>
        التالي
      </button>
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal${wide ? ' wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="modal-close" onClick={onClose} aria-label="إغلاق">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Form field with inline backend (422) error display.
export function Field({ label: lbl, name, errors, children, hint }) {
  const rawErr = errors?.[name]?.[0];
  const err = rawErr ? localizeApiMessage(rawErr, 'ar', { field: name }) : rawErr;
  return (
    <div className="field">
      {lbl && <label htmlFor={name}>{lbl}</label>}
      {children}
      {hint && !err && <div className="hint">{hint}</div>}
      {err && <div className="err">{err}</div>}
    </div>
  );
}

export function TextInput(props) {
  return <input id={props.name} {...props} />;
}

export function Select({ name, value, onChange, options, placeholder }) {
  return (
    <select id={name} name={name} value={value ?? ''} onChange={onChange}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={String(o.value)} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function optionsFrom(map) {
  return Object.entries(map).map(([value, label]) => ({ value, label }));
}

export function optionsFromList(list, valueKey = 'id', labelFn) {
  return (list || []).map((item) => ({ value: item[valueKey], label: labelFn(item) }));
}

// Inline SVG bar chart (no chart library). data: [{label, value}]
export function BarChart({ data, height = 180, color = '#fd5c01', formatValue }) {
  if (!data || data.length === 0) return <Empty text="لا توجد بيانات للرسم البياني" />;
  const max = Math.max(...data.map((d) => Number(d.value) || 0), 1);
  const w = 720;
  const h = height;
  const padBottom = 26;
  const padTop = 18;
  const barW = Math.min(46, (w / data.length) * 0.6);
  const step = w / data.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto' }} role="img">
      {data.map((d, i) => {
        const v = Number(d.value) || 0;
        const bh = (v / max) * (h - padBottom - padTop);
        const x = i * step + (step - barW) / 2;
        const y = h - padBottom - bh;
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={bh} rx={4} fill={color} />
            <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="11" fill="#374151">
              {formatValue ? formatValue(v) : v}
            </text>
            <text x={x + barW / 2} y={h - 8} textAnchor="middle" fontSize="10.5" fill="#6b7280">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// Search input + result count + clear, shared by every list page.
export function SearchBar({ value, onChange, count, onClear, placeholder = 'ابحث…' }) {
  return (
    <>
      <Field label="بحث">
        <input
          name="search" value={value} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
      <span style={{ color: 'var(--muted)', fontSize: 13.5, paddingBottom: 10 }}>
        {count} نتيجة
      </span>
      {value && (
        <button className="btn" onClick={onClear} style={{ marginBottom: 0 }}>مسح البحث</button>
      )}
    </>
  );
}
