// ============================================
//  openAiCore.js — طلبات OpenAI المشتركة (محادثة + أدوات)
// ============================================

export const DEFAULT_OPENAI_MODEL = 'gpt-5.5';

export const resolveOpenAiModel = (config) => {
  const fromConfig = String(config?.openAiModel || '').trim();
  if (fromConfig) return fromConfig;
  try {
    const env = typeof process !== 'undefined' ? String(process.env.REACT_APP_OPENAI_MODEL || '').trim() : '';
    if (env) return env;
  } catch (_) {
    /* ignore */
  }
  return DEFAULT_OPENAI_MODEL;
};

export const openAiUsesResponsesApi = (modelId) => /gpt-5/i.test(String(modelId || ''));

export const openAiModelUsesMaxCompletionTokens = (modelId) => {
  const id = String(modelId || '').toLowerCase().trim();
  if (openAiUsesResponsesApi(modelId)) return false;
  if (/^gpt-3\.5/.test(id)) return false;
  return true;
};

export const parseOpenAiAssistantText = (data) => {
  const fromChat = data?.choices?.[0]?.message?.content;
  if (typeof fromChat === 'string' && fromChat.trim()) return fromChat.trim();
  if (Array.isArray(fromChat)) {
    const joined = fromChat
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part?.type === 'text' && typeof part.text === 'string') return part.text;
        if (part?.type === 'output_text' && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('')
      .trim();
    if (joined) return joined;
  }
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const out = data?.output;
  if (!Array.isArray(out)) return '';
  const parts = [];
  for (const item of out) {
    if (item?.type === 'message' && Array.isArray(item.content)) {
      for (const c of item.content) {
        if (c?.type === 'output_text' && typeof c.text === 'string' && c.text) parts.push(c.text);
        if (c?.type === 'text' && typeof c.text === 'string' && c.text) parts.push(c.text);
      }
    }
    if (item?.type === 'output_text' && typeof item.text === 'string' && item.text) {
      parts.push(item.text);
    }
  }
  return parts.join('').trim();
};

export const publicOpenAiUrl = () => {
  const base =
    typeof process !== 'undefined' ? String(process.env.REACT_APP_API_URL || '').replace(/\/$/, '') : '';
  return `${base}/api/public/openai-chat`;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** قراءة Retry-After من الاستجابة (ثوانٍ) إن وُجدت */
const parseRetryAfterMs = (response) => {
  try {
    const h = response.headers?.get?.('retry-after');
    if (!h) return null;
    const sec = Number(String(h).trim());
    if (Number.isFinite(sec) && sec >= 0) return Math.min(Math.round(sec * 1000), 120000);
  } catch (_) {
    /* ignore */
  }
  return null;
};

const RETRYABLE_STATUS = new Set([429, 502, 503]);

/** OpenAI يذكر أحياناً: Please try again in 2.73s — نستخرج المدة بالملّي ثانية */
const parseTryAgainDelayMs = (errorMessage) => {
  if (!errorMessage || typeof errorMessage !== 'string') return null;
  const m = errorMessage.match(/try\s+again\s+in\s+(\d+(?:\.\d+)?)\s*s\.?/i);
  if (!m) return null;
  const sec = Number(m[1]);
  if (!Number.isFinite(sec) || sec < 0) return null;
  return Math.min(Math.ceil(sec * 1000) + 500, 120000);
};

/**
 * @param {object} config
 * @param {{ role: string, content: string }[]} messages
 * @param {number} maxTok
 * @param {boolean} useServerOpenAI
 * @returns {Promise<{ ok: boolean, text: string, apiMessage?: string }>}
 */
export async function runOpenAiMessages(config, messages, maxTok, useServerOpenAI) {
  const clientKey = String(config.apiKey || '').trim();
  const modelId = resolveOpenAiModel(config);
  const useResponses = openAiUsesResponsesApi(modelId);
  const payload = useResponses
    ? { model: modelId, messages, max_output_tokens: maxTok }
    : {
        model: modelId,
        messages,
        ...(openAiModelUsesMaxCompletionTokens(modelId)
          ? { max_completion_tokens: maxTok }
          : { max_tokens: maxTok }),
      };

  const url = useResponses ? 'https://api.openai.com/v1/responses' : 'https://api.openai.com/v1/chat/completions';

  const maxAttempts = 7;
  let lastApiMessage = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = useServerOpenAI
        ? await fetch(publicOpenAiUrl(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${clientKey}`,
            },
            body: JSON.stringify(
              useResponses
                ? { model: modelId, input: messages, max_output_tokens: maxTok, store: false }
                : payload
            ),
          });

      let data = {};
      try {
        data = await response.json();
      } catch (_) {
        data = {};
      }

      if (response.ok) {
        const text = parseOpenAiAssistantText(data);
        return text ? { ok: true, text } : { ok: false, text: '', apiMessage: 'empty response' };
      }

      lastApiMessage = data?.error?.message || String(response.status);

      if (RETRYABLE_STATUS.has(response.status) && attempt < maxAttempts) {
        const fromMsg = parseTryAgainDelayMs(lastApiMessage);
        const fromHeader = parseRetryAfterMs(response);
        const backoff =
          fromMsg ?? fromHeader ?? Math.min(60000, 2000 * 2 ** (attempt - 1));
        await sleep(backoff);
        continue;
      }

      return { ok: false, text: '', apiMessage: lastApiMessage };
    } catch (e) {
      lastApiMessage = e?.message || 'network';
      if (attempt < maxAttempts) {
        await sleep(Math.min(30000, 1500 * 2 ** (attempt - 1)));
        continue;
      }
      return { ok: false, text: '', apiMessage: lastApiMessage };
    }
  }

  return { ok: false, text: '', apiMessage: lastApiMessage || 'rate_limit' };
}
