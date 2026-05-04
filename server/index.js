// ============================================
//  server/index.js
//  باك-إند Express يطابق العقود التي يستدعيها الفرونت-إند:
//   - GET  /api/public/chat-bootstrap   (تحميل أولي للزبون النهائي / الويدجت)
//   - POST /api/public/openai-chat      (بروكسي لـ OpenAI بمفتاح السيرفر)
//   - POST /api/admin/login             (مصادقة بسيطة بالتوكن)
//   - GET  /api/admin/state             (المنتجات + التدريبات + الإعدادات)
//   - PUT  /api/admin/products
//   - PUT  /api/admin/training
//   - PUT  /api/admin/config
//  التخزين: ملف JSON واحد (server/data.json)
// ============================================

import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

const ts = () => new Date().toLocaleTimeString('en-GB', { hour12: false });
const log = (...args) => console.log(`[${ts()}]`, ...args);
const warn = (...args) => console.warn(`[${ts()}]`, ...args);
const err = (...args) => console.error(`[${ts()}]`, ...args);

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
// مسار ملف البيانات قابل للتخصيص عبر env (مهم لتركيب docker volume)
const DATA_FILE = path.resolve(
  process.env.DATA_FILE || path.join(__dirname, 'data.json')
);

const PORT = Number(process.env.PORT) || 3001;
const OPENAI_API_KEY = String(process.env.OPENAI_API_KEY || '').trim();
const OPENAI_MODEL_DEFAULT = String(process.env.OPENAI_MODEL || '').trim() || 'gpt-4o-mini';
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || 'admin@nomoor.store').trim().toLowerCase();
const ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || 'nomoor1234');

// ─── تحميل البيانات الافتراضية من src/data/products.js ───
const loadDefaults = async () => {
  const url = pathToFileURL(path.join(ROOT, 'src', 'data', 'products.js')).href;
  const mod = await import(url);
  return {
    products: mod.DEFAULT_PRODUCTS || [],
    training: mod.DEFAULT_TRAINING || [],
  };
};

const DEFAULT_CONFIG = {
  botName: 'النمور',
  welcomeMsg:
    'أهلاً بك في متجرنا.\n' +
    'محادثة واحدة من نفس الحقل: منتج، سعر، مقارنة، توصيل، دفع، ضمان — أربط تلقائياً بما سبق في الحوار وببطاقة المنتج إن ظهرت.\n' +
    'اكتب بالاسم أو الفئة (آيباد، سماعات، ساعة ذكية، بليستيشن…). الردود مختصرة ومرتبة قدر الإمكان.',
  apiKey: '',
  openAiModel: OPENAI_MODEL_DEFAULT,
  productsUrl: '',
  publicWebsiteUrl: '',
  storePhone: '',
  storeName: 'متجر النمور',
};

// ─── تخزين JSON بسيط ───
const loadState = async () => {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      training: Array.isArray(parsed.training) ? parsed.training : [],
      config: { ...DEFAULT_CONFIG, ...(parsed.config || {}) },
    };
  } catch {
    const defaults = await loadDefaults();
    const initial = {
      products: defaults.products,
      training: defaults.training,
      config: { ...DEFAULT_CONFIG },
    };
    await saveState(initial);
    return initial;
  }
};

const saveState = async (state) => {
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  const safe = {
    products: state.products || [],
    training: state.training || [],
    config: { ...(state.config || {}), apiKey: '' }, // لا نحفظ مفتاح المستخدم في DB
  };
  await fs.writeFile(DATA_FILE, JSON.stringify(safe, null, 2), 'utf8');
};

// ─── مصادقة بسيطة ───
const sessions = new Map(); // token -> { email, createdAt }
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

const issueToken = (email) => {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { email, createdAt: Date.now() });
  return token;
};

const requireAuth = (req, res, next) => {
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const sess = sessions.get(token);
  if (!sess || Date.now() - sess.createdAt > SESSION_TTL_MS) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  req.user = sess;
  next();
};

// ─── إعداد Express ───
const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// إخفاء المفتاح الحقيقي وإضافة hasOpenAiKey للفرونت
const publicConfigView = (cfg) => ({
  ...cfg,
  apiKey: '', // يبقى فارغ على السيرفر
  hasOpenAiKey: Boolean(OPENAI_API_KEY),
});

// ─── Public bootstrap ───
app.get('/api/public/chat-bootstrap', async (_req, res) => {
  try {
    const s = await loadState();
    res.json({
      products: s.products,
      training: s.training,
      config: publicConfigView(s.config),
      productPopularity: {},
    });
  } catch (e) {
    res.status(500).json({ error: e?.message || 'bootstrap_failed' });
  }
});

