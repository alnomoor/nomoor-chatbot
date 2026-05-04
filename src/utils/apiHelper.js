// ============================================
//  utils/apiHelper.js
//  مساعد جلب المنتجات من API خارجي
// ============================================

import { flattenKeywordList } from './keywordCoerce.js';
import { BRAND_TOKENS, normalize as nmNormalize } from './searchEngine.js';

// ─── إثراء البحث: ماركة + keywords قوية لمنتجات API/نص عربي ───
const BRAND_TO_AR = {
  apple:'أبل', samsung:'سامسونج', xiaomi:'شاومي', honor:'هونر', huawei:'هواوي',
  oppo:'أوبو', realme:'ريلمي', vivo:'فيفو', tecno:'تكنو', infinix:'إنفينكس',
  nokia:'نوكيا', google:'قوقل', sony:'سوني', microsoft:'مايكروسوفت',
  nintendo:'نينتندو', philips:'فيليبس', jbl:'جي بي ال', bose:'بوز',
  beats:'بيتس', marshall:'مارشال', anker:'أنكر', baseus:'باسيوس',
  oraimo:'أورايمو', ugreen:'يوغرين', lg:'ال جي', hp:'اتش بي', dell:'ديل',
  lenovo:'لينوفو', asus:'اسوس', acer:'ايسر', msi:'إم إس آي', razer:'ريزر',
  logitech:'لوجيتك', tplink:'تي بي لينك', garmin:'غارمين', fitbit:'فيتبت',
};
const BRAND_TO_EN = {
  apple:'Apple', samsung:'Samsung', xiaomi:'Xiaomi', honor:'Honor', huawei:'Huawei',
  oppo:'Oppo', realme:'Realme', vivo:'Vivo', tecno:'Tecno', infinix:'Infinix',
  nokia:'Nokia', google:'Google', sony:'Sony', microsoft:'Microsoft',
  nintendo:'Nintendo', philips:'Philips', jbl:'JBL', bose:'Bose', beats:'Beats',
  marshall:'Marshall', anker:'Anker', baseus:'Baseus', oraimo:'Oraimo',
  ugreen:'Ugreen', lg:'LG', hp:'HP', dell:'Dell', lenovo:'Lenovo',
  asus:'ASUS', acer:'Acer', msi:'MSI', razer:'Razer', logitech:'Logitech',
  tplink:'TP-Link', garmin:'Garmin', fitbit:'Fitbit',
};

const _brandRegexFor = (token) => {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'u');
};

const detectBrandKeyFromText = (txt) => {
  const hay = ` ${nmNormalize(txt || '')} `;
  if (!hay.trim()) return null;
  for (const b of BRAND_TOKENS) {
    for (const tok of b.tokens) {
      const t = nmNormalize(tok);
      if (!t) continue;
      if (_brandRegexFor(t).test(hay)) return b.key;
    }
  }
  return null;
};

const getBrandTokensByKey = (key) => {
  const b = BRAND_TOKENS.find((x) => x.key === key);
  return b ? b.tokens : [];
};

/** يستخرج أكواد موديل alphanumeric (R50i, Q20i, BH1, A1653…) من نص */
const extractModelCodes = (text) => {
  const out = new Set();
  const re = /[A-Za-z][A-Za-z0-9]{1,15}/g;
  const s = String(text || '');
  let m;
  while ((m = re.exec(s)) !== null) {
    const w = m[0];
    if (/[0-9]/.test(w) || w.length >= 4) out.add(w.toLowerCase());
  }
  return [...out];
};

/**
 * يضيف للمنتج: brandAr/brand (إن أمكن اكتشافها من العنوان) + keywords قوية
 * (كل أسماء الماركة وعربيها/إنجليزيها/مرادفاتها + أكواد الموديل + كلمات العنوان).
 * تُستخدم على البيانات المستوردة لتقوية محرك البحث بدون إعادة جلب.
 */
