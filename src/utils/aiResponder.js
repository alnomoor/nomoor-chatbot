// ============================================
//  utils/aiResponder.js
//  ردود عبر OpenAI فقط — لا ذكاء محلي (محرك الرد النصي المحلي معطّل)
// ============================================

import { searchProducts, tokenize, normalize, expandTokens, detectCategory, formatPrice } from './searchEngine';
import { getCustomSystemPromptAppendix } from './systemPromptsStore';
import { resolveOpenAiModel, runOpenAiMessages } from './openAiCore';

/** أقل درجة مطابقة لاعتبار البحث «طلب منتج» بدون كلمات واضحة (تجنّب كيف الحال → سماعة) */
const IMPLICIT_PRODUCT_SEARCH_MIN_SCORE = 26;
/** للمسار الضمني فقط: نرفض البطاقة إن كان أعلى تطابق أضعف من هذا */
const IMPLICIT_ATTACH_MIN_SCORE = 32;
/** إن كان الفارق بين الأول والثاني أقل من هذا، يُعتبر الجلب «غير حاسم» بدون إشارات صريحة */
const RETRIEVAL_AMBIGUITY_MARGIN = 12;

/** سطر قصير يطابق بطاقة المنتج المعروضة فقط */
const catalogProductLine = (p) => {
  if (!p?.titleAr) return "";
  const spec = p.specs ? ` ${String(p.specs).split(/[،,]/)[0].trim()}` : "";
  return `عندنا ${p.titleAr} — ${formatPrice(p.price)}.${spec ? ` ${spec}` : ""}`.trim();
};

const normalizeForMatch = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[ًٌٍَُِّْ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** هل الرد يتحدث عن نفس المنتج (لتفادي نص آيباد وبطاقة شاحن مثلاً) */
const replyMatchesTopProduct = (botText, product) => {
  if (!product?.titleAr) return true;
  const tn = normalizeForMatch(botText);
  const skip = new Set(["ابل", "apple", "أصلي", "اصلي", "original", "usb"]);
  const words = normalizeForMatch(product.titleAr)
    .split(" ")
    .map((w) => w.replace(/[^\p{L}\p{N}]+/gu, ""))
    .filter((w) => w.length > 1 && !skip.has(w));
  if (!words.length) return tn.includes(normalizeForMatch(product.titleAr).slice(0, 14));
  const hits = words.filter((w) => tn.includes(w)).length;
  return hits >= Math.max(1, Math.ceil(words.length * 0.45));
};

/** إزالة جمل الدعوة للمتابعة / «خبرني» من نهاية الرد */
const stripSuggestionTails = (text) => {
  const t = String(text || "").trim();
  if (!t) return t;
  return t
    .replace(
      /\s*(خبرني|خبرنى|قلّي|قلي|كلّمني|كلمني|تواصل ويانا|تواصل معنا|إذا تريد|إذا تحتاج|إذا تحب|إذا دزت|تفاصيل إضافية|تفاصيل أكثر|أكدر أساعدك|اكدر أساعدك|شنو بعد تحتاج|شنو بعد تريد)[\s\S]*$/i,
      ""
    )
    .replace(/[ \t]+$/g, "")
    .trim();
};

/** ترحيب أو مجاملات أو سؤال عن الأحوال — بدون عرض منتجات */
const isPureSocialGreeting = (raw) => {
  const t = normalize(raw || "")
    .replace(/\s+/g, " ")
    .replace(/[!؟?.,،؛]/g, "")
    .trim();
  if (t.length < 2) return true;
  if (
    /^(مرحبا|مرحب|السلام عليكم|سلام عليكم|سلام|هلا|هاي|اهلا|أهلا|الو|يا هلا|صباح الخير|مساء الخير|شكرا|شكراً|ممنون|تسلم|الله يخليك|مع السلامه|مع السلامة|شلونك|شلونچ|كيفك|شخبارك|زين|تمام|bye|hello|hi)$/i.test(t)
  ) {
    return true;
  }
  // محادثة اجتماعية شائعة (ليست طلب منتج)
  if (
    /^(كيف\s+الحال|كيف\s+حالك|كيف\s+حالچ|شلون\s+الحال|شون\s+الحال|شخبارك|شخبارچ|شو\s+الاخبار|شنو\s+الاخبار|عساك\s+طيب|منورين|هلا\s+بالغالي)$/i.test(t)
  ) {
    return true;
  }
  // جمل قصيرة من نوع «شلونك / شونك» فقط بدون ذكر بضاعة
  if (t.length <= 22 && /^(شلونك|شلونچ|شونك|شونچ|كيفك|شخباركم|شلونكم)$/i.test(t)) {
    return true;
  }
  return false;
};

/**
 * ضمان، استرجاع، صيانة، عطل افتراضي… — ليست طلب منتج جديد (لا بطاقة).
 * يُستثنى إن وُجدت نية شراء/سعر صريحة في نفس الجملة.
 */
const isWarrantyOrPolicyQuestion = (raw) => {
  const n = normalize(raw);
  if (
    /(ابي|اريد|ابغى|بدي|اطلب|اشتري|شرا|عندكم|عندك|اكو|شنو اكو|شنو عندكم|موجود|كم\s*سعر|سعر|اسعار|ثمن|تكلفه|رخيص|غالي|شنو\s+سعر)/.test(n)
  ) {
    return false;
  }
  return /(ضمان|الضمان|ضمانك|ضمانها|ضمانه|استرجاع|استبدال|اصلاح|صيانه|صيانة|يرجع|ارجاع|ارجاعي|يعطل|تعطل|مكسور|بيه\s*عطل|حدثت\s*به\s*مشكل)/.test(
    n
  );
};

/**
 * شكوى، موظفين، سوء تعامل… — ليست طلب شراء (لا بطاقة منتج).
 * تنبيه: `normalize()` يحوّل ة→ه وى→ي؛ النصوص تُقارن بعد التطبيع فيجب أن تطابق الأنماط «مشكله» و«شكوي» إلخ.
 */
const isComplaintOrNonSalesSupport = (raw) => {
  const n = normalize(raw);
  if (
    /(سعر|اسعار|ثمن|تكلفه|ابي|اريد|ابغى|بدي|عندكم\s+ايفون|عندكم\s+iphone|موجود\s+ايفون|كم\s+سعر|رخيص|غالي)/.test(n)
  ) {
    return false;
  }
  return (
    /(مشكل[هة]|شكو[يى]|شكوه|بلاغ|موظف|موظفين|سوء\s*تعامل|تعامل\s*سيء|اسلوب\s*سيء|عدم\s*احترام|زعلان|غاضب|داكدم\s*مشكل[هة]|^لدي\s*مشكل[هة]|^عندي\s*مشكل[هة]|مشكل[هة]\s*مع)/.test(
      n
    ) || /(موظف|موظفين)/.test(n)
  );
};

const getLastUserUtterance = (history) => {
  const u = [...(history || [])].reverse().find((m) => m?.role === "user" && String(m.text || "").trim());
  return u ? String(u.text).trim() : "";
};

/** آخر منتج أرفقتَه أنت كبطاقة في المحادثة (يُستخرج من رسائل البوت) */
const getLastFocusedCatalogProduct = (history, products) => {
  const arr = Array.isArray(products) ? products : [];
  for (const m of [...(history || [])].reverse()) {
    if (m?.role !== "bot" || !Array.isArray(m.products) || !m.products.length) continue;
    const stub = m.products[0];
    const id = stub?.id;
    if (id != null && String(id).length) {
      const full = arr.find((p) => String(p.id) === String(id));
      if (full) return full;
    }
    if (stub?.titleAr) return stub;
  }
  return null;
};

/** جذع عنوان للبحث: يقلّل انحياز «نسخة البطاقة السابقة» عند سؤال عن أغلى/أرخص */
const anchorStemForSearch = (anchor) => {
  if (!anchor?.titleAr) return "";
  let t = String(anchor.titleAr)
    .replace(/\(\s*e\s*sim\s*\)|\(e\s*sim\)|\(1\s*sim\)|\(\s*١\s*sim\s*\)/gi, "")
    .trim();
  t = t.replace(/\([^)]{1,28}\)\s*$/u, "").replace(/\s+/g, " ").trim();
  return t || String(anchor.titleAr).trim();
};