// ─── OpenAI proxy ───
app.post('/api/public/openai-chat', async (req, res) => {
  if (!OPENAI_API_KEY) {
    return res.status(503).json({
      error: { message: 'لم يُضبط مفتاح OPENAI_API_KEY على السيرفر — أضفه في .env' },
    });
  }
  const body = req.body || {};
  const model = String(body.model || OPENAI_MODEL_DEFAULT);
  const useResponses = /gpt-5/i.test(model);
  const url = useResponses
    ? 'https://api.openai.com/v1/responses'
    : 'https://api.openai.com/v1/chat/completions';

  const payload = useResponses
    ? {
        model,
        input: body.input || body.messages,
        max_output_tokens: body.max_output_tokens || body.max_tokens || 800,
        store: false,
      }
    : body;

  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({}));
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: { message: e?.message || 'upstream_error' } });
  }
});

// ─── Admin login ───
app.post('/api/admin/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'البريد أو كلمة المرور غير صحيحة' });
  }
  const token = issueToken(email);
  res.json({ token, user: { email } });
});

app.post('/api/admin/logout', requireAuth, (req, res) => {
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  sessions.delete(token);
  res.json({ ok: true });
});

// ─── Admin state CRUD ───
app.get('/api/admin/state', requireAuth, async (_req, res) => {
  const s = await loadState();
  res.json({
    products: s.products,
    training: s.training,
    config: publicConfigView(s.config),
  });
});

app.put('/api/admin/products', requireAuth, async (req, res) => {
  const products = Array.isArray(req.body?.products) ? req.body.products : null;
  if (!products) return res.status(400).json({ error: 'products array required' });
  const s = await loadState();
  s.products = products;
  await saveState(s);
  res.json({ ok: true, count: products.length });
});

app.put('/api/admin/training', requireAuth, async (req, res) => {
  const training = Array.isArray(req.body?.training) ? req.body.training : null;
  if (!training) return res.status(400).json({ error: 'training array required' });
  const s = await loadState();
  s.training = training;
  await saveState(s);
  res.json({ ok: true, count: training.length });
});

// إعادة فهرسة المنتجات الحالية (إثراء brand/keywords) — لا تُغيّر العدد ولا الأسعار
app.post('/api/admin/reindex', requireAuth, async (_req, res) => {
  try {
    const helperUrl = pathToFileURL(path.join(ROOT, 'src', 'utils', 'apiHelper.js')).href;
    const { normalizeCatalogProducts } = await import(helperUrl);
    const s = await loadState();
    const before = s.products.length;
    const enriched = normalizeCatalogProducts(s.products);
    s.products = enriched;
    await saveState(s);
    const withBrand = enriched.filter((p) => p?.brandAr || p?.brand).length;
    const avgKw = enriched.length
      ? Math.round(enriched.reduce((a, p) => a + (Array.isArray(p?.keywords) ? p.keywords.length : 0), 0) / enriched.length)
      : 0;
    res.json({ ok: true, before, after: enriched.length, withBrand, avgKeywords: avgKw });
  } catch (e) {
    res.status(500).json({ error: e?.message || 'reindex_failed' });
  }
});

app.put('/api/admin/config', requireAuth, async (req, res) => {
  const incoming = req.body?.config || {};
  const s = await loadState();
  // لا نسمح بحفظ apiKey/__useServerOpenAI/hasOpenAiKey في الخادم — هذه خصائص جلسة فقط
  const { apiKey: _ak, __useServerOpenAI: _us, hasOpenAiKey: _hk, ...safe } = incoming;
  s.config = { ...s.config, ...safe };
  await saveState(s);
  res.json({ ok: true, config: publicConfigView(s.config) });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, hasOpenAiKey: Boolean(OPENAI_API_KEY), model: OPENAI_MODEL_DEFAULT });
});

// ─── خدمة الإنتاج: يخدم frontend build من dist/ على نفس المنفذ ───
const DIST_DIR = path.join(ROOT, 'dist');
const SERVE_FRONTEND = process.env.SERVE_FRONTEND === '1' || existsSync(DIST_DIR);
if (SERVE_FRONTEND && existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  // SPA fallback: كل المسارات غير-API ترجع index.html (لـ React Router)
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = app.listen(PORT, () => {
  log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  log(`🐆 nomoor-server  http://localhost:${PORT}`);
  log(`   • OpenAI server-key: ${OPENAI_API_KEY ? '✅ مفعّل' : '❌ غير مضبوط'}`);
  log(`   • Default model:     ${OPENAI_MODEL_DEFAULT}`);
  log(`   • Admin email:       ${ADMIN_EMAIL}`);
  log(`   • Frontend serving:  ${SERVE_FRONTEND && existsSync(DIST_DIR) ? '✅ من dist/' : '❌ (شغّل vite منفصل أو npm run build)'}`);
  log(`   • Data file:         ${DATA_FILE}`);
  log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
});

// إيقاف نظيف (Ctrl+C / SIGTERM)
const shutdown = (sig) => {
  log(`📛 ${sig} — إيقاف الخادم بأمان…`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// إخفاء stack أخطاء غير معالجة بدون كسر السيرفر
process.on('unhandledRejection', (reason) => warn('unhandledRejection:', reason?.message || reason));
process.on('uncaughtException', (e) => err('uncaughtException:', e?.message || e));