export const enrichProductForSearch = (product) => {
  if (!product || typeof product !== 'object') return product;
  const titleBlob = `${product.titleAr || ''} ${product.titleEn || ''}`;

  // ─── brand detection ───
  let brandKey = null;
  if (product.brand || product.brandAr) {
    const probe = `${product.brand || ''} ${product.brandAr || ''}`;
    brandKey = detectBrandKeyFromText(probe);
  }
  if (!brandKey) brandKey = detectBrandKeyFromText(titleBlob);

  let brandAr = product.brandAr || null;
  let brand = product.brand || null;
  if (brandKey) {
    if (!brandAr) brandAr = BRAND_TO_AR[brandKey] || null;
    if (!brand) brand = BRAND_TO_EN[brandKey] || null;
  }

  // ─── keywords enrichment ───
  const kwSet = new Set(
    flattenKeywordList(product.keywords || [])
      .map((k) => String(k).trim())
      .filter(Boolean)
  );

  if (brandKey) {
    for (const tok of getBrandTokensByKey(brandKey)) {
      const t = String(tok).trim();
      if (t) kwSet.add(t);
    }
  }

  for (const code of extractModelCodes(titleBlob)) kwSet.add(code);

  String(product.titleAr || '').split(/\s+/).forEach((w) => {
    const x = w.replace(/[^\p{L}\p{N}]+/gu, '').trim();
    if (x.length >= 2) kwSet.add(x);
  });
  String(product.titleEn || '').split(/\s+/).forEach((w) => {
    const x = w.replace(/[^\p{L}\p{N}]+/gu, '').trim();
    if (x.length >= 2) kwSet.add(x.toLowerCase());
  });

  if (product.categoryAr) kwSet.add(String(product.categoryAr).trim());
  if (product.category) kwSet.add(String(product.category).trim());

  return {
    ...product,
    brandAr,
    brand,
    keywords: [...kwSet],
  };
};

const extractItems = (payload) => {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload !== 'object') return [];

  const tryArray = (v) => (Array.isArray(v) ? v : null);
  const unwrapObject = (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    for (const k of ['items', 'rows', 'records', 'list', 'results', 'hits', 'content']) {
      const a = tryArray(v[k]);
      if (a?.length) return a;
    }
    return null;
  };

  for (const key of ['data', 'products', 'items', 'results']) {
    const v = payload[key];
    const direct = tryArray(v);
    if (direct?.length) return direct;
    const inner = unwrapObject(v);
    if (inner?.length) return inner;
  }

  const nested = payload.result || payload.body || payload.payload || payload.response;
  if (nested && typeof nested === 'object') {
    for (const key of ['data', 'products', 'items']) {
      const v = nested[key];
      const direct = tryArray(v);
      if (direct?.length) return direct;
      const inner = unwrapObject(v);
      if (inner?.length) return inner;
    }
  }

  return [];
};

const toLatinDigits = (s) => {
  const AR = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669';
  let out = '';
  for (const ch of String(s || '')) {
    const i = AR.indexOf(ch);
    out += i >= 0 ? String(i) : ch;
  }
  return out;
};

