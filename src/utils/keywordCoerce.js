// ============================================
//  تحويل كلمات مفتاحية قد تكون كائنات (API) إلى نصوص للبحث والواجهة
// ============================================

/**
 * يحوّل عنصراً واحداً (نص، رقم، أو كائن من API) إلى سلسلة واحدة.
 */
export function valueToPlainKeyword(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v).trim();
  if (typeof v === 'boolean') return '';
  if (typeof v === 'object' && !Array.isArray(v)) {
    const direct =
      v.text ??
      v.keyword ??
      v.value ??
      v.label ??
      v.name ??
      v.title ??
      v.word;
    if (typeof direct === 'string' && direct.trim()) return direct.trim();
    const ar = v.nameAr ?? v.ar ?? v.name_ar ?? v.valueAr;
    const en = v.nameEn ?? v.en ?? v.name_en ?? v.valueEn;
    const pair = [ar, en]
      .filter((x) => typeof x === 'string' && x.trim())
      .join(' ')
      .trim();
    if (pair) return pair;
    if (typeof v.name === 'string' && v.name.trim()) return v.name.trim();
  }
  if (Array.isArray(v)) {
    const inner = v.map(valueToPlainKeyword).filter(Boolean).join(' ').trim();
    return inner;
  }
  const s = String(v).trim();
  if (s === '[object Object]') return '';
  return s;
}

/** مصفوفة كلمات قد تحتوي نصوصاً أو كائنات → مصفوفة نصوص نظيفة */
export function flattenKeywordList(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const x of arr) {
    const s = valueToPlainKeyword(x);
    if (s.length > 1) out.push(s);
  }
  return out;
}
