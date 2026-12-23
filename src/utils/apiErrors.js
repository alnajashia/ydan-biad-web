// Localized API error presentation.
//
// Rule (Ahmed, 2026-12-17): when the UI language is Arabic, the user must
// NEVER see a raw English backend/JS error. Backend Arabic messages are
// shown as-is; known English errors are mapped to Arabic; unknown English
// falls back to a generic Arabic message instead of leaking. When the UI
// language is English, English messages are shown as-is and the known
// login cases (wrong credentials / suspended account) are mapped to
// English even if the backend answered in Arabic.
//
// Error clarity (Ahmed, 2026-12-20): a 409 conflict or a duplicate-value
// error must NAME the field in plain Arabic («رقم الهاتف» …), a 429 must
// state how long to wait when the server says (Retry-After header or
// retry_after_seconds), and file size/type + identity-photo upload errors
// must say what to do next (smaller image, JPG/PNG/WebP, which side).
// A specific Arabic server message is always preserved as-is; only a
// generic Arabic wording is replaced by the clearer field-named one.
//
// Login anti-enumeration: a wrong phone OR a wrong password always shows
// ONE generic message that never reveals which of the two was wrong. A
// suspended/inactive account (only reachable with correct credentials)
// says the account is suspended, preferring the backend's Arabic wording.

export const API_ERROR_MESSAGES = {
  ar: {
    credentials: 'رقم الهاتف أو كلمة المرور غير صحيحة',
    suspended: 'حسابك موقوف، تواصل مع مدير النظام',
    suspendedSession: 'تم إيقاف حسابك',
    network: 'تعذر الاتصال. تحقق من الشبكة وحاول مرة أخرى.',
    validation: 'تحقق من البيانات المدخلة وحاول مرة أخرى',
    required: 'هذا الحقل مطلوب',
    phoneRequired: 'رقم الهاتف مطلوب',
    passwordRequired: 'كلمة المرور مطلوبة',
    invalidValue: 'قيمة غير صحيحة، تحقق من الإدخال',
    taken: 'هذه القيمة مستخدمة مسبقاً',
    conflict: 'حدث تعارض مع بيانات موجودة — حدّث الصفحة وراجع البيانات ثم حاول مرة أخرى',
    fileTooLarge: 'الملف كبير جداً — اختر ملفاً أصغر ثم حاول مرة أخرى',
    fileType: 'صيغة الملف غير مدعومة — اختر ملفاً بالصيغة المطلوبة ثم حاول مرة أخرى',
    tooManyAttempts: 'محاولات كثيرة، حاول مرة أخرى بعد قليل',
    sessionExpired: 'انتهت الجلسة، سجّل الدخول مجدداً',
    forbidden: 'غير مصرّح لك بتنفيذ هذا الإجراء',
    notFound: 'العنصر المطلوب غير موجود',
    server: 'حدث خطأ، حاول مرة أخرى لاحقاً',
    serviceUnavailable: 'الخادم غير متاح مؤقتاً (قيد الصيانة أو إعادة التشغيل)، حاول مرة أخرى بعد قليل',
    generic: 'حدث خطأ، حاول مرة أخرى',
    loginFallback: 'تعذر تسجيل الدخول',
    roleNotAllowed: 'هذا الحساب غير مصرّح له باستخدام هذه اللوحة.',
    branchNotAssigned: 'حسابك غير مرتبط بفرع بعد. تواصل مع مدير النظام لربط حسابك بفرع، ثم سجّل الدخول مرة أخرى.',
  },
  en: {
    credentials: 'Phone number or password is incorrect',
    suspended: 'Your account is suspended. Contact the system administrator.',
    suspendedSession: 'Your account has been suspended',
    network: 'Could not connect. Check your network and try again.',
    validation: 'Check the entered data and try again',
    required: 'This field is required',
    phoneRequired: 'Phone number is required',
    passwordRequired: 'Password is required',
    invalidValue: 'Invalid value, please check your input',
    taken: 'This value is already in use',
    conflict: 'This conflicts with existing data — refresh the page, review the data, then try again',
    fileTooLarge: 'The file is too large — choose a smaller file, then try again',
    fileType: 'Unsupported file format — choose a file in the required format, then try again',
    tooManyAttempts: 'Too many attempts, please try again shortly',
    sessionExpired: 'Session expired, please sign in again',
    forbidden: 'You are not authorized to perform this action',
    notFound: 'The requested item was not found',
    server: 'Something went wrong, please try again later',
    serviceUnavailable: 'The server is temporarily unavailable. Please try again shortly.',
    generic: 'An error occurred, please try again',
    loginFallback: 'Unable to sign in',
    roleNotAllowed: 'This account is not authorized to use this console.',
    branchNotAssigned: 'Your account is not assigned to a branch yet. Ask the system administrator to assign your account to a branch, then sign in again.',
  },
};

const ARABIC_RE = /[؀-ۿ]/;

export function isArabicText(text) {
  return typeof text === 'string' && ARABIC_RE.test(text);
}

// «حماية هذا المستخدم» refusal (Ahmed, 2026-12-22): protecting an
// account that does not hold «إدارة الصلاحيات» is refused by the
// backend with this exact Arabic explanation. It must reach the user
// word for word — never a generic validation/server message — in
// whichever Laravel shape it arrives: { message }, a 422
// { message, errors: { is_protected: [...] } }, the same under any
// other errors key, or nested in the raw payload. The switch has no
// ordinary field-error slot, so the modals extract it with
// protectionRefusalMessage() and render it right under the switch.
export const PROTECTION_REQUIRES_PERMISSIONS_MANAGE_AR =
  'لا يمكن حماية هذا المستخدم لأنه لا يملك صلاحية إدارة الصلاحيات. فعّل له صلاحية إدارة الصلاحيات أولاً، ثم حاول حماية حسابه مجدداً.';

const PROTECTION_REFUSAL_RE =
  /لا يمكن حماية هذا المستخدم|حماية[^.]*لا يملك صلاحية إدارة الصلاحيات/;

