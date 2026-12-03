// Thin client for the backend. The browser only talks to /api/*; it never sees the Gemini key.

function sessionId() {
  const KEY = "cosine-session-id";
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return (window.__cosineSession ??= crypto.randomUUID());
  }
}

async function request(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { "content-type": "application/json", "x-session-id": sessionId(), ...options.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

export const api = {
  health: () => request("/api/health"),
  list: () => request("/api/texts"),
  add: (texts) => request("/api/texts", { method: "POST", body: JSON.stringify({ texts }) }),
  remove: (id) => request(`/api/texts?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
  clear: () => request("/api/texts", { method: "DELETE" }),
  pairs: () => request("/api/similarity"),
  compare: (a, b) => request(`/api/similarity?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`),
};
