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
// Login anti-enumeration: a wrong phone OR a wrong password always shows
// ONE generic message that never reveals which of the two was wrong. A
// suspended/inactive account (only reachable with correct credentials)
// says the account is suspended, preferring the backend's Arabic wording.

export const API_ERROR_MESSAGES = {
  ar: {
    credentials: 'رقم الهاتف أو كلمة المرور غير صحيحة',
    suspended: 'حسابك موقوف، تواصل مع مدير النظام',
    suspendedSession: 'تم إيقاف حسابك',
    network: 'تعذر الاتصال بالخادم. تحقق من الشبكة وحاول مرة أخرى.',
    validation: 'تحقق من البيانات المدخلة وحاول مرة أخرى',
    required: 'هذا الحقل مطلوب',
    phoneRequired: 'رقم الهاتف مطلوب',
    passwordRequired: 'كلمة المرور مطلوبة',
    invalidValue: 'قيمة غير صحيحة، تحقق من الإدخال',
    taken: 'هذه القيمة مستخدمة مسبقاً',
    tooManyAttempts: 'محاولات كثيرة، حاول مرة أخرى بعد قليل',
    sessionExpired: 'انتهت الجلسة، سجّل الدخول مجدداً',
    forbidden: 'غير مصرّح لك بتنفيذ هذا الإجراء',
    notFound: 'العنصر المطلوب غير موجود',
    server: 'حدث خطأ في الخادم، حاول مرة أخرى لاحقاً',
    generic: 'حدث خطأ، حاول مرة أخرى',
    loginFallback: 'تعذر تسجيل الدخول',
    roleNotAllowed: 'هذا الحساب غير مصرّح له باستخدام هذه اللوحة.',
  },
  en: {
    credentials: 'Phone number or password is incorrect',
    suspended: 'Your account is suspended. Contact the system administrator.',
    suspendedSession: 'Your account has been suspended',
    network: 'Could not connect to the server. Check your network and try again.',
    validation: 'Check the entered data and try again',
    required: 'This field is required',
    phoneRequired: 'Phone number is required',
    passwordRequired: 'Password is required',
    invalidValue: 'Invalid value, please check your input',
    taken: 'This value is already in use',
    tooManyAttempts: 'Too many attempts, please try again shortly',
    sessionExpired: 'Session expired, please sign in again',
    forbidden: 'You are not authorized to perform this action',
    notFound: 'The requested item was not found',
    server: 'A server error occurred, please try again later',
    generic: 'An error occurred, please try again',
    loginFallback: 'Unable to sign in',
    roleNotAllowed: 'This account is not authorized to use this console.',
  },
};

const ARABIC_RE = /[؀-ۿ]/;

export function isArabicText(text) {
  return typeof text === 'string' && ARABIC_RE.test(text);
}

const CREDENTIALS_CODES = new Set([
  'invalid_credentials', 'credentials_incorrect', 'wrong_credentials',
  'invalid_password', 'wrong_password', 'phone_not_found', 'user_not_found',
  'account_not_found', 'invalid_login',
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
  taken: /has already been taken|already (exists|taken|in use)|مستخدمة? مسبقاً|موجود مسبقاً/i,
  invalidValue: /must be|is invalid|invalid format|does not match the format|يجب أن/i,
};

function classify(text, status, code) {
  const normalizedCode = typeof code === 'string' ? code.trim().toLowerCase() : '';
  if (CREDENTIALS_CODES.has(normalizedCode)) return 'credentials';
  if (SUSPENDED_CODES.has(normalizedCode)) return 'suspended';
  if (normalizedCode === 'too_many_attempts' || normalizedCode === 'throttled') return 'tooManyAttempts';
  if (normalizedCode === 'network_error' || status === 0) return 'network';
  const value = typeof text === 'string' ? text : '';
  // Suspended before credentials: it is only revealed after the backend
  // has accepted the credentials, and its wording must win if both appear.
  for (const kind of ['suspended', 'credentials', 'network', 'tooManyAttempts',
    'sessionExpired', 'forbidden', 'validation', 'taken', 'required',
    'invalidValue', 'server', 'notFound']) {
    if (value && PATTERNS[kind].test(value)) return kind;
  }
  if (status === 401) return 'sessionExpired';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 422) return 'validation';
  if (status === 429) return 'tooManyAttempts';
  if (status >= 500) return 'server';
  return null;
}

function messagesFor(lang) {
  return API_ERROR_MESSAGES[lang === 'en' ? 'en' : 'ar'];
}

// Localize one backend message for display. `fallback` is used (already
// localized by the caller) when nothing better can be derived.
export function localizeApiMessage(message, lang, { status, code, fallback } = {}) {
  const msgs = messagesFor(lang);
  const text = typeof message === 'string' ? message.trim() : '';
  const kind = classify(text, status, code);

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
  if (kind && msgs[kind]) return msgs[kind];
  return fallback || msgs.generic;
}

// Localize a Laravel-style { field: [messages] } errors object.
export function localizeFieldErrors(errors, lang) {
  if (!errors || typeof errors !== 'object') return null;
  const msgs = messagesFor(lang);
  const out = {};
  for (const [field, list] of Object.entries(errors)) {
    const items = Array.isArray(list) ? list : [list];
    out[field] = items.map((item) => {
      const text = typeof item === 'string' ? item.trim() : '';
      const kind = classify(text);
      if (kind === 'credentials') return msgs.credentials;
      if (kind === 'suspended') {
        return lang !== 'en' && isArabicText(text) ? text : msgs.suspended;
      }
      if (lang === 'en') return text || msgs.invalidValue;
      if (isArabicText(text)) return text;
      if (kind === 'required') {
        if (field === 'phone') return msgs.phoneRequired;
        if (field === 'password') return msgs.passwordRequired;
        return msgs.required;
      }
      if (kind && msgs[kind]) return msgs[kind];
      return msgs.invalidValue;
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

  if (err?.code === 'ROLE_NOT_ALLOWED') {
    const message = lang === 'en'
      ? (err.messageEn || msgs.roleNotAllowed)
      : (isArabicText(err.message) ? err.message : msgs.roleNotAllowed);
    return { message, fieldErrors: null };
  }

  const status = typeof err?.status === 'number' ? err.status : null;
  const code = errorCodeOf(err);
  const texts = allErrorTexts(err);
  const joined = texts.join('\n');
  const kind = classify(joined, status === 401 ? null : status, code);

  if (kind === 'suspended') {
    const arabic = texts.find((text) => isArabicText(text) && PATTERNS.suspended.test(text));
    return {
      message: lang !== 'en' && arabic ? arabic : msgs.suspended,
      fieldErrors: null,
    };
  }
  if (kind === 'credentials' || status === 401) {
    return { message: msgs.credentials, fieldErrors: null };
  }
  if (kind === 'network' || status === 0) {
    return { message: msgs.network, fieldErrors: null };
  }
  if (kind === 'tooManyAttempts' || status === 429) {
    return { message: msgs.tooManyAttempts, fieldErrors: null };
  }
  if (status >= 500 || kind === 'server') {
    return { message: msgs.server, fieldErrors: null };
  }
  if (status === 422 || (err?.errors && Object.keys(err.errors).length)) {
    return {
      message: msgs.validation,
      fieldErrors: localizeFieldErrors(err.errors, lang),
    };
  }
  if (kind === 'forbidden' || status === 403) {
    return { message: msgs.forbidden, fieldErrors: null };
  }
  const message = localizeApiMessage(texts[0] || '', lang, {
    status, code, fallback: loginFallback,
  });
  return { message, fieldErrors: localizeFieldErrors(err?.errors, lang) };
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
