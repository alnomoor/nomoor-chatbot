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
// مسارات قابلة للتخصيص عبر env (مهم لـ docker volume)
const DATA_FILE = path.resolve(
  process.env.DATA_FILE || path.join(__dirname, 'data.json')
);
const CONVERSATIONS_FILE = path.resolve(
  process.env.CONVERSATIONS_FILE ||
    path.join(path.dirname(DATA_FILE), 'conversations.json')
);
const ORDERS_FILE = path.resolve(
  process.env.ORDERS_FILE ||
    path.join(path.dirname(DATA_FILE), 'orders.json')
);

// ─── حدّ بسيط لحجم الذاكرة لكل محادثة ───
const MAX_MESSAGES_PER_CONVERSATION = 200;
const MAX_CONVERSATIONS = 5000;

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

// ─── محادثات (server-backed memory) ───
const loadConversations = async () => {
  try {
    const raw = await fs.readFile(CONVERSATIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const saveConversations = async (convs) => {
  await fs.mkdir(path.dirname(CONVERSATIONS_FILE), { recursive: true });
  // قص لو زاد عدد المحادثات
  const ids = Object.keys(convs);
  if (ids.length > MAX_CONVERSATIONS) {
    const sorted = ids
      .map((id) => [id, convs[id]?.updatedAt || 0])
      .sort((a, b) => a[1] - b[1]);
    const drop = sorted.slice(0, ids.length - MAX_CONVERSATIONS);
    for (const [id] of drop) delete convs[id];
  }
  await fs.writeFile(CONVERSATIONS_FILE, JSON.stringify(convs, null, 2), 'utf8');
};

const blankConversation = (sid) => ({
  sid,
  messages: [],
  cart: [], // [{ productId, qty, addedAt }]
  customer: null, // { name, phone, governorate, area, landmark }
  status: 'active', // 'active' | 'pending_order' | 'order_placed' | 'cancelled'
  orderId: null,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const sanitizeMessage = (m) => ({
  role: m.role === 'user' ? 'user' : 'bot',
  text: String(m.text || '').slice(0, 8000),
  products: Array.isArray(m.products)
    ? m.products
        .filter((p) => p && p.id != null)
        .map((p) => ({ id: String(p.id), titleAr: p.titleAr, price: p.price }))
        .slice(0, 6)
    : [],
  t: Number(m.t) || Date.now(),
});

// ─── طلبات ───
const loadOrders = async () => {
  try {
    const raw = await fs.readFile(ORDERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveOrders = async (orders) => {
  await fs.mkdir(path.dirname(ORDERS_FILE), { recursive: true });
  await fs.writeFile(ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf8');
};

// ─── استخراج stock من titleAr/highlight (شائع: «متوفر(100 قطعة)») ───
const ensureProductStock = (product) => {
  if (typeof product.stock === 'number' && product.stock >= 0) return product;
  const blob = `${product?.highlight || ''} ${product?.titleAr || ''} ${product?.titleEn || ''}`;
  const match = /متوفر\s*\(?\s*(\d+)\s*(?:قطعة|قطعه|قطع|pieces?)?/i.exec(blob);
  if (match) {
    const n = Number(match[1]);
    return { ...product, stock: Number.isFinite(n) && n >= 0 ? n : 0 };
  }
  // إذا "غير متوفر" / "نفد"
  if (/غير\s*متوفر|نفد|sold\s*out|out\s*of\s*stock/i.test(blob)) {
    return { ...product, stock: 0 };
  }
  // افتراضي: متوفر بكمية كبيرة (للمنتجات بدون رقم محدد)
  return { ...product, stock: 99 };
};

const ensureAllStock = (products) =>
  Array.isArray(products) ? products.map(ensureProductStock) : [];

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
      products: ensureAllStock(s.products),
      training: s.training,
      config: publicConfigView(s.config),
      productPopularity: {},
    });
  } catch (e) {
    res.status(500).json({ error: e?.message || 'bootstrap_failed' });
  }
});

// ─── Public conversation API ───
const cleanSid = (raw) =>
  String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

const getOrCreateConversation = async (sid) => {
  const convs = await loadConversations();
  if (!convs[sid]) {
    convs[sid] = blankConversation(sid);
    await saveConversations(convs);
  }
  return { convs, conv: convs[sid] };
};

app.get('/api/public/conversation/:sid', async (req, res) => {
  const sid = cleanSid(req.params.sid);
  if (!sid) return res.status(400).json({ error: 'invalid_sid' });
  const { conv } = await getOrCreateConversation(sid);
  res.json(conv);
});

app.post('/api/public/conversation/:sid/message', async (req, res) => {
  const sid = cleanSid(req.params.sid);
  if (!sid) return res.status(400).json({ error: 'invalid_sid' });
  const incoming = Array.isArray(req.body?.messages)
    ? req.body.messages.map(sanitizeMessage)
    : req.body?.message
      ? [sanitizeMessage(req.body.message)]
      : null;
  if (!incoming?.length) return res.status(400).json({ error: 'no_messages' });

  const { convs, conv } = await getOrCreateConversation(sid);
  conv.messages.push(...incoming);
  if (conv.messages.length > MAX_MESSAGES_PER_CONVERSATION) {
    conv.messages = conv.messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
  }
  conv.updatedAt = Date.now();
  await saveConversations(convs);
  res.json({ ok: true, messageCount: conv.messages.length });
});

app.post('/api/public/conversation/:sid/cart', async (req, res) => {
  const sid = cleanSid(req.params.sid);
  if (!sid) return res.status(400).json({ error: 'invalid_sid' });
  const action = String(req.body?.action || 'add');
  const productId = String(req.body?.productId || '').trim();
  const qtyDelta = Math.max(1, Math.min(50, Number(req.body?.qty) || 1));
  if (!productId) return res.status(400).json({ error: 'productId_required' });

  const state = await loadState();
  const products = ensureAllStock(state.products);
  const product = products.find((p) => String(p.id) === productId);
  if (!product) return res.status(404).json({ error: 'product_not_found' });

  const { convs, conv } = await getOrCreateConversation(sid);
  if (action === 'remove' || action === 'clear') {
    if (action === 'clear') conv.cart = [];
    else conv.cart = conv.cart.filter((c) => String(c.productId) !== productId);
  } else if (action === 'set_qty') {
    const idx = conv.cart.findIndex((c) => String(c.productId) === productId);
    const stock = Number(product.stock) || 0;
    const wantQty = Math.max(0, Math.min(qtyDelta, stock));
    if (idx >= 0) {
      if (wantQty === 0) conv.cart.splice(idx, 1);
      else conv.cart[idx].qty = wantQty;
    } else if (wantQty > 0) {
      conv.cart.push({ productId, qty: wantQty, addedAt: Date.now() });
    }
  } else {
    // add (default): يزيد الكمية، مع احترام stock
    const idx = conv.cart.findIndex((c) => String(c.productId) === productId);
    const cur = idx >= 0 ? conv.cart[idx].qty : 0;
    const stock = Number(product.stock) || 0;
    const next = Math.min(stock, cur + qtyDelta);
    if (next === 0) {
      return res.status(409).json({ error: 'out_of_stock', stock: 0 });
    }
    if (idx >= 0) conv.cart[idx].qty = next;
    else conv.cart.push({ productId, qty: next, addedAt: Date.now() });
  }
  conv.updatedAt = Date.now();
  await saveConversations(convs);

  // تجميع رد فيه السلة الكاملة مع تفاصيل المنتج
  const detailedCart = conv.cart.map((ci) => {
    const p = products.find((x) => String(x.id) === String(ci.productId));
    return {
      productId: ci.productId,
      qty: ci.qty,
      titleAr: p?.titleAr || '',
      price: p?.price || 0,
      stock: p?.stock || 0,
      lineTotal: (Number(p?.price) || 0) * ci.qty,
    };
  });
  const total = detailedCart.reduce((s, c) => s + c.lineTotal, 0);
  res.json({ ok: true, cart: detailedCart, total });
});

const validateCustomer = (c) => {
  if (!c || typeof c !== 'object') return 'customer_required';
  const name = String(c.name || '').trim();
  const phone = String(c.phone || '').replace(/[^\d+]/g, '').trim();
  const governorate = String(c.governorate || '').trim();
  const area = String(c.area || '').trim();
  const landmark = String(c.landmark || '').trim();
  if (name.length < 2) return 'name_required';
  if (phone.length < 8) return 'phone_invalid';
  if (governorate.length < 2) return 'governorate_required';
  if (area.length < 2) return 'area_required';
  return null;
};

app.post('/api/public/conversation/:sid/order', async (req, res) => {
  const sid = cleanSid(req.params.sid);
  if (!sid) return res.status(400).json({ error: 'invalid_sid' });
  const customer = req.body?.customer;
  const validationErr = validateCustomer(customer);
  if (validationErr) return res.status(400).json({ error: validationErr });

  const { convs, conv } = await getOrCreateConversation(sid);
  if (!conv.cart?.length) return res.status(400).json({ error: 'cart_empty' });

  const state = await loadState();
  const products = ensureAllStock(state.products);
  const items = [];
  let total = 0;

  // التحقق من المخزون قبل الحجز
  for (const ci of conv.cart) {
    const p = products.find((x) => String(x.id) === String(ci.productId));
    if (!p) return res.status(409).json({ error: 'product_missing', productId: ci.productId });
    const stock = Number(p.stock) || 0;
    if (ci.qty > stock) {
      return res.status(409).json({
        error: 'insufficient_stock',
        productId: ci.productId,
        titleAr: p.titleAr,
        requested: ci.qty,
        stock,
      });
    }
    items.push({
      productId: String(p.id),
      titleAr: p.titleAr,
      price: Number(p.price) || 0,
      qty: ci.qty,
      lineTotal: (Number(p.price) || 0) * ci.qty,
    });
    total += (Number(p.price) || 0) * ci.qty;
  }

  // خصم المخزون
  const idsToDecrement = new Map(items.map((it) => [it.productId, it.qty]));
  state.products = state.products.map((p) => {
    const decr = idsToDecrement.get(String(p.id));
    if (!decr) return p;
    const enriched = ensureProductStock(p);
    const newStock = Math.max(0, (Number(enriched.stock) || 0) - decr);
    return { ...p, stock: newStock };
  });
  await saveState(state);

  // إنشاء الطلب
  const orders = await loadOrders();
  const order = {
    id: `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    sid,
    customer: {
      name: String(customer.name).trim().slice(0, 80),
      phone: String(customer.phone).replace(/[^\d+]/g, '').slice(0, 20),
      governorate: String(customer.governorate).trim().slice(0, 60),
      area: String(customer.area).trim().slice(0, 80),
      landmark: String(customer.landmark || '').trim().slice(0, 200),
    },
    items,
    total,
    currency: 'IQD',
    status: 'new', // 'new' | 'confirmed' | 'shipping' | 'delivered' | 'cancelled'
    note: String(req.body?.note || '').slice(0, 500),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  orders.push(order);
  await saveOrders(orders);

  // تحديث المحادثة
  conv.status = 'order_placed';
  conv.orderId = order.id;
  conv.customer = order.customer;
  conv.cart = [];
  conv.updatedAt = Date.now();
  await saveConversations(convs);

  log(`📦 طلب جديد: ${order.id} — ${order.customer.name} — ${order.total.toLocaleString('ar-IQ')} د.ع`);
  res.json({ ok: true, order });
});

app.post('/api/public/conversation/:sid/customer', async (req, res) => {
  const sid = cleanSid(req.params.sid);
  if (!sid) return res.status(400).json({ error: 'invalid_sid' });
  const { convs, conv } = await getOrCreateConversation(sid);
  conv.customer = { ...(conv.customer || {}), ...(req.body?.customer || {}) };
  conv.updatedAt = Date.now();
  await saveConversations(convs);
  res.json({ ok: true, customer: conv.customer });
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

// ─── Admin orders + conversations ───
app.get('/api/admin/orders', requireAuth, async (_req, res) => {
  const orders = await loadOrders();
  res.json({ orders: orders.slice().reverse() });
});

app.put('/api/admin/orders/:id', requireAuth, async (req, res) => {
  const id = String(req.params.id || '');
  const status = String(req.body?.status || '');
  const allowed = new Set(['new', 'confirmed', 'shipping', 'delivered', 'cancelled']);
  if (!allowed.has(status)) return res.status(400).json({ error: 'invalid_status' });
  const orders = await loadOrders();
  const idx = orders.findIndex((o) => o.id === id);
  if (idx < 0) return res.status(404).json({ error: 'not_found' });

  // إعادة المخزون لو الإلغاء
  if (status === 'cancelled' && orders[idx].status !== 'cancelled') {
    const state = await loadState();
    state.products = state.products.map((p) => {
      const item = orders[idx].items.find((it) => String(it.productId) === String(p.id));
      if (!item) return p;
      const enriched = ensureProductStock(p);
      return { ...p, stock: (Number(enriched.stock) || 0) + item.qty };
    });
    await saveState(state);
  }

  orders[idx].status = status;
  orders[idx].updatedAt = Date.now();
  await saveOrders(orders);
  res.json({ ok: true, order: orders[idx] });
});

app.get('/api/admin/conversations', requireAuth, async (_req, res) => {
  const convs = await loadConversations();
  // ملخّص قابل للعرض (بدون الرسائل الكاملة)
  const summary = Object.values(convs)
    .map((c) => ({
      sid: c.sid,
      messageCount: c.messages?.length || 0,
      cartItems: c.cart?.length || 0,
      status: c.status,
      customer: c.customer ? { name: c.customer.name, phone: c.customer.phone } : null,
      orderId: c.orderId,
      lastMessage: c.messages?.length
        ? String(c.messages[c.messages.length - 1].text || '').slice(0, 80)
        : '',
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 200);
  res.json({ conversations: summary });
});

app.get('/api/admin/conversations/:sid', requireAuth, async (req, res) => {
  const sid = cleanSid(req.params.sid);
  const convs = await loadConversations();
  if (!convs[sid]) return res.status(404).json({ error: 'not_found' });
  res.json(convs[sid]);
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