export function isProtectionRefusalText(text) {
  return typeof text === 'string' && PROTECTION_REFUSAL_RE.test(text);
}

function errorTextsOf(source, out) {
  if (!source || typeof source !== 'object') return;
  if (typeof source.message === 'string' && source.message.trim()) {
    out.push(source.message.trim());
  }
  if (source.errors && typeof source.errors === 'object') {
    for (const list of Object.values(source.errors)) {
      for (const item of Array.isArray(list) ? list : [list]) {
        if (typeof item === 'string' && item.trim()) out.push(item.trim());
      }
    }
  }
}

// Exact server wording of the protection refusal, or null. Accepts an
// ApiError, a raw payload, or a modal's { message, errors, payload }
// composite of its banner + field-error state. Any Arabic error filed
// under is_protected also counts, so a wording variant from the
// backend still surfaces under the switch instead of vanishing.
export function protectionRefusalMessage(err) {
  if (!err || typeof err !== 'object') return null;
  const texts = [];
  errorTextsOf(err, texts);
  errorTextsOf(err.payload, texts);
  const exact = texts.find((text) => isProtectionRefusalText(text));
  if (exact) return exact;
  for (const holder of [err, err.payload]) {
    const list = holder?.errors?.is_protected;
    for (const item of Array.isArray(list) ? list : [list]) {
      if (typeof item === 'string' && item.trim() && isArabicText(item)) {
        return item.trim();
      }
    }
  }
  return null;
}

// Plain field names for error messages — the user sees «رقم الهاتف»,
// never a raw field name or ID (standing rule: no raw IDs in the UI).
export const FIELD_LABELS = {
  ar: {
    phone: 'رقم الهاتف', receiver_phone: 'رقم هاتف المستلم',
    sender_phone: 'رقم هاتف المرسل', password: 'كلمة المرور',
    new_password: 'كلمة المرور الجديدة',
    new_password_confirmation: 'تأكيد كلمة المرور الجديدة',
    password_confirmation: 'تأكيد كلمة المرور',
    current_password: 'كلمة المرور الحالية',
    full_name: 'الاسم الكامل', name: 'الاسم', name_ar: 'الاسم بالعربية',
    name_en: 'الاسم بالإنجليزية', email: 'البريد الإلكتروني',
    identity_number: 'رقم الهوية', identity_type: 'نوع الهوية',
    identity_expiry_date: 'تاريخ انتهاء الهوية',
    identity_front_image: 'صورة الهوية (الوجه الأمامي)',
    identity_back_image: 'صورة الهوية (الوجه الخلفي)',
    employee_number: 'الرقم الوظيفي', code: 'الرمز',
    verification_code: 'رمز التحقق', otp: 'رمز التحقق',
    branch_id: 'الفرع', branch: 'الفرع', job_id: 'الوظيفة', job: 'الوظيفة',
    city_id: 'المدينة', city: 'المدينة', district_id: 'المديرية',
    district: 'المديرية', user_id: 'الحساب', customer_id: 'العميل',
    courier_id: 'المندوب', driver_id: 'السائق', vehicle_id: 'المركبة',
    vehicle_type_id: 'نوع المركبة', plate_number: 'رقم اللوحة',
    tracking_number: 'رقم الشحنة', shipment_id: 'الشحنة',
    parcel_type_id: 'نوع الطرد', price: 'السعر', weight: 'الوزن',
    file: 'الملف', image: 'الصورة', content_type: 'صيغة الصورة',
    file_size: 'حجم الصورة', gender: 'الجنس', role: 'الدور',
    status: 'الحالة', date: 'التاريخ', start_date: 'تاريخ البدء',
    end_date: 'تاريخ الانتهاء', weekday: 'اليوم', title: 'العنوان',
    address: 'العنوان', receiver_name: 'اسم المستلم',
    sender_name: 'اسم المرسل', device_id: 'الجهاز',
    is_protected: 'حماية هذا المستخدم',
  },
  en: {
    phone: 'Phone number', receiver_phone: 'Receiver phone number',
    sender_phone: 'Sender phone number', password: 'Password',
    new_password: 'New password',
    new_password_confirmation: 'New password confirmation',
    password_confirmation: 'Password confirmation',
    current_password: 'Current password',
    full_name: 'Full name', name: 'Name', name_ar: 'Arabic name',
    name_en: 'English name', email: 'Email',
    identity_number: 'Identity number', identity_type: 'Identity type',
    identity_expiry_date: 'Identity expiry date',
    identity_front_image: 'Identity photo (front)',
    identity_back_image: 'Identity photo (back)',
    employee_number: 'Employee number', code: 'Code',
    verification_code: 'Verification code', otp: 'Verification code',
    branch_id: 'Branch', branch: 'Branch', job_id: 'Job', job: 'Job',
    city_id: 'City', city: 'City', district_id: 'District',
    district: 'District', user_id: 'User', customer_id: 'Customer',
    courier_id: 'Courier', driver_id: 'Driver', vehicle_id: 'Vehicle',
    vehicle_type_id: 'Vehicle type', plate_number: 'Plate number',
    tracking_number: 'Shipment number', shipment_id: 'Shipment',
    parcel_type_id: 'Parcel type', price: 'Price', weight: 'Weight',
    file: 'File', image: 'Image', content_type: 'Image format',
    file_size: 'Image size', gender: 'Gender', role: 'Role',
    status: 'Status', date: 'Date', start_date: 'Start date',
    end_date: 'End date', weekday: 'Day', title: 'Title',
    address: 'Address', receiver_name: 'Receiver name',
    sender_name: 'Sender name', device_id: 'Device',
    is_protected: 'Protect this user',
  },
};

export function fieldLabel(field, lang) {
  if (!field || typeof field !== 'string') return null;
  const labels = FIELD_LABELS[lang === 'en' ? 'en' : 'ar'];
  // Nested keys (items.0.phone) name their last segment.
  const key = field.split('.').filter((part) => !/^\d+$/.test(part)).pop();
  return labels[key] || null;
}

