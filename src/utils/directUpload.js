// Direct-to-Cloudflare-R2 presigned PUT uploader.
// 1. Asks the CranL backend (POST /uploads/presign) for a 10-minute signed PUT URL.
// 2. Uploads the image bytes directly from the browser to Cloudflare R2
//    (zero image traffic through CranL).
// 3. Returns the R2 object key (`identity/YYYY/MM/<uuid>.<ext>`) to submit in JSON.
// 4. Gracefully returns `null` if the backend has direct upload disabled
//    (e.g. local dev with UPLOADS_DISK=public), so callers fall back to FormData.

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function normalizeMime(file) {
  if (file?.type && ALLOWED_TYPES.has(file.type.toLowerCase())) {
    return file.type.toLowerCase();
  }
  const name = (file?.name || '').toLowerCase();
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function uploadIdentityDirect(file, apiFn) {
  if (!file) return null;
  const contentType = normalizeMime(file);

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
    throw err;
  }

  if (!presign?.direct_upload || !presign?.upload_url || !presign?.path) {
    return null;
  }

  const headers = { ...(presign.headers || {}), 'Content-Type': contentType };
  const putRes = await fetch(presign.upload_url, {
    method: presign.method || 'PUT',
    headers,
    body: file,
  });

  if (!putRes.ok) {
    throw new Error(`فشل رفع الصورة مباشرة إلى التخزين السحابي (${putRes.status})`);
  }

  return presign.path;
}

/**
 * Uploads front and/or back identity images to Cloudflare R2 in parallel.
 * Returns { direct: true, frontPath, backPath } on success, or { direct: false }
 * when direct upload is disabled and the caller should fall back to FormData.
 */
export async function uploadIdentityPairDirect({ front, back }, apiFn) {
  const [frontPath, backPath] = await Promise.all([
    front ? uploadIdentityDirect(front, apiFn) : Promise.resolve(null),
    back ? uploadIdentityDirect(back, apiFn) : Promise.resolve(null),
  ]);

  if ((front && !frontPath) || (back && !backPath)) {
    return { direct: false, frontPath: null, backPath: null };
  }

  return { direct: true, frontPath, backPath };
}