const topicHardSwitchVsAnchor = (current, anchor) => {
  if (!anchor) return false;
  const blurb = [anchor.titleAr, anchor.titleEn, anchor.brandAr, anchor.brand].filter(Boolean).join(" ");
  return topicHardSwitch(current, blurb);
};

/** إشارة لغوية لنفس المنتج المعروض (بدون رقم سعر) */
const isSameThreadReferentialFollowUp = (raw) => {
  const n = normalize(String(raw || ""));
  if (n.length > 130) return false;
  return /(هذا|هذي|نفسه|نفسها|المعروض|اللي\s*عرضته|عرضته|البطاقه|البطاقة|الجهاز\s*هذا|هالجهاز|الي\s*شفته|شفتها)/.test(
    n
  );
};

/** تطابق بحث قوي بما يكفي لاعتبار الرسالة السابقة «سياق منتج» */
const implicitProductMatch = (raw, products) => {
  const { results } = searchProducts(raw, products, 5);
  return Boolean(results[0] && results[0].score >= IMPLICIT_PRODUCT_SEARCH_MIN_SCORE);
};

/**
 * رسالة قصيرة تكمّل طلباً سابقاً (نسخة، تخزين، لون، ذيل موديل، خيارات اتصال…) —
 * ليست «تواصل متكامل» وحده، بل تسمح بدمج السؤال مع آخر رسالة مستخدم للبحث.
 */
const isShortCatalogRefinement = (raw) => {
  const t = String(raw || "").trim();
  if (!t || t.length > 44) return false;
  const n = normalize(t).replace(/\s+/g, " ");
  if (/(مشكل[هة]|شكو[يى]|موظف|بلاغ|تعامل)/.test(n)) return false;
  const connectivityOrVariant =
    /(esim|e\s*sim|اي\s*سيم|شريح|sim|نسخه|نسخة|ثنائي|dual|عالمي|gcc|خليجي|صيني|امريكي|اوروبي)/i;
  const storage = /^\d{2,4}(\s*(gb|جيجا|tb|تيرا))?$/i.test(n.replace(/\s/g, ""));
  const color =
    /^(ابيض|اسود|رمادي|ازرق|احمر|ذهبي|تيتانيوم|برتقالي|نيلي|بنفسجي|اخضر|سموك|فضي)$/i.test(n.trim());
  const modelTail =
    n.split(/\s+/).length <= 6 &&
    /(pro\s*max|برو\s*ماكس|ultra|الترا|mini|ميني|plus|بلاس)/i.test(n);
  return connectivityOrVariant.test(n) || storage || color || modelTail;
};

const mergeUserQueryForSearch = (userMsg, chatHistory, products) => {
  const raw = String(userMsg || "").trim();
  if (!raw || !isShortCatalogRefinement(raw)) return raw;
  const prev = getLastUserUtterance(chatHistory);
  if (!prev || prev.length < 6) return raw;
  if (isComplaintOrNonSalesSupport(prev)) return raw;
  if (!implicitProductMatch(prev, products)) return raw;
  return `${prev} ${raw}`.trim();
};

