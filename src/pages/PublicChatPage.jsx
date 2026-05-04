// ============================================
//  pages/PublicChatPage.jsx
//  واجهة محادثة عامة (للويدجت + الرابط المباشر)
//  تجلب bootstrap من السيرفر — لا تحتاج تسجيل دخول
// ============================================

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import ChatPage from './ChatPage';
import { fetchBootstrap } from '../utils/serverApi';
import { mergeServerState, DEFAULT_CONFIG } from '../utils/bootstrapState';
import { DEFAULT_PRODUCTS, DEFAULT_TRAINING } from '../data/products';

export default function PublicChatPage({ embedded = false }) {
  const { botName } = useParams();
  const [state, setState] = useState({ products: [], training: [], config: DEFAULT_CONFIG });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await fetchBootstrap();
        if (!alive) return;
        const merged = mergeServerState(data);
        const config = {
          ...merged.config,
          ...(botName ? { botName: decodeURIComponent(botName) } : {}),
        };
        setState({ products: merged.products, training: merged.training, config });
      } catch (e) {
        if (!alive) return;
        setError(e?.message || 'تعذر تحميل البيانات من السيرفر — يعمل بالبيانات الافتراضية.');
        setState({
          products: DEFAULT_PRODUCTS,
          training: DEFAULT_TRAINING,
          config: { ...DEFAULT_CONFIG, ...(botName ? { botName: decodeURIComponent(botName) } : {}) },
        });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [botName]);

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--c-bg)', color: 'var(--c-dim)', fontSize: 14,
      }}>
        <span className="nm-pulse">⏳ جاري تحميل المحادثة...</span>
      </div>
    );
  }

  return (
    <div
      style={{
        height: '100vh',
        background: embedded ? 'transparent' : 'var(--c-bg)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {error && (
        <div style={{ padding: '8px 14px', background: '#ef444412', color: '#f87171', fontSize: 12 }}>
          ⚠️ {error}
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0 }}>
        <ChatPage
          products={state.products}
          training={state.training}
          config={state.config}
        />
      </div>
    </div>
  );
}
