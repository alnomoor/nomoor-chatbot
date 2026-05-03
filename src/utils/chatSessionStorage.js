// ============================================
//  utils/chatSessionStorage.js
//  حفظ واسترجاع محادثة الزبون (نفس الجهاز/المتصفح) ليبقى السياق للبوت
// ============================================

const STORAGE_VERSION = 1;
const MAX_STORED_MESSAGES = 120;

export const makeChatStorageKey = (config) => {
  const bot = encodeURIComponent(String(config?.botName || "nomoor").slice(0, 80));
  const store = encodeURIComponent(String(config?.storeName || "").slice(0, 80));
  return `nomoor_chat_v${STORAGE_VERSION}_${bot}_${store}`;
};

/** يعيد ربط بطاقات المنتج بكتالوج حديث حسب id */
export const rehydrateMessagesFromCatalog = (storedMessages, catalog) => {
  const byId = new Map((catalog || []).map((p) => [String(p.id), p]));
  const out = [];
  for (const m of storedMessages || []) {
    if (!m || (m.role !== "user" && m.role !== "bot")) continue;
    const products = Array.isArray(m.products)
      ? m.products
          .map((p) => (p != null && p.id != null ? byId.get(String(p.id)) || null : null))
          .filter(Boolean)
      : [];
    out.push({ role: m.role, text: String(m.text || ""), products });
  }
  return out;
};

export const parseStoredChat = (jsonStr, catalog) => {
  try {
    const o = JSON.parse(jsonStr);
    const raw = o?.messages;
    if (!Array.isArray(raw) || raw.length === 0) return null;
    const hydrated = rehydrateMessagesFromCatalog(raw, catalog);
    return hydrated.length ? hydrated.slice(-MAX_STORED_MESSAGES) : null;
  } catch {
    return null;
  }
};

export const saveChatToStorage = (storageKey, messages) => {
  if (!storageKey || !Array.isArray(messages) || !messages.length) return;
  const trimmed = messages.slice(-MAX_STORED_MESSAGES);
  const payload = JSON.stringify({
    v: STORAGE_VERSION,
    savedAt: Date.now(),
    messages: trimmed,
  });
  try {
    localStorage.setItem(storageKey, payload);
  } catch (e) {
    console.warn("chatSessionStorage: save failed", e?.message || e);
  }
};

export const clearStoredChat = (storageKey) => {
  if (!storageKey) return;
  try {
    localStorage.removeItem(storageKey);
  } catch (_) {}
};
