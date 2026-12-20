import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays, ChevronLeft, ChevronRight, Eye, EyeOff,
  ImagePlus, RefreshCw, Trash2, X,
} from 'lucide-react';
import { useLang } from '../i18n/LanguageContext';

/* ------------------------------------------------------------------ */
/* PasswordInput — password field with show/hide eye toggle.
   Used for EVERY password field in the console (login, user
   create / confirm, and the new-password field on user edit).     */
/* ------------------------------------------------------------------ */
export function PasswordInput({
  name, value, onChange, required = false, placeholder,
  autoComplete, className = '',
}) {
  const { tr } = useLang();
  const [visible, setVisible] = useState(false);
  const label = visible
    ? tr('إخفاء كلمة المرور', 'Hide password')
    : tr('إظهار كلمة المرور', 'Show password');
  return (
    <div className="pw-wrap">
      <input
        id={name}
        name={name}
        type={visible ? 'text' : 'password'}
        className={`form-control shadow-none pw-input ${className}`}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
      />
      <button
        type="button"
        className="pw-toggle"
        onClick={() => setVisible((v) => !v)}
        aria-label={label}
        aria-pressed={visible}
        title={label}
        tabIndex={-1}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* IdentityUpload — professional dashed dropzone for identity
   front/back images: click or drag-and-drop, preview thumbnail,
   change / remove. In edit mode `existingUrl` shows the current
   image until a replacement is chosen.                            */
/* ------------------------------------------------------------------ */
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];
// Backend identity-image rule: at most 5 MB, png/jpg/jpeg/webp.
const MAX_BYTES = 5 * 1024 * 1024;

function fmtSize(bytes, tr) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ${tr('كيلوبايت', 'KB')}`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ${tr('ميغابايت', 'MB')}`;
}

