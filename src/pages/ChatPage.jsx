// ============================================
//  pages/ChatPage.jsx
//  صفحة المحادثة التجريبية
// ============================================

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Icons } from '../components/Icons';
import ProductCard from '../components/ProductCard';
import { generateResponse } from '../utils/aiResponder';
import { logAiChatTurn, pushAdminAlert } from '../utils/aiAnalytics';
import {
  makeChatStorageKey,
  parseStoredChat,
  saveChatToStorage,
  clearStoredChat,
} from '../utils/chatSessionStorage';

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
  const chatEnd = useRef(null);
  const skipSaveUntilHydrated = useRef(true);

  const chatStorageKey = useMemo(() => makeChatStorageKey(config), [config]);

  /** استرجاع المحادثة المحفوظة لنفس المتجر/البوت — يمرّرها generateResponse كسياق */
  useEffect(() => {
    if (!products?.length) {
      skipSaveUntilHydrated.current = false;
      return;
    }
    try {
      const raw = localStorage.getItem(chatStorageKey);
      if (raw) {
        const restored = parseStoredChat(raw, products);
        if (restored?.length) setMessages(restored);
      }
    } catch (_) {
      /* ignore */
    } finally {
      skipSaveUntilHydrated.current = false;
    }
  }, [chatStorageKey, products]);

  /** حفظ تلقائي بعد كل تحديث (حد أقصى للرسائل داخل الأداة) */
  useEffect(() => {
    if (skipSaveUntilHydrated.current) return;
    const t = setTimeout(() => saveChatToStorage(chatStorageKey, messages), 300);
    return () => clearTimeout(t);
  }, [messages, chatStorageKey]);

  const resetConversation = useCallback(() => {
    clearStoredChat(chatStorageKey);
    setMessages([{ role: 'bot', text: welcomeText, products: [] }]);
  }, [chatStorageKey, welcomeText]);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = useCallback(async (text) => {
    const msg = (text || input).trim();
    if (!msg || loading) return;
    setInput('');
    const historyBefore = messages;
    setMessages(prev => [...prev, { role: 'user', text: msg }]);
    setLoading(true);

    try {
      const response = await generateResponse(msg, products, training, config, historyBefore);
      const meta = response.meta || {};
      setMessages(prev => [...prev, { role: 'bot', text: response.text, products: response.products }]);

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
      setMessages(prev => [...prev, { role: 'bot', text: 'عذراً حدث خطأ. حاول مرة ثانية.', products: [] }]);
      logAiChatTurn({
        userMsg: msg,
        productCount: 0,
        source: 'local',
        intentGap: false,
        claudeFailed: false,
        error: true,
        errorMessage: e?.message,
      });
      pushAdminAlert({
        type: 'error',
        title: 'خطأ أثناء توليد الرد',
        detail: e?.message || String(e),
        userMsg: msg,
      });
    }
    setLoading(false);
  }, [input, loading, products, training, config, messages]);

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
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            onClick={resetConversation}
            title="مسح المحادثة من الشاشة والتخزين المحلي"
            style={{
              background: 'var(--c-card2)',
              color: 'var(--c-dim)',
              border: '1px solid var(--c-border)',
              borderRadius: 10,
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 700,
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
                onMouseEnter={e => { e.target.style.borderColor = 'var(--c-accent)'; e.target.style.color = 'var(--c-accent)'; }}
                onMouseLeave={e => { e.target.style.borderColor = 'var(--c-border)'; e.target.style.color = 'var(--c-text)'; }}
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
                  {msg.products.map(p => <ProductCard key={p.id} product={p} compact />)}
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
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && send()}
          placeholder="اكتب هنا فقط — منتج، سعر، مقارنة، توصيل… (يتم ربط السياق تلقائياً مع آخر رد وبطاقة المنتج إن وُجدت)"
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
    </div>
  );
}
