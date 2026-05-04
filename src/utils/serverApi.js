// ============================================
//  utils/serverApi.js
//  وسيط REST مع الباك-إند (admin + public bootstrap)
// ============================================

const TOKEN_KEY = 'nomoor_admin_token_v1';

export const getAdminToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};

export const setAdminToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* */
  }
};

const adminHeaders = () => {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const handle = async (r) => {
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(data?.error?.message || data?.error || `HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  return data;
};

// ─── Public ───
export const fetchBootstrap = async () => {
  const r = await fetch('/api/public/chat-bootstrap');
  return handle(r);
};

// ─── Admin ───
export const adminLogin = async ({ email, password }) => {
  const r = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await handle(r);
  if (data.token) setAdminToken(data.token);
  return data;
};

export const adminLogout = async () => {
  try {
    await fetch('/api/admin/logout', { method: 'POST', headers: adminHeaders() });
  } catch {
    /* */
  }
  setAdminToken('');
};

export const fetchAdminState = async () => {
  const r = await fetch('/api/admin/state', { headers: adminHeaders() });
  return handle(r);
};

export const saveAdminProducts = async (products) => {
  const r = await fetch('/api/admin/products', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ products }),
  });
  return handle(r);
};

export const saveAdminTraining = async (training) => {
  const r = await fetch('/api/admin/training', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ training }),
  });
  return handle(r);
};

export const saveAdminConfig = async (config) => {
  const r = await fetch('/api/admin/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ config }),
  });
  return handle(r);
};

export const reindexAdminProducts = async () => {
  const r = await fetch('/api/admin/reindex', {
    method: 'POST',
    headers: adminHeaders(),
  });
  return handle(r);
};

export const fetchAdminOrders = async () => {
  const r = await fetch('/api/admin/orders', { headers: adminHeaders() });
  return handle(r);
};

export const updateAdminOrderStatus = async (id, status) => {
  const r = await fetch(`/api/admin/orders/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ status }),
  });
  return handle(r);
};

export const fetchAdminConversations = async () => {
  const r = await fetch('/api/admin/conversations', { headers: adminHeaders() });
  return handle(r);
};