const FIELD_TEXT_HINTS = [
  [/identity\s*front|front\s*identity|الوجه الأمامي/i, 'identity_front_image'],
  [/identity\s*back|back\s*identity|الوجه الخلفي/i, 'identity_back_image'],
  [/identity\s*number|رقم الهوية/i, 'identity_number'],
  [/employee\s*number|الرقم الوظيفي/i, 'employee_number'],
  [/plate\s*number|رقم اللوحة/i, 'plate_number'],
  [/tracking\s*number|رقم الشحنة/i, 'tracking_number'],
  [/e-?mail|البريد الإلكتروني/i, 'email'],
  [/\bphone\b|رقم الهاتف/i, 'phone'],
  [/\bname\s*ar\b|الاسم بالعربية/i, 'name_ar'],
  [/\bname\s*en\b|الاسم بالإنجليزية/i, 'name_en'],
  [/\bcode\b|الرمز/i, 'code'],
  [/\bbranch\b|الفرع/i, 'branch_id'],
  [/\bjob\b|الوظيفة/i, 'job_id'],
  [/\bcity\b|المدينة/i, 'city_id'],
  [/\bdistrict\b|المديرية/i, 'district_id'],
  [/\bname\b|الاسم/i, 'name'],
];

function inferFieldFromText(text) {
  if (!text) return null;
  for (const [re, field] of FIELD_TEXT_HINTS) {
    if (re.test(text)) return field;
  }
  return null;
}

function firstErrorField(errors) {
  if (!errors || typeof errors !== 'object') return null;
  const keys = Object.keys(errors);
  return keys.length ? keys[0] : null;
}

// A generic Arabic wording carries no field and no next step, so the
// clearer field-named message replaces it. Anything more specific is a
// server message and is preserved exactly as sent.
const GENERIC_ARABIC_RE = [
  /^(هذه القيمة|القيمة|البيانات|هذا البيان)?\s*(مستخدمة?|موجودة?|مكررة?)\s*(مسبقاً|من قبل|بالفعل)?\.?$/,
  /^(حدث\s*)?تعارض(\s*مع بيانات موجودة)?\.?$/,
  /^(الملف|الصورة|حجم الصورة|حجم الملف)\s*(كبير|كبيرة|أكبر من المسموح)?\s*(جداً)?\.?$/,
  /^(صيغة|نوع)\s*(الملف|الصورة)?\s*(غير مدعومة|غير صحيحة|غير مقبولة)?\.?$/,
  /^محاولات كثيرة(،|\s)*(حاول مرة أخرى)?\s*(بعد قليل|لاحقاً)?\.?$/,
];

function isGenericArabic(text) {
  const value = (text || '').trim();
  return GENERIC_ARABIC_RE.some((re) => re.test(value));
}

function mentionsFieldLabel(text, field, lang) {
  const label = fieldLabel(field, lang);
  if (label && text.includes(label)) return true;
  // «رقم الهاتف» inside «صورة الهوية (الوجه الأمامي)»-style labels and
  // other partial mentions still count as naming the field.
  return FIELD_TEXT_HINTS.some(([re, hinted]) => hinted === field && re.test(text));
}

// --- 429 wait duration --------------------------------------------------
// Accepts seconds (number or numeric string) or an HTTP date.
export function parseRetryAfterSeconds(value, now = Date.now()) {
  if (value === null || value === undefined || value === '') return null;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) {
    return numeric > 0 ? Math.ceil(numeric) : null;
  }
  const when = Date.parse(String(value));
  if (Number.isFinite(when)) {
    const seconds = Math.ceil((when - now) / 1000);
    return seconds > 0 ? seconds : null;
  }
  return null;
}

export function retryAfterSecondsOf(err) {
  if (!err) return null;
  const payload = err.payload || {};
  for (const value of [
    err.retryAfterSeconds, payload.retry_after_seconds,
    payload.retry_after, payload.retryAfterSeconds, payload.retryAfter,
  ]) {
    const seconds = parseRetryAfterSeconds(value);
    if (seconds) return seconds;
  }
  return null;
}

function retrySecondsFromText(text) {
  if (!text) return null;
  const match = /(?:try again in|retry after|wait|انتظر|بعد)\s*(\d+)\s*(seconds?|secs?|minutes?|mins?|ثانية|ثوانٍ|ثواني|دقيقة|دقائق)/i
    .exec(text);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return /minute|min|دقيق/i.test(match[2]) ? amount * 60 : amount;
}