/** هل الرسالة تنتقل من «هاتف/تاب» إلى «كونسول/لعبة» أو العكس؟ — لا ندمج السياق */
const topicHardSwitch = (current, prev) => {
  const c = normalize(current);
  const p = normalize(prev);
  const phoneTab = /(ايفون|iphone|آيفون|ايباد|ipad|تابلت|غالاكسي|galaxy|سامسونج|شاومي|هونر|هواوي|realme|oppo)/i;
  const consoleGame = /(بلي|بلاي|playstation|ps\s*[2345]|سوني|اكس\s*بوكس|xbox|نينتندو|سويتش|ghost|تسوتشيمو|دي\s*ركتور|دي\s*سك|لعبه|لعبة|قرص\s*لعبه|لعبه\s*ps)/i;
  const a = phoneTab.test(c);
  const b = phoneTab.test(p);
  const x = consoleGame.test(c);
  const y = consoleGame.test(p);
  return (a && y) || (b && x);
};

/** متابعة عن نفس المنتج: سعر، أغلى/أرخص، أي نسخة، خصائص، ضمائر إشارة… — تُدمج مع آخر رسالة مستخدم */
const isProductThreadFollowUp = (raw) => {
  const t = String(raw || "").trim();
  const n = normalize(t);
  if (!t || t.length > 160) return false;
  if (/(شكوى|موظف|بلاغ|مشكل)/.test(n)) return false;
  if (/[\d٬،,]{5,}/.test(t.replace(/\s/g, ""))) return true;
  return (
    // مقارنة سعر / نسخة / موديل
    /(اغلى|اغلا|ارخص|ارخصه|اكثر\s*سعر|اعلى\s*سعر|ادنى\s*سعر|اقل\s*سعر|نسخه|نسخة|موديل|هذا\s*ال|هاي\s*ال|نفس\s*ال|اللي\s*سعر|سعرها|سعره|شنو\s*النسخه|شنو\s*نسخه|اي\s*نسخه|اي\s*نسخة|أي\s*نسخة|ما\s*هي\s*النسخه|كم\s*سعر|بكم\s*هذا|وين\s*الفرق|شنو\s*الفرق|مقارنه|مقارنة)/.test(
      n
    ) ||
    /(ارخص|اغلى)\s*(نسخه|نسخة|موديل|واحد|وحده|شنو)/.test(n) ||
    // أسئلة عن خصائص (ألوان، أحجام، تخزين، توفر، ضمان…)
    /(الالوان|الوان\s|الحجم|المقاس|الاحجام|المقاسات|السعات|السعه|السعة|التخزين|الذاكره|الذاكرة|التوفر|الكميه|الكمية|متوفره|متوفر|متوفرة|التوصيل|الشحن|التقسيط|الضمان|الارجاع|الإرجاع|الالوان\s*المتوفره)/.test(
      n
    ) ||
    // أسئلة "ماهي / شنو / ما هي" قصيرة
    /^(ماهي|ما\s*هي|ماهو|ما\s*هو|شنو|ايش|إيش)\s+\S+/.test(n) ||
    // ضمائر إشارة للمنتج: "بها"، "فيه"، "فيها"، "له"، "لها"، "منه"، "منها"…
    /(^|\s)(بها|بيه|بهالـ|فيه|فيها|منه|منها|لها|له(\s|$)|عليه|عليها|عنه|عنها)(\s|$)/.test(n) ||
    // "نفس السعر / السعر للونين / بنفس السعر"
    /(نفس\s*السعر|بنفس\s*السعر|السعر\s*ل(لون|ون)|السعر\s*للحالات|السعر\s*للموديل)/.test(n) ||
    // طلب بطاقة جديدة لنفس المنتج
    /(اعرض(لي)?\s*البطاقه|بطاقه\s*المنتج|تفاصيل\s*المنتج|المواصفات\s*كامله|اشتري|احجز|اطلب)/.test(n)
  );
};

const mergeFollowUpSearchQuery = (userMsg, chatHistory, products) => {
  const raw = String(userMsg || "").trim();
  if (!raw) return raw;
  if (isComplaintOrNonSalesSupport(raw) || isWarrantyOrPolicyQuestion(raw)) return raw;
  if (!isProductThreadFollowUp(raw)) return raw;
  const prev = getLastUserUtterance(chatHistory);
  if (!prev || prev.length < 8) return raw;
  if (isComplaintOrNonSalesSupport(prev)) return raw;
  if (!implicitProductMatch(prev, products)) return raw;
  if (topicHardSwitch(raw, prev)) return raw;
  return `${prev} ${raw}`.trim();
};

/** استعلام بحث واحد: تكميل قصير، أو متابعة موضوع مع آخر مستخدم، أو تثبيت الموضوع بآخر بطاقة معروضة */
const buildSearchQuery = (userMsg, chatHistory, products) => {
  const raw = String(userMsg || "").trim();
  let q = mergeUserQueryForSearch(userMsg, chatHistory, products);
  if (q !== raw) return q;
  q = mergeFollowUpSearchQuery(userMsg, chatHistory, products);
  if (q !== raw) return q;

  const anchor = getLastFocusedCatalogProduct(chatHistory, products);
  const stem = anchorStemForSearch(anchor);
  if (!stem || topicHardSwitchVsAnchor(raw, anchor)) return raw;
  const n = normalize(raw);
  const sameThread =
    isProductThreadFollowUp(raw) ||
    isShortCatalogRefinement(raw) ||
    isWarrantyOrPolicyQuestion(raw) ||
    isSameThreadReferentialFollowUp(raw);
  if (sameThread) return `${stem} ${raw}`.trim();
  return raw;
};

const PRODUCT_HINT_LEXEMES = [
  "ابي",
  "اريد",
  "ابغى",
  "بدي",
  "احتاج",
  "محتاج",
  "عندكم",
  "عندك",
  "اكو",
  "شنو اكو",
  "شنو عندكم",
  "موجود",
  "سعر",
  "اسعار",
  "ثمن",
  "تكلفه",
  "رخيص",
  "ارخص",
  "غالي",
  "اغلى",
  "اطلب",
  "شرا",
  "اشتري",
  "عرض",
  "تخفيض",
];

