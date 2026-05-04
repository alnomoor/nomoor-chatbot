// ============================================
//  pages/ChatPage.jsx
//  محادثة + سلة + تثبيت طلب — مع ذاكرة على السيرفر
// ============================================

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Icons } from '../components/Icons';
import ProductCard from '../components/ProductCard';
import CartBar from '../components/CartBar';
import OrderModal from '../components/OrderModal';
import { generateResponse } from '../utils/aiResponder';
import { logAiChatTurn, pushAdminAlert } from '../utils/aiAnalytics';
import {
  makeChatStorageKey,
  parseStoredChat,
  saveChatToStorage,
  clearStoredChat,
} from '../utils/chatSessionStorage';
import { getCustomerSid, resetCustomerSid } from '../utils/customerSession';
import {
  fetchConversation,
  appendMessages,
  cartAction,
  placeOrder,
} from '../utils/conversationApi';

const DEFAULT_WELCOME =
  'أهلاً بك في متجرنا.\n' +
  'محادثة واحدة من هنا: اسأل عن منتج أو سعر أو مقارنة أو توصيل أو دفع — أربط تلقائياً بآخر ما ظهر في المحادثة (بما فيها بطاقة المنتج) دون حقل منفصل.\n' +
  'اكتب باختصار؛ الرد يكون مرتباً ومختصراً قدر الإمكان.';

const TEST_QUERIES = [
  "ابي ايفون 17", "شنو اكو سماعات؟", "بدي سماعة رخيصة",
  "عندكم بلي 5؟", "يدة بلي 4", "ساعة ذكية",
  "ابي تلفون هونر", "ايباد برو", "جهاز تتبع",
  "ارخص سماعة", "اغلى ايفون", "كرسي قيمنق",
  "تجميعة كمبيوتر", "شلون اطلب؟", "اكو تقسيط؟",
];

