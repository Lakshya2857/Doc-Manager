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

export async function uploadDocument(personId, { file, category, title }) {
  if (file && file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File size must be under 20 MB.');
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
      throw new Error(cldData.error?.message || 'Cloudinary upload failed');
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
