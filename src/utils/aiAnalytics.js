// ============================================
//  utils/aiAnalytics.js
//  تسجيل وتحليل أداء المحادثة + تنبيهات للمسؤول
// ============================================

const KEY_EVENTS = "nmoor_ai_events_v1";
const KEY_ALERTS = "nmoor_ai_alerts_v1";
const MAX_EVENTS = 400;
const MAX_ALERTS = 60;

const safeParse = (raw, fallback) => {
  try {
    return JSON.parse(raw) || fallback;
  } catch {
    return fallback;
  }
};

const emit = (name, detail) => {
  try {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  } catch {
    /* SSR */
  }
};

export const getChatEvents = () => safeParse(localStorage.getItem(KEY_EVENTS), []);

export const getAdminAlerts = () => safeParse(localStorage.getItem(KEY_ALERTS), []);

export const logAiChatTurn = (record) => {
  try {
    const events = getChatEvents();
    events.push({ ...record, t: Date.now() });
    while (events.length > MAX_EVENTS) events.shift();
    localStorage.setItem(KEY_EVENTS, JSON.stringify(events));
    emit("nm-ai-analytics");
  } catch {
    /* private mode */
  }
};

export const pushAdminAlert = ({ type, title, detail, userMsg }) => {
  try {
    const alerts = getAdminAlerts();
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    alerts.push({
      id,
      type: type || "info",
      title: title || "تنبيه",
      detail: detail || "",
      userMsg: userMsg || "",
      t: Date.now(),
      read: false,
    });
    while (alerts.length > MAX_ALERTS) alerts.shift();
    localStorage.setItem(KEY_ALERTS, JSON.stringify(alerts));
    emit("nm-ai-alert", { id });
    emit("nm-ai-analytics");
  } catch {
    /* */
  }
};

export const dismissAdminAlert = (id) => {
  try {
    const alerts = getAdminAlerts().filter((a) => a.id !== id);
    localStorage.setItem(KEY_ALERTS, JSON.stringify(alerts));
    emit("nm-ai-analytics");
  } catch {
    /* */
  }
};

export const clearAllAdminAlerts = () => {
  try {
    localStorage.setItem(KEY_ALERTS, "[]");
    emit("nm-ai-analytics");
  } catch {
    /* */
  }
};

export const getUnreadAlertCount = () => getAdminAlerts().filter((a) => !a.read).length;

/** ملخص آخر N حدث للوحة التحكم */
export const getAiAnalyticsSummary = (limit = 120) => {
  const events = getChatEvents().slice(-limit);
  const n = events.length;
  if (!n) {
    return {
      n: 0,
      withProducts: 0,
      intentGap: 0,
      errors: 0,
      claudeOk: 0,
      claudeFail: 0,
      localOnly: 0,
      intentGapRate: "0",
      errorRate: "0",
    };
  }
  const withProducts = events.filter((e) => (e.productCount || 0) > 0).length;
  const intentGap = events.filter((e) => e.intentGap).length;
  const errors = events.filter((e) => e.error).length;
  const claudeOk = events.filter((e) => e.source === "claude" || e.source === "openai").length;
  const claudeFail = events.filter((e) => e.claudeFailed).length;
  const localOnly = events.filter((e) => e.source === "local" && !e.claudeFailed).length;
  return {
    n,
    withProducts,
    intentGap,
    errors,
    claudeOk,
    claudeFail,
    localOnly,
    intentGapRate: ((intentGap / n) * 100).toFixed(1),
    errorRate: ((errors / n) * 100).toFixed(1),
  };
};

/** رابط واتساب لإبلاغ مسؤول (نص جاهز) */
export const buildAdminWhatsAppUrl = (storePhone, body) => {
  const digits = String(storePhone || "").replace(/\D/g, "");
  const text = encodeURIComponent(body || "");
  if (digits.length >= 10) return `https://wa.me/${digits}?text=${text}`;
  return `https://wa.me/?text=${text}`;
};
