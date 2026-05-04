# 🐆 النمور — منصة شات بوت ذكية

نظام شات بوت متكامل للتجارة الإلكترونية يفهم العربية الفصحى واللهجة العراقية، يربط مع OpenAI لردود طبيعية، ويدعم استيراد آلاف المنتجات من أي API خارجي.

---

## 📐 المعمارية

```
nomoor-chatbot/
├── server/                    ← Backend (Express + JSON storage)
│   ├── index.js
│   └── data.json              (يُنشأ تلقائياً عند أول تشغيل)
│
├── src/                       ← Frontend (React + Vite)
│   ├── App.jsx                ← React Router + bootstrap
│   ├── main.jsx               ← نقطة الدخول
│   ├── styles.css             ← الثيم وفئات .nm-*
│   │
│   ├── components/
│   │   ├── Icons.jsx          ← أيقونات SVG
│   │   ├── ProductCard.jsx    ← بطاقة منتج
│   │   ├── Sidebar.jsx        ← القائمة الجانبية
│   │   └── StatusBar.jsx      ← شريط الحالة (اتصال/منتجات/حفظ)
│   │
│   ├── pages/
│   │   ├── LoginPage.jsx
│   │   ├── ChatPage.jsx       ← المحادثة (للأدمن والعميل)
│   │   ├── PublicChatPage.jsx ← الويدجت العام (/widget، /chat)
│   │   ├── TrainingPage.jsx
│   │   └── OtherPages.jsx     ← Products / API / Analytics / Settings / Embed
│   │
│   ├── utils/
│   │   ├── searchEngine.js          ← محرك بحث عربي + لهجة عراقية + transliteration
│   │   ├── aiResponder.js           ← تكامل OpenAI + سياق المحادثة
│   │   ├── apiHelper.js             ← استيراد API + pagination + إثراء
│   │   ├── bootstrapState.js        ← دمج حالة السيرفر
│   │   ├── chatSessionStorage.js    ← حفظ المحادثات (localStorage)
│   │   ├── serverApi.js             ← REST client للباك-إند
│   │   ├── openAiCore.js            ← طلبات OpenAI المشتركة
│   │   ├── productAiEnhance.js      ← تحسين منتج بـ OpenAI
│   │   ├── systemPromptsStore.js    ← prompts إضافية
│   │   ├── aiAnalytics.js           ← تتبع أداء البوت
│   │   └── keywordCoerce.js         ← تطبيع keywords
│   │
│   └── data/
│       └── products.js              ← منتجات وتدريبات افتراضية
│
├── package.json
├── vite.config.js
├── index.html
├── .env.example
└── .gitignore
```

---

## 🚀 التشغيل السريع

### المتطلبات
- Node.js 18+ و npm 9+

### تطوير (Backend + Frontend معاً)

```bash
npm install
npm run dev
```

سيشغّل:
- 🟡 **Backend** على `http://localhost:3001`
- 🔵 **Frontend** (Vite) على `http://localhost:5173` مع HMR

افتح <http://localhost:5173> في المتصفح.

### إنتاج (منفذ واحد، بدون Docker)

```bash
npm run start:prod
```

يبني الـ frontend في `dist/` ثم يخدمه السيرفر على `:3001`. شغّل الأمر مرة وامتلك بنية كاملة جاهزة للنشر على VPS.

### 🐳 إنتاج بـ Docker Compose (مُوصى به للسيرفرات)

المشروع يحتوي `Dockerfile` + `docker-compose.yml` جاهزين. على سيرفر Linux/Ubuntu:

```bash
# أول مرة على السيرفر
git clone https://github.com/alnomoor/nomoor-chatbot.git
cd nomoor-chatbot
cp .env.example .env
nano .env                    # ضع OPENAI_API_KEY و ADMIN_PASSWORD
docker compose up -d --build

# عرض السجلات
docker compose logs -f

# لتحديث المشروع لاحقاً بعد كل git push:
git pull
docker compose up -d --build  # يعيد البناء بآخر تغييرات

# لإيقاف
docker compose down
```