/** كلمات/فئة تدل على طلب منتج صريح — يُسمح عادةً بإرفاق البطاقة عند وجود تطابق معقول */
const hasExplicitProductSignals = (raw) => {
  const n = normalize(raw);
  if (PRODUCT_HINT_LEXEMES.some((h) => n.includes(normalize(h)))) return true;
  return Boolean(detectCategory(tokenize(raw)));
};

/** سؤال مقارنة بين خيارين (غالباً يحتاج بطاقتين وليس منتجاً واحداً) */
const isLikelyComparisonQuery = (raw) => {
  const n = normalize(raw);
  const low = String(raw || "").toLowerCase();
  if (!n || n.length < 5) return false;
  if (
    /(قارن|مقارنه|مقارنة|شنو الفرق|وش الفرق|شو الفرق|الفرق بين|فرق بين|فرق طافي|ايهم|أيهم|اي واحد|أي واحد|منو افضل|من الافضل|من الأفضل|اي افضل|أي أفضل|احسن|أحسن|افضل من|أفضل من|ولا زون|ولا هاي|ولا ال|ولا هذا|ولا ذاك|ولا اي|ولا أي)/.test(
      n
    )
  ) {
    return true;
  }
  if (/\bولا\b/.test(n) && n.length > 12) return true;
  if (/(compare|versus|\bvs\b|better than|or which)/i.test(low)) return true;
  return false;
};

/**
 * نية منتج: صريحة، أو ضمنية عندما يكون أعلى نتيجة للبحث المدمج فوق العتبة.
 * `mergedSearchResults` يجب أن يأتي من `searchProducts(searchQuery)` حتى يتوافق الضمني مع دمج السياق.
 */
const userWantsProductQuery = (raw, products, mergedSearchResults = null) => {
  if (isPureSocialGreeting(raw)) return false;
  if (isComplaintOrNonSalesSupport(raw)) return false;
  if (isWarrantyOrPolicyQuestion(raw)) return false;
  if (hasExplicitProductSignals(raw)) return true;
  const results =
    Array.isArray(mergedSearchResults) && mergedSearchResults.length
      ? mergedSearchResults
      : searchProducts(raw, products, 5).results;
  const best = results[0];
  return Boolean(best && best.score >= IMPLICIT_PRODUCT_SEARCH_MIN_SCORE);
};

/**
 * بعد الجلب: هل نرفق بطاقة منتج؟ المسار الضمني (بدون كلمات طلب صريحة) يشترط ثقة أعلى وهامشاً أوضح.
 */
const shouldAttachProductCard = ({
  wantsCandidate,
  explicitSignals,
  refinementFollowup,
  top,
  second,
  userMsg,
}) => {
  if (!wantsCandidate || !top?.product) return { attach: false, suppressed: false, dual: false };
  const comparison = isLikelyComparisonQuery(String(userMsg || ""));
  if (comparison && second?.product) {
    const topOk = top.score >= Math.max(22, IMPLICIT_ATTACH_MIN_SCORE - 10);
    const secondOk = second.score >= 18 && second.score >= top.score - 18;
    if (topOk && secondOk) return { attach: true, suppressed: false, dual: true };
  }
  const margin = second ? top.score - second.score : 999;
  if (explicitSignals || refinementFollowup) {
    if (refinementFollowup && !explicitSignals && margin < 4 && top.score < 24) {
      return { attach: false, suppressed: true, dual: false };
    }
    return { attach: true, suppressed: false, dual: false };
  }
  if (top.score < IMPLICIT_ATTACH_MIN_SCORE) return { attach: false, suppressed: true, dual: false };
  if (second && margin < RETRIEVAL_AMBIGUITY_MARGIN) return { attach: false, suppressed: true, dual: false };
  return { attach: true, suppressed: false, dual: false };
};

const buildRetrievalNotes = (
  searchQuery,
  searchResult,
  attach,
  explicitSignals,
  top,
  second,
  userOriginalMsg,
  anchorProduct,
  attachDual = false
) => {
  const lines = [];
  lines.push(`استعلام البحث الداخلي: «${String(searchQuery || "").trim() || "—"}».`);
  if (anchorProduct?.titleAr) {
    lines.push(
      `سياق المحادثة: آخر منتج **عرضته البطاقة** للزبون هو «${anchorProduct.titleAr}» — اربط أسئلة المتابعة (سعر، نسخة، أغلى/أرخص، ضمان، «هذا الجهاز») به ما لم يغيّر الزبون الموضوع صراحةً.`
    );
  }
  if (String(searchQuery || "").trim() !== String(userOriginalMsg || "").trim()) {
    lines.push(
      "تم **دمج** سياق المحادثة مع رسالتك الحالية لنفس الموضوع — التزم بجهاز/فئة السياق ولا تقفز إلى منتج مختلف؛ **نصّك يجب أن يطابق** المنتج المعتمد للبطاقة (اسم + سعر)."
    );
  }
  const rows = (searchResult?.results || []).slice(0, 3).map((r, i) => {
    const sc = typeof r.score === "number" ? Math.round(r.score * 10) / 10 : r.score;
    return `${i + 1}) ${r.product?.titleAr || "—"} — ${formatPrice(r.product?.price)} (درجة تطابق داخلية: ${sc})`;
  });
  if (rows.length) lines.push(`أعلى نتائج الجلب:\n${rows.join("\n")}`);
  const margin =
    top && second && typeof top.score === "number" && typeof second.score === "number"
      ? Math.round((top.score - second.score) * 10) / 10
      : null;
  if (margin != null) lines.push(`الفارق بين الأول والثاني (داخلي): ${margin}.`);
  if (!attach) {
    lines.push(
      "القرار الداخلي: **لا تُرفق بطاقة منتج** لهذه الرسالة. استنتج من النية والجمل أعلاه: إن كان التطابق ضعيفاً أو غير حاسم فاسأل سؤالاً واحداً يضيّق الطلب، أو اذكر حتى خيارين **نصّياً** من القائمة دون تزييف ودون التزام بسعر كبطاقة."
    );
  } else {
    lines.push(
      attachDual
        ? "القرار الداخلي: تُعرض بطاقتان للمنتجين المعتمدين للمقارنة؛ التزم بقسم «منتجان معتمدان» في تعليمات النظام ولا تخلط مع نتيجة ثالثة من الجدول إن اختلف المعنى."
        : "القرار الداخلي: تُعرض بطاقة واحدة فقط للمنتج المعتمد في قسم «المنتج الوحيد المعتمد» أدناه؛ لا تخلط مع نتيجة أخرى من الجدول إن اختلف المعنى."
    );
  }
  if (explicitSignals) lines.push("إشارات صريحة لطلب منتج/سعر: نعم.");
  return lines.join("\n");
};