const parseIqdPriceNumber = (raw) => {
  const t = toLatinDigits(raw).replace(/[\s,\u066C،٬]/g, '').replace(/\./g, '');
  const n = parseInt(t, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const fnv1aHex = (str) => {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
};

const inferBrandFromTitle = (title) => {
  const t = String(title || '');
  if (/ايفون|آيفون|iphone|أبل|ابل|apple|ipad|ايباد|macbook|airpods/i.test(t))
    return { brandAr: 'أبل', brand: 'Apple' };
  if (/سامسونج|galaxy|samsung/i.test(t)) return { brandAr: 'سامسونج', brand: 'Samsung' };
  if (/شاومي|xiaomi|redmi|poco/i.test(t)) return { brandAr: 'شاومي', brand: 'Xiaomi' };
  return { brandAr: null, brand: null };
};

const inferCategoryFromTextBlob = (blob) => {
  const b = String(blob || '');
  if (/ايباد|ipad|تابلت/i.test(b)) return { categoryAr: 'أجهزة لوحية', category: 'tablets' };
  if (/سماعة|headphone|airpods|jbl/i.test(b)) return { categoryAr: 'صوتيات', category: 'audio' };
  if (/بلي|بلايستيشن|ps5|xbox|قيمنق/i.test(b)) return { categoryAr: 'ألعاب', category: 'gaming' };
  if (/لابتوب|macbook|كمبيوتر|تجميعة/i.test(b)) return { categoryAr: 'حاسوب', category: 'computers' };
  if (/موبايل|هاتف|جوال|تلفون|iphone|ايفون/i.test(b)) return { categoryAr: 'هواتف', category: 'phones' };
  return { categoryAr: 'عام', category: 'general' };
};

const CATALOG_TEXT_KEYS = [
  'text',
  'Text',
  'content',
  'message',
  'body',
  'description',
  'prompt',
  'transcript',
  'value',
  'output',
  'llmText',
  'caption',
  'summary',
];

export const pickCatalogText = (item) => {
  if (!item || typeof item !== 'object') return '';
  let best = '';
  for (const k of CATALOG_TEXT_KEYS) {
    const v = item[k];
    if (typeof v !== 'string') continue;
    const t = v.trim().replace(/\u0640/g, '');
    if (!t) continue;
    if (/المنتج\s*:/.test(t) && /السعر\s*:/.test(t) && t.length >= best.length) best = t;
  }
  return best;
};

const isTextCatalogPayload = (t) =>
  Boolean(t && typeof t === 'string' && /المنتج\s*:/.test(t) && /السعر\s*:/.test(t));

const sanitizeCatalogSourceString = (raw) =>
  String(raw || '')
    .replace(/\u0640/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\u200f|\u200e|\u2066|\u2067|\u2068|\u2069/g, '')
    .normalize('NFKC')
    .trim();

const isParsedAvailabilityOutOfStock = (availabilityLine) => {
  const a = sanitizeCatalogSourceString(availabilityLine);
  if (!a) return false;
  return /غير\s*متوفر|غير\s*متاح|غير\s*موجود\s*حالياً|لا\s*يوجد\s*في\s*المخزن|نفد(?:ت)?\s*(?:المخزون|الكمية)|sold\s*out|\bout\s*of\s*stock\b|\bunavailable\b/i.test(
    a
  );
};

const parseArabicCatalogTextBlock = (fullRaw) => {
  const full = sanitizeCatalogSourceString(fullRaw);
  if (!full) return null;

  const idxAfter = (re) => {
    const m = re.exec(full);
    return m ? m.index + m[0].length : -1;
  };
  const idxAt = (re) => {
    const m = re.exec(full);
    return m ? m.index : -1;
  };

  const iProd = idxAt(/المنتج\s*:/);
  const iProdEnd = idxAfter(/المنتج\s*:/);
  const iOpts = idxAt(/الخيارات\s*:/);
  const iOptsEnd = idxAfter(/الخيارات\s*:/);
  const iSpecs = idxAt(/المواصفات\s*:/);
  const iSpecsEnd = idxAfter(/المواصفات\s*:/);
  const iPrice = idxAt(/السعر\s*:/);
  const iPriceEnd = idxAfter(/السعر\s*:/);
  const iAvail = idxAt(/حالة التوفر\s*:/);
  const iAvailEnd = idxAfter(/حالة التوفر\s*:/);
  const iKw = idxAt(/كلمات دلالية\s*:/);
  const iKwEnd = idxAfter(/كلمات دلالية\s*:/);

  let titleBase = '';
  if (iProdEnd >= 0 && iProd >= 0) {
    const end = iOpts > iProd ? iOpts : full.length;
    titleBase = full.slice(iProdEnd, end).trim().replace(/\.$/, '').trim();
  }

  let optionsLine = '';
  if (iOptsEnd >= 0 && iSpecs > iOpts) {
    optionsLine = full.slice(iOptsEnd, iSpecs).trim().replace(/\.$/, '').trim();
  }

  let specsBody = '';
  if (iSpecsEnd >= 0 && iPrice > iSpecs) {
    specsBody = full.slice(iSpecsEnd, iPrice).trim();
  } else if (iSpecsEnd >= 0) {
    const candidates = [iAvail, iKw].filter((x) => x > iSpecs);
    const endBound = candidates.length ? Math.min(...candidates) : full.length;
    specsBody = full.slice(iSpecsEnd, endBound).trim();
  }

  let priceNum = 0;
  if (iPriceEnd >= 0 && iPrice >= 0) {
    const afterPrice = full.slice(iPriceEnd);
    const m = afterPrice.match(/^\s*([\d\u0660-\u0669\u066C\u066B,\s،٬]+)/);
    if (m) priceNum = parseIqdPriceNumber(m[1]);
  }

  let availability = '';
  if (iAvailEnd >= 0 && iAvail >= 0) {
    const end = iKw > iAvail ? iKw : full.length;
    availability = full.slice(iAvailEnd, end).trim().replace(/\.$/, '').trim();
  }

  const kwArr = [];
  if (iKwEnd >= 0 && iKw >= 0) {
    const tail = full.slice(iKwEnd).trim().replace(/\.$/, '');
    tail.split(/[،,]/).forEach((p) => {
      const x = p.trim();
      if (x) kwArr.push(x);
    });
  }

  return { titleBase, optionsLine, specsBody, priceNum, availability, keywords: kwArr, full };
};

const isTextCatalogApiRow = (item) => isTextCatalogPayload(pickCatalogText(item));

const absImageUrl = (u) => {
  const s = String(u || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  return '';
};

const buildProductFromTextCatalogRow = (item, index) => {
  const raw = pickCatalogText(item);
  const parsed = parseArabicCatalogTextBlock(raw);
  if (!parsed || !parsed.titleBase) return null;
  if (isParsedAvailabilityOutOfStock(parsed.availability)) return null;

  let titleAr = parsed.titleBase;
  if (parsed.optionsLine && parsed.optionsLine !== '—' && parsed.optionsLine !== '-') {
    titleAr = `${parsed.titleBase} — ${parsed.optionsLine}`;
  }

  const urls = [];
  const u1 = absImageUrl(item.previewImageUrl);
  if (u1 && !urls.includes(u1)) urls.push(u1);
  if (Array.isArray(item.imageUrls)) {
    item.imageUrls.forEach((x) => {
      const u = absImageUrl(x);
      if (u && !urls.includes(u)) urls.push(u);
    });
  }

  const { brandAr, brand } = inferBrandFromTitle(parsed.titleBase);
  const blobForCat = `${parsed.titleBase} ${parsed.keywords.join(' ')} ${parsed.optionsLine}`;
  const cat = inferCategoryFromTextBlob(blobForCat);

  const highlight = parsed.availability
    ? parsed.availability.length <= 120
      ? parsed.availability
      : `${parsed.availability.slice(0, 117)}…`
    : null;

  const kwSet = new Set(parsed.keywords.map((k) => String(k).trim()).filter(Boolean));
  parsed.titleBase.split(/\s+/).forEach((w) => {
    if (w.length > 1) kwSet.add(w);
  });
  String(parsed.optionsLine || '')
    .split(/[\s،,]+/)
    .forEach((w) => {
      if (w.length > 1) kwSet.add(w);
    });

  const id = `txt-${fnv1aHex(parsed.full)}-${index}`;

  return {
    id,
    titleAr,
    titleEn: '',
    price: parsed.priceNum,
    comparePrice: null,
    category: cat.category,
    categoryAr: cat.categoryAr,
    brandAr,
    brand,
    orders: Number(item.orders || item.orderCount || 0) || 0,
    warranty: 0,
    keywords: [...kwSet],
    specs: parsed.specsBody,
    highlight: parsed.availability ? highlight : null,
    imageUrl: urls[0] || null,
    imageUrls: urls,
  };
};

export function normalizeCatalogProducts(products) {
  if (!Array.isArray(products)) return [];
  return products
    .map((p, i) => {
      const raw = pickCatalogText(p);
      let base = p;
      if (isTextCatalogPayload(raw)) {
        const title = String(p?.titleAr || p?.title || p?.name || '').trim();
        const price = Number(p?.price) || 0;
        if (!(title && price > 0)) {
          const built = buildProductFromTextCatalogRow({ ...p, text: raw }, i);
          if (!built) {
            const pre = parseArabicCatalogTextBlock(raw);
            if (pre && isParsedAvailabilityOutOfStock(pre.availability) && !title) return null;
          } else {
            base = { ...p, ...built, id: p.id || built.id };
          }
        }
      }
      return enrichProductForSearch(base);
    })
    .filter((x) => x != null);
}

// ─── Pagination helpers ───
const numFrom = (...vals) => {
  for (const v of vals) {
    if (v == null) continue;
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
};

const PAGE_PARAM_KEYS = ['page', 'pageNumber', 'page_number', 'pageNum', 'p'];
const LIMIT_PARAM_KEYS = ['limit', 'per_page', 'perPage', 'pageSize', 'page_size', 'count', 'size', 'take'];

const detectPaginationFromResponse = (data, headers) => {
  const meta =
    (data && typeof data === 'object' && (data.meta || data.pagination || data._meta || data.paging)) || {};
  const total = numFrom(
    meta.total,
    meta.totalCount,
    meta.total_count,
    meta.totalItems,
    meta.total_items,
    meta.count,
    data?.total,
    data?.totalCount,
    data?.total_count,
    data?.totalItems,
    data?.count
  );
  const totalPages = numFrom(
    meta.totalPages,
    meta.total_pages,
    meta.pages,
    meta.lastPage,
    meta.last_page,
    data?.totalPages,
    data?.total_pages,
    data?.lastPage
  );
  const currentPage = numFrom(
    meta.currentPage,
    meta.current_page,
    meta.page,
    data?.page,
    data?.currentPage
  );
  const pageSize = numFrom(
    meta.perPage,
    meta.per_page,
    meta.pageSize,
    meta.page_size,
    meta.limit,
    data?.perPage,
    data?.pageSize,
    data?.limit
  );

  // Cursor / next URL
  const nextCursor =
    data?.nextCursor ?? data?.next_cursor ?? data?.cursor?.next ?? meta?.nextCursor ?? meta?.next_cursor ?? null;
  let nextUrl =
    (typeof data?.nextPageUrl === 'string' && data.nextPageUrl) ||
    (typeof data?.next_page_url === 'string' && data.next_page_url) ||
    (typeof data?.next === 'string' && data.next) ||
    (typeof data?.links?.next === 'string' && data.links.next) ||
    (typeof meta?.next === 'string' && meta.next) ||
    null;

  // RFC 5988 Link header
  if (!nextUrl && headers) {
    const linkHeader = headers.get?.('link') || headers.get?.('Link') || '';
    const m = /<([^>]+)>\s*;\s*rel="?next"?/i.exec(linkHeader);
    if (m) nextUrl = m[1];
  }

  return { total, totalPages, currentPage, pageSize, nextCursor, nextUrl };
};

const ensureLimitParam = (urlObj, defaultLimit = 1000) => {
  for (const k of LIMIT_PARAM_KEYS) {
    if (urlObj.searchParams.has(k)) return; // المستخدم حدد limit بنفسه
  }
  urlObj.searchParams.set('limit', String(defaultLimit));
};

const detectPageParamKey = (urlObj) => {
  for (const k of PAGE_PARAM_KEYS) {
    if (urlObj.searchParams.has(k)) return k;
  }
  return 'page';
};

const mapApiItem = (item, i) => {
  if (isTextCatalogApiRow(item)) {
    const fromText = buildProductFromTextCatalogRow(item, i);
    if (fromText) return enrichProductForSearch(fromText);
    return null;
  }
  return enrichProductForSearch({
    id: item.id || `api-${i}`,
    titleAr: item.titleAr || item.title || item.name || `منتج ${i + 1}`,
    titleEn: item.titleEn || '',
    price: Number(item.price) || 0,
    comparePrice: item.comparePrice || null,
    category: (item.category?.nameEn || item.category || 'general').toLowerCase().replace(/\s+/g, '_'),
    categoryAr: item.category?.nameAr || item.categoryAr || 'عام',
    brandAr: item.brand?.nameAr || item.brandAr || null,
    brand: item.brand?.nameEn || item.brand || null,
    orders: item.orderCount || item.orders || 0,
    warranty: item.warrantyMonths || 12,
    keywords: flattenKeywordList([
      ...(item.keywords || []),
      ...(item.titleAr || '').split(/\s+/).filter((w) => w.length > 1),
      ...(item.titleEn || '').split(/\s+/).filter((w) => w.length > 1),
      item.brand?.nameAr,
      item.brand?.nameEn,
      item.category?.nameAr,
      item.category?.nameEn,
    ]),
    specs: item.specs || '',
    highlight: null,
    imageUrl: item.imageUrl || item.previewImageUrl || null,
    imageUrls: Array.isArray(item.imageUrls) ? item.imageUrls.filter(Boolean) : [],
  });
};

/**
 * يجلب كل المنتجات مع دعم pagination تلقائي + استبعاد منتجات السعر صفر/السلبي.
 * يكتشف:
 *   - page / pageNumber / pageNum
 *   - limit / per_page / pageSize / count
 *   - nextPageUrl / next_page_url / links.next / data.next
 *   - cursor / next_cursor
 *   - HTTP Link header (rel="next")
 *   - meta.total / meta.totalPages / meta.currentPage
 *
 * @param {string} url
 * @param {{ onProgress?: (info: object) => void, maxPages?: number, maxItems?: number, includeZeroPrice?: boolean }} [options]
 */
export const fetchProductsFromAPI = async (url, options = {}) => {
  const { onProgress, maxPages = 60, maxItems = 20000, includeZeroPrice = false } = options;
  if (!url?.trim()) throw new Error('الرجاء إدخال رابط API');

  const base = (() => {
    try {
      return new URL(url, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    } catch {
      throw new Error('رابط API غير صالح');
    }
  })();

  // أول طلب: نزيد limit كبيراً إن لم يحدده المستخدم — كثير من الـ APIs ستعطينا كل شيء بطلب واحد
  const firstUrl = new URL(base);
  ensureLimitParam(firstUrl, 1000);

  const allItems = [];
  const seenIds = new Set();
  let pageNum = 1;
  let totalPages = 0;
  let totalCount = 0;
  let nextRequestUrl = firstUrl.toString();
  let lastResponseSize = 0;

  while (pageNum <= maxPages && allItems.length < maxItems) {
    const res = await fetch(nextRequestUrl);
    if (!res.ok) {
      if (pageNum === 1) throw new Error(`HTTP Error: ${res.status}`);
      break; // فشل وسط المسار — نكتفي بما جلبناه
    }
    const data = await res.json().catch(() => ({}));
    const items = extractItems(data);
    if (!items.length) break;

    const meta = detectPaginationFromResponse(data, res.headers);
    if (meta.total > totalCount) totalCount = meta.total;
    if (meta.totalPages > totalPages) totalPages = meta.totalPages;

    let added = 0;
    for (const it of items) {
      const idKey = it?.id != null ? `id:${String(it.id)}` : `idx:${allItems.length + added}`;
      if (seenIds.has(idKey)) continue;
      seenIds.add(idKey);
      allItems.push(it);
      added += 1;
      if (allItems.length >= maxItems) break;
    }
    lastResponseSize = items.length;

    if (typeof onProgress === 'function') {
      onProgress({
        page: pageNum,
        totalPages,
        fetched: allItems.length,
        total: totalCount,
        added,
      });
    }

    if (added === 0) break;
    if (totalCount && allItems.length >= totalCount) break;

    // تحديد رابط الصفحة التالية
    if (meta.nextUrl) {
      try {
        nextRequestUrl = new URL(meta.nextUrl, base).toString();
      } catch {
        break;
      }
    } else if (meta.nextCursor) {
      const u = new URL(nextRequestUrl);
      u.searchParams.set('cursor', String(meta.nextCursor));
      nextRequestUrl = u.toString();
    } else if (totalPages && pageNum >= totalPages) {
      break;
    } else {
      // page-based fallback — نحاول التالي
      const u = new URL(nextRequestUrl);
      const key = detectPageParamKey(u);
      u.searchParams.set(key, String(pageNum + 1));
      nextRequestUrl = u.toString();
      // إذا الصفحة الأولى رجعت أقل من limit، فلا داعي للمحاولة ثانية
      if (
        !totalCount &&
        !totalPages &&
        pageNum === 1 &&
        lastResponseSize < numFrom(meta.pageSize, firstUrl.searchParams.get('limit')) &&
        lastResponseSize < 100
      ) {
        break;
      }
    }

    pageNum += 1;
  }

  if (!allItems.length) throw new Error('لم يتم العثور على منتجات في الاستجابة');

  const mapped = allItems.map(mapApiItem).filter((r) => r != null);
  const normalized = normalizeCatalogProducts(mapped);

  let removedZero = 0;
  let final = normalized;
  if (!includeZeroPrice) {
    final = normalized.filter((p) => {
      const price = Number(p?.price);
      const ok = Number.isFinite(price) && price > 0;
      if (!ok) removedZero += 1;
      return ok;
    });
  }

  if (typeof onProgress === 'function') {
    onProgress({
      done: true,
      fetched: allItems.length,
      kept: final.length,
      removedZeroPrice: removedZero,
      total: totalCount,
    });
  }

  return final;
};

export const generateEmbedCode = (origin, botName) => {
  const slug = (botName || 'chatbot').replace(/\s+/g, '-');
  return `<!-- النمور شات بوت - ${botName} -->
<script>
(function(){
  var open = false;
  // Chat Frame
  var frame = document.createElement('iframe');
  frame.src = '${origin}/widget/${slug}';
  frame.style.cssText = 'position:fixed;bottom:90px;right:20px;width:380px;height:560px;border:none;border-radius:20px;box-shadow:0 12px 48px rgba(0,0,0,0.5);z-index:99999;display:none;transition:all 0.3s;';
  document.body.appendChild(frame);
  // Toggle Button
  var btn = document.createElement('div');
  btn.innerHTML = '🐆';
  btn.style.cssText = 'position:fixed;bottom:20px;right:20px;width:60px;height:60px;background:linear-gradient(135deg,#f59e0b,#ea580c);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:28px;cursor:pointer;z-index:100000;box-shadow:0 6px 24px rgba(245,158,11,0.5);transition:transform 0.2s;';
  btn.onmouseenter = function(){ btn.style.transform='scale(1.1)'; };
  btn.onmouseleave = function(){ btn.style.transform='scale(1)'; };
  btn.onclick = function(){
    open = !open;
    frame.style.display = open ? 'block' : 'none';
    btn.innerHTML = open ? '✕' : '🐆';
    btn.style.fontSize = open ? '22px' : '28px';
  };
  document.body.appendChild(btn);
})();
</script>`;
};

export const generateWidgetLink = (origin, botName) => {
  const slug = (botName || 'chatbot').replace(/\s+/g, '-');
  return `${origin}/chat/${slug}`;
};