#### ميزات النشر بـ Docker
- ✅ **Multi-stage build**: image صغيرة (~150MB) — Vite build في stage أول، runtime نظيف
- ✅ **Volume للبيانات**: `nomoor-data` يحفظ `data.json` بين عمليات إعادة البناء
- ✅ **Healthcheck**: Docker يفحص `/api/health` كل 30 ثانية
- ✅ **مستخدم غير-جذر** (`nomoor`) داخل الحاوية — أمان
- ✅ **Restart policy**: `unless-stopped` يعيد التشغيل تلقائياً بعد reboot

#### نشر خلف Nginx مع HTTPS

```nginx
server {
  listen 443 ssl http2;
  server_name yourdomain.com;
  ssl_certificate     /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

---

## 🔑 الإعداد

انسخ `.env.example` إلى `.env` واضبط القيم:

```dotenv
# إذا ضُبط — كل ردود المحادثة تمرّ عبر السيرفر بمفتاحك (الزبائن لا يحتاجون يدخلون مفتاحاً)
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini

PORT=3001
ADMIN_EMAIL=admin@nomoor.store
ADMIN_PASSWORD=nomoor1234
```

---

## 🌐 المسارات

| المسار | الوصف | الوصول |
|---|---|---|
| `/login` | تسجيل دخول الأدمن | عام |
| `/admin` | لوحة التحكم الكاملة | محمي بتوكن |
| `/widget/<botName>` | الويدجت العائم لتضمينه بأي موقع (iframe) | عام |
| `/chat/<botName>` | صفحة محادثة عامة للزبائن | عام |
| `/api/health` | فحص الباك-إند | عام |
| `/api/public/chat-bootstrap` | تحميل أولي للزبون النهائي | عام |
| `/api/public/openai-chat` | بروكسي OpenAI بمفتاح السيرفر | عام |
| `/api/admin/login` | مصادقة | عام |
| `/api/admin/state` | جلب الحالة الكاملة | محمي |
| `/api/admin/products` (PUT) | حفظ المنتجات | محمي |
| `/api/admin/training` (PUT) | حفظ التدريبات | محمي |
| `/api/admin/config` (PUT) | حفظ الإعدادات | محمي |
| `/api/admin/reindex` (POST) | إعادة فهرسة المنتجات (إثراء البحث) | محمي |

---

## ✨ ميزات بحث متقدمة

### 1. تطبيع عربي (Arabic normalization)
- أ/إ/آ/ٱ → ا
- ة → ه، ى → ي، ؤ → و، ئ → ي
- إزالة التشكيل تلقائياً

### 2. مرادفات لهجية + فصحى
- "تلفون" = "موبايل" = "هاتف" = "جوال" = "صبيانه"
- "بلي" = "بليستيشن" = "playstation" = "سوني"
- "يدة" = "يد" = "كنترولر" = "controller"
- "ابي" = "اريد" = "بدي" = "محتاج"

### 3. Transliteration (الأحرف الإنجليزية بالعربي)
| العربي | اللاتيني | | العربي | اللاتيني |
|---|---|---|---|---|
| اي / آي | i | | كي | k |
| ار | r | | ام | m |
| بي | b | | اس | s |
| سي | c | | تي | t |
| دي | d | | يو | u |
| اف | f | | في | v |
| جي | g | | اكس | x |
| اتش | h | | واي | y |

ودمج تلقائي:
- "ار 50 اي" → `r50i`
- "بي اس 5" → `ps5`
- "اف بي اس" → `fps`
- "ار تي اكس 4060" → `rtx4060`

### 4. مصطلحات تقنية
بلوتوث → bluetooth، واي فاي → wifi، اتش دي → hd، هيرتز → hz، بوصة → inch...

### 5. اكتشاف الفئة والنية
- "ابي ايفون رخيص" → category=phones, intent=cheap
- "ارخص سماعة" → category=headphones, intent=cheap
- "اغلى ايفون" → category=phones, intent=expensive

### 6. سياق المحادثة
يربط تلقائياً أسئلة المتابعة بالمنتج المعروض:
- "ما هي الالوان المتوفرة بها؟"
- "نفس السعر للونين؟"
- "عليه ضمان؟"
- "ابي اشتري"

---

## 📥 استيراد API + إثراء البحث

### الصيغة المتوقعة
```json
{
  "data": [
    {
      "id": "p1",
      "titleAr": "اسم المنتج",
      "titleEn": "Product Name",
      "price": 50000,
      "category": { "nameAr": "سماعات", "nameEn": "headphones" },
      "brand": { "nameAr": "انكر", "nameEn": "Anker" },
      "orderCount": 100,
      "keywords": ["كلمة1", "كلمة2"]
    }
  ]
}
```

### Pagination تلقائي
الاستيراد يكتشف ويتبع أكثر من شكل:
- `?page=N&limit=L`
- `?offset=N&limit=L`
- `?cursor=xyz` / `nextCursor`
- HTTP `Link: <url>; rel="next"` header
- `data.next` / `data.nextPageUrl` / `data.links.next`

ويعرض **شريط تقدم** أثناء الجلب (الصفحة، عدد المنتجات).

### استبعاد منتجات السعر = 0
بشكل افتراضي تُستبعد المنتجات بسعر صفر (يمكن تفعيلها عبر checkbox).

### إعادة الفهرسة
بعد كل استيراد اضغط زر **«🧠 إعادة فهرسة الآن»** ليطبّق:
- اكتشاف الماركة من العنوان (35+ ماركة معروفة)
- ملء `brandAr` / `brand` تلقائياً
- إضافة كل أسماء الماركة كـ keywords (عربي + إنجليزي + مرادفات)
- استخراج أكواد الموديل (R50i, Q20i, BH1...) من العنوان
- تقوية البحث بدون إعادة جلب من API

---

## 🔌 تضمين الويدجت بموقعك

من تبويب **التضمين**، انسخ الكود الجاهز ولصقه قبل `</body>`:

```html
<script>
(function(){
  var f = document.createElement('iframe');
  f.src = 'https://your-domain.com/widget/<botName>';
  // ... باقي الإعدادات
})();
</script>
```

---

## 📊 الإحصائيات

تبويب **«الإحصائيات»** يعرض:
- عدد المنتجات / الطلبات / متوسط السعر
- الأكثر مبيعاً (Top 5)
- توزيع الفئات والعلامات التجارية
- **تحليل أداء OpenAI**: نجاح/فشل، استعلامات بدون نتائج، أخطاء
- **تنبيهات للأدمن** عند فجوات في الفهم — مع زر إرسال واتساب جاهز

---

## 🛠 سكربتات npm

| الأمر | الوصف |
|---|---|
| `npm run dev` | تطوير: backend + frontend بـ HMR |
| `npm run dev:server` | الباك-إند فقط |
| `npm run dev:client` | الفرونت-إند فقط |
| `npm run build` | بناء الفرونت-إند للإنتاج (dist/) |
| `npm run preview` | معاينة بناء الإنتاج محلياً |
| `npm start` | تشغيل السيرفر فقط (بدون بناء) |
| `npm run start:prod` | بناء + تشغيل (إنتاج كامل على :3001) |

---

## 🔒 ملاحظات إنتاج

- **HTTPS**: ضع reverse proxy (Nginx/Caddy) أمام `:3001` في الإنتاج.
- **Rate limiting**: أضف middleware (مثل `express-rate-limit`) لمسارات `/api/public/openai-chat`.
- **DB**: التخزين الحالي JSON file — للسيرفرات الكبيرة استبدله بـ Postgres/Mongo.
- **Auth**: المصادقة مبسّطة (token في الذاكرة) — للإنتاج استخدم JWT أو session store دائم.
- **Multi-tenant**: غير مدعوم حالياً — كل سيرفر = متجر واحد.

---

## 📝 الترخيص

استخدم بحرية للأغراض التجارية والشخصية.
