const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000";

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Request failed: ${res.status}`);
  }
  return res.json();
}

export const api = {
  // auth
  register: (email, password, full_name) =>
    request("/auth/register", { method: "POST", body: JSON.stringify({ email, password, full_name }) }),
  login: (email, password) =>
    request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => request("/auth/me"),

  // parcels
  listParcels: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/parcels${qs ? `?${qs}` : ""}`);
  },
  getMapGeoJSON: (includePending = false) =>
    request(`/parcels/map${includePending ? "?include_pending=true" : ""}`),
  getParcel: (id) => request(`/parcels/${id}`),
  createParcel: (payload) => request("/parcels", { method: "POST", body: JSON.stringify(payload) }),
  updateAcquisitionStatus: (id, status) =>
    request(`/parcels/${id}/acquisition-status`, { method: "PATCH", body: JSON.stringify({ status }) }),

  // admin review
  listPending: () => request("/parcels/pending"),
  verifyParcel: (id, approve, rejection_reason) =>
    request(`/parcels/${id}/verify`, { method: "POST", body: JSON.stringify({ approve, rejection_reason }) }),

  // notes
  addNote: (id, body) => request(`/parcels/${id}/notes`, { method: "POST", body: JSON.stringify({ body }) }),
  listNotes: (id) => request(`/parcels/${id}/notes`),

  // attachments (multipart, so bypass the JSON request() helper)
  uploadAttachment: async (id, file) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_BASE}/parcels/${id}/attachments`, {
      method: "POST",
      headers: { ...authHeaders() },
      body: form,
    });
    if (!res.ok) throw new Error("Upload failed");
    return res.json();
  },
  listAttachments: (id) => request(`/parcels/${id}/attachments`),
};
