// ============================================
//  utils/searchEngine.js
//  محرك البحث الذكي - Arabic & Iraqi Dialect
// ============================================

const ARABIC_NORM = {
  'أ':'ا','إ':'ا','آ':'ا','ٱ':'ا',
  'ة':'ه','ى':'ي','ؤ':'و','ئ':'ي',
};

export const normalize = (text) => {
  let r = (text || '').toLowerCase().trim();
  for (const [k,v] of Object.entries(ARABIC_NORM))
    r = r.replace(new RegExp(k,'g'), v);
  return r.replace(/[ًٌٍَُِّْ]/g, '');
};

export const tokenize = (text) =>
  normalize(text)
    .replace(/[؟?!.,،؛:;()\[\]"'`~@#$%^&*+=<>/\\|_\-]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 0);

// ============================================
//  تحويل العربي ↔ اللاتيني للأحرف المكتوبة بالعربية
//  (مثلاً "اي" = i، "ار" = r، "ر50 اي" = r50i)
// ============================================

// أسماء الحروف الإنجليزية مكتوبة بالعربية → الحرف اللاتيني المقابل
const AR_LETTER_WORD_TO_EN = {
  'اي':'i','إي':'i','أي':'i','آي':'i','اى':'i','إى':'i',
  'ار':'r','إر':'r','أر':'r','آر':'r',
  'بي':'b','بى':'b','بيه':'b',
  'سي':'c','سى':'c','سيه':'c',
  'دي':'d','دى':'d','ديه':'d',
  'اف':'f','إف':'f','أف':'f',
  'جي':'g','جى':'g','جيه':'g','جى':'g',
  'اتش':'h','إتش':'h','هاتش':'h','هتش':'h',
  'كي':'k','كى':'k','كيه':'k',
  'ال':'l','إل':'l','أل':'l',
  'ام':'m','إم':'m','أم':'m','ميم':'m',
  'ان':'n','إن':'n','أن':'n','نون':'n',
  'او':'o','أو':'o','اوه':'o',
  'بيه':'p','بى':'p','بي':'p',
  'كيو':'q','كيوه':'q','كيوو':'q',
  'اس':'s','إس':'s','أس':'s','اسه':'s','اسس':'s',
  'تي':'t','تى':'t','تيه':'t',
  'يو':'u','يوو':'u',
  'في':'v','فيه':'v',
  'دبليو':'w','دبليوه':'w','دبلو':'w','دابليو':'w',
  'اكس':'x','إكس':'x','أكس':'x','اكسس':'x',
  'واي':'y','واى':'y','وايه':'y',
  'زد':'z','زى':'z','زي':'z','زاد':'z','زيت':'z',
};

// مصطلحات تقنية شائعة مكتوبة عربياً → الإنجليزي
const AR_TECH_TERMS = {
  'بلوتوث':'bluetooth','بلوتوس':'bluetooth',
  'واي فاي':'wifi','وايفاي':'wifi',
  'يو اس بي':'usb','يواسبي':'usb',
  'اتش دي':'hd','اتش دي ام اي':'hdmi','اتش دي ام آي':'hdmi',
  'اف بي اس':'fps',
  'ام ام':'mm','سم':'cm',
  'كيلو':'kg','كيلوغرام':'kg','كيلو غرام':'kg',
  'ميجا':'mb','ميغا':'mb',
  'جيجا':'gb','قيقا':'gb','غيغا':'gb',
  'تيرا':'tb','تيرابايت':'tb',
  'هيرتز':'hz','هرتز':'hz',
  'انش':'inch','بوصه':'inch','بوصة':'inch',
  'بي اس':'ps','بي اس 5':'ps5','بي اس 4':'ps4','بي اس 3':'ps3',
  'بي سي':'pc',
  'اي بي':'ip','آي بي':'ip',
  'ايه ار':'ar','في ار':'vr',
  'سي بي يو':'cpu','جي بي يو':'gpu',
  'رام':'ram','روم':'rom',
  'ايس اس دي':'ssd','اس اس دي':'ssd','اتش دي دي':'hdd','اتش دي دى':'hdd',
};

// أحرف عربية فردية → لاتينية (تستخدم فقط مع كود موديل: ر50 → r50)
const AR_SINGLE_LETTER_TO_EN = {
  'ا':'a','أ':'a','إ':'a','آ':'a',
  'ب':'b','ت':'t','ث':'th',
  'ج':'j','ح':'h','خ':'kh',
  'د':'d','ذ':'d',
  'ر':'r','ز':'z',
  'س':'s','ش':'sh','ص':'s','ض':'d',
  'ط':'t','ظ':'z',
  'ع':'a','غ':'g',
  'ف':'f','ق':'q','ك':'k','ل':'l',
  'م':'m','ن':'n','ه':'h',
  'و':'w','ي':'y',
};

// كلمات أرقام عربية → أرقام
const AR_NUM_WORDS = {
  'صفر':'0','واحد':'1','احد':'1','واحدة':'1','اول':'1','اولى':'1',
  'اثنين':'2','اثنان':'2','اتنين':'2','ثاني':'2','ثانية':'2',
  'ثلاثة':'3','ثلاث':'3','ثلاثه':'3','ثالث':'3','ثلث':'3',
  'اربعة':'4','اربع':'4','اربعه':'4','رابع':'4',
  'خمسة':'5','خمس':'5','خمسه':'5','خامس':'5',
  'ستة':'6','ست':'6','سته':'6','سادس':'6',
  'سبعة':'7','سبع':'7','سبعه':'7','سابع':'7',
  'ثمانية':'8','ثمان':'8','ثمانيه':'8','ثامن':'8',
  'تسعة':'9','تسع':'9','تسعه':'9','تاسع':'9',
  'عشرة':'10','عشر':'10','عاشر':'10','عشره':'10',
  'عشرين':'20','ثلاثين':'30','اربعين':'40','خمسين':'50',
  'ستين':'60','سبعين':'70','ثمانين':'80','تسعين':'90',
  'مئة':'100','ميه':'100','مية':'100','مائة':'100',
  'الف':'1000','ألف':'1000',
  'مليون':'1000000','مليار':'1000000000',
};

// Compound terms (multi-token) — نفحص قبل الـ single-token
const AR_COMPOUND_PHRASES = [
  ['واي', 'فاي', 'wifi'],
  ['اتش', 'دي', 'hd'],
  ['اف', 'بي', 'اس', 'fps'],
  ['اي', 'بي', 'اس', 'ips'],
  ['اي', 'بي', 'ip'],
  ['اتش', 'دي', 'ام', 'اي', 'hdmi'],
  ['اتش', 'دي', 'ام', 'آي', 'hdmi'],
  ['اف', 'اتش', 'دي', 'fhd'],
  ['كيو', 'اتش', 'دي', 'qhd'],
  ['يو', 'اس', 'بي', 'usb'],
  ['اس', 'اس', 'دي', 'ssd'],
  ['ايه', 'ار', 'ar'],
  ['في', 'ار', 'vr'],
  ['سي', 'بي', 'يو', 'cpu'],
  ['جي', 'بي', 'يو', 'gpu'],
  ['بي', 'اس', '5', 'ps5'],
  ['بي', 'اس', '4', 'ps4'],
  ['بي', 'سي', 'pc'],
  ['اكس', 'بوكس', 'xbox'],
];

/**
 * يضيف للاستعلام نسخاً لاتينية للأحرف المكتوبة بالعربية + الأرقام بالكلمات.
 * مثال: "ابي r50 اي" → "ابي r50 اي r50i i"
 *       "تجميعة بـ ار تي اكس 4060" → "... rtx 4060"
 *       "خمسين الف" → "... 50 1000 50000 50الف"
 * نُضيف، لا نستبدل، حتى لا نفقد المعنى الأصلي.
 */
export const expandQueryArabicLatin = (query) => {
  const raw = String(query || '');
  if (!raw.trim()) return raw;

  const baseNorm = normalize(raw);
  const cleaned = baseNorm.replace(/[؟?!.,،؛:;()\[\]"'`~@#$%^&*+=<>/\\|_\-]/g, ' ');
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (!tokens.length) return raw;

  const extras = new Set();
  const replaced = tokens.map((t) => {
    if (AR_LETTER_WORD_TO_EN[t]) return AR_LETTER_WORD_TO_EN[t];
    if (AR_NUM_WORDS[t]) return AR_NUM_WORDS[t];
    if (AR_TECH_TERMS[t]) return AR_TECH_TERMS[t];

    // ر50, ت5, ب10 → r50, t5, b10
    const m1 = t.match(/^([\u0621-\u064A])(\d.*)$/);
    if (m1 && AR_SINGLE_LETTER_TO_EN[m1[1]]) {
      return AR_SINGLE_LETTER_TO_EN[m1[1]] + m1[2];
    }
    // 50ر → 50r
    const m2 = t.match(/^(\d+)([\u0621-\u064A])$/);
    if (m2 && AR_SINGLE_LETTER_TO_EN[m2[2]]) {
      return m2[1] + AR_SINGLE_LETTER_TO_EN[m2[2]];
    }
    return t;
  });

  // Compound phrase replacements (مثل "اف بي اس" → "fps")
  for (const phrase of AR_COMPOUND_PHRASES) {
    const seq = phrase.slice(0, -1);
    const target = phrase[phrase.length - 1];
    for (let i = 0; i + seq.length <= replaced.length; i += 1) {
      let ok = true;
      for (let j = 0; j < seq.length; j += 1) {
        if (replaced[i + j] !== seq[j] && tokens[i + j] !== seq[j]) {
          ok = false;
          break;
        }
      }
      if (ok) extras.add(target);
    }
  }

  // دمج tokens متجاورة كلها لاتينية/أرقام لتشكيل أكواد موديل (R50i, FHD…)
  let i = 0;
  while (i < replaced.length) {
    if (/^[a-z0-9]+$/.test(replaced[i])) {
      let combined = '';
      let count = 0;
      let j = i;
      while (j < replaced.length && /^[a-z0-9]+$/.test(replaced[j])) {
        combined += replaced[j];
        count += 1;
        j += 1;
      }
      if (count >= 2) extras.add(combined);
      i = j;
    } else {
      i += 1;
    }
  }

  // أضف الـ replaced tokens الفريدة كـ extras (لتعزيز السكور)
  for (let k = 0; k < replaced.length; k += 1) {
    if (replaced[k] !== tokens[k]) extras.add(replaced[k]);
  }

  if (!extras.size) return raw;
  return `${raw} ${[...extras].join(' ')}`;
};

// مرادفات عراقية + عربية
export const SYNONYMS = {
  "تلفون":["هاتف","موبايل","جهاز","جوال","فون","صبيانه","تلفونه","موبايله"],
  "موبايل":["هاتف","تلفون","جهاز","فون","جوال"],
  "سماعه":["سماعة","سماعات","هدفون","هيدفون","ايربودز","بودز","earbuds","headphone"],
  "سماعة":["سماعات","سماعه","هدفون","ايربودز","بودز"],
  "بلي":["بليستيشن","بلايستيشن","playstation","ps","سوني"],
  "يدة":["يد","كنترولر","دراع","ذراع","controller","جوستك"],
  "قيمنق":["العاب","قيمنغ","gaming","لعب","كيم","العاب فيديو"],
  "ابل":["apple","أبل","ايفون","آبل"],
  "ساعه":["ساعة","واتش","watch","سمارت واتش"],
  "ابي":["اريد","ابغى","اشتري","بدي","عاوز","محتاج"],
  "اكو":["يوجد","عندكم","موجود","فد","هل يوجد","متوفر"],
  "شنو":["ماهو","ايش","شو","ماذا","ما هو"],
  "رخيص":["ارخص","اقل سعر","مو غالي","بسعر زين","اقتصادي"],
  "غالي":["اغلى","فخم","فاخر","اعلى سعر","بريميوم"],
  "احسن":["افضل","اجود","الافضل","best","اعلى جودة"],
  "كرسي":["chair","كرسي قيمنق","كرسي مكتب","كرسي العاب"],
  "تجميعه":["تجميعة","بي سي","كمبيوتر","حاسوب","pc","كيس"],
  "تتبع":["تراكر","tracker","اير تاق","airtag","موقع"],
  "ميزان":["وزن","scale","ميزان ذكي"],
  // شاشات العرض (مونيتور) — ليس شاشة الموبايل
  "شاشة عرض":["شاشات عرض","مونيتور","monitor","شاشة مكتب","شاشة كمبيوتر"],
  "مونيتور":["monitor","شاشة عرض","شاشات عرض","display","ديسبلاي"],
  "ايباد":["ipad","tablet","تابلت","لوحي","أيباد","تاب","ايباد اير","ايباد برو","ipad air","ipad pro"],
  "ساوندكور":["soundcore","ساوند كور","sound core"],
  "انكر":["anker","أنكر","انكر"],
  "اورايمو":["oraimo","أورايمو","فري بودز","freepods"],
};

// إذا وُجدت هذه الكلمات مع «شاشة» فالمرجع غالباً الموبايل وليس المونيتور
const PHONE_SCREEN_HINTS = [
  "تلفون","موبايل","هاتف","جوال","ايفون","iphone","phone","mobile",
  "صبيانه","تلفونه","موبايله","فون",
];

const TABLET_SCREEN_HINTS = ["ايباد","ipad","تاب","tablet","لوحي"];
const WEARABLE_SCREEN_HINTS = ["ساعه","ساعة","watch","واتش","سمارت"];
const LAPTOP_SCREEN_HINTS = ["لابتوب","لاب","laptop","notebook","نوتبوك"];

/**
 * قاموس الماركات المعروفة لربط طلب الزبون بالمنتج. كل ماركة لها عدّة بدائل
 * (إنجليزي/عربي/مرادف شائع). إن ذكر الزبون ماركة هنا ولم تتطابق مع المنتج
 * تُطبّق عقوبة قوية لتجنّب «جلب ماركة ثانية محل اللي طلبها».
 */
export const BRAND_TOKENS = [
  { key: "apple",     tokens: ["apple", "ابل", "أبل", "آبل", "ايفون", "iphone", "آيفون", "ipad", "ايباد", "أيباد", "macbook", "airpods", "imac", "watch ultra"] },
  { key: "samsung",   tokens: ["samsung", "سامسونج", "غالاكسي", "galaxy"] },
  { key: "xiaomi",    tokens: ["xiaomi", "شاومي", "redmi", "ريدمي", "poco", "بوكو"] },
  { key: "honor",     tokens: ["honor", "هونر"] },
  { key: "huawei",    tokens: ["huawei", "هواوي"] },
  { key: "oppo",      tokens: ["oppo", "اوبو", "أوبو"] },
  { key: "realme",    tokens: ["realme", "ريلمي"] },
  { key: "vivo",      tokens: ["vivo", "فيفو"] },
  { key: "tecno",     tokens: ["tecno", "تكنو"] },
  { key: "infinix",   tokens: ["infinix", "انفينكس", "إنفينكس"] },
  { key: "nokia",     tokens: ["nokia", "نوكيا"] },
  { key: "google",    tokens: ["google", "pixel", "بكسل", "قوقل", "غوغل"] },
  { key: "sony",      tokens: ["sony", "سوني", "playstation", "بلايستيشن", "بليستيشن", "ps5", "ps4", "ps3", "ps2", "بلي"] },
  { key: "microsoft", tokens: ["microsoft", "مايكروسوفت", "xbox", "اكس بوكس", "إكس بوكس", "اكسبوكس"] },
  { key: "nintendo",  tokens: ["nintendo", "نينتندو", "switch", "سويتش"] },
  { key: "philips",   tokens: ["philips", "فلبس", "فيلبس", "فيليبس", "فيليبيس"] },
  { key: "jbl",       tokens: ["jbl", "جي بي ال", "جيبيال"] },
  { key: "bose",      tokens: ["bose", "بوز"] },
  { key: "beats",     tokens: ["beats", "بيتس"] },
  { key: "marshall",  tokens: ["marshall", "مارشال"] },
  { key: "anker",     tokens: ["anker", "انكر", "أنكر", "soundcore", "ساوندكور", "ساوند كور"] },
  { key: "baseus",    tokens: ["baseus", "باسيوس", "بيسس"] },
  { key: "oraimo",    tokens: ["oraimo", "اورايمو", "أورايمو", "freepods"] },
  { key: "ugreen",    tokens: ["ugreen", "يوغرين", "يوجرين"] },
  { key: "lg",        tokens: ["lg", "ال جي", "ألجي", "اليجي"] },
  { key: "hp",        tokens: ["hp", "اتش بي", "إتش بي"] },
  { key: "dell",      tokens: ["dell", "ديل"] },
  { key: "lenovo",    tokens: ["lenovo", "لينوفو"] },
  { key: "asus",      tokens: ["asus", "اسوس", "أسوس", "rog"] },
  { key: "acer",      tokens: ["acer", "ايسر", "أيسر", "predator"] },
  { key: "msi",       tokens: ["msi"] },
  { key: "razer",     tokens: ["razer", "رازر", "ريزر"] },
  { key: "logitech",  tokens: ["logitech", "لوجيتك", "لوجيتيك"] },
  { key: "tplink",    tokens: ["tp-link", "tplink", "تي بي لينك", "تي بي-لينك"] },
  { key: "garmin",    tokens: ["garmin", "غارمن", "غارمين"] },
  { key: "fitbit",    tokens: ["fitbit", "فيتبت"] },
];

const _BRAND_PATTERN_CACHE = new Map();
const _brandPatternFor = (token) => {
  if (_BRAND_PATTERN_CACHE.has(token)) return _BRAND_PATTERN_CACHE.get(token);
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // فاصل غير-حرف-وغير-رقم على الأطراف (يدعم العربية والإنجليزية)
  const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, "u");
  _BRAND_PATTERN_CACHE.set(token, re);
  return re;
};

/** يكتشف ماركة من نص (سؤال أو عنوان منتج). يعيد المفتاح القانوني أو null. */
export const detectBrandKey = (haystackRaw) => {
  const hay = ` ${normalize(haystackRaw)} `;
  if (!hay.trim()) return null;
  for (const b of BRAND_TOKENS) {
    for (const tok of b.tokens) {
      const t = normalize(tok);
      if (!t) continue;
      if (_brandPatternFor(t).test(hay)) return b.key;
    }
  }
  return null;
};

export const CATEGORY_PATTERNS = {
  monitors: [
    "شاشات","شاشه","شاشة","شاشات عرض","شاشة عرض","مونيتور","monitor","hdmi","displayport","ديسبلاي",
    "144","165","240","hz","ips","va","oled","منحنية","curved","بوصة","inch",
    "كيمنق","قيمنق","قيمنغ","جيمنق","gaming","شاشة مكتب","شاشة كمبيوتر","شاشة جيمنق","شاشات كيمنق","شاشات قيمنق",
  ],
  // بدون "فون" المنفرد — كان يُطابق جزء من «ايفون» بعد توسيع «ابل» فيستحوذ الهاتف على استعلام «ايباد ابل»
  phones:   ["تلفون","موبايل","هاتف","جوال","صبيانه","phone","mobile","ايفون","iphone","هونر","سامسونج","جهاز","شاومي","هواوي"],
  headphones:["سماعة","سماعات","سماعه","هدفون","هيدفون","ايربودز","بودز","headphone","earbuds","earphone","اذن","لاسلكي","لاسلكيه","wireless buds","wireless"],
  gaming:   ["بلي","بليستيشن","بلايستيشن","قيمنق","قيمنغ","كيم","العاب","يد","يدة","دراع","كنترولر","ps","ps4","ps5","playstation","gaming","اكس بوكس","xbox"],
  watches:  ["ساعة","ساعه","واتش","watch","سمارت واتش","smartwatch"],
  tablets:  ["ايباد","أيباد","تاب","تابلت","ipad","tablet","لوحي"],
  accessories:["تتبع","تراكر","airtag","tracker","اكسسوار","ملحقات"],
  personal: ["ميزان","وزن","scale","صحة","رياضة"],
  computers:["تجميعة","تجميعه","كمبيوتر","حاسوب","بي سي","pc","كيس","لابتوب","لاب توب"],
  furniture:["كرسي","مكتب","chair","طاولة","ديسك"],
};

export const expandTokens = (tokens) => {
  const set = new Set(tokens.map(normalize));
  for (const t of tokens) {
    const nt = normalize(t);
    for (const [key, syns] of Object.entries(SYNONYMS)) {
      const nk = normalize(key);
      if (nk === nt || syns.some(s => normalize(s) === nt)) {
        set.add(nk);
        syns.forEach(s => set.add(normalize(s)));
      }
    }
  }
  return [...set];
};

export const detectCategory = (tokens) => {
  const expanded = expandTokens(tokens);
  const raw = normalize(tokens.join(" "));

  const hasTabletIntent =
    raw.includes("ايباد") ||
    raw.includes("ipad") ||
    raw.includes("تابلت") ||
    /\btablet\b/i.test(raw) ||
    raw.includes("لوحي") ||
    expanded.includes("ايباد");
  const hasIPhoneIntent =
    raw.includes("ايفون") ||
    raw.includes("iphone") ||
    raw.includes("آيفون") ||
    /\biphone\b/i.test(raw);
  if (hasTabletIntent && !hasIPhoneIntent) return "tablets";

  const mentionsExternalScreen =
    expanded.includes("شاشات") ||
    expanded.includes("شاشه") ||
    raw.includes("مونيتور") ||
    raw.includes("monitor") ||
    raw.includes("شاشات عرض") ||
    raw.includes("شاشه عرض") ||
    raw.includes("displayport");
  const mentionsPhone =
    PHONE_SCREEN_HINTS.some((h) =>
      expanded.some((e) => {
        const nh = normalize(h);
        return e === nh || e.includes(nh) || nh.includes(e);
      })
    );
  const mentionsTabletScreen = TABLET_SCREEN_HINTS.some((h) =>
    expanded.some((e) => {
      const nh = normalize(h);
      return e === nh || e.includes(nh) || nh.includes(e);
    })
  );
  const mentionsWearableScreen = WEARABLE_SCREEN_HINTS.some((h) =>
    expanded.some((e) => {
      const nh = normalize(h);
      return e === nh || e.includes(nh) || nh.includes(e);
    })
  );
  const mentionsLaptopScreen = LAPTOP_SCREEN_HINTS.some((h) =>
    expanded.some((e) => {
      const nh = normalize(h);
      return e === nh || e.includes(nh) || nh.includes(e);
    })
  );
  const scaleContext = expanded.some((e) => e.includes("ميزان")) || /(^|\s)scale(\s|$)/i.test(raw);

  // «شاشات» / «شاشة» هنا = شاشة عرض أو قيمنق، مو شاشة جوال/تاب/ساعة/لابتوب
  if (
    mentionsExternalScreen &&
    !mentionsPhone &&
    !mentionsTabletScreen &&
    !mentionsWearableScreen &&
    !mentionsLaptopScreen &&
    !scaleContext
  )
    return "monitors";

  let best = null, bestScore = 0;
  for (const [cat, patterns] of Object.entries(CATEGORY_PATTERNS)) {
    let score = 0;
    for (const p of patterns) {
      if (expanded.some(t => normalize(t) === normalize(p) || normalize(t).includes(normalize(p))))
        score++;
    }
    if (score > bestScore) { bestScore = score; best = cat; }
  }
  return bestScore > 0 ? best : null;
};

export const detectPriceIntent = (tokens) => {
  const expanded = expandTokens(tokens);
  const cheapWords  = ["رخيص","ارخص","اقل سعر","مو غالي","رخيصه","اقل","اقتصادي"];
  const expWords    = ["غالي","اغلى","فخم","فاخر","غاليه","بريميوم","اعلى"];
  if (cheapWords.some(w => expanded.some(t => normalize(t).includes(normalize(w))))) return "cheap";
  if (expWords.some(w => expanded.some(t => normalize(t).includes(normalize(w))))) return "expensive";
  return null;
};

export const CATEGORY_LABELS = {
  monitors:"شاشات العرض والقيمنق", phones:"الهواتف", headphones:"السماعات", gaming:"الألعاب",
  watches:"الساعات", tablets:"الأجهزة اللوحية", accessories:"الاكسسوارات",
  personal:"المعدات الشخصية", computers:"الكمبيوتر", furniture:"الأثاث",
};

/** حد أقصى تقريبي للسعر من جمل مثل «أقل من 200 ألف» */
const extractMaxPriceBudgetIqd = (raw) => {
  const n = normalize(String(raw || ""))
    .replace(/[٬،]/g, "")
    .replace(/\s+/g, " ");
  const withKilo = n.match(
    /(اقل|أقل|تحت|دون|بحد\s*اقصى|حد\s*اقصى|اقصى|اقصي)\s*(من\s*)?(\d{1,6})\s*(الف|الفين|k)\b/i
  );
  if (withKilo) {
    let v = parseInt(withKilo[3], 10);
    if (v > 0 && v < 80000) v *= 1000;
    if (v >= 50000 && v <= 50_000_000) return v;
  }
  const plain = n.match(/(اقل|أقل|تحت|دون)\s*(من\s*)?(\d{5,9})\b/i);
  if (plain) {
    const v = parseInt(plain[3], 10);
    if (v >= 50000 && v <= 50_000_000) return v;
  }
  return null;
};

const STOPWORDS_QUERY = new Set(
  ["هل", "لدي", "لديك", "عند", "عندكم", "عندك", "هذا", "هذي", "من", "شنو", "ابي", "اريد", "بدي", "اكو", "موجود", "الف", "دينار", "دع", "سعر", "سعره", "سعرها", "السعر", "غالي", "رخيص", "ارخص", "اقل", "اكثر"].map(
    normalize
  )
);

const scoreProduct = (product, tokens, category, priceIntent, queryFull) => {
  let score = 0;
  const expanded = expandTokens(tokens);
  const kws = (product.keywords || []).map(normalize);
  const titleNorm =
    normalize(product.titleAr || "") +
    " " +
    normalize(product.titleEn || "") +
    " " +
    normalize(product.specs || "");

  for (const t of expanded) {
    if (t.length < 2) continue;
    if (kws.some((k) => k === t)) score += 15;
    else if (titleNorm.includes(t)) score += 12;
    else if (kws.some((k) => k.includes(t) || t.includes(k))) score += 8;
    else if (product.brandAr && normalize(product.brandAr).includes(t)) score += 10;
    else if (product.brand && normalize(product.brand).includes(t)) score += 10;
  }

  if (category && product.category === category) score += 20;
  if (priceIntent === "cheap" && category && product.category === category) score += 5;
  if (priceIntent === "expensive" && category && product.category === category) score += 5;
  score += Math.min((product.orders || 0) / 30, 4);
  if (product.comparePrice) score += 3;

  const qRaw = normalize(tokens.join(" "));
  const qFull = normalize(String(queryFull || ""));
  const hay = `${titleNorm} ${kws.join(" ")}`;
  const brandHay = normalize(
    `${product.brand || ""} ${product.brandAr || ""} ${titleNorm} ${kws.join(" ")}`
  );

  /** كلمات مميّزة من السؤال تطابق العلامة/العنوان (تقليل خلط ماركات) */
  const words = [...new Set(qFull.split(/\s+/).filter((w) => w.length >= 3))];
  for (const w of words) {
    if (STOPWORDS_QUERY.has(w)) continue;
    if (brandHay.includes(w)) score += 24;
  }
  const modelCodes = qFull.match(/[a-z]{1,4}\d{2,}[a-z]?|\d{2,}[a-z]{2,}/gi) || [];
  for (const m of modelCodes) {
    const nm = normalize(m);
    if (nm.length >= 3 && brandHay.includes(nm)) score += 48;
  }

  /** ضبط الماركة: إن ذكر الزبون ماركة محددة (فلبس، JBL، سوني…)
   *  فأي منتج لا يحمل نفس الماركة يُعاقب بشدّة، وإذا حملها يُعزَّز.
   *  هذا يمنع جلب «Baseus» محل سؤال «Philips» مجرد لأنهما سماعات. */
  const wantedBrand = detectBrandKey(qFull);
  if (wantedBrand) {
    const productBrandSrc = `${product.brand || ""} ${product.brandAr || ""} ${titleNorm} ${kws.join(" ")}`;
    const productBrand = detectBrandKey(productBrandSrc);
    if (productBrand && productBrand === wantedBrand) {
      score += 60;
    } else {
      score -= 130;
    }
  }

  /** هاتف مقابل سماعة — لا يُرفع سماعة على سؤال «هاتف» */
  const wantsPhone =
    category === "phones" ||
    /(هاتف|تلفون|موبايل|جوال)(?!\s*سماعه)(?!\s*سماعة)/.test(qFull) ||
    /(ايفون|iphone|آيفون|galaxy|غالاكسي|سامسونج|هونر|شاومي|هواوي|oppo|ريدمي|redmi)/i.test(qFull);
  const wantsHeadphones =
    category === "headphones" ||
    /(سماعه|سماعة|هدفون|هيدفون|ايربودز|earbuds|headphone|earphone|لاسلكي|nc\b|anc\b)/i.test(qFull);
  if (wantsPhone && !wantsHeadphones) {
    if (product.category === "headphones") score -= 85;
    if (product.category === "accessories" && !/(كيبل|شاحن|حافظه|غطاء|واقي|ستاند)/.test(qFull)) score -= 45;
  }
  if (wantsHeadphones && !wantsPhone && product.category === "phones") score -= 85;

  /** سقف سعر لطلب هاتف */
  const maxBudget = extractMaxPriceBudgetIqd(queryFull);
  if (maxBudget && wantsPhone && product.category === "phones") {
    const pr = Number(product.price) || 0;
    if (pr > maxBudget) score -= 90;
    else score += 28;
  }

  /** ايفون برو بدون ماكس */
  if (/(ايفون|iphone|آيفون)/i.test(qFull) && /(برو|\bpro\b)/i.test(qFull) && !/(ماكس|\bmax\b)/i.test(qFull)) {
    if (/(برو\s*ماكس|pro\s*max)/i.test(titleNorm)) score -= 65;
  }
  if (/(ايفون|iphone|آيفون)/i.test(qFull) && /(ماكس|\bmax\b)/i.test(qFull)) {
    if (/(برو\s*ماكس|pro\s*max)/i.test(titleNorm)) score += 32;
  }

  // استعلام لوحي: لا يُفضَّل شاحن/إكسسوار على الآيباد لمجرد تطابق «أبل»
  if (category === "tablets") {
    if (product.category === "tablets") {
      score += 55;
      if (/(ايباد|ipad|تابلت|لوحي|برو|pro)/i.test(hay)) score += 40;
    }
    const asksAccessory =
      /(شاحن|كيبل|كابل|حافظة|غطاء|قلم|ستاند|واقي|لاصق|سماعة|هدفون)/.test(qRaw);
    if (
      (product.category === "accessories" || product.category === "headphones") &&
      !asksAccessory
    ) {
      score -= 55;
    }
    if (product.category === "phones" && !/(ايفون|iphone|آيفون)/.test(qRaw)) {
      score -= 40;
    }
  }

  return score;
};

/** يستخرج أكبر رقم يبدو سعراً بالدينار (لتثبيت ترتيب النتائج عند سؤال عن سعر معيّن) */
const extractLikelyIqdPriceAnchor = (raw) => {
  const flat = normalize(String(raw || ""))
    .replace(/[٬،]/g, "")
    .replace(/\s+/g, " ");
  const nums = flat.match(/\d{5,9}/g) || [];
  let best = 0;
  for (const x of nums) {
    const v = parseInt(x, 10);
    if (v >= 80_000 && v <= 80_000_000) best = Math.max(best, v);
  }
  return best > 0 ? best : null;
};

/** ترتيب نهائي: درجة الجلب ثم الشعبية ثم السعر ثم الاسم (ثابت ومتوقّع) */
const compareScoredProducts = (a, b) => {
  const ds = b.score - a.score;
  if (Math.abs(ds) > 0.0001) return ds;
  const oa = a.product.orders || 0;
  const ob = b.product.orders || 0;
  if (ob !== oa) return ob - oa;
  const pa = Number(a.product.price) || 0;
  const pb = Number(b.product.price) || 0;
  if (pa !== pb) return pa - pb;
  return String(a.product.titleAr || "").localeCompare(String(b.product.titleAr || ""), "ar");
};

export const searchProducts = (query, products, maxResults = 5) => {
  if (!query?.trim() || !products?.length) return { results: [], category: null, priceIntent: null };
  const cap = Math.max(1, Math.min(Number(maxResults) || 5, 25));
  // توسيع الاستعلام: تحويل الأحرف الإنجليزية المكتوبة بالعربية + الأرقام بالكلمات
  const expandedQuery = expandQueryArabicLatin(query);
  const tokens = tokenize(expandedQuery);
  const category = detectCategory(tokens);
  const priceIntent = detectPriceIntent(tokens);

  const queryNorm = normalize(String(expandedQuery || ""));
  let scored = products
    .map((p) => ({ product: p, score: scoreProduct(p, tokens, category, priceIntent, queryNorm) }))
    .filter((s) => s.score > 5)
    .sort(compareScoredProducts);

  if (priceIntent === "cheap" && category) {
    scored.sort((a, b) => {
      const close = Math.abs(a.score - b.score) < 10;
      if (close) {
        const pd = a.product.price - b.product.price;
        if (pd !== 0) return pd;
      }
      return compareScoredProducts(a, b);
    });
  }
  if (priceIntent === "expensive" && category) {
    scored.sort((a, b) => {
      const close = Math.abs(a.score - b.score) < 10;
      if (close) {
        const pd = b.product.price - a.product.price;
        if (pd !== 0) return pd;
      }
      return compareScoredProducts(a, b);
    });
  }

  const qFull = normalize(query);
  const wantsEsim =
    /\besim\b|e\s*sim|اي\s*سيم|اى\s*سيم|ي\s*سيم|إي\s*سيم/i.test(qFull) ||
    /\besim\b/i.test(normalize(String(query || "")).replace(/\s/g, ""));
  const wantsOneSimOnly =
    /\(1\s*sim\)|\b1\s*sim\b|شريحه\s*واحده|شريحة\s*واحده|سيم\s*واحد|physical/i.test(qFull);

  const prodHay = (p) =>
    normalize(
      `${p.titleAr || ""} ${p.titleEn || ""} ${(p.keywords || []).join(" ")} ${p.specs || ""}`
    );

  /** تفضيل نسخة eSIM أو 1 SIM حسب صياغة السؤال (أيفون وغيره) */
  if (wantsEsim && scored.length > 1) {
    const tier = (p) => {
      const h = prodHay(p);
      if (/\besim\b|e\s*sim|اي\s*سيم|اى\s*سيم|إي\s*سيم/i.test(h)) return 2;
      if (/\(1\s*sim\)|\b1\s*sim\b/i.test(h) && !/\besim\b|e\s*sim/i.test(h)) return 0;
      return 1;
    };
    scored.sort((a, b) => {
      const d = tier(b.product) - tier(a.product);
      if (d !== 0) return d;
      return compareScoredProducts(a, b);
    });
  } else if (wantsOneSimOnly && !wantsEsim && scored.length > 1) {
    const tierOne = (p) => (/\(1\s*sim\)|\b1\s*sim\b/i.test(prodHay(p)) ? 1 : 0);
    scored.sort((a, b) => {
      const d = tierOne(b.product) - tierOne(a.product);
      if (d !== 0) return d;
      return compareScoredProducts(a, b);
    });
  }

  /** رفع منتج سعره قريب من رقم ظهر في السؤال (متابعة «أي نسخة بـ ٢،١٨٥،٠٠٠؟») */
  const anchor = extractLikelyIqdPriceAnchor(String(query || ""));
  if (anchor && scored.length > 1) {
    const bump = (price) => {
      const p = Number(price) || 0;
      if (!p) return 0;
      const rel = Math.abs(p - anchor) / Math.max(p, anchor);
      if (rel <= 0.012) return 85;
      if (rel <= 0.035) return 50;
      if (rel <= 0.09) return 28;
      if (rel <= 0.18) return 12;
      return 0;
    };
    scored = scored.map((s) => ({ ...s, score: s.score + bump(s.product.price) })).sort(compareScoredProducts);
  }

  scored.sort(compareScoredProducts);

  return { results: scored.slice(0, cap), category, priceIntent };
};

export const formatPrice = (price) => {
  const n = Number(price);
  const v = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('ar-IQ').format(v) + ' د.ع';
};