export default function ChatPage({ products, training, config }) {
  const welcomeText = (config.welcomeMsg && String(config.welcomeMsg).trim()) || DEFAULT_WELCOME;
  const [messages, setMessages] = useState([{ role: 'bot', text: welcomeText, products: [] }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showTests, setShowTests] = useState(false);
  const [cart, setCart] = useState([]);
  const [cartTotal, setCartTotal] = useState(0);
  const [savedCustomer, setSavedCustomer] = useState(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const [orderError, setOrderError] = useState('');
  const chatEnd = useRef(null);
  const skipSaveUntilHydrated = useRef(true);
  const sidRef = useRef(getCustomerSid());

  const chatStorageKey = useMemo(() => makeChatStorageKey(config), [config]);

  // ─── تحميل المحادثة من السيرفر (مع fallback لـ localStorage القديمة) ───
  useEffect(() => {
    if (!products?.length) {
      skipSaveUntilHydrated.current = false;
      return;
    }
    let alive = true;
    (async () => {
      try {
        const conv = await fetchConversation(sidRef.current);
        if (!alive) return;
        if (conv?.messages?.length) {
          // اربط بطاقات المنتج بالكتالوج الحالي
          const restored = conv.messages.map((m) => ({
            role: m.role,
            text: m.text || '',
            products: Array.isArray(m.products)
              ? m.products
                  .map((stub) =>
                    products.find((p) => String(p.id) === String(stub?.id)) || stub
                  )
                  .filter(Boolean)
              : [],
          }));
          setMessages(restored);
        } else {
          // fallback: localStorage القديم
          try {
            const raw = localStorage.getItem(chatStorageKey);
            if (raw) {
              const restored = parseStoredChat(raw, products);
              if (restored?.length) {
                setMessages(restored);
                // ارفع للـ سيرفر مرة (migration)
                appendMessages(sidRef.current, restored).catch(() => {});
              }
            }
          } catch {
            /* */
          }
        }
        if (conv?.cart?.length) {
          // املأ السلة من السيرفر
          await refreshCartFromServer();
        }
        if (conv?.customer) setSavedCustomer(conv.customer);
      } catch {
        /* */
      } finally {
        if (alive) skipSaveUntilHydrated.current = false;
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatStorageKey, products]);

  // ─── حفظ محلي خفيف + تمرير الرسائل للسيرفر (debounced) ───
  useEffect(() => {
    if (skipSaveUntilHydrated.current) return undefined;
    const t = setTimeout(() => {
      saveChatToStorage(chatStorageKey, messages);
    }, 300);
    return () => clearTimeout(t);
  }, [messages, chatStorageKey]);

  const refreshCartFromServer = useCallback(async () => {
    try {
      // تحديث السلة بإرسال action="add" بكمية 0 — لا. الأنسب: إعادة جلب المحادثة
      const conv = await fetchConversation(sidRef.current);
      if (!conv?.cart) {
        setCart([]);
        setCartTotal(0);
        return;
      }
      const detailed = conv.cart.map((ci) => {
        const p = products.find((x) => String(x.id) === String(ci.productId));
        return {
          productId: String(ci.productId),
          qty: ci.qty,
          titleAr: p?.titleAr || '(منتج غير موجود)',
          price: p?.price || 0,
          stock: p?.stock || 0,
          lineTotal: (Number(p?.price) || 0) * ci.qty,
        };
      });
      setCart(detailed);
      setCartTotal(detailed.reduce((s, c) => s + c.lineTotal, 0));
    } catch {
      /* */
    }
  }, [products]);

  const handleAddToCart = useCallback(async (product) => {
    try {
      const r = await cartAction(sidRef.current, 'add', String(product.id), 1);
      setCart(r.cart || []);
      setCartTotal(r.total || 0);
    } catch (e) {
      if (e?.data?.error === 'out_of_stock') {
        alert('عذراً — المنتج نافد من المخزون');
      } else {
        alert(`تعذرت الإضافة: ${e?.message || 'خطأ'}`);
      }
    }
  }, []);

  const handleChangeQty = useCallback(async (productId, newQty) => {
    try {
      const r = await cartAction(sidRef.current, 'set_qty', productId, newQty);
      setCart(r.cart || []);
      setCartTotal(r.total || 0);
    } catch (e) {
      console.warn('cart set_qty failed:', e?.message);
    }
  }, []);

  const handleRemoveFromCart = useCallback(async (productId) => {
    try {
      const r = await cartAction(sidRef.current, 'remove', productId);
      setCart(r.cart || []);
      setCartTotal(r.total || 0);
    } catch (e) {
      console.warn('cart remove failed:', e?.message);
    }
  }, []);

  const handleClearCart = useCallback(async () => {
    if (!window.confirm('تفريغ السلة بالكامل؟')) return;
    try {
      const r = await cartAction(sidRef.current, 'clear', '__all__');
      setCart(r.cart || []);
      setCartTotal(r.total || 0);
    } catch {
      /* */
    }
  }, []);

  const handlePlaceOrder = useCallback(async (form) => {
    setOrderError('');
    try {
      const { customer, ...rest } = form;
      const customerData = customer || form;
      const result = await placeOrder(sidRef.current, customerData, form.note || '');
      if (result?.ok && result.order) {
        const order = result.order;
        const msg = {
          role: 'bot',
          text:
            `✅ تم تثبيت طلبك بنجاح!\n` +
            `🆔 رقم الطلب: ${order.id}\n` +
            `📦 ${order.items.length} منتج • الإجمالي: ${order.total.toLocaleString('ar-IQ')} د.ع\n` +
            `📍 ${order.customer.governorate} — ${order.customer.area}\n` +
            `📱 سيتواصل معك فريقنا على ${order.customer.phone} خلال 24 ساعة لتأكيد التوصيل.\n\n` +
            `شكراً لثقتك بنا 🐆`,
          products: [],
        };
        setMessages((prev) => [...prev, msg]);
        appendMessages(sidRef.current, [msg]).catch(() => {});
        setCart([]);
        setCartTotal(0);
        setSavedCustomer(order.customer);
        setOrderOpen(false);
      }
    } catch (e) {
      const code = e?.data?.error || e?.message;
      const map = {
        cart_empty: 'السلة فارغة',
        name_required: 'الاسم الكامل مطلوب',
        phone_invalid: 'رقم التلفون غير صحيح (يجب أن يحتوي 8 أرقام على الأقل)',
        governorate_required: 'يرجى اختيار المحافظة',
        area_required: 'اسم المنطقة مطلوب',
        insufficient_stock: `المخزون غير كافٍ لـ ${e?.data?.titleAr || 'أحد المنتجات'} (المتاح: ${e?.data?.stock})`,
        product_missing: 'منتج في السلة لم يعد متوفراً — يرجى مراجعة السلة',
      };
      setOrderError(map[code] || `تعذر إرسال الطلب: ${code || 'خطأ غير معروف'}`);
    }
  }, []);

  const resetConversation = useCallback(() => {
    if (!window.confirm('بدء محادثة جديدة؟ سيتم مسح المحادثة الحالية والسلة.')) return;
    clearStoredChat(chatStorageKey);
    resetCustomerSid();
    sidRef.current = getCustomerSid();
    setMessages([{ role: 'bot', text: welcomeText, products: [] }]);
    setCart([]);
    setCartTotal(0);
    setSavedCustomer(null);
  }, [chatStorageKey, welcomeText]);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = useCallback(async (text) => {
    const msg = (text || input).trim();
    if (!msg || loading) return;
    setInput('');
    const historyBefore = messages;
    const userMsg = { role: 'user', text: msg };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    // أرسل الرسالة للسيرفر فوراً (لا ننتظر الرد)
    appendMessages(sidRef.current, [userMsg]).catch(() => {});

    try {
      // ضع السلة + معلومات الزبون في الـ config المعدّل لإرسالها للـ AI
      const cfgWithContext = {
        ...config,
        __cart: cart,
        __cartTotal: cartTotal,
        __customer: savedCustomer,
      };
      const response = await generateResponse(msg, products, training, cfgWithContext, historyBefore);
      const meta = response.meta || {};
      const botMsg = { role: 'bot', text: response.text, products: response.products };
      setMessages((prev) => [...prev, botMsg]);
      appendMessages(sidRef.current, [botMsg]).catch(() => {});

      logAiChatTurn({
        userMsg: msg,
        productCount: response.products?.length || 0,
        category: meta.category,
        source: meta.source || 'local',
        intentGap: !!meta.intentGap,
        claudeFailed: !!meta.claudeFailed,
        error: false,
      });

      if (meta.intentGap) {
        pushAdminAlert({
          type: 'gap',
          title: 'فجوة في فهم الاستعلام',
          detail: 'لا منتجات مطابقة ولا سؤال تدريب قريب. راجع التدريب أو المنتجات/المرادفات.',
          userMsg: msg,
        });
      }
      if (meta.claudeFailed && (config.apiKey || config.__useServerOpenAI || config.hasOpenAiKey)) {
        pushAdminAlert({
          type: 'api',
          title: 'مشكلة في OpenAI API',
          detail: meta.claudeApiMessage || 'تحقق من المفتاح، الرصيد، أو الشبكة.',
          userMsg: msg,
        });
      }
    } catch (e) {
      const errMsg = { role: 'bot', text: 'عذراً حدث خطأ. حاول مرة ثانية.', products: [] };
      setMessages((prev) => [...prev, errMsg]);
      logAiChatTurn({
        userMsg: msg, productCount: 0, source: 'local',
        intentGap: false, claudeFailed: false, error: true, errorMessage: e?.message,
      });
      pushAdminAlert({
        type: 'error', title: 'خطأ أثناء توليد الرد',
        detail: e?.message || String(e), userMsg: msg,
      });
    }
    setLoading(false);
  }, [input, loading, products, training, config, messages, cart, cartTotal, savedCustomer]);

  const cartQtyByProductId = useMemo(() => {
    const m = new Map();
    for (const c of cart) m.set(String(c.productId), c.qty);
    return m;
  }, [cart]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div style={{
        padding: '14px 24px', borderBottom: '1px solid var(--c-border)',
        background: 'var(--c-surface)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 12,
            background: 'var(--c-glow)', border: '1px solid var(--c-accent)33',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--c-accent)',
          }}>{Icons.chat}</div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>مساعد المتجر — معاينة المحادثة</div>
            <div style={{ fontSize: 11, color: 'var(--c-dim)', display: 'flex', gap: 8 }}>
              <span style={{
                background: (config.apiKey || config.__useServerOpenAI || config.hasOpenAiKey) ? '#22c55e22' : 'var(--c-accent)22',
                color: (config.apiKey || config.__useServerOpenAI || config.hasOpenAiKey) ? '#22c55e' : 'var(--c-accent)',
                padding: '1px 8px', borderRadius: 20, fontWeight: 700,
              }}>
                {(config.apiKey || config.__useServerOpenAI || config.hasOpenAiKey) ? '🧠 OpenAI' : '⚠️ يتطلب مفتاح API'}
              </span>
              <span>{products.length} منتج</span>
              {cart.length > 0 && (
                <span style={{ color: 'var(--c-accent)', fontWeight: 700 }}>
                  • 🛒 {cart.reduce((s, c) => s + c.qty, 0)} في السلة
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            onClick={resetConversation}
            title="مسح المحادثة من الشاشة والتخزين المحلي"
            style={{
              background: 'var(--c-card2)', color: 'var(--c-dim)',
              border: '1px solid var(--c-border)', borderRadius: 10,
              padding: '8px 14px', fontSize: 12, fontWeight: 700,
            }}
          >
            🗑 محادثة جديدة
          </button>
          <button
            onClick={() => setShowTests(!showTests)}
            style={{
              background: showTests ? 'var(--c-accent)' : 'var(--c-card2)',
              color: showTests ? '#000' : 'var(--c-dim)',
              border: '1px solid var(--c-border)',
              borderRadius: 10, padding: '8px 16px',
              fontSize: 12, fontWeight: 700,
            }}
          >
            🧪 {showTests ? 'إخفاء' : 'اختبارات'}
          </button>
        </div>
      </div>

      {/* CartBar */}
      <CartBar
        cart={cart}
        onCheckout={() => { setOrderError(''); setOrderOpen(true); }}
        onChangeQty={handleChangeQty}
        onRemove={handleRemoveFromCart}
        onClear={handleClearCart}
      />

      {/* Test queries */}
      {showTests && (
        <div className="nm-fade" style={{
          padding: '14px 24px', borderBottom: '1px solid var(--c-border)',
          background: 'var(--c-bg)', overflowX: 'auto',
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {TEST_QUERIES.map((q, i) => (
              <button
                key={i}
                onClick={() => send(q)}
                style={{
                  background: 'var(--c-card)', color: 'var(--c-text)',
                  border: '1px solid var(--c-border)', borderRadius: 20,
                  padding: '5px 14px', fontSize: 12, whiteSpace: 'nowrap',
                }}
                onMouseEnter={(e) => { e.target.style.borderColor = 'var(--c-accent)'; e.target.style.color = 'var(--c-accent)'; }}
                onMouseLeave={(e) => { e.target.style.borderColor = 'var(--c-border)'; e.target.style.color = 'var(--c-text)'; }}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Messages */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '20px 24px',
        display: 'flex', flexDirection: 'column', gap: 16,
      }}>
        {messages.map((msg, i) => (
          <div key={i} className="nm-fade" style={{
            alignSelf: msg.role === 'user' ? 'flex-start' : 'flex-end',
            maxWidth: msg.products?.length ? '100%' : '82%',
            width: msg.products?.length ? '100%' : 'auto',
          }}>
            {msg.role === 'bot' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <div style={{
                  width: 24, height: 24, borderRadius: '50%',
                  background: 'var(--c-glow)', border: '1px solid var(--c-accent)44',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 12,
                }}>🐆</div>
                <span style={{ fontSize: 10, color: 'var(--c-muted)', fontWeight: 700 }}>{config.botName}</span>
              </div>
            )}
            <div style={{
              background: msg.role === 'user' ? '#f59e0b12' : 'var(--c-card)',
              border: '1px solid ' + (msg.role === 'user' ? '#f59e0b33' : 'var(--c-border)'),
              borderRadius: msg.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
              padding: '14px 18px',
            }}>
              <div style={{ fontSize: 14, lineHeight: 1.85, whiteSpace: 'pre-wrap' }}>{msg.text}</div>
              {msg.products?.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
                  {msg.products.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      compact
                      onAddToCart={handleAddToCart}
                      inCartQty={cartQtyByProductId.get(String(p.id)) || 0}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="nm-fade" style={{ alignSelf: 'flex-end', maxWidth: '50%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--c-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>🐆</div>
            </div>
            <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: '16px 16px 16px 4px', padding: '16px 20px' }}>
              <div className="nm-pulse" style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--c-dim)', fontSize: 13 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--c-accent)', animation: 'nm-dot 1.2s infinite' }} />
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--c-accent)', animation: 'nm-dot 1.2s infinite 0.2s' }} />
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--c-accent)', animation: 'nm-dot 1.2s infinite 0.4s' }} />
                <span style={{ marginRight: 8 }}>يفكّر...</span>
              </div>
            </div>
          </div>
        )}
        <div ref={chatEnd} />
      </div>

      {/* Input */}
      <div style={{
        borderTop: '1px solid var(--c-border)', padding: '14px 24px',
        background: 'var(--c-card)', display: 'flex', gap: 10, alignItems: 'center',
      }}>
        <input
          className="nm-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="اكتب هنا فقط — منتج، سعر، مقارنة، توصيل… (يتم ربط السياق تلقائياً)"
          style={{ flex: 1 }}
        />
        <button
          onClick={() => send()}
          disabled={loading || !input.trim()}
          className="nm-btn-primary"
          style={{
            width: 48, height: 48, padding: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            opacity: loading || !input.trim() ? 0.4 : 1,
          }}
        >
          {Icons.send}
        </button>
      </div>

      {/* Order Modal */}
      <OrderModal
        open={orderOpen}
        cart={cart}
        prefilled={savedCustomer}
        error={orderError}
        onClose={() => setOrderOpen(false)}
        onSubmit={handlePlaceOrder}
      />
    </div>
  );
}
