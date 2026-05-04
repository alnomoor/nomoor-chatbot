// ============================================
//  utils/conversationApi.js
//  وسيط REST مع الباك-إند للمحادثة + السلة + الطلب
// ============================================

const handle = async (r) => {
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(data?.error || `HTTP ${r.status}`);
    err.status = r.status;
    err.data = data;
    throw err;
  }
  return data;
};

export const fetchConversation = async (sid) => {
  const r = await fetch(`/api/public/conversation/${encodeURIComponent(sid)}`);
  return handle(r);
};

export const appendMessages = async (sid, messages) => {
  const r = await fetch(`/api/public/conversation/${encodeURIComponent(sid)}/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  });
  return handle(r);
};

export const cartAction = async (sid, action, productId, qty = 1) => {
  const r = await fetch(`/api/public/conversation/${encodeURIComponent(sid)}/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, productId, qty }),
  });
  return handle(r);
};

export const placeOrder = async (sid, customer, note) => {
  const r = await fetch(`/api/public/conversation/${encodeURIComponent(sid)}/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer, note }),
  });
  return handle(r);
};

export const updateCustomer = async (sid, customer) => {
  const r = await fetch(`/api/public/conversation/${encodeURIComponent(sid)}/customer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer }),
  });
  return handle(r);
};
