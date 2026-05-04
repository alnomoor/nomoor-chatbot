import { useEffect, useState, useCallback, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import ChatPage from './pages/ChatPage';
import TrainingPage from './pages/TrainingPage';
import OrdersPage from './pages/OrdersPage';
import {
  ProductsPage,
  ApiPage,
  AnalyticsPage,
  SettingsPage,
  EmbedPage,
} from './pages/OtherPages';
import Sidebar from './components/Sidebar';
import StatusBar from './components/StatusBar';
import PublicChatPage from './pages/PublicChatPage';
import { DEFAULT_CONFIG, mergeServerState } from './utils/bootstrapState';
import { DEFAULT_PRODUCTS, DEFAULT_TRAINING } from './data/products';
import {
  adminLogin,
  adminLogout,
  fetchAdminState,
  fetchBootstrap,
  getAdminToken,
  saveAdminProducts,
  saveAdminTraining,
  saveAdminConfig,
} from './utils/serverApi';

function useDebouncedSave(value, save, deps, enabled, ms = 800) {
  const timerRef = useRef(null);
  const firstRunRef = useRef(true);
  useEffect(() => {
    if (!enabled) return undefined;
    if (firstRunRef.current) {
      firstRunRef.current = false;
      return undefined;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      save(value);
    }, ms);
    return () => clearTimeout(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, enabled, ...deps]);
}

const wrapSave = (saveStatusRef, fn) => async (...args) => {
  saveStatusRef.current?.('saving');
  try {
    await fn(...args);
    saveStatusRef.current?.('saved');
    setTimeout(() => saveStatusRef.current?.('idle'), 1800);
  } catch {
    saveStatusRef.current?.('error');
    setTimeout(() => saveStatusRef.current?.('idle'), 3000);
  }
};

function AdminApp() {
  const navigate = useNavigate();

  const [authChecked, setAuthChecked] = useState(false);
  const [authed, setAuthed] = useState(Boolean(getAdminToken()));

  const [products, setProducts] = useState(DEFAULT_PRODUCTS);
  const [training, setTraining] = useState(DEFAULT_TRAINING);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [loadError, setLoadError] = useState('');

  const [activeTab, setActiveTab] = useState('chat');
  const [collapsed, setCollapsed] = useState(false);
  const [saveStatus, setSaveStatus] = useState('idle');
  const [online, setOnline] = useState(true);
  const saveStatusRef = useRef(setSaveStatus);
  saveStatusRef.current = setSaveStatus;

  // ─── تحميل حالة الأدمن من السيرفر ───
  useEffect(() => {
    let alive = true;
    if (!authed) {
      setAuthChecked(true);
      return undefined;
    }
    (async () => {
      try {
        const data = await fetchAdminState();
        if (!alive) return;
        const merged = mergeServerState(data);
        setProducts(merged.products);
        setTraining(merged.training);
        setConfig(merged.config);
        setOnline(true);
      } catch (e) {
        if (!alive) return;
        if (e?.status === 401) {
          setAuthed(false);
        } else {
          setOnline(false);
          setLoadError(e?.message || 'تعذر تحميل الحالة من السيرفر');
          try {
            const data = await fetchBootstrap();
            const merged = mergeServerState(data);
            setProducts(merged.products);
            setTraining(merged.training);
            setConfig(merged.config);
            setOnline(true);
          } catch {
            /* defaults أصلاً */
          }
        }
      } finally {
        if (alive) setAuthChecked(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [authed]);

  // ─── حفظ تلقائي مع debounce + مؤشر حالة ───
  const ready = authed && authChecked;
  useDebouncedSave(products, wrapSave(saveStatusRef, saveAdminProducts), [], ready);
  useDebouncedSave(training, wrapSave(saveStatusRef, saveAdminTraining), [], ready);
  useDebouncedSave(
    config,
    wrapSave(saveStatusRef, (v) => {
      const { apiKey: _ak, hasOpenAiKey: _hk, __useServerOpenAI: _us, ...safe } = v;
      return saveAdminConfig(safe);
    }),
    [],
    ready
  );

  const handleLogin = useCallback(async ({ email, password }) => {
    await adminLogin({ email, password });
    setAuthed(true);
    navigate('/admin');
  }, [navigate]);

  const handleLogout = useCallback(async () => {
    await adminLogout();
    setAuthed(false);
    navigate('/login');
  }, [navigate]);

  if (!authChecked && authed) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--c-bg)', color: 'var(--c-dim)', fontSize: 14,
      }}>
        <span className="nm-pulse">⏳ جاري تحميل لوحة التحكم...</span>
      </div>
    );
  }

  if (!authed) return <LoginPage onLogin={handleLogin} />;

  const renderTab = () => {
    switch (activeTab) {
      case 'chat':
        return <ChatPage products={products} training={training} config={config} />;
      case 'orders':
        return <OrdersPage />;
      case 'training':
        return <TrainingPage training={training} setTraining={setTraining} />;
      case 'products':
        return <ProductsPage products={products} />;
      case 'api':
        return (
          <ApiPage
            config={config}
            setConfig={setConfig}
            products={products}
            setProducts={setProducts}
          />
        );
      case 'analytics':
        return <AnalyticsPage products={products} training={training} config={config} />;
      case 'settings':
        return <SettingsPage config={config} setConfig={setConfig} />;
      case 'embed':
        return <EmbedPage config={config} />;
      default:
        return <ChatPage products={products} training={training} config={config} />;
    }
  };

  const openAiMode = config.hasOpenAiKey
    ? 'server'
    : (config.apiKey || '').trim()
      ? 'client'
      : 'off';

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--c-bg)' }}>
      <main style={{ flex: 1, minWidth: 0, height: '100vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <StatusBar
          online={online}
          productsCount={products.length}
          trainingCount={training.length}
          openAiMode={openAiMode}
          saveStatus={saveStatus}
          storeName={config.storeName}
        />
        {loadError && (
          <div style={{ padding: '8px 14px', background: '#ef444412', color: '#f87171', fontSize: 12 }}>
            ⚠️ {loadError}
          </div>
        )}
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>{renderTab()}</div>
      </main>
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={handleLogout}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
      />
    </div>
  );
}

function LoginRoute() {
  const navigate = useNavigate();
  const handleLogin = useCallback(async ({ email, password }) => {
    await adminLogin({ email, password });
    navigate('/admin');
  }, [navigate]);
  return <LoginPage onLogin={handleLogin} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/admin" element={<AdminApp />} />
        <Route path="/widget/:botName" element={<PublicChatPage embedded />} />
        <Route path="/chat/:botName" element={<PublicChatPage />} />
        <Route path="/" element={<Navigate to={getAdminToken() ? '/admin' : '/login'} replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
