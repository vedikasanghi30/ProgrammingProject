// Thin wrapper around fetch for the JSON API.
export class ApiError extends Error {
  constructor(status, body) {
    super(body.error || 'Request failed');
    this.status = status;
    this.errors = body.errors || null; // field -> message (validation)
  }
}

async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  schema: () => request('GET', '/api/schema'),
  list: (key) => request('GET', `/api/${key}`),
  create: (key, body) => request('POST', `/api/${key}`, body),
  update: (key, id, body) => request('PUT', `/api/${key}/${id}`, body),
  remove: (key, id) => request('DELETE', `/api/${key}/${id}`),
};

export const ai = {
  status: () => request('GET', '/api/ai/status'),
  summary: (customer_id) => request('POST', '/api/ai/summary', { customer_id }),
  draft: (body) => request('POST', '/api/ai/draft', body),
  ask: (body) => request('POST', '/api/ai/ask', body),
};