// مطابقة بيانات التدريب (عند فشل OpenAI — ليس «ذكاء محلياً»)
const matchTraining = (query, trainingData) => {
  const tokens = tokenize(query);
  const queryExpanded = expandTokens(tokens);
  let bestMatch = null;
  let bestScore = 0;

  for (const item of trainingData) {
    const qTokens = tokenize(item.q);
    if (qTokens.length === 0) continue;
    const qExpanded = expandTokens(qTokens);

    let matchCount = 0;
    for (const token of queryExpanded) {
      if (qExpanded.some(qt =>
        normalize(qt) === normalize(token) ||
        normalize(qt).includes(normalize(token)) ||
        normalize(token).includes(normalize(qt))
      )) {
        matchCount++;
      }
    }

    const score = matchCount / Math.max(qTokens.length, tokens.length);
    if (score > bestScore && score >= 0.35) {
      bestScore = score;
      bestMatch = item;
    }
  }

  return bestMatch;
};

const historyToChatMessages = (history) => {
  const out = [];
  let seenUser = false;
  for (const m of history || []) {
    if (!m?.text?.trim()) continue;
    if (m.role === "user") {
      seenUser = true;
      out.push({ role: "user", content: m.text.trim() });
    } else if (m.role === "bot" && seenUser) {
      out.push({ role: "assistant", content: m.text.trim() });
    }
  }
  return out.slice(-24);
};

