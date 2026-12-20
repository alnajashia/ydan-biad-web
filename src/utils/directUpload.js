// Direct-to-Cloudflare-R2 presigned PUT uploader.
// 1. Asks the CranL backend (POST /uploads/presign) for a 10-minute signed PUT URL.
// 2. Uploads the image bytes directly from the browser to Cloudflare R2
//    (zero image traffic through CranL).
// 3. Returns the R2 object key (`identity/YYYY/MM/<uuid>.<ext>`) to submit in JSON.
// 4. Gracefully returns `null` if the backend has direct upload disabled
//    (e.g. local dev with UPLOADS_DISK=public), so callers fall back to FormData.
//
// Error clarity (Ahmed, 2026-12-20): size/type are checked BEFORE any
// upload, and every failure names the identity photo side (front/back)
// and the next step in plain Arabic — never a storage/status detail.
// Failures carry `errors: { [field]: [message] }` so the calling form
// shows them inline under the correct photo field.
import { currentUiLang, fieldLabel } from './apiErrors';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
// Backend identity-image rule: at most 5 MB, png/jpg/jpeg/webp.
export const IDENTITY_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const IDENTITY_IMAGE_MAX_MB = 5;

function normalizeMime(file) {
  if (file?.type && ALLOWED_TYPES.has(file.type.toLowerCase())) {
    return file.type.toLowerCase();
  }
  // Some browsers report an empty type; fall back to the extension.
  // An unsupported file (GIF, PDF, HEIC…) is NOT silently relabelled
  // as JPEG — it is rejected with a clear message instead.
  const name = (file?.name || '').toLowerCase();
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  return null;
}

function sizeText(bytes, lang) {
  const mb = bytes / (1024 * 1024);
  const value = mb >= 10 ? String(Math.round(mb)) : String(Math.round(mb * 10) / 10);
  return lang === 'en' ? `${value} MB` : `${value} ميغابايت`;
}

function uploadError(status, field, message) {
  const err = new Error(message);
  err.status = status;
  err.errors = { [field]: [message] };
  return err;
}

function labelFor(field, lang) {
  return fieldLabel(field, lang)
    || (lang === 'en' ? 'Identity photo' : 'صورة الهوية');
}

// Throws a field-named, actionable error when the picked file cannot
// be an identity photo. Returns the normalized MIME type when valid.
export function validateIdentityFile(file, field = 'identity_front_image') {
  const lang = currentUiLang();
  const label = labelFor(field, lang);
  const contentType = normalizeMime(file);
  if (!contentType) {
    throw uploadError(415, field, lang === 'en'
      ? `The format of “${label}” is not supported — choose a JPG, PNG or WebP image, then try again.`
      : `صيغة «${label}» غير مدعومة — اختر صورة بصيغة JPG أو PNG أو WebP ثم حاول مرة أخرى.`);
  }
  if (file.size > IDENTITY_IMAGE_MAX_BYTES) {
    throw uploadError(413, field, lang === 'en'
      ? `“${label}” is too large (${sizeText(file.size, lang)}) — choose an image no larger than ${IDENTITY_IMAGE_MAX_MB} MB, then try again.`
      : `«${label}» كبيرة جداً (حجمها ${sizeText(file.size, lang)}) — اختر صورة لا يتجاوز حجمها ${IDENTITY_IMAGE_MAX_MB} ميغابايت ثم حاول مرة أخرى.`);
  }
  return contentType;
}

