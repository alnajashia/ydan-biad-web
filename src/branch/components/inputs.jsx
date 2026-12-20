import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays, ChevronLeft, ChevronRight, Eye, EyeOff, ImagePlus, RefreshCw, Trash2, Upload,
} from 'lucide-react';

// Shared professional form controls (Ahmed, 2026-12-17): password eye
// toggle on every password field, dashed identity-image dropzone with
// preview, and an Arabic RTL calendar popover date picker. Used by the
// login, employee create/edit, pickup-date and holiday forms so every
// surface behaves identically.

// ---------------------------------------------------------------- password
export function PasswordInput({ name, value, onChange, required, placeholder, autoComplete, className = '' }) {
  const [visible, setVisible] = useState(false);
  const label = visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور';
  return (
    <div className="fy-password-wrap">
      <input
        id={name}
        name={name}
        type={visible ? 'text' : 'password'}
        className={`form-control shadow-none ${className}`.trim()}
        value={value}
        onChange={onChange}
        required={required}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
      <button
        type="button"
        className="fy-password-eye"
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

// ------------------------------------------------------------- image upload
// Dashed dropzone: click or drag-and-drop, thumbnail preview, change /
// remove. `file` is the newly picked File (or null); `existingUrl` shows
// the already-saved image in edit forms (changeable, not removable — the
// backend has no "clear image" flag, so a fake remove would mislead).
export function ImageUpload({ name, file, onChange, existingUrl, accept = 'image/png,image/jpeg,image/webp' }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(null);
  const [invalid, setInvalid] = useState(null);

  useEffect(() => {
    if (!file) { setPreview(null); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Name the side (front/back) and the fix instead of silently
  // ignoring a wrong-format or oversize photo. Backend identity-image
  // rule: at most 5 MB, png/jpg/jpeg/webp.
  const side = name === 'identity_back_image'
    ? 'صورة الهوية (الوجه الخلفي)'
    : name === 'identity_front_image'
      ? 'صورة الهوية (الوجه الأمامي)'
      : 'صورة الهوية';
  const pick = (f) => {
    if (!f) return;
    const byExtension = /\.(png|jpe?g|webp)$/i.test(f.name || '');
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type) && !(byExtension && !f.type)) {
      setInvalid(`صيغة «${side}» غير مدعومة — اختر صورة بصيغة JPG أو PNG أو WebP ثم حاول مرة أخرى.`);
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      const mb = Math.round((f.size / (1024 * 1024)) * 10) / 10;
      setInvalid(`«${side}» كبيرة جداً (حجمها ${mb} ميغابايت) — اختر صورة لا يتجاوز حجمها 5 ميغابايت ثم حاول مرة أخرى.`);
      return;
    }
    setInvalid(null);
    onChange(f);
  };
  const shown = preview || (existingUrl && /^(https?:|\/)/.test(existingUrl) ? existingUrl : null);

  return (
    <>
    <div
      className={`fy-dropzone${dragging ? ' dragging' : ''}${shown ? ' has-image' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
    >
      <input
        ref={inputRef}
        id={name}
        name={name}
        type="file"
        accept={accept}
        className="fy-dropzone-input"
        onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }}
      />
      {shown ? (
        <div className="fy-dropzone-preview">
          <img src={shown} alt="معاينة صورة الهوية" />
          <div className="fy-dropzone-meta">
            <span className="fy-dropzone-name" title={file?.name || ''}>
              {file ? file.name : 'الصورة الحالية المحفوظة'}
            </span>
            <div className="fy-dropzone-actions">
              <button type="button" className="btn small" onClick={() => inputRef.current?.click()}>
                <RefreshCw size={14} /> تغيير الصورة
              </button>
              {file && (
                <button type="button" className="btn small danger" onClick={() => { setInvalid(null); onChange(null); }}>
                  <Trash2 size={14} /> إزالة
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <button type="button" className="fy-dropzone-empty" onClick={() => inputRef.current?.click()}
          aria-label="رفع صورة الهوية">
          <span className="fy-dropzone-icon"><Upload size={22} /></span>
          <span className="fy-dropzone-title"><ImagePlus size={15} /> اسحب الصورة هنا أو اضغط للاختيار</span>
          <span className="fy-dropzone-hint">PNG أو JPG أو WebP — حتى 5 ميغابايت</span>
        </button>
      )}
    </div>
    {invalid && (
      <div className="err" style={{ color: 'var(--danger, #dc2626)', fontSize: '0.76rem', marginTop: 4 }}>
        {invalid}
      </div>
    )}
    </>
  );
}

// --------------------------------------------------------------- date picker
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const pad = (n) => String(n).padStart(2, '0');
const toISO = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
function parseISO(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
}

// Arabic RTL calendar popover; value stays YYYY-MM-DD. onChange receives a
// synthetic { target: { name, value } } event so existing set('field')
// handlers and (e) => setDate(e.target.value) keep working unchanged.
export function DatePicker({ name, value, onChange, required, placeholder = 'اختر التاريخ' }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const selected = parseISO(value);
  const today = new Date();
  const [view, setView] = useState(() => selected
    ? { y: selected.y, m: selected.m }
    : { y: today.getFullYear(), m: today.getMonth() });

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open ]);

  const emit = (v) => onChange({ target: { name, value: v } });
  const openPicker = () => {
    const s = parseISO(value);
    if (s) setView({ y: s.y, m: s.m });
    setOpen(true);
  };
  const move = (delta) => setView(({ y, m }) => {
    const t = y * 12 + m + delta;
    return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
  });

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1).getDay();
    const days = new Date(view.y, view.m + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  }, [view]);
  const years = useMemo(() => {
    const base = today.getFullYear();
    return Array.from({ length: 81 }, (_, i) => base - 60 + i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fy-datepicker" ref={wrapRef}>
      <div className="fy-password-wrap">
        <input
          id={name}
          name={name}
          className="form-control shadow-none fy-date-input"
          value={value || ''}
          placeholder={placeholder}
          dir="ltr"
          required={required}
          readOnly
          onClick={openPicker}
          onFocus={openPicker}
          aria-label="اختيار التاريخ"
        />
        <button type="button" className="fy-password-eye" onClick={() => (open ? setOpen(false) : openPicker())}
          aria-label="فتح التقويم" title="فتح التقويم" tabIndex={-1}>
          <CalendarDays size={18} />
        </button>
      </div>
      {open && (
        <div className="fy-calendar" role="dialog" aria-label="التقويم">
          <div className="fy-calendar-head">
            <button type="button" className="fy-calendar-nav" onClick={() => move(-1)} aria-label="الشهر السابق">
              <ChevronRight size={17} />
            </button>
            <select className="fy-calendar-select" value={view.m} aria-label="الشهر"
              onChange={(e) => setView((v) => ({ ...v, m: +e.target.value }))}>
              {MONTHS.map((lbl, i) => <option key={lbl} value={i}>{lbl}</option>)}
            </select>
            <select className="fy-calendar-select" value={view.y} aria-label="السنة"
              onChange={(e) => setView((v) => ({ ...v, y: +e.target.value }))}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <button type="button" className="fy-calendar-nav" onClick={() => move(1)} aria-label="الشهر التالي">
              <ChevronLeft size={17} />
            </button>
          </div>
          <div className="fy-calendar-grid fy-calendar-weekdays">
            {WEEKDAYS.map((d) => <span key={d}>{d.slice(0, 3)}</span>)}
          </div>
          <div className="fy-calendar-grid">
            {cells.map((d, i) => (d === null ? <span key={`x${i}`} /> : (
              <button
                key={d}
                type="button"
                className={`fy-calendar-day${
                  selected && selected.y === view.y && selected.m === view.m && selected.d === d ? ' selected' : ''
                }${today.getFullYear() === view.y && today.getMonth() === view.m && today.getDate() === d ? ' today' : ''}`}
                onClick={() => { emit(toISO(view.y, view.m, d)); setOpen(false); }}
              >
                {d}
              </button>
            )))}
          </div>
          <div className="fy-calendar-foot">
            <button type="button" className="btn small" onClick={() => {
              emit(toISO(today.getFullYear(), today.getMonth(), today.getDate())); setOpen(false);
            }}>اليوم</button>
            <button type="button" className="btn small" onClick={() => { emit(''); setOpen(false); }}>مسح</button>
          </div>
        </div>
      )}
    </div>
  );
}