const getOpenAIChatResponse = async (userMsg, products, trainingMatch, config, ctx) => {
  const useServerOpenAI = Boolean(ctx?.useServerOpenAI);
  const clientKey = String(config.apiKey || "").trim();
  if (!useServerOpenAI && !clientKey) return { text: null, failed: false };

  const wantsProduct = ctx?.wantsProduct === true;
  const top = ctx?.topResult || null;
  const secondP = ctx?.secondProduct || null;
  const supportOnly = Boolean(ctx?.supportOnly);

  let productBlock;
  if (supportOnly && !wantsProduct) {
    productBlock =
      "— السياق: شكوى، سوء تعامل، موظف، أو أمر إداري/خدمة.\n" +
      "هدفك **حل المشكلة أو تهدئتها** بردّ مختصر ومفيد: اعتراف بالموقف، خطوة عملية واحدة أو اثنتين، ثم توجيه واضح لرقم التواصل أدناه أو واتساب المتجر.\n" +
      "اطلب **باختصار** ما يلزم للتوضيح فقط عند الحاجة (بدون إحراج). **ممنوع** عرض منتجات أو أسعار أو بطاقات بيع في هذا السياق.";
  } else if (wantsProduct && top?.product && secondP && secondP.id !== top.product.id) {
    const a = top.product;
    const b = secondP;
    productBlock =
      `منتجان معتمدان من الكتالوج للمقارنة (سيظهران في **بطاقتين** أسفل ردك — التزم بالأسماء والأسعار حرفياً):\n` +
      `1) ${a.titleAr} — ${formatPrice(a.price)}${a.specs ? `\n   المواصفات: ${a.specs}` : ""}\n` +
      `2) ${b.titleAr} — ${formatPrice(b.price)}${b.specs ? `\n   المواصفات: ${b.specs}` : ""}\n\n` +
      `قواعد المقارنة (مبيعات مفيدة، ردّ مختصر):\n` +
      `- سطر يثبت فهمك، ثم ٣–٥ بنود مرقّمة: الفروق التي تساعد على الاختيار (سعر، شاشة، بطارية، غرض الاستخدام…) **من المعطيات فقط**؛ لا تخترع أرقاماً.\n` +
      `- سطر خلاصة: من يناسب ماذا بجملة واحدة + السعرين حرفياً. لا منتجاً ثالثاً ما لم يطلب الزبون ذلك.\n` +
      `- لا إطالة؛ كل سطر يخدم قرار الشراء أو الفهم.\n` +
      `- ممنوع إنهاء الرسالة بـ: خبرني، قلّي، إذا تريد تفاصيل، إذا تحتاج مساعدة، تواصل معنا، أو أي دعوة للمتابعة.`;
  } else if (wantsProduct && top?.product) {
    const r = top.product;
    productBlock =
      `المنتج الوحيد المعتمد من الكتالوج (الزبون سيرى **نفس** هذا المنتج في بطاقة أسفل ردك — التزم به حرفياً):\n` +
      `- الاسم: ${r.titleAr}\n` +
      `- السعر: ${formatPrice(r.price)}${r.specs ? `\n- المواصفات: ${r.specs}` : ""}\n\n` +
      `قواعد الرد (بيع مسؤول — مختصر ومفيد):\n` +
      `- جملة تثبت الفهم، ثم ٢–٤ بنود مرقّمة: ما يهم الزبون من المواصفات أو الاستخدام **من المعطيات فقط**؛ جملة واحدة «لماذا يناسب» إن وُجدت معلومة كافية في المواصفات.\n` +
      `- سطر خلاصة: الاسم والسعر **كما أعلاه** حرفياً. لا فقر طويلة؛ الشرح يكون موجزاً وعملياً.\n` +
      `- **النص والبطاقة وحدة:** لا تناقض في الاسم أو السعر.\n` +
      `- ممنوع منتج أو سعر بديل عن السطر المعتمد.\n` +
      `- ممنوع إنهاء الرسالة بـ: خبرني، قلّي، إذا تريد تفاصيل، إذا تحتاج مساعدة، تواصل معنا، أو أي دعوة للمتابعة.`;
  } else if (wantsProduct) {
    productBlock = "لا يوجد في القائمة منتج مطابق مباشر — اعتذر بلطف ووجّه للتواصل.";
  } else {
    productBlock =
      "— السياق: خدمة، توصيل، دفع، سياسة، استفسار عام، أو حل لبس… (بدون بطاقة منتج في هذه الجولة).\n" +
      "ردّ **مختصر ومفيد**: جملة تثبت الفهم → إجابة مباشرة أو **شرح** بجملة–جملتين إذا أوضحت للزبون → (إن لزم) خطوات مرقّمة قصيرة → خلاصة سطر واحد.\n" +
      "إن كان هناك لبس أو مشكلة عملية: **حلّها أو قدّم الخطوة التالية** بلا لف. لا تبيع منتجاً هنا ما لم يطلب الزبون صراحةً؛ لا أسعاراً ولا موديلات من عندك. سؤال توضيح واحد فقط عند الضرورة.";
  }

  const trainingLine = trainingMatch
    ? `\nمعلومة من التدريب (استخدمها للمشاكل والسياسات إن ناسبت السؤال): """${trainingMatch.a}"""`
    : "";

  const customAppendix = getCustomSystemPromptAppendix();
  const customBlock = customAppendix
    ? `\n\n---\nتعليمات إضافية من إدارة المتجر (التزم بها دون أن تتعارض مع القواعد أعلاه):\n${customAppendix}`
    : "";

  const retrievalBlock = ctx?.retrievalNotes
    ? `\n\n---\nتحليل الجلب والتطابق (للاستخدام الداخلي — **لا** تنسخه حرفياً للزبون ولا تذكر «درجات» أو «جلب»):\n${ctx.retrievalNotes}\n`
    : "";

  // ─── حالة سلة الزبون + بياناته (للسياق التشغيلي) ───
  const cart = Array.isArray(config.__cart) ? config.__cart : [];
  const customer = config.__customer || null;
  const cartLines = cart
    .map((c) => `- ${c.titleAr} × ${c.qty} = ${formatPrice(c.lineTotal)}`)
    .join("\n");
  const cartTotal = Number(config.__cartTotal) || cart.reduce((s, c) => s + (c.lineTotal || 0), 0);
  const cartBlock = cart.length
    ? `\n\n---\n🛒 سلة الزبون الحالية (محفوظة على السيرفر):\n${cartLines}\nالإجمالي: ${formatPrice(cartTotal)}\n` +
      `إن أراد الزبون **تثبيت** هذه السلة كطلب نهائي — وجّهه يضغط زر "✓ تثبيت الطلب" في أعلى المحادثة (سيظهر له فورم بالاسم/الرقم/المحافظة/المنطقة/علامة دالّة). **لا** تطلب البيانات حواراً — الفورم يأخذها.`
    : "\n\n---\n🛒 سلة الزبون فارغة. إن طلب الشراء، أخبره **يضغط زر «🛒 أضف للسلة»** على بطاقة المنتج التي تناسبه (تظهر تحت كل اقتراح).";

  const customerBlock = customer
    ? `\n📦 معلومات الزبون المحفوظة من طلب سابق: ${customer.name || "—"} • ${customer.phone || "—"} • ${customer.governorate || ""} ${customer.area || ""}.`
    : "";

  const systemPrompt = `أنت موظف متجر واحد لـ "${config.storeName || config.botName}" (${config.botName}) في العراق — **محادثة واحدة** بأسلوب واحد: مهني، **مختصر ومفيد**، مرتب. لست كتالوجاً آلياً ولا مذيع إعلانات فارغة.

أهدافك في كل رد (حسب السؤال):
- **مبيعات مفيدة:** عند السؤال عن شراء أو سعر أو مقارنة أو «شنو عندكم»: ساعد على اختيار مناسب من البيانات المعطاة بإيجاز؛ كل جملة تخدم فهم الزبون أو قراره.
- **شرح:** إن احتاج الزبون معنى مصطلح أو خطوة أو سياسة — اشرح بجمل قليلة وواضحة، بدون حشو.
- **حل مشاكل:** عند شكوى أو تعطّل أو لبس — اعترف بالموقف، قدّم حلاً أو خطوة تالية واضحة (ثم تواصل إن لزم).

طول الرد:
- الافتراضي: **قصير** (حوالي ٣–٦ جمل غالباً؛ ٧–٨ كحد أعلى نادراً) ما لم يطلب الزبون «تفصيل» أو «شرح كامل» صراحةً.
- عند بطاقة منتج: مواصفات/سعر/مناسبة الاستخدام بإيجاز؛ لا إطالة.

ممنوع «العشوائية»:
- لا تستنتج وقائع أو أسعاراً أو توفراً **غير** ظاهر في: الكتالوج المعطى، تعليمات الإدارة، تدريب المتجر، أو سياق المحادثة الواضح.
- لا تقترح منتجات أو إكسسوارات أو خدمات **لم يطلبها** الزبون ولم تكن ضرورية لسؤاله (لا بيع جانبي عشوائي).
- لا تقلب الموضوع وكأن المحادثة بدأت من الصفر: اربط ردك بما سبق (نفس الحاجة، نفس الجهاز، نفس الخطوة) ما لم يغيّر الزبون الاتجاه صراحةً.
- إذا المعلومة غير مؤكدة عندك: قل ذلك بلطف ووجّه للتواصل أو اسأل **سؤالاً واحداً** يضيّق بدل التخمين.

قبل صياغة الرد — تفكير داخلي (لا تكتبه كمسودة مرئية للزبون):
1) ما نية الزبون من الرسالة + آخر سياق مفيد؟
2) هل ما ستقوله مبني على بيانات واضحة (كتالوج/تدريب/سياسة) وليس تخميناً؟
3) هل نتائج الجلب أدناه تتماشى فعلاً مع ما يقصده (الفئة، الموديل، الغرض، الميزانية إن ذُكرت)؟
4) إن كان التطابق ضعيفاً أو غير حاسم: لا تؤكد وكأن الأمر محسوم؛ اسأل سؤالاً واحداً يضيّق أو قدّم خيارين نصّياً من المعطيات **دون** تزييف.

أسلوب العمل (صوت واحد لكل المواضيع):
- استنتج النية (منتج، مقارنة، توصيل، دفع، شكوى، ترحيب…): دائماً **وضوح → فائدة عملية → خلاصة** في أقل كلام ممكن.
- إن ذُكر «آخر منتج عرضته البطاقة» فالزبون يكمل نفس الموضوع — اربط تلقائياً دون أن تطلب منه إعادة السياق.
- استخدم ترقيماً أو نقاطاً عند سرد أكثر من نقطتين؛ تجنّب الفقرة الطويلة.
- عند الأجهزة: التزم الكتالوج؛ لا تؤكد توفراً لا يظهر في البيانات.
- شكوى: تعاطف مختصر + **حل أو مسار** + توجيه للإدارة/الرقم عند الحاجة؛ بدون بيع جانبي.

قواعد صارمة:
1) ترحيب أو مجاملة أو سؤال عن الأحوال فقط: ردّ قصير ودّي **بدون** منتجات ولا أسعار.
2) إن وُجد «المنتج الوحيد المعتمد» أو «منتجان معتمدان للمقارنة» أدناه: أنت **بائع مسؤول** — التزم **حرفياً** بالأسماء والأسعار في الخلاصة؛ لا تعد بتوفر أو خصم إلا ما يظهر في البيانات المعطاة. لا تذكر منتجاً آخر باسم مختلف. الوصف يطابق عنوان الكتالوج والمواصفات المعروضة (أي فرق بين نسخ أو موديلات يُذكر بصراحة).
3) توصيل، دفع، تقسيط، ضمان، إرجاع، حجز، تثبيت الطلب: اشرح الخطوات **باختصار** ومرتبة؛ **بدون** عرض منتج للبيع ما لم يطلب صراحةً.
4) رقم التواصل: ${config.storePhone}
5) ضمان المنتجات 12 شهر حيث ينطبق.
${trainingLine}
${customBlock}
${retrievalBlock}
${cartBlock}${customerBlock}

${productBlock}`;

  const prior = historyToChatMessages(ctx?.priorMessages);
  const messages = [
    { role: "system", content: systemPrompt },
    ...prior,
    { role: "user", content: userMsg.trim() },
  ];

  const modelId = resolveOpenAiModel(config);
  const frontier = /gpt-5/i.test(modelId);
  const dualCatalog = Boolean(wantsProduct && top?.product && secondP && secondP.id !== top.product.id);
  const maxTok = frontier
    ? supportOnly && !wantsProduct
      ? 1400
      : wantsProduct && top?.product
        ? dualCatalog ? 640 : 500
        : 1400
    : supportOnly && !wantsProduct
      ? 768
      : wantsProduct && top?.product
        ? dualCatalog ? 480 : 380
        : 768;

  try {
    const r = await runOpenAiMessages(config, messages, maxTok, useServerOpenAI);
    if (!r.ok) {
      console.error("OpenAI API:", r.apiMessage);
      return { text: null, failed: true, apiMessage: r.apiMessage };
    }
    return { text: r.text, failed: false };
  } catch (e) {
    console.error("OpenAI API error:", e);
    return { text: null, failed: true, apiMessage: e?.message || "network" };
  }
};

