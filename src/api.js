const API_BASE = '/api';
const SESSION_TOKEN_KEY = 'doc_session_token';

let authToken = sessionStorage.getItem(SESSION_TOKEN_KEY) || '';

export function setAuthToken(token) {
  authToken = token || '';
  if (authToken) {
    sessionStorage.setItem(SESSION_TOKEN_KEY, authToken);
  } else {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
  }
}

export function getAuthToken() {
  return authToken;
}

export function getDocumentFileUrl(doc, download = false) {
  const base = doc.fileUrl || `/api/documents/${doc._id}/file`;
  if (base.startsWith('http')) {
    return base;
  }
  const params = new URLSearchParams();
  if (authToken) params.set('token', authToken);
  if (download) params.set('download', '1');
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!res.ok) {
    const fallbackMessage =
      res.status === 413
        ? 'File is too large for server upload (max 20 MB).'
        : `Request failed (${res.status})`;
    const err = new Error(data.error || fallbackMessage);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function checkEmail(email) {
  return request('/auth/check-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
}

export function registerAccount(email, password) {
  return request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export function loginAccount(email, password) {
  return request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export function getPeople(q = '') {
  const query = q ? `?q=${encodeURIComponent(q)}` : '';
  return request(`/people${query}`);
}

export function addPerson(name) {
  return request('/people', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

export function getPersonDetails(id) {
  return request(`/people/${id}`);
}

export function deletePerson(id) {
  return request(`/people/${id}`, { method: 'DELETE' });
}

export function renamePerson(id, name) {
  return request(`/people/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

export function addPersonSection(personId, name) {
  return request(`/people/${personId}/sections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

export function deletePersonSection(personId, name) {
  return request(
    `/people/${personId}/sections?name=${encodeURIComponent(name)}`,
    { method: 'DELETE' }
  );
}

export function renamePersonSection(personId, oldName, newName) {
  return request(`/people/${personId}/sections`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldName, newName }),
  });
}

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const CLOUDINARY_SAFE_LIMIT = 9 * 1024 * 1024;
const CHUNK_SIZE = 2 * 1024 * 1024;

async function uploadChunkedDocument(personId, { file, category, title }) {
  const uploadId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const chunkCount = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));

  let nextIndex = 0;
  const workers = Math.min(2, chunkCount);
  const runWorker = async () => {
    while (nextIndex < chunkCount) {
      const idx = nextIndex;
      nextIndex += 1;
      const slice = file.slice(idx * CHUNK_SIZE, (idx + 1) * CHUNK_SIZE);
      const fd = new FormData();
      fd.append('uploadId', uploadId);
      fd.append('index', String(idx));
      fd.append('chunk', slice, `chunk_${idx}`);
      await request(`/people/${personId}/documents/chunk`, {
        method: 'POST',
        body: fd,
      });
    }
  };
  await Promise.all(Array.from({ length: workers }, runWorker));

  return request(`/people/${personId}/documents/complete-chunks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uploadId,
      chunkCount,
      category,
      title,
      mimeType: file.type || 'application/octet-stream',
      originalName: file.name || title,
    }),
  });
}

export async function assembleChunkedDocumentBlobUrl(doc) {
  const total = doc.chunkCount || 0;
  if (!total) throw new Error('Chunked document has no chunks');
  const buffers = new Array(total);
  let nextIdx = 0;
  const workers = Math.min(3, total);

  const runWorker = async () => {
    while (nextIdx < total) {
      const idx = nextIdx;
      nextIdx += 1;
      const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
      const res = await fetch(`${API_BASE}/documents/${doc._id}/chunk/${idx}`, {
        headers,
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch chunk ${idx + 1}/${total}`);
      }
      buffers[idx] = await res.arrayBuffer();
    }
  };
  await Promise.all(Array.from({ length: workers }, runWorker));

  const blob = new Blob(buffers, {
    type: doc.mimeType || 'application/octet-stream',
  });
  return URL.createObjectURL(blob);
}

export async function downloadDocumentFile(doc) {
  if (doc.isChunked) {
    const url = await assembleChunkedDocumentBlobUrl(doc);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.originalName || doc.title || 'document';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }
  const href = getDocumentFileUrl(doc, true);
  const a = document.createElement('a');
  a.href = href;
  a.download = doc.originalName || doc.title || 'document';
  a.target = '_blank';
  a.rel = 'noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function uploadDocument(personId, { file, category, title }) {
  if (file && file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File size must be under 20 MB.');
  }

  // Files > 9 MB (or > 4 MB when Cloudinary disabled) use 2 MB chunked upload
  if (file && file.size > CLOUDINARY_SAFE_LIMIT) {
    return uploadChunkedDocument(personId, { file, category, title });
  }

  const sig = await request(`/people/${personId}/documents/signature`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });

  if (sig && sig.enabled) {
    const cldForm = new FormData();
    cldForm.append('file', file);
    cldForm.append('api_key', sig.apiKey);
    cldForm.append('timestamp', String(sig.timestamp));
    cldForm.append('signature', sig.signature);
    cldForm.append('folder', sig.folder);

    const cldRes = await fetch(
      `https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`,
      { method: 'POST', body: cldForm }
    );
    const cldData = await cldRes.json().catch(() => ({}));
    if (!cldRes.ok) {
      const msg = cldData.error?.message || 'Cloudinary upload failed';
      if (msg.toLowerCase().includes('too large')) {
        return uploadChunkedDocument(personId, { file, category, title });
      }
      throw new Error(msg);
    }

    return request(`/people/${personId}/documents/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category,
        title,
        fileUrl: cldData.secure_url,
        cloudinaryPublicId: cldData.public_id,
        cloudinaryResourceType: cldData.resource_type || 'image',
        mimeType: file.type || 'application/octet-stream',
        originalName: file.name || title,
      }),
    });
  }

  if (file && file.size > 3.5 * 1024 * 1024) {
    return uploadChunkedDocument(personId, { file, category, title });
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', category);
  if (title) formData.append('title', title);
  return request(`/people/${personId}/documents`, {
    method: 'POST',
    body: formData,
  });
}

export function deleteDocument(docId) {
  return request(`/documents/${docId}`, { method: 'DELETE' });
}

export function renameDocument(docId, title) {
  return request(`/documents/${docId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
}

export function searchAllDocuments(q) {
  return request(`/documents/search?q=${encodeURIComponent(q)}`);
}