export function IdentityUpload({ name, file, onChange, existingUrl = null }) {
  const { tr } = useLang();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [invalid, setInvalid] = useState(null);

  const previewUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : existingUrl),
    [file, existingUrl],
  );
  useEffect(() => () => {
    if (file && previewUrl) URL.revokeObjectURL(previewUrl);
  }, [file, previewUrl]);

  // Name the side (front/back) and the fix: a silent rejection or a
  // bare "unsupported" leaves the user guessing which photo is wrong.
  const side = name === 'identity_back_image'
    ? tr('صورة الهوية (الوجه الخلفي)', 'Identity photo (back)')
    : name === 'identity_front_image'
      ? tr('صورة الهوية (الوجه الأمامي)', 'Identity photo (front)')
      : tr('صورة الهوية', 'Identity photo');
  const pick = (candidate) => {
    if (!candidate) return;
    const byExtension = /\.(png|jpe?g|webp)$/i.test(candidate.name || '');
    if (!ACCEPTED.includes(candidate.type) && !(byExtension && !candidate.type)) {
      setInvalid(tr(
        `صيغة «${side}» غير مدعومة — اختر صورة بصيغة JPG أو PNG أو WebP ثم حاول مرة أخرى.`,
        `The format of “${side}” is not supported — choose a JPG, PNG or WebP image, then try again.`,
      ));
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setInvalid(tr(
        `«${side}» كبيرة جداً (حجمها ${fmtSize(candidate.size, tr)}) — اختر صورة لا يتجاوز حجمها 5 ميغابايت ثم حاول مرة أخرى.`,
        `“${side}” is too large (${fmtSize(candidate.size, tr)}) — choose an image no larger than 5 MB, then try again.`,
      ));
      return;
    }
    setInvalid(null);
    onChange(candidate);
  };

  const openPicker = () => inputRef.current?.click();

  return (
    <div>
      <div
        className={`upload-dropzone${dragging ? ' dragging' : ''}${previewUrl ? ' has-preview' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={tr('رفع صورة الهوية', 'Upload identity image')}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); }
        }}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files?.[0] || null);
        }}
      >
        <input
          ref={inputRef}
          id={name}
          name={name}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="upload-input"
          onChange={(e) => { pick(e.target.files?.[0] || null); e.target.value = ''; }}
          onClick={(e) => e.stopPropagation()}
        />
        {previewUrl ? (
          <>
            <img src={previewUrl} alt={tr('معاينة صورة الهوية', 'Identity image preview')} className="upload-thumb" />
            <div className="upload-meta">
              <div className="upload-name" title={file?.name || ''}>
                {file ? file.name : tr('الصورة الحالية', 'Current image')}
              </div>
              <div className="upload-hint">
                {file
                  ? fmtSize(file.size, tr)
                  : tr('انقر أو اسحب صورة جديدة لاستبدالها', 'Click or drop a new image to replace it')}
              </div>
              <div className="upload-actions">
                <button
                  type="button"
                  className="btn small"
                  onClick={(e) => { e.stopPropagation(); openPicker(); }}
                >
                  <RefreshCw size={13} /> {tr('تغيير الصورة', 'Change image')}
                </button>
                {file && (
                  <button
                    type="button"
                    className="btn small danger"
                    onClick={(e) => { e.stopPropagation(); setInvalid(null); onChange(null); }}
                  >
                    <Trash2 size={13} /> {tr('إزالة', 'Remove')}
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            <span className="upload-icon"><ImagePlus size={26} /></span>
            <div className="upload-title">
              {tr('اسحب الصورة هنا أو انقر للاختيار', 'Drag the image here or click to choose')}
            </div>
            <div className="upload-hint">
              {tr('PNG · JPG · WebP — حتى 5 ميغابايت', 'PNG · JPG · WebP — up to 5 MB')}
            </div>
          </>
        )}
      </div>
      {invalid && (
        <div className="err" style={{ color: 'var(--danger)', fontSize: '0.76rem', marginTop: 4 }}>
          {invalid}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* DatePicker — professional Arabic RTL calendar popover.
   Value in/out is always YYYY-MM-DD; onChange emits a synthetic
   { target: { name, value } } event so existing set('field')
   handlers keep working unchanged.                                */
/* ------------------------------------------------------------------ */
const MONTHS = {
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const WEEKDAYS = {
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
};

const pad = (n) => String(n).padStart(2, '0');
const toISODate = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const normalize = (v) => (/^\d{4}-\d{2}-\d{2}/.test(v || '') ? String(v).slice(0, 10) : '');
const todayISO = () => {
  const now = new Date();
  return toISODate(now.getFullYear(), now.getMonth(), now.getDate());
};

export function DatePicker({
  name, value, onChange, required = false, min, max,
  placeholder, clearable,
}) {
  const { lang, tr } = useLang();
  const selected = normalize(value);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const initial = selected ? selected.split('-').map(Number) : null;
  const now = new Date();
  const [viewYear, setViewYear] = useState(initial ? initial[0] : now.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial ? initial[1] - 1 : now.getMonth());

  // Re-centre the calendar whenever a (new) value arrives while closed,
  // e.g. the edit modal opening with the stored identity expiry date.
  useEffect(() => {
    if (!open && selected) {
      const [y, m] = selected.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }, [selected, open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const emit = (iso) => onChange({ target: { name, value: iso } });
  const canClear = clearable ?? !required;
  const today = todayISO();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const years = [];
  for (let y = now.getFullYear() + 40; y >= now.getFullYear() - 80; y -= 1) years.push(y);

  const moveMonth = (delta) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };
  const PrevIcon = lang === 'ar' ? ChevronRight : ChevronLeft;
  const NextIcon = lang === 'ar' ? ChevronLeft : ChevronRight;

  return (
    <div className="date-wrap" ref={wrapRef}>
      <input
        id={name}
        name={name}
        type="text"
        readOnly
        className="form-control shadow-none date-input"
        value={selected}
        placeholder={placeholder || tr('اختر التاريخ', 'Select date')}
        required={required}
        dir="ltr"
        style={{ textAlign: lang === 'ar' ? 'right' : 'left' }}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
      />
      {canClear && selected ? (
        <button
          type="button"
          className="date-icon-btn"
          aria-label={tr('مسح التاريخ', 'Clear date')}
          title={tr('مسح التاريخ', 'Clear date')}
          onClick={() => { emit(''); setOpen(false); }}
        >
          <X size={16} />
        </button>
      ) : (
        <span className="date-icon-btn date-icon-static" aria-hidden="true">
          <CalendarDays size={17} />
        </span>
      )}

      {open && (
        <div className="date-popover" role="dialog" aria-label={tr('اختيار التاريخ', 'Choose date')}>
          <div className="date-head">
            <button
              type="button"
              className="date-nav"
              aria-label={tr('الشهر السابق', 'Previous month')}
              onClick={() => moveMonth(-1)}
            >
              <PrevIcon size={17} />
            </button>
            <div className="date-head-selects">
              <select
                aria-label={tr('الشهر', 'Month')}
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
              >
                {MONTHS[lang === 'en' ? 'en' : 'ar'].map((m, i) => (
                  <option key={m} value={i}>{m}</option>
                ))}
              </select>
              <select
                aria-label={tr('السنة', 'Year')}
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
              >
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <button
              type="button"
              className="date-nav"
              aria-label={tr('الشهر التالي', 'Next month')}
              onClick={() => moveMonth(1)}
            >
              <NextIcon size={17} />
            </button>
          </div>

          <div className="date-grid date-weekdays" aria-hidden="true">
            {WEEKDAYS[lang === 'en' ? 'en' : 'ar'].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="date-grid">
            {Array.from({ length: firstWeekday }, (_, i) => <span key={`blank-${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const iso = toISODate(viewYear, viewMonth, day);
              const disabled = (min && iso < min) || (max && iso > max);
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabled}
                  className={`date-day${iso === selected ? ' selected' : ''}${iso === today ? ' today' : ''}`}
                  aria-label={iso}
                  aria-pressed={iso === selected}
                  onClick={() => { emit(iso); setOpen(false); }}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="date-foot">
            <button
              type="button"
              className="btn small"
              disabled={(min && today < min) || (max && today > max)}
              onClick={() => { emit(today); setOpen(false); }}
            >
              {tr('اليوم', 'Today')}
            </button>
            {canClear && selected && (
              <button type="button" className="btn small" onClick={() => { emit(''); setOpen(false); }}>
                {tr('مسح', 'Clear')}
              </button>
            )}
            <button type="button" className="btn small" onClick={() => setOpen(false)}>
              {tr('إغلاق', 'Close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