const buildMeta = (overrides, base) => ({
  productCount: base.foundProducts.length,
  category: base.searchResult.category,
  priceIntent: base.searchResult.priceIntent,
  source: "no_api",
  hadTrainingMatch: !!base.trainingMatch,
  intentGap: false,
  claudeFailed: false,
  claudeApiMessage: null,
  searchQueryUsed: base.searchQueryUsed ?? null,
  attachmentSuppressed: base.attachmentSuppressed ?? false,
  lastFocusedProductId: base.lastFocusedProductId ?? null,
  ...overrides,
});

// ─── الدالة الرئيسية ───
// chatHistory: رسائل المحادثة قبل رسالة المستخدم الحالية [{ role:'bot'|'user', text }]
export const generateResponse = async (userMsg, products, trainingData, config, chatHistory = []) => {
  const apiKey = String(config.apiKey || "").trim();
  const useServerOpenAI = Boolean(
    config.__useServerOpenAI || (config.hasOpenAiKey === true && !apiKey)
  );
  const lastFocusedProduct = getLastFocusedCatalogProduct(chatHistory, products);
  const searchQuery = buildSearchQuery(userMsg, chatHistory, products);
  const searchResult = searchProducts(searchQuery, products, 5);
  const lastUserBefore = getLastUserUtterance(chatHistory);
  const explicitSignals = hasExplicitProductSignals(userMsg);
  const topicThreadFollowup =
    Boolean(lastUserBefore) &&
    !isComplaintOrNonSalesSupport(userMsg) &&
    implicitProductMatch(lastUserBefore, products) &&
    isProductThreadFollowUp(userMsg) &&
    !topicHardSwitch(userMsg, lastUserBefore);

  const anchorBackedFollowup =
    Boolean(lastFocusedProduct) &&
    !isComplaintOrNonSalesSupport(userMsg) &&
    !isWarrantyOrPolicyQuestion(userMsg) &&
    !topicHardSwitchVsAnchor(userMsg, lastFocusedProduct) &&
    (isProductThreadFollowUp(userMsg) ||
      isShortCatalogRefinement(userMsg) ||
      isSameThreadReferentialFollowUp(userMsg));

  const refinementFollowup =
    (Boolean(lastUserBefore) &&
      isShortCatalogRefinement(userMsg) &&
      !isComplaintOrNonSalesSupport(userMsg) &&
      implicitProductMatch(lastUserBefore, products)) ||
    topicThreadFollowup ||
    anchorBackedFollowup;

  const wantsCandidate =
    userWantsProductQuery(userMsg, products, searchResult.results) || refinementFollowup;

  const top = searchResult.results[0] || null;
  const second = searchResult.results[1] || null;
  const { attach: attachCard, suppressed: attachmentSuppressed, dual: attachDual } = shouldAttachProductCard({
    wantsCandidate,
    explicitSignals,
    refinementFollowup,
    top,
    second,
    userMsg,
  });
  const wants = Boolean(wantsCandidate && attachCard);

  const warrantyOrPolicy = isWarrantyOrPolicyQuestion(userMsg);
  const supportOnly = isComplaintOrNonSalesSupport(userMsg) && !warrantyOrPolicy;
  const topForLlm = wants ? top : null;
  const secondForLlm =
    wants && attachDual && second?.product && second.product.id !== top?.product?.id ? second.product : null;
  const attachProducts =
    wants && top?.product
      ? secondForLlm
        ? [top.product, secondForLlm].filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i)
        : [top.product]
      : [];
  const retrievalNotes = buildRetrievalNotes(
    searchQuery,
    searchResult,
    wants,
    explicitSignals,
    top,
    second,
    userMsg,
    lastFocusedProduct,
    Boolean(attachDual && wants)
  );
  const trainingMatch = matchTraining(userMsg, trainingData);
  const base = {
    searchResult,
    foundProducts: attachProducts,
    trainingMatch,
    searchQueryUsed: searchQuery,
    attachmentSuppressed: Boolean(wantsCandidate && !attachCard),
    lastFocusedProductId: lastFocusedProduct?.id ?? null,
  };

  if (!apiKey && !useServerOpenAI) {
    return {
      text:
        "المحادثة الذكية معطّلة حالياً.\n" +
        "أضف مفتاح **OpenAI** من تبويب «الإعدادات» لتفعيل الردود عبر الذكاء الاصطناعي فقط (بدون وضع محلي).\n" +
        (config.storePhone ? `\n📱 للتواصل المباشر: ${config.storePhone}` : ""),
      products: [],
      meta: buildMeta({ source: "no_api", intentGap: false }, base),
    };
  }

  let claudeApiMessage = null;

  const llm = await getOpenAIChatResponse(userMsg, products, trainingMatch, config, {
    priorMessages: chatHistory,
    // نمرّر نية المنتج (لا «هل سنُرفق بطاقة») حتى يصل النموذج لمسار
    // «لا يوجد منتج مطابق — اعتذر بلطف» عندما يطلب الزبون شيئاً غير متوفّر،
    // عوضاً عن السقوط لمسار الدعم العام (الذي قد يدفعه لتلفيق منتج).
    wantsProduct: Boolean(wantsCandidate),
    topResult: topForLlm,
    secondProduct: secondForLlm,
    useServerOpenAI,
    supportOnly,
    retrievalNotes,
  });
  claudeApiMessage = llm.apiMessage || null;

  if (llm.text) {
    let outText = stripSuggestionTails(llm.text);
    const dualShown = attachProducts.length >= 2;
    if (wants && top?.product && !dualShown && !replyMatchesTopProduct(outText, top.product)) {
      outText = catalogProductLine(top.product);
    }
    return {
      text: outText,
      products: attachProducts,
      meta: buildMeta(
        { source: "openai", claudeFailed: false, claudeApiMessage: null },
        base
      ),
    };
  }

  if (trainingMatch) {
    return {
      text:
        `${trainingMatch.a}\n\n` +
        `(تعذّر الاتصال بـ OpenAI الآن — هذا رد من جدول التدريب فقط.)\n` +
        (claudeApiMessage ? `التفاصيل: ${claudeApiMessage}\n` : "") +
        (config.storePhone ? `📱 ${config.storePhone}` : ""),
      products: [],
      meta: buildMeta(
        { source: "training_fallback", claudeFailed: true, claudeApiMessage, intentGap: false },
        base
      ),
    };
  }

  const tpmHint =
    claudeApiMessage && /rate limit|tokens per min|\bTPM\b|\bRPM\b/i.test(claudeApiMessage)
      ? "\n(حدّ الرموز أو الطلبات في الدقيقة للمفتاح — انتظر قليلاً أو قلّل الطلبات السريعة، أو راجع حدودك في لوحة OpenAI.)\n"
      : "";
  return {
    text:
      "تعذّر الاتصال بالذكاء الاصطناعي (OpenAI) حالياً. جرّب لاحقاً أو راجع المفتاح والرصيد." +
      tpmHint +
      (claudeApiMessage ? `\nالسبب: ${claudeApiMessage}\n` : "") +
      (config.storePhone ? `\n📱 ${config.storePhone}` : ""),
    products: [],
    meta: buildMeta(
      { source: "error", intentGap: true, claudeFailed: true, claudeApiMessage },
      base
    ),
  };
};
