import { useEffect, useState } from 'react';
import { useLang } from '../i18n/LanguageContext';
import { currentLang } from '../utils/labels';
import {
  formatWaitDuration, localizeApiMessage, retryAfterSecondsOf,
} from '../utils/apiErrors';

export function Spinner({ text }) {
  const { t } = useLang();
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
      <div className="small fw-semibold">{text || t('common.loading')}</div>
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
  const { lang, t } = useLang();
  const remaining = useRetryCountdown(error);
  if (!error) return null;
  return (
    <div className="alert error d-flex flex-wrap align-items-center justify-content-between gap-2">
      <div>
        {localizeApiMessage(error.message || '', lang, {
          status: error.status, code: error.code, errors: error.errors,
          retryAfterSeconds: retryAfterSecondsOf(error),
          fallback: t('common.unexpectedError'),
        })}
        {remaining !== null && (
          <div>
            {remaining > 0
              ? (lang === 'en'
                ? `Time remaining: ${formatWaitDuration(remaining, lang)}`
                : `الوقت المتبقي: ${formatWaitDuration(remaining, lang)}`)
              : (lang === 'en' ? 'You can try again now.' : 'يمكنك المحاولة الآن.')}
          </div>
        )}
      </div>
      {onRetry && (
        <button type="button" className="btn small" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}

export function Empty({ text }) {
  const { t } = useLang();
  return <div className="empty">{text || t('common.empty')}</div>;
}

export function Pagination({ meta, onPage }) {
  const { t } = useLang();
  if (!meta || meta.last_page <= 1) return null;
  return (
    <div className="pagination fy-tabular">
      <button
        type="button"
        className="btn small"
        disabled={meta.current_page <= 1}
        onClick={() => onPage(meta.current_page - 1)}
      >
        {t('common.prev')}
      </button>
      <span>
        {t('common.page')} <strong>{meta.current_page}</strong> {t('common.of')}{' '}
        <strong>{meta.last_page}</strong> — {t('common.total')} <strong>{meta.total}</strong>
      </span>
      <button
        type="button"
        className="btn small"
        disabled={meta.current_page >= meta.last_page}
        onClick={() => onPage(meta.current_page + 1)}
      >
        {t('common.next')}
      </button>
    </div>
  );
}

export function Modal({ title, subtitle, icon, className = '', onClose, children, wide = false }) {
  const { t } = useLang();
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal${wide ? ' wide' : ''} ${className}`.trim()} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="modal-head-text">
            <h3>{icon}{title}</h3>
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label={t('common.close')}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Form field with inline backend (422) error display.
export function Field({ label: lbl, name, errors, children, hint }) {
  const { lang } = useLang();
  const rawErr = errors?.[name]?.[0];
  const err = rawErr ? localizeApiMessage(rawErr, lang, { field: name }) : rawErr;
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
  return <input id={props.name} className="form-control shadow-none" {...props} />;
}

export function Select({ name, value, onChange, options, placeholder, required, disabled }) {
  return (
    <select
      id={name}
      name={name}
      value={value ?? ''}
      onChange={onChange}
      className="form-select shadow-none"
      required={required}
      disabled={disabled}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={String(o.value)} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function optionsFrom(map, lang) {
  const active = currentLang(lang);
  return Object.entries(map || {}).map(([value, entry]) => ({
    value,
    label:
      typeof entry === 'object' && entry !== null
        ? entry[active] ?? entry.ar ?? entry.en ?? value
        : entry,
  }));
}

export function optionsFromList(list, valueKey = 'id', labelFn) {
  return (list || []).map((item) => ({ value: item[valueKey], label: labelFn(item) }));
}

// FleetYu-styled inline SVG rounded pill-bar chart (zero chart library).
export function BarChart({ data, height = 195, color = 'var(--fy-brand-primary)', formatValue }) {
  const { t } = useLang();
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data || data.length === 0) return <Empty text={t('common.noChartData')} />;

  const values = data.map((d) => Number(d.value) || 0);
  const max = Math.max(...values, 1);
  const peakIdx = values.indexOf(max);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : peakIdx;
  const activePoint = data[activeIdx];

  const w = 720;
  const h = height;
  const padBottom = 28;
  const padTop = 22;
  const step = w / data.length;
  const barW = Math.min(26, Math.max(8, step * 0.45));

  return (
    <div>
      {activePoint && (
        <div className="d-flex justify-content-center mb-2">
          <div
            className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-3 border shadow-sm fy-tabular"
            style={{ backgroundColor: 'var(--fy-bg-card)', fontSize: '0.78rem' }}
          >
            <span className="fy-text-secondary fw-semibold">{activePoint.label}</span>
            <span className="fw-bold fy-text-brand">
              {formatValue ? formatValue(Number(activePoint.value) || 0) : activePoint.value}
            </span>
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: '100%', height: 'auto', overflow: 'visible' }}
        role="img"
      >
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = h - padBottom - ratio * (h - padBottom - padTop);
          return (
            <line
              key={ratio}
              x1={0}
              x2={w}
              y1={y}
              y2={y}
              stroke="var(--fy-border-color)"
              strokeDasharray="3 3"
            />
          );
        })}

        {data.map((d, i) => {
          const v = Number(d.value) || 0;
          const bh = Math.max(6, (v / max) * (h - padBottom - padTop));
          const x = i * step + (step - barW) / 2;
          const y = h - padBottom - bh;
          const isHighlighted = i === activeIdx;

          return (
            <g
              key={i}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={bh}
                rx={Math.min(barW / 2, 10)}
                fill={isHighlighted ? color : 'var(--fy-chart-bar-muted)'}
              />
              {isHighlighted && (
                <circle cx={x + barW / 2} cy={h - padBottom + 6} r={3} fill={color} />
              )}
              <text
                x={x + barW / 2}
                y={h - 6}
                textAnchor="middle"
                fontSize="10.5"
                fill="var(--fy-text-secondary)"
                fontWeight={isHighlighted ? '700' : '400'}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
