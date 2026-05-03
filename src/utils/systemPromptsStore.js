// ============================================
//  utils/systemPromptsStore.js
//  تخزين prompts إضافية لرسالة النظام (OpenAI) — محلياً في المتصفح
// ============================================

const STORAGE_KEY = "nmoor_ai_custom_prompts_v1";
const MAX_PROMPTS = 30;
const MAX_APPEND_CHARS = 12000;

const safeParse = (raw, fb) => {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : fb;
  } catch {
    return fb;
  }
};

const emit = () => {
  try {
    window.dispatchEvent(new CustomEvent("nm-system-prompts-changed"));
  } catch {
    /* */
  }
};

export const loadCustomPrompts = () => {
  const list = safeParse(localStorage.getItem(STORAGE_KEY), []);
  return list
    .filter((p) => p && typeof p.content === "string")
    .map((p) => ({
      id: String(p.id || ""),
      title: String(p.title || "بدون عنوان").slice(0, 120),
      content: String(p.content || ""),
      enabled: p.enabled !== false,
      createdAt: Number(p.createdAt) || 0,
    }))
    .filter((p) => p.id)
    .sort((a, b) => b.createdAt - a.createdAt);
};

export const addCustomPrompt = ({ title, content }) => {
  const t = String(title || "").trim() || "Prompt جديد";
  const c = String(content || "").trim();
  if (!c) return { ok: false, error: "النص فارغ" };
  const list = loadCustomPrompts();
  const id = `p_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  list.unshift({
    id,
    title: t.slice(0, 120),
    content: c,
    enabled: true,
    createdAt: Date.now(),
  });
  while (list.length > MAX_PROMPTS) list.pop();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  emit();
  return { ok: true, id };
};

export const updateCustomPrompt = (id, patch) => {
  const list = loadCustomPrompts();
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return { ok: false };
  const cur = list[i];
  list[i] = {
    ...cur,
    ...patch,
    title: patch.title != null ? String(patch.title).slice(0, 120) : cur.title,
    content: patch.content != null ? String(patch.content) : cur.content,
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  emit();
  return { ok: true };
};

export const deleteCustomPrompt = (id) => {
  const list = loadCustomPrompts().filter((p) => p.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  emit();
};

/** نص يُلحق برسالة النظام لـ OpenAI (كل الـ prompts المفعّلة) */
export const getCustomSystemPromptAppendix = () => {
  const parts = loadCustomPrompts()
    .filter((p) => p.enabled && p.content.trim())
    .map((p) => `### ${p.title}\n${p.content.trim()}`)
    .join("\n\n");
  if (!parts) return "";
  if (parts.length <= MAX_APPEND_CHARS) return parts;
  return `${parts.slice(0, MAX_APPEND_CHARS)}\n\n[…تم اقتصاص جزء من التعليمات لتجنب تجاوز حد النموذج]`;
};