export function formatWaitDuration(totalSeconds, lang) {
  const seconds = Math.max(1, Math.ceil(Number(totalSeconds) || 0));
  if (lang === 'en') {
    if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    const head = `${minutes} minute${minutes === 1 ? '' : 's'}`;
    return rest ? `${head} ${rest} second${rest === 1 ? '' : 's'}` : head;
  }
  const secondWord = (n) => (n === 1 ? 'ثانية واحدة'
    : n === 2 ? 'ثانيتين' : n <= 10 ? `${n} ثوانٍ` : `${n} ثانية`);
  if (seconds < 60) return secondWord(seconds);
  if (seconds >= 3600) {
    const hours = Math.floor(seconds / 3600);
    const restMinutes = Math.floor((seconds % 3600) / 60);
    const hourWord = hours === 1 ? 'ساعة واحدة'
      : hours === 2 ? 'ساعتين'
        : hours <= 10 ? `${hours} ساعات` : `${hours} ساعة`;
    const minuteWord = restMinutes === 1 ? 'دقيقة واحدة'
      : restMinutes === 2 ? 'دقيقتين'
        : restMinutes <= 10 ? `${restMinutes} دقائق` : `${restMinutes} دقيقة`;
    return restMinutes
      ? `${hourWord} و${minuteWord} (${seconds} ثانية)`
      : `${hourWord} (${seconds} ثانية)`;
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const minuteWord = minutes === 1 ? 'دقيقة واحدة'
    : minutes === 2 ? 'دقيقتين'
      : minutes <= 10 ? `${minutes} دقائق` : `${minutes} دقيقة`;
  return rest ? `${minuteWord} و${secondWord(rest)}` : `${minuteWord} (${seconds} ثانية)`;
}

function tooManyMessage(text, lang, retryAfterSeconds) {
  const msgs = messagesFor(lang);
  const seconds = parseRetryAfterSeconds(retryAfterSeconds)
    || retrySecondsFromText(text);
  if (lang !== 'en' && isArabicText(text) && !isGenericArabic(text)) {
    // Specific Arabic server message: keep it, add the wait only when
    // the server did not already state a duration.
    if (seconds && !retrySecondsFromText(text) && !/\d+\s*(ثانية|دقيقة|ساعة)/.test(text)) {
      return `${text.replace(/\.?\s*$/, '')} — انتظر ${formatWaitDuration(seconds, lang)} ثم حاول مرة أخرى.`;
    }
    return text;
  }
  if (!seconds) return msgs.tooManyAttempts;
  return lang === 'en'
    ? `Too many attempts — wait ${formatWaitDuration(seconds, lang)}, then try again.`
    : `محاولات كثيرة — انتظر ${formatWaitDuration(seconds, lang)} ثم حاول مرة أخرى.`;
}

// --- duplicate / conflict / file messages -------------------------------
function takenMessage(field, lang) {
  const label = fieldLabel(field, lang);
  if (lang === 'en') {
    return label
      ? `This value for “${label}” is already in use — enter a different one, then try again.`
      : 'This value is already in use — enter a different one, then try again.';
  }
  return label
    ? `هذه القيمة في حقل «${label}» مستخدمة مسبقاً — غيّرها ثم حاول مرة أخرى.`
    : 'هذه القيمة مستخدمة مسبقاً — غيّرها ثم حاول مرة أخرى.';
}

const IDENTITY_FIELDS = new Set([
  'identity_front_image', 'identity_back_image', 'content_type', 'file_size',
]);

function isIdentityField(field) {
  return IDENTITY_FIELDS.has(field);
}

function sizeLimitFromText(text) {
  const match = /(\d+(?:\.\d+)?)\s*(kilobytes?|kb|megabytes?|mb|كيلوبايت|ميغابايت)/i
    .exec(text || '');
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const isKb = /kilo|kb|كيلو/i.test(match[2]);
  const mb = isKb ? amount / 1024 : amount;
  return Number.isInteger(mb) ? String(mb) : String(Math.round(mb * 10) / 10);
}

function fileTooLargeMessage(field, text, lang) {
  const label = fieldLabel(field, lang);
  // Backend identity-image rule: at most 5 MB (IdentityImageRule).
  const limit = sizeLimitFromText(text) || (isIdentityField(field) ? '5' : null);
  if (lang === 'en') {
    const what = label ? `“${label}” is too large` : 'The file is too large';
    return limit
      ? `${what} — choose an image no larger than ${limit} MB, then try again.`
      : `${what} — choose a smaller file, then try again.`;
  }
  const what = label ? `«${label}» كبيرة جداً` : 'الملف كبير جداً';
  return limit
    ? `${what} — اختر صورة لا يتجاوز حجمها ${limit} ميغابايت ثم حاول مرة أخرى.`
    : `${what} — اختر ملفاً أصغر ثم حاول مرة أخرى.`;
}

function fileTypeMessage(field, lang) {
  const label = fieldLabel(field, lang);
  if (lang === 'en') {
    const what = label ? `The format of “${label}” is not supported` : 'Unsupported file format';
    return isIdentityField(field) || field === 'image'
      ? `${what} — choose a JPG, PNG or WebP image, then try again.`
      : `${what} — choose a file in the required format, then try again.`;
  }
  const what = label ? `صيغة «${label}» غير مدعومة` : 'صيغة الملف غير مدعومة';
  return isIdentityField(field) || field === 'image'
    ? `${what} — اختر صورة بصيغة JPG أو PNG أو WebP ثم حاول مرة أخرى.`
    : `${what} — اختر ملفاً بالصيغة المطلوبة ثم حاول مرة أخرى.`;
}

function conflictMessage(field, text, lang) {
  const value = text || '';
  if (/already claimed|claimed by another|assigned to another branch|استلمها فرع آخر|فرع آخر/i.test(value)) {
    return lang === 'en'
      ? 'Another branch has already claimed this shipment — refresh the list and choose another shipment.'
      : 'هذه الشحنة استلمها فرع آخر بالفعل — حدّث القائمة واختر شحنة أخرى.';
  }
  if (/being processed|still processing|in progress|duplicate request|same request|idempoten|قيد التنفيذ|قيد المعالجة/i.test(value)) {
    return lang === 'en'
      ? 'Your previous request is still being processed — wait a moment and refresh the page before retrying, so it is not sent twice.'
      : 'طلبك السابق ما زال قيد التنفيذ — انتظر لحظات وحدّث الصفحة قبل إعادة المحاولة حتى لا يتكرر الطلب.';
  }
  if (/pending approval|not (yet )?approved|بانتظار الموافقة|غير معتمد/i.test(value)) {
    return lang === 'en'
      ? 'This device is not approved yet — approve it first, then try again.'
      : 'هذا الجهاز غير معتمد بعد — اعتمده أولاً ثم حاول مرة أخرى.';
  }
  if (/duplicate|already (exists|taken|in use)|unique|مكرر|مستخدمة? مسبقاً|موجودة? مسبقاً/i.test(value)) {
    return takenMessage(field || inferFieldFromText(value), lang);
  }
  if (/already (assigned|suspended|active|delivered|cancelled|canceled|confirmed|completed|done)|بالفعل/i.test(value)) {
    const label = fieldLabel(field, lang);
    if (lang === 'en') {
      return label
        ? `“${label}” is already in this state — refresh the page and review its current state before retrying.`
        : 'This item is already in this state — refresh the page and review its current state before retrying.';
    }
    return label
      ? `«${label}» في هذه الحالة بالفعل — حدّث الصفحة وراجع حالته الحالية قبل إعادة المحاولة.`
      : 'هذا العنصر في هذه الحالة بالفعل — حدّث الصفحة وراجع حالته الحالية قبل إعادة المحاولة.';
  }
  const label = fieldLabel(field, lang);
  if (lang === 'en') {
    return label
      ? `This conflicts with the existing value for “${label}” — refresh the page, review it, then try again.`
      : messagesFor(lang).conflict;
  }
  return label
    ? `حدث تعارض في حقل «${label}» مع بيانات موجودة — حدّث الصفحة وراجع هذا الحقل ثم حاول مرة أخرى.`
    : messagesFor(lang).conflict;
}

const CREDENTIALS_CODES = new Set([
  'invalid_credentials', 'credentials_incorrect', 'wrong_credentials',
  'invalid_password', 'wrong_password', 'phone_not_found', 'user_not_found',
  'account_not_found', 'invalid_login',
]);
const BRANCH_NOT_ASSIGNED_CODES = new Set([
  'branch_not_assigned', 'no_branch_assigned', 'not_assigned_to_branch',
  'branch_assignment_required', 'staff_branch_required', 'branch_required_for_staff',
  'employee_branch_not_assigned', 'user_branch_not_assigned',
]);
const SUSPENDED_CODES = new Set([
  'account_suspended', 'account_not_active', 'account_inactive', 'suspended',
  'inactive', 'account_disabled', 'account_blocked', 'pending_activation',
  'not_activated', 'account_pending_activation',
]);

// Known backend wordings, English and Arabic. The backend currently throws
// a 422 ValidationException on errors.phone ("The provided credentials are
// incorrect." / "This account is not active."); newer backend wording may
// be Arabic and/or carry a code — both are handled here.
const PATTERNS = {
  branchNotAssigned:
    /not (yet )?assigned to (a |any )?branch|no branch (is )?assigned|branch assignment (is )?required|without (a )?branch assignment|حسابك غير مرتبط بفرع|غير مرتبط بفرع|لم يتم ربط[^.]*بفرع|غير معيّن[^.]*فرع|غير معين[^.]*فرع|لا يوجد فرع[^.]*(مرتبط|معيّن|معين)|بدون فرع/i,
  suspended:
    /(account|user)[^.]*(suspended|inactive|not active|disabled|blocked|deactivated)|suspended account|not active|awaiting activation|pending activation|not (yet )?activated|موقوف|تم إيقاف|غير مفعّل|غير مفعل|لم يتم تفعيل|بانتظار التفعيل|بانتظار التأكيد|بانتظار تأكيد|ينتظر التفعيل|لم يتم تأكيد|قيد المراجعة|غير نشط|معطّل|معطل|محظور/i,
  credentials:
    /credentials[^.]*(incorrect|invalid|wrong|do not match|don't match)|incorrect[^.]*(password|credentials|phone)|invalid (credentials|password|phone|login)|wrong password|password[^.]*(incorrect|wrong|invalid)|phone[^.]*(not found|does not exist|not registered|incorrect)|user not found|no user found|account not found|رقم الهاتف أو كلمة المرور غير صحيحة|بيانات الدخول[^.]*(غير صحيحة|خاطئة)|بيانات تسجيل الدخول غير صحيحة|معلومات الدخول غير صحيحة|رقم الهاتف أو كلمة المرور خاطئة|كلمة المرور غير صحيحة|رقم الهاتف غير مسجل|الحساب غير موجود/i,
  network:
    /failed to fetch|network|connection (failed|refused|reset|error)|تعذر الاتصال|لا يوجد اتصال|انقطع الاتصال/i,
  tooManyAttempts: /too many|throttl|محاولات كثيرة/i,
  sessionExpired: /unauthenticated|session (expired|invalid)|انتهت الجلسة/i,
  forbidden: /forbidden|not authorized|unauthorized action|غير مصرّح|غير مصرح/i,
  notFound: /not found/i,
  server: /server error|internal error|خطأ في الخادم/i,
  validation: /given data was invalid|validation (failed|error)|البيانات المدخلة غير صحيحة/i,
  required: /is required|required field|هذا الحقل مطلوب|مطلوب$/i,
  taken: /has already been taken|already (exists|taken|in use)|duplicate|unique constraint|مستخدمة? مسبقاً|موجودة? مسبقاً|مكررة?/i,
  conflict: /conflict|already (claimed|assigned|suspended|active|delivered|cancelled|canceled|confirmed|completed)|being processed|still processing|pending approval|تعارض/i,
  fileTooLarge: /too large|greater than \d+\s*(kilobytes?|megabytes?)|exceeds? (the )?(maximum )?(file )?size|payload too large|حجم[^.]*?(كبير|أكبر|يتجاوز)|أكبر من \d+\s*(ميغابايت|كيلوبايت)/i,
  fileType: /file of type|must be an? (image|file)|mimes?|unsupported (file )?(type|format|media)|صيغة[^.]*?(غير مدعومة|غير صحيحة)|نوع الملف/i,
  invalidValue: /must be|is invalid|invalid format|does not match the format|يجب أن/i,
};

function classify(text, status, code) {
  const normalizedCode = typeof code === 'string' ? code.trim().toLowerCase() : '';
  if (BRANCH_NOT_ASSIGNED_CODES.has(normalizedCode)) return 'branchNotAssigned';
  if (CREDENTIALS_CODES.has(normalizedCode)) return 'credentials';
  if (SUSPENDED_CODES.has(normalizedCode)) return 'suspended';
  if (normalizedCode === 'too_many_attempts' || normalizedCode === 'throttled'
    || normalizedCode.startsWith('too_many_')) return 'tooManyAttempts';
  if (normalizedCode === 'conflict' || normalizedCode.endsWith('_conflict')) return 'conflict';
  if (normalizedCode === 'network_error' || status === 0) return 'network';
  const value = typeof text === 'string' ? text : '';
  // Suspended before credentials: it is only revealed after the backend
  // has accepted the credentials, and its wording must win if both appear.
  for (const kind of ['branchNotAssigned', 'suspended', 'credentials', 'network', 'tooManyAttempts',
    'fileTooLarge', 'fileType', 'sessionExpired', 'forbidden', 'validation',
    'taken', 'conflict', 'required', 'invalidValue', 'server', 'notFound']) {
    if (value && PATTERNS[kind].test(value)) return kind;
  }
  if (status === 401) return 'sessionExpired';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 409) return 'conflict';
  if (status === 413) return 'fileTooLarge';
  if (status === 415) return 'fileType';
  if (status === 422) return 'validation';
  if (status === 429) return 'tooManyAttempts';
  if (status === 502 || status === 503 || status === 504) return 'serviceUnavailable';
  if (status >= 500) return 'server';
  return null;
}

function messagesFor(lang) {
  return API_ERROR_MESSAGES[lang === 'en' ? 'en' : 'ar'];
}

// Localize one backend message for display. `fallback` is used (already
// localized by the caller) when nothing better can be derived. `field` /
// `errors` let duplicate and conflict errors name the field, and
// `retryAfterSeconds` lets a 429 state the wait.
export function localizeApiMessage(message, lang, {
  status, code, fallback, field, errors, retryAfterSeconds,
} = {}) {
  const msgs = messagesFor(lang);
  const text = typeof message === 'string' ? message.trim() : '';
  const kind = classify(text, status, code);
  const resolvedField = field || firstErrorField(errors)
    || inferFieldFromText(text);
  const arabicSpecific = lang !== 'en' && isArabicText(text)
    && !isGenericArabic(text);

  // Protection refusal: the backend's exact Arabic explanation, always
  // as sent — no status/kind mapping may replace it with a generic.
  if (isProtectionRefusalText(text)) return text;
  const refusalInErrors = protectionRefusalMessage({ errors });
  if (refusalInErrors && (status === 422 || !text
    || /given data was invalid|validation/i.test(text))) {
    return refusalInErrors;
  }

  // Branch city/district refusal (Ahmed, 2026-12-23): a branch must
  // belong to a city and a district, one branch per district, locked
  // in the database. When the server refuses on city_id/district_id
  // with its own specific Arabic explanation, show it under the
  // field exactly as sent — never swapped for a generic
  // duplicate/conflict wording.
  if ((field === 'district_id' || field === 'city_id') && arabicSpecific) {
    return text;
  }

  // 429: always state the wait when the server gave one.
  if (status === 429 || kind === 'tooManyAttempts') {
    return tooManyMessage(text, lang, retryAfterSeconds);
  }
  // 502/503/504: server temporarily unavailable (maintenance/restart) —
  // say so plainly instead of a generic server error or raw proxy text.
  if (status === 502 || status === 503 || status === 504
    || kind === 'serviceUnavailable') {
    return msgs.serviceUnavailable;
  }
  // File size/type (incl. identity photos): name the photo and the fix.
  if (status === 413 || kind === 'fileTooLarge') {
    if (arabicSpecific && /\d|ميغابايت|كيلوبايت|أصغر/.test(text)) return text;
    return fileTooLargeMessage(resolvedField, text, lang);
  }
  if (status === 415 || kind === 'fileType') {
    if (arabicSpecific && /JPG|PNG|WebP/i.test(text)) return text;
    return fileTypeMessage(resolvedField, lang);
  }
  // 409 conflicts and duplicate values: name the field in plain Arabic.
  // A specific Arabic server message is preserved exactly; a generic one
  // is replaced by the field-named wording.
  const conflictLike = status === 409 || kind === 'conflict'
    || /being processed|still processing|already claimed/i.test(text);
  if (conflictLike) {
    if (arabicSpecific) return text;
    return conflictMessage(resolvedField, text, lang);
  }
  if (kind === 'taken') {
    if (arabicSpecific && (!resolvedField
      || mentionsFieldLabel(text, resolvedField, lang))) return text;
    if (arabicSpecific && !resolvedField) return text;
    return takenMessage(resolvedField, lang);
  }

  // Branch-assignment rejection: the backend's own plain wording is
  // shown exactly as sent — never replaced by a generic error.
  if (kind === 'branchNotAssigned') {
    if (lang !== 'en' && isArabicText(text)) return text;
    if (lang === 'en' && text && !isArabicText(text)) return text;
    return msgs.branchNotAssigned;
  }
  if (lang === 'en') {
    // Known login cases map to English even when the backend sent Arabic;
    // everything else is shown as the backend sent it.
    if (kind === 'credentials') return msgs.credentials;
    if (kind === 'suspended') return msgs.suspended;
    if (kind === 'network') return msgs.network;
    if (kind === 'sessionExpired' && isArabicText(text)) return msgs.sessionExpired;
    if (text) return text;
    return (kind && msgs[kind]) || fallback || msgs.generic;
  }

  // Arabic UI: backend Arabic as-is (except the generic credentials
  // wording, which is fixed), known English mapped, unknown English
  // replaced by a generic Arabic message — never shown raw.
  if (kind === 'credentials') return msgs.credentials;
  if (isArabicText(text)) return text;
  if (kind === 'required' && resolvedField) {
    const label = fieldLabel(resolvedField, lang);
    if (label) return `حقل «${label}» مطلوب`;
  }
  if (kind && msgs[kind]) return msgs[kind];
  return fallback || msgs.generic;
}

// Localize a Laravel-style { field: [messages] } errors object. Every
// message is localized WITH its field, so a duplicate names the field
// («رقم الهاتف») and an identity-photo error names the side and the fix.
export function localizeFieldErrors(errors, lang, { retryAfterSeconds } = {}) {
  if (!errors || typeof errors !== 'object') return null;
  const msgs = messagesFor(lang);
  const out = {};
  for (const [field, list] of Object.entries(errors)) {
    const items = Array.isArray(list) ? list : [list];
    out[field] = items.map((item) => {
      const text = typeof item === 'string' ? item.trim() : '';
      // Protection refusal stays word for word (see above).
      if (isProtectionRefusalText(text)) return text;
      const kind = classify(text);
      if (kind === 'tooManyAttempts') {
        return tooManyMessage(text, lang, retryAfterSeconds);
      }
      if (kind === 'branchNotAssigned') {
        if (lang !== 'en' && isArabicText(text)) return text;
        if (lang === 'en' && text && !isArabicText(text)) return text;
        return msgs.branchNotAssigned;
      }
      if (kind === 'credentials') return msgs.credentials;
      if (kind === 'suspended') {
        return lang !== 'en' && isArabicText(text) ? text : msgs.suspended;
      }
      if (kind === 'required' && lang !== 'en' && !isArabicText(text)) {
        if (field === 'phone') return msgs.phoneRequired;
        if (['password', 'new_password', 'new_password_confirmation',
          'current_password'].includes(field)) return msgs.passwordRequired;
      }
      const localized = localizeApiMessage(text, lang, { field });
      // An unknown English validation message must not leak raw, and
      // must not collapse to a bare generic either: name the field.
      if (lang !== 'en' && text && !isArabicText(text)
        && localized === msgs.generic) {
        const label = fieldLabel(field, lang);
        return label
          ? `قيمة حقل «${label}» غير صحيحة — راجع هذا الحقل ثم حاول مرة أخرى.`
          : msgs.invalidValue;
      }
      return localized || msgs.invalidValue;
    });
  }
  return Object.keys(out).length ? out : null;
}

function errorCodeOf(err) {
  if (!err) return null;
  const payload = err.payload || {};
  const code = err.code || payload.code || payload.error_code ||
    (typeof payload.error === 'string' ? payload.error : null);
  return typeof code === 'string' ? code : null;
}

function allErrorTexts(err) {
  const texts = [];
  if (typeof err?.message === 'string' && err.message.trim()) texts.push(err.message.trim());
  if (err?.errors && typeof err.errors === 'object') {
    for (const list of Object.values(err.errors)) {
      for (const item of Array.isArray(list) ? list : [list]) {
        if (typeof item === 'string' && item.trim()) texts.push(item.trim());
      }
    }
  }
  return texts;
}

// Presentation for a failed login: { message, fieldErrors }.
// Wrong phone and wrong password are indistinguishable (one generic
// message, no field error pointing at either input); a suspended account
// keeps the backend's Arabic wording when it provides one.
export function loginErrorPresentation(err, lang, fallback) {
  const msgs = messagesFor(lang);
  const loginFallback = fallback || msgs.loginFallback;

  const retryAfterSeconds = retryAfterSecondsOf(err);
  if (err?.code === 'ROLE_NOT_ALLOWED') {
    const message = lang === 'en'
      ? (err.messageEn || msgs.roleNotAllowed)
      : (isArabicText(err.message) ? err.message : msgs.roleNotAllowed);
    return { message, fieldErrors: null, retryAfterSeconds: null };
  }

  const status = typeof err?.status === 'number' ? err.status : null;
  const code = errorCodeOf(err);
  const texts = allErrorTexts(err);
  const joined = texts.join('\n');
  const kind = classify(joined, status === 401 ? null : status, code);

  if (kind === 'branchNotAssigned') {
    // Surface the backend's branch-assignment message exactly (Arabic
    // UI keeps its Arabic wording; English UI keeps its English one).
    const exact = lang !== 'en'
      ? texts.find((text) => isArabicText(text) && PATTERNS.branchNotAssigned.test(text))
      : texts.find((text) => !isArabicText(text) && PATTERNS.branchNotAssigned.test(text));
    return {
      message: exact || msgs.branchNotAssigned,
      fieldErrors: null, retryAfterSeconds: null,
    };
  }
  if (kind === 'suspended') {
    const arabic = texts.find((text) => isArabicText(text) && PATTERNS.suspended.test(text));
    return {
      message: lang !== 'en' && arabic ? arabic : msgs.suspended,
      fieldErrors: null, retryAfterSeconds: null,
    };
  }
  if (kind === 'credentials' || status === 401) {
    return { message: msgs.credentials, fieldErrors: null, retryAfterSeconds: null };
  }
  if (kind === 'network' || status === 0) {
    return { message: msgs.network, fieldErrors: null, retryAfterSeconds: null };
  }
  if (kind === 'tooManyAttempts' || status === 429) {
    return {
      message: tooManyMessage(texts[0] || '', lang, retryAfterSeconds),
      fieldErrors: null, retryAfterSeconds,
    };
  }
  if (status === 409 || kind === 'conflict' || kind === 'taken') {
    return {
      message: localizeApiMessage(texts[0] || '', lang, {
        status, code, errors: err?.errors,
      }),
      fieldErrors: localizeFieldErrors(err?.errors, lang, { retryAfterSeconds }),
      retryAfterSeconds: null,
    };
  }
  if (status === 502 || status === 503 || status === 504
    || kind === 'serviceUnavailable') {
    return {
      message: msgs.serviceUnavailable, fieldErrors: null,
      retryAfterSeconds: null,
    };
  }
  if (status >= 500 || kind === 'server') {
    return { message: msgs.server, fieldErrors: null, retryAfterSeconds: null };
  }
  if (status === 422 || (err?.errors && Object.keys(err.errors).length)) {
    return {
      message: msgs.validation,
      fieldErrors: localizeFieldErrors(err.errors, lang, { retryAfterSeconds }),
      retryAfterSeconds,
    };
  }
  if (kind === 'forbidden' || status === 403) {
    return { message: msgs.forbidden, fieldErrors: null, retryAfterSeconds: null };
  }
  const message = localizeApiMessage(texts[0] || '', lang, {
    status, code, fallback: loginFallback, errors: err?.errors,
    retryAfterSeconds,
  });
  return {
    message, fieldErrors: localizeFieldErrors(err?.errors, lang, { retryAfterSeconds }),
    retryAfterSeconds,
  };
}

// UI language outside React (the API client runs before/without hooks).
// Mirrors LanguageContext: localStorage 'yb-lang', default Arabic.
export function currentUiLang() {
  try {
    if (localStorage.getItem('yb-lang') === 'en') return 'en';
  } catch { /* storage unavailable */ }
  if (typeof document !== 'undefined' && document.documentElement.lang === 'en') return 'en';
  return 'ar';
}

// --- Mid-session account suspension -------------------------------------
// If ANY request during a session answers that the signed-in account is
// suspended / not active, the API client clears the session, redirects to
// the login page and the login page shows «تم إيقاف حسابك» (English UI:
// "Your account has been suspended") instead of a stuck screen or raw
// English text. AuthContext listens for this event to drop its user
// state (otherwise the shell would bounce #/login back to the home page),
// and the notice flag survives the redirect so Login can display it.
export const ACCOUNT_SUSPENDED_EVENT = 'yb:account-suspended';
export const ACCOUNT_SUSPENDED_NOTICE_KEY = 'yb_account_suspended_notice';

export function markAccountSuspendedNotice() {
  try { sessionStorage.setItem(ACCOUNT_SUSPENDED_NOTICE_KEY, '1'); } catch { /* storage unavailable */ }
}

export function consumeAccountSuspendedNotice() {
  try {
    const marked = sessionStorage.getItem(ACCOUNT_SUSPENDED_NOTICE_KEY) === '1';
    if (marked) sessionStorage.removeItem(ACCOUNT_SUSPENDED_NOTICE_KEY);
    return marked;
  } catch {
    return false;
  }
}

// Strict on purpose: an admin acting on ANOTHER user must never be logged
// out by a message like "user is already suspended". Detection is:
//  1. a backend machine code (account_suspended, account_not_active, …)
//     in code / error_code / error — any status; or
//  2. the exact second-person wording «تم إيقاف حسابك» — any status; or
//  3. second-person / this-account wording ("This account is not
//     active.", "Your account has been suspended", «حسابك موقوف» …)
//     in message or field errors with status 401/403.
const SUSPENDED_SESSION_EXACT_RE = /تم إيقاف حسابك/i;
const SUSPENDED_SESSION_RE =
  /this account is not active|your account (is|has been) (suspended|disabled|blocked|deactivated|inactive)|account (is|has been) suspended|account suspended|هذا الحساب (موقوف|غير مفعّل|غير مفعل|معطّل|محظور)|حسابك (موقوف|غير مفعّل|غير مفعل|بانتظار|معطّل|محظور)/i;

export function isAccountSuspendedError({ status, code, message, errors } = {}) {
  const normalizedCode = typeof code === 'string' ? code.trim().toLowerCase() : '';
  if (SUSPENDED_CODES.has(normalizedCode)) return true;
  const texts = [];
  if (typeof message === 'string' && message.trim()) texts.push(message.trim());
  if (errors && typeof errors === 'object') {
    for (const list of Object.values(errors)) {
      for (const item of Array.isArray(list) ? list : [list]) {
        if (typeof item === 'string' && item.trim()) texts.push(item.trim());
      }
    }
  }
  if (texts.some((text) => SUSPENDED_SESSION_EXACT_RE.test(text))) return true;
  if (status !== 401 && status !== 403) return false;
  return texts.some((text) => SUSPENDED_SESSION_RE.test(text));
}

// --- Mid-session branch-assignment loss ----------------------------------
// Staff except the admin may only work while assigned to a branch. If a
// signed-in staff account loses its branch, the backend signals it on
// the next request; the API client then ends the session and the login
// page shows the backend's plain message (stored in the notice below)
// instead of a stuck screen or a generic error. Strict like the
// suspension detector: only 401/403 with a known machine code or
// second-person wording counts, so an admin acting on ANOTHER user
// (e.g. a 422 «الموظف غير مرتبط بفرع») is never logged out by it.
export const BRANCH_NOT_ASSIGNED_EVENT = 'yb:branch-not-assigned';
export const BRANCH_NOT_ASSIGNED_NOTICE_KEY = 'yb_branch_not_assigned_notice';

export function markBranchNotAssignedNotice(message) {
  try {
    sessionStorage.setItem(
      BRANCH_NOT_ASSIGNED_NOTICE_KEY,
      typeof message === 'string' && message.trim() ? message.trim() : '1',
    );
  } catch { /* storage unavailable */ }
}

export function consumeBranchNotAssignedNotice() {
  try {
    const marked = sessionStorage.getItem(BRANCH_NOT_ASSIGNED_NOTICE_KEY);
    if (marked) sessionStorage.removeItem(BRANCH_NOT_ASSIGNED_NOTICE_KEY);
    return marked || null;
  } catch {
    return null;
  }
}

const BRANCH_NOT_ASSIGNED_SESSION_RE =
  /your account[^.]*(not assigned to|no branch)|you are not assigned to (a |any )?branch|حسابك غير مرتبط بفرع|لم يعد حسابك مرتبطاً بفرع|تم إلغاء ربط حسابك بفرع/i;

export function isBranchNotAssignedError({ status, code, message, errors } = {}) {
  if (status !== 401 && status !== 403) return false;
  const normalizedCode = typeof code === 'string' ? code.trim().toLowerCase() : '';
  if (BRANCH_NOT_ASSIGNED_CODES.has(normalizedCode)) return true;
  const texts = [];
  if (typeof message === 'string' && message.trim()) texts.push(message.trim());
  if (errors && typeof errors === 'object') {
    for (const list of Object.values(errors)) {
      for (const item of Array.isArray(list) ? list : [list]) {
        if (typeof item === 'string' && item.trim()) texts.push(item.trim());
      }
    }
  }
  return texts.some((text) => BRANCH_NOT_ASSIGNED_SESSION_RE.test(text));
}
