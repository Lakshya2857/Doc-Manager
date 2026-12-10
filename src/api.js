const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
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

export function uploadDocument(personId, { file, category, title }) {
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