export async function uploadIdentityDirect(file, apiFn, field = 'identity_front_image') {
  if (!file) return null;
  const lang = currentUiLang();
  const label = labelFor(field, lang);
  const contentType = validateIdentityFile(file, field);

  let presign;
  try {
    presign = await apiFn('/uploads/presign', {
      method: 'POST',
      body: {
        content_type: contentType,
        file_size: file.size || 1,
      },
    });
  } catch (err) {
    // 400 = backend running with UPLOADS_DISK=public; fall back to multipart FormData.
    if (err?.status === 400 || err?.status === 404) return null;
    // Presign validation speaks of file_size/content_type; the user
    // picked a photo side, so name that side and the fix instead.
    if (err?.status === 413 || err?.errors?.file_size) {
      throw uploadError(413, field, lang === 'en'
        ? `“${label}” is too large — choose an image no larger than ${IDENTITY_IMAGE_MAX_MB} MB, then try again.`
        : `«${label}» كبيرة جداً — اختر صورة لا يتجاوز حجمها ${IDENTITY_IMAGE_MAX_MB} ميغابايت ثم حاول مرة أخرى.`);
    }
    if (err?.status === 415 || err?.errors?.content_type) {
      throw uploadError(415, field, lang === 'en'
        ? `The format of “${label}” is not supported — choose a JPG, PNG or WebP image, then try again.`
        : `صيغة «${label}» غير مدعومة — اختر صورة بصيغة JPG أو PNG أو WebP ثم حاول مرة أخرى.`);
    }
    if (err?.status === 429) throw err; // already states the wait
    const detail = typeof err?.message === 'string' ? err.message.trim() : '';
    throw uploadError(err?.status || 0, field, detail && !detail.includes(label)
      ? `${label}: ${detail}`
      : (detail || (lang === 'en'
        ? `Could not upload “${label}” — check your connection and try again.`
        : `تعذر رفع «${label}» — تحقق من الاتصال وحاول مرة أخرى.`)));
  }

  if (!presign?.direct_upload || !presign?.upload_url || !presign?.path) {
    return null;
  }

  const headers = { ...(presign.headers || {}), 'Content-Type': contentType };
  let putRes;
  try {
    putRes = await fetch(presign.upload_url, {
      method: presign.method || 'PUT',
      headers,
      body: file,
    });
  } catch {
    throw uploadError(0, field, lang === 'en'
      ? `Could not upload “${label}” — check your connection and try again.`
      : `تعذر رفع «${label}» — تحقق من الاتصال وحاول مرة أخرى.`);
  }

  if (!putRes.ok) {
    if (putRes.status === 413) {
      throw uploadError(413, field, lang === 'en'
        ? `“${label}” is too large — choose an image no larger than ${IDENTITY_IMAGE_MAX_MB} MB, then try again.`
        : `«${label}» كبيرة جداً — اختر صورة لا يتجاوز حجمها ${IDENTITY_IMAGE_MAX_MB} ميغابايت ثم حاول مرة أخرى.`);
    }
    if (putRes.status === 415) {
      throw uploadError(415, field, lang === 'en'
        ? `The format of “${label}” is not supported — choose a JPG, PNG or WebP image, then try again.`
        : `صيغة «${label}» غير مدعومة — اختر صورة بصيغة JPG أو PNG أو WebP ثم حاول مرة أخرى.`);
    }
    // Expired link / storage refusal: no technical detail for the user,
    // just the photo side and what to do.
    throw uploadError(putRes.status, field, lang === 'en'
      ? `Could not upload “${label}” — try again, and if it keeps failing choose the image again.`
      : `تعذر رفع «${label}» — حاول مرة أخرى، وإن تكرر الخطأ اختر الصورة من جديد.`);
  }

  return presign.path;
}

/**
 * Uploads front and/or back identity images to Cloudflare R2 in parallel.
 * Returns { direct: true, frontPath, backPath } on success, or { direct: false }
 * when direct upload is disabled and the caller should fall back to FormData.
 * Validation runs for BOTH sides first, so an oversize back photo is
 * reported before the front one is uploaded.
 */
export async function uploadIdentityPairDirect({ front, back }, apiFn) {
  if (front) validateIdentityFile(front, 'identity_front_image');
  if (back) validateIdentityFile(back, 'identity_back_image');
  const [frontPath, backPath] = await Promise.all([
    front ? uploadIdentityDirect(front, apiFn, 'identity_front_image') : Promise.resolve(null),
    back ? uploadIdentityDirect(back, apiFn, 'identity_back_image') : Promise.resolve(null),
  ]);

  if ((front && !frontPath) || (back && !backPath)) {
    return { direct: false, frontPath: null, backPath: null };
  }

  return { direct: true, frontPath, backPath };
}
