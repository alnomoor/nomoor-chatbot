// ============================================
//  تحسين حقول المنتج عبر OpenAI (كلمات مفتاحية + نصوص)
// ============================================

import { runOpenAiMessages, resolveOpenAiModel, openAiUsesResponsesApi } from './openAiCore';
import { flattenKeywordList, valueToPlainKeyword } from './keywordCoerce';

const SYSTEM = `أنت مساعد لتحسين سجلات منتج في متجر إلكتروني يخدم الزبائن بالعربية واللهجة العراقية.
المهمة: إرجاع **JSON صالح فقط** بدون markdown وبدون نص قبله أو بعده.
المفاتيح المطلوبة بالضبط: "titleAr"، "titleEn"، "specs"، "highlight"، "keywords"
- titleAr / titleEn: صياغة أوضح لنفس المنتج (لا تغيّر المقصود: نفس الموديل/النسخة/العلامة).
- specs: 1–2 جملة عربية من المواصفات المعطاة؛ لا تخترع أرقاماً أو ميزات غير منطقية.
- highlight: سلسلة قصيرة بالعربية أو "" إن لا يلزم.
- keywords: مصفوفة JSON من 16 إلى 28 سلسلة: مرادفات عربية وعراقية وإنجليزية، أكواد موديل، أخطاء شائعة في الكتابة، كلمات بحث طبيعية. بدون تكرار.

لا تضف مفاتيحاً أخرى. لا تغيّر السعر أو معرف المنتج — تُترك خارج JSON.`;

const SYSTEM_KEYWORDS_ONLY = `أنت مساعد لمتجر إلكتروني يخدم الزبائن بالعربية واللهجة العراقية.
المهمة: إرجاع **JSON صالح فقط** بدون markdown وبدون نص قبله أو بعده.
المفتاح المطلوب بالضبط: "keywords" فقط.
- keywords: مصفوفة JSON من 16 إلى 28 سلسلة: مرادفات عربية وعراقية وإنجليزية، أكواد موديل، أخطاء شائعة في الكتابة، كلمات بحث طبيعية. بدون تكرار.
استخدم بيانات المنتج المعطاة؛ لا تخترع موديلاً أو علامة مختلفة عن المعطى.

لا تضف مفاتيحاً أخرى.`;

function extractJsonObject(text) {
  const t = String(text || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = (fence ? fence[1] : t).trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end < start) throw new Error('no_json');
  return JSON.parse(raw.slice(start, end + 1));
}

function normalizeKeywords(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const x of arr) {
    const s = String(valueToPlainKeyword(x) || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (s.length < 2 || s.length > 72) continue;
    const k = s.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= 32) break;
  }
  return out;
}

export function adminUsesServerOpenAi(config) {
  const apiKey = String(config?.apiKey || '').trim();
  return Boolean(config?.__useServerOpenAI || (config?.hasOpenAiKey === true && !apiKey));
}

/**
 * يقترح عناوين ومواصفات وكلمات مفتاحية أوضح لنفس المنتج (لا يعدّل الكتالوج تلقائياً — الواجهة تطبّق النتيجة).
 * @returns {{ ok: true, patch: object } | { ok: false, error: string }}
 */
export async function enhanceProductWithOpenAI(product, config) {
  const apiKey = String(config?.apiKey || '').trim();
  const useServer = adminUsesServerOpenAi(config);
  if (!apiKey && !useServer) {
    return { ok: false, error: 'لم يُضبط مفتاح OpenAI — أضف المفتاح من الإعدادات أو فعّل الخادم مع المفتاح.' };
  }

  const snapshot = {
    id: product.id,
    titleAr: product.titleAr || '',
    titleEn: product.titleEn || '',
    price: product.price,
    category: product.category || '',
    categoryAr: product.categoryAr || '',
    brand: product.brand || '',
    brandAr: product.brandAr || '',
    specs: product.specs || '',
    highlight: product.highlight || '',
    keywords: flattenKeywordList(product.keywords || []),
  };

  const messages = [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: `حسّن حقول العرض والبحث لهذا المنتج (نفس المعنى). بيانات الإدخال:\n${JSON.stringify(snapshot)}`,
    },
  ];

  const frontier = openAiUsesResponsesApi(resolveOpenAiModel(config));
  const maxOut = frontier ? 2000 : 1000;
  const r = await runOpenAiMessages(config, messages, maxOut, useServer);
  if (!r.ok || !r.text) {
    return { ok: false, error: r.apiMessage || 'تعذّر الاتصال بالنموذج' };
  }

  let parsed;
  try {
    parsed = extractJsonObject(r.text);
  } catch {
    return { ok: false, error: 'لم أستطع قراءة JSON من رد النموذج — جرّب مرة أخرى أو غيّر النموذج من الإعدادات.' };
  }

  const keywords = normalizeKeywords(parsed.keywords);
  if (keywords.length < 6) {
    return { ok: false, error: 'كلمات مفتاحية قليلة في الرد — أعد المحاولة.' };
  }

  return {
    ok: true,
    patch: {
      titleAr: String(parsed.titleAr || product.titleAr).trim() || product.titleAr,
      titleEn: String(parsed.titleEn || product.titleEn).trim() || product.titleEn,
      specs: String(parsed.specs || product.specs || '').trim() || product.specs || '',
      highlight: String(parsed.highlight ?? product.highlight ?? '').trim(),
      keywords,
    },
  };
}

/**
 * توليد كلمات مفتاحية فقط (أخف من التحسين الكامل) — مناسب للدفعات.
 * @returns {{ ok: true, keywords: string[] } | { ok: false, error: string }}
 */
export async function enhanceProductKeywordsOnlyWithOpenAI(product, config) {
  const apiKey = String(config?.apiKey || '').trim();
  const useServer = adminUsesServerOpenAi(config);
  if (!apiKey && !useServer) {
    return { ok: false, error: 'لم يُضبط مفتاح OpenAI — أضف المفتاح من الإعدادات أو فعّل الخادم مع المفتاح.' };
  }

  const snapshot = {
    id: product.id,
    titleAr: product.titleAr || '',
    titleEn: product.titleEn || '',
    price: product.price,
    category: product.category || '',
    categoryAr: product.categoryAr || '',
    brand: product.brand || '',
    brandAr: product.brandAr || '',
    specs: product.specs || '',
    highlight: product.highlight || '',
    keywords: flattenKeywordList(product.keywords || []),
  };

  const messages = [
    { role: 'system', content: SYSTEM_KEYWORDS_ONLY },
    {
      role: 'user',
      content: `اقترح كلمات بحث لهذا المنتج (نفس المعنى). بيانات الإدخال:\n${JSON.stringify(snapshot)}`,
    },
  ];

  const frontierKw = openAiUsesResponsesApi(resolveOpenAiModel(config));
  const maxOutKw = frontierKw ? 1500 : 750;
  const r = await runOpenAiMessages(config, messages, maxOutKw, useServer);
  if (!r.ok || !r.text) {
    return { ok: false, error: r.apiMessage || 'تعذّر الاتصال بالنموذج' };
  }

  let parsed;
  try {
    parsed = extractJsonObject(r.text);
  } catch {
    return { ok: false, error: 'لم أستطع قراءة JSON من رد النموذج — جرّب مرة أخرى أو غيّر النموذج من الإعدادات.' };
  }

  const keywords = normalizeKeywords(parsed.keywords);
  if (keywords.length < 6) {
    return { ok: false, error: 'كلمات مفتاحية قليلة في الرد — أعد المحاولة.' };
  }

  return { ok: true, keywords };
}
