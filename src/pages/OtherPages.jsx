// ============================================
//  pages/ProductsPage.jsx
// ============================================
import { useState, useEffect } from 'react';
import { Icons } from '../components/Icons';
import { formatPrice, normalize } from '../utils/searchEngine';
import { flattenKeywordList } from '../utils/keywordCoerce';
import {
  getAiAnalyticsSummary,
  getAdminAlerts,
  dismissAdminAlert,
  clearAllAdminAlerts,
  buildAdminWhatsAppUrl,
} from '../utils/aiAnalytics';
import { reindexAdminProducts, fetchAdminState } from '../utils/serverApi';
import {
  loadCustomPrompts,
  addCustomPrompt,
  deleteCustomPrompt,
  updateCustomPrompt,
} from '../utils/systemPromptsStore';

export function ProductsPage({ products }) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('orders');

  const filtered = products
    .filter((p) => {
      if (!search.trim()) return true;
      const q = normalize(search);
      const kw = flattenKeywordList(p.keywords || []).join(' ');
      const hay = normalize(
        `${p.titleAr || ''} ${p.titleEn || ''} ${p.brandAr || ''} ${p.brand || ''} ${p.categoryAr || ''} ${p.category || ''} ${kw} ${p.specs || ''} ${p.highlight || ''}`
      );
      return hay.includes(q);
    })
    .sort((a, b) => {
      if (sortBy === 'orders') return (b.orders || 0) - (a.orders || 0);
      if (sortBy === 'price-asc') return (Number(a.price) || 0) - (Number(b.price) || 0);
      if (sortBy === 'price-desc') return (Number(b.price) || 0) - (Number(a.price) || 0);
      if (sortBy === 'title-ar') return String(a.titleAr || '').localeCompare(String(b.titleAr || ''), 'ar');
      if (sortBy === 'category') {
        const c = String(a.categoryAr || a.category || '').localeCompare(String(b.categoryAr || b.category || ''), 'ar');
        if (c !== 0) return c;
        return String(a.titleAr || '').localeCompare(String(b.titleAr || ''), 'ar');
      }
      if (sortBy === 'brand') {
        const br = String(a.brandAr || a.brand || '').localeCompare(String(b.brandAr || b.brand || ''), 'ar');
        if (br !== 0) return br;
        return String(a.titleAr || '').localeCompare(String(b.titleAr || ''), 'ar');
      }
      return 0;
    });

  const cats = [...new Set(products.map(p => p.categoryAr).filter(Boolean))];

  return (
    <div style={{ padding: 28, overflowY: 'auto', height: '100%' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--c-glow)', border: '1px solid var(--c-accent)33', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-accent)' }}>{Icons.products}</div>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0 }}>المنتجات</h2>
              <p style={{ fontSize: 12, color: 'var(--c-dim)', margin: 0, lineHeight: 1.55 }}>
                {products.length} منتج • {cats.length} فئة — ترتيب العرض من القائمة. البحث يشمل الاسم، العلامة، الفئة، الكلمات المفتاحية، والمواصفات.
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
          <div style={{ flex: 1, position: 'relative' }}>
            <input className="nm-input" value={search} onChange={e => setSearch(e.target.value)} placeholder="بحث في الاسم، العلامة، الفئة، الكلمات المفتاحية…" style={{ paddingRight: 40 }} />
            <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--c-muted)' }}>{Icons.search}</span>
          </div>
          <select className="nm-input" value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ minWidth: 168, maxWidth: 220 }}>
            <option value="orders">الأكثر مبيعاً</option>
            <option value="price-asc">السعر: من الأقل للأعلى</option>
            <option value="price-desc">السعر: من الأعلى للأقل</option>
            <option value="title-ar">الاسم (عربي أ-ي)</option>
            <option value="category">الفئة ثم الاسم</option>
            <option value="brand">العلامة ثم الاسم</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {filtered.map(p => (
            <div key={p.id} style={{
              background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 12,
              padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              transition: 'all 0.2s',
            }}
            onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--c-accent)33'}
            onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--c-border)'}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 14 }}>{p.titleAr}</div>
                <div style={{ fontSize: 11, color: 'var(--c-dim)', marginTop: 3, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {p.categoryAr && <span>📁 {p.categoryAr}</span>}
                  {p.brandAr && <span style={{ color: 'var(--c-accent)' }}>🏷️ {p.brandAr}</span>}
                  <span>📦 {p.orders || 0} طلب</span>
                  {p.highlight && <span style={{ background: 'var(--c-accent)22', color: 'var(--c-accent)', padding: '0 6px', borderRadius: 8, fontWeight: 700 }}>{p.highlight}</span>}
                </div>
              </div>
              <div style={{ textAlign: 'left', flexShrink: 0, marginRight: 12 }}>
                <div style={{ fontWeight: 900, fontSize: 14, color: 'var(--c-accent)', fontFamily: 'var(--f-mono)' }}>{formatPrice(p.price)}</div>
                {p.comparePrice && <div style={{ fontSize: 11, color: 'var(--c-dim)', textDecoration: 'line-through' }}>{formatPrice(p.comparePrice)}</div>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================
//  pages/ApiPage.jsx
// ============================================
export function ApiPage({ config, setConfig, products, setProducts }) {
  const [fetching, setFetching] = useState(false);
  const [result, setResult] = useState('');
  const [progress, setProgress] = useState(null);
  const [includeZeroPrice, setIncludeZeroPrice] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [reindexResult, setReindexResult] = useState('');

  const reindex = async () => {
    setReindexing(true);
    setReindexResult('⏳ جاري إعادة الفهرسة...');
    try {
      const r = await reindexAdminProducts();
      setReindexResult(`✅ تم! ${r.after} منتج، ${r.withBrand} منهم لهم ماركة، متوسط ${r.avgKeywords} كلمة مفتاحية لكل منتج.`);
      try {
        const fresh = await fetchAdminState();
        if (Array.isArray(fresh?.products)) setProducts(fresh.products);
      } catch {
        /* */
      }
    } catch (e) {
      setReindexResult(`❌ خطأ: ${e.message}`);
    }
    setReindexing(false);
  };

  const fetchProducts = async () => {
    if (!config.productsUrl?.trim()) { setResult('❌ أدخل رابط API'); return; }
    setFetching(true);
    setResult('⏳ جاري الجلب...');
    setProgress({ page: 0, fetched: 0, total: 0 });
    try {
      const { fetchProductsFromAPI } = await import('../utils/apiHelper');
      const items = await fetchProductsFromAPI(config.productsUrl, {
        includeZeroPrice,
        onProgress: (info) => setProgress(info),
      });
      setProducts(items);
      const last = progress || {};
      const removed = last.removedZeroPrice ?? 0;
      const fetched = last.fetched ?? items.length;
      const removedNote = !includeZeroPrice && removed > 0 ? ` (تم استبعاد ${removed} منتج بسعر 0)` : '';
      const totalNote = fetched > items.length ? ` من أصل ${fetched}` : '';
      setResult(`✅ تم جلب ${items.length} منتج${totalNote}${removedNote}`);
    } catch (e) {
      setResult(`❌ خطأ: ${e.message}`);
    }
    setFetching(false);
  };

  return (
    <div style={{ padding: 28, overflowY: 'auto', height: '100%' }}>
      <div style={{ maxWidth: 750, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--c-glow)', border: '1px solid var(--c-accent)33', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-accent)' }}>{Icons.api}</div>
          <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0 }}>ربط API المنتجات</h2>
        </div>

        <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 24, marginBottom: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>🔗 استيراد المنتجات</div>
          <p style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 14, lineHeight: 1.8 }}>
            أدخل رابط API الذي يرجع قائمة المنتجات (JSON). النظام يقرأ تلقائياً من حقول: data, products, items
          </p>
          <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
            <input
              className="nm-input"
              value={config.productsUrl || ''}
              onChange={e => setConfig({ ...config, productsUrl: e.target.value })}
              placeholder="https://api.yourstore.com/products"
              style={{ flex: 1, direction: 'ltr', textAlign: 'left', fontFamily: 'var(--f-mono)', fontSize: 12 }}
            />
            <button onClick={fetchProducts} disabled={fetching} className="nm-btn-primary" style={{ whiteSpace: 'nowrap', padding: '10px 20px', opacity: fetching ? 0.6 : 1 }}>
              {fetching ? '⏳ جاري...' : '📥 جلب'}
            </button>
          </div>
          <label style={{
            display: 'flex', alignItems: 'center', gap: 8,
            fontSize: 12, color: 'var(--c-dim)', marginBottom: 12,
            cursor: 'pointer',
          }}>
            <input
              type="checkbox"
              checked={includeZeroPrice}
              onChange={(e) => setIncludeZeroPrice(e.target.checked)}
            />
            <span>تضمين المنتجات بسعر 0 (افتراضياً تُستبعد)</span>
          </label>
          {fetching && progress && (
            <div className="nm-fade" style={{
              padding: '10px 14px', borderRadius: 10, marginBottom: 10,
              background: 'var(--c-glow)', border: '1px solid var(--c-accent)33',
              fontSize: 12, color: 'var(--c-dim)', lineHeight: 1.8,
            }}>
              <div className="nm-pulse">
                ⏳ صفحة {progress.page || '—'}{progress.totalPages ? ` / ${progress.totalPages}` : ''} —
                {' '}جُلب <b style={{ color: 'var(--c-accent)' }}>{progress.fetched || 0}</b>
                {progress.total ? ` من أصل ${progress.total}` : ''} منتج
              </div>
            </div>
          )}
          {result && (
            <div className="nm-fade" style={{
              padding: '10px 14px', borderRadius: 10, fontSize: 13,
              background: result.startsWith('✅') ? '#22c55e12' : result.startsWith('❌') ? '#ef444412' : 'var(--c-bg)',
              color: result.startsWith('✅') ? '#22c55e' : result.startsWith('❌') ? '#ef4444' : 'var(--c-dim)',
              border: '1px solid ' + (result.startsWith('✅') ? '#22c55e33' : result.startsWith('❌') ? '#ef444433' : 'var(--c-border)'),
            }}>
              {result}
            </div>
          )}
        </div>

        <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 24, marginBottom: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>🔧 إعادة فهرسة المنتجات الحالية</div>
          <p style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 14, lineHeight: 1.85 }}>
            يحسّن دقة المحادثة بدون إعادة جلب من الـ API: يكتشف الماركة من العنوان، يضيف
            كلمات مفتاحية قوية (Anker / انكر / ساوندكور / R50i…) ويستخرج أكواد الموديل.
            استخدمها بعد كل استيراد لنتائج بحث أدق.
          </p>
          <button
            type="button"
            onClick={reindex}
            disabled={reindexing}
            className="nm-btn-primary"
            style={{ padding: '10px 20px', opacity: reindexing ? 0.6 : 1 }}
          >
            {reindexing ? '⏳ جاري الفهرسة...' : '🧠 إعادة فهرسة الآن'}
          </button>
          {reindexResult && (
            <div className="nm-fade" style={{
              marginTop: 12,
              padding: '10px 14px', borderRadius: 10, fontSize: 13,
              background: reindexResult.startsWith('✅') ? '#22c55e12' : reindexResult.startsWith('❌') ? '#ef444412' : 'var(--c-bg)',
              color: reindexResult.startsWith('✅') ? '#22c55e' : reindexResult.startsWith('❌') ? '#ef4444' : 'var(--c-dim)',
              border: '1px solid ' + (reindexResult.startsWith('✅') ? '#22c55e33' : reindexResult.startsWith('❌') ? '#ef444433' : 'var(--c-border)'),
            }}>
              {reindexResult}
            </div>
          )}
        </div>

        <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>📋 صيغة API المتوقعة</div>
          <pre style={{
            background: 'var(--c-bg)', border: '1px solid var(--c-border)', borderRadius: 12,
            padding: 16, fontSize: 11, lineHeight: 1.7, overflowX: 'auto',
            direction: 'ltr', textAlign: 'left', fontFamily: 'var(--f-mono)', color: '#22c55e',
          }}>
{`{
  "data": [
    {
      "id": "...",
      "titleAr": "اسم المنتج",
      "titleEn": "Product Name",
      "price": 50000,
      "category": { "nameAr": "سماعات", "nameEn": "headphones" },
      "brand": { "nameAr": "انكر", "nameEn": "Anker" },
      "orderCount": 100,
      "keywords": ["كلمة1", "كلمة2"]
    }
  ]
}`}
          </pre>
        </div>
      </div>
    </div>
  );
}

// ============================================
//  pages/AnalyticsPage.jsx
// ============================================
export function AnalyticsPage({ products, training, config = {} }) {
  const [, setAiTick] = useState(0);
  useEffect(() => {
    const bump = () => setAiTick((x) => x + 1);
    window.addEventListener("nm-ai-analytics", bump);
    return () => window.removeEventListener("nm-ai-analytics", bump);
  }, []);

  const aiSummary = getAiAnalyticsSummary();
  const adminAlerts = [...getAdminAlerts()].reverse();
  const waPhone = config.adminNotifyPhone || config.storePhone || "";

  const totalProducts = products.length;
  const totalOrders = products.reduce((s, p) => s + (p.orders || 0), 0);
  const avgPrice = products.length ? Math.round(products.reduce((s, p) => s + p.price, 0) / products.length) : 0;
  const cats = {};
  products.forEach(p => { cats[p.categoryAr || 'أخرى'] = (cats[p.categoryAr || 'أخرى'] || 0) + 1; });
  const topProducts = [...products].sort((a, b) => (b.orders || 0) - (a.orders || 0)).slice(0, 5);
  const brands = {};
  products.forEach(p => { if (p.brandAr) brands[p.brandAr] = (brands[p.brandAr] || 0) + (p.orders || 0); });

  const StatCard = ({ label, value, icon, color }) => (
    <div style={{
      background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16,
      padding: 20, flex: '1 1 200px', minWidth: 160,
    }}>
      <div style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 8, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 900, color: color || 'var(--c-text)', fontFamily: 'var(--f-mono)' }}>{value}</div>
    </div>
  );

  return (
    <div style={{ padding: 28, overflowY: 'auto', height: '100%' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--c-glow)', border: '1px solid var(--c-accent)33', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-accent)' }}>{Icons.analytics}</div>
          <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0 }}>الإحصائيات</h2>
        </div>

        <div style={{ display: 'flex', gap: 14, marginBottom: 24, flexWrap: 'wrap' }}>
          <StatCard label="المنتجات" value={totalProducts} color="var(--c-accent)" />
          <StatCard label="إجمالي الطلبات" value={totalOrders.toLocaleString()} color="#22c55e" />
          <StatCard label="متوسط السعر" value={formatPrice(avgPrice)} color="#3b82f6" />
          <StatCard label="التدريبات" value={training.length} color="#a855f7" />
        </div>

        {/* تحليل أداء الذكاء الاصطناعي (محادثة تجريبية) */}
        <div style={{
          background: 'linear-gradient(135deg, var(--c-card) 0%, var(--c-card2) 100%)',
          border: '1px solid var(--c-border)', borderRadius: 16, padding: 22, marginBottom: 24,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 900 }}>🧠 تحليل بيانات الذكاء الاصطناعي</div>
            <span style={{ fontSize: 11, color: 'var(--c-muted)' }}>يُسجّل من المحادثة التجريبية في هذا المتصفح</span>
          </div>
          {aiSummary.n === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--c-dim)', margin: 0 }}>لا توجد أحداث بعد. جرّب إرسال رسائل من تبويب «المحادثة».</p>
          ) : (
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <StatCard label="رسائل مسجّلة (آخر فترة)" value={String(aiSummary.n)} color="var(--c-accent)" />
              <StatCard label="ردود مع منتجات" value={String(aiSummary.withProducts)} color="#22c55e" />
              <StatCard label="استعلامات بلا منتج/تدريب" value={`${aiSummary.intentGap} (${aiSummary.intentGapRate}%)`} color="#eab308" />
              <StatCard label="أخطاء تشغيل" value={`${aiSummary.errors} (${aiSummary.errorRate || "0"}%)`} color="#ef4444" />
              <StatCard label="نجاح OpenAI" value={String(aiSummary.claudeOk)} color="#38bdf8" />
              <StatCard label="فشل / عدم استخدام API" value={String(aiSummary.claudeFail)} color="#f97316" />
            </div>
          )}
        </div>

        {/* تنبيهات للمسؤول */}
        {adminAlerts.length > 0 && (
          <div style={{
            border: '1px solid #ef444444', borderRadius: 16, padding: 20, marginBottom: 24,
            background: '#ef444408',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div style={{ fontSize: 15, fontWeight: 900, color: '#f87171' }}>🔔 تنبيهات تحتاج تحديث من الأدمن</div>
              <button
                type="button"
                onClick={() => { clearAllAdminAlerts(); setAiTick((x) => x + 1); }}
                style={{
                  background: 'transparent', border: '1px solid var(--c-border)', borderRadius: 8,
                  padding: '6px 12px', fontSize: 12, color: 'var(--c-dim)', cursor: 'pointer',
                }}
              >
                مسح الكل
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {adminAlerts.map((a) => (
                <div
                  key={a.id}
                  style={{
                    background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 12,
                    padding: '12px 14px', fontSize: 13,
                  }}
                >
                  <div style={{ fontWeight: 800, marginBottom: 4 }}>{a.title}</div>
                  <div style={{ color: 'var(--c-dim)', fontSize: 12, marginBottom: 6 }}>{a.detail}</div>
                  {a.userMsg && (
                    <div style={{ fontSize: 11, fontFamily: 'var(--f-mono)', color: 'var(--c-muted)', marginBottom: 8 }}>
                      استعلام الزبون: «{a.userMsg.length > 120 ? `${a.userMsg.slice(0, 120)}…` : a.userMsg}»
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <a
                      href={buildAdminWhatsAppUrl(
                        waPhone,
                        `[النمور] ${a.title}\n${a.detail}\nالاستعلام: ${a.userMsg || "—"}`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        background: '#22c55e22', color: '#22c55e', padding: '6px 12px', borderRadius: 8,
                        fontSize: 12, fontWeight: 700, textDecoration: 'none', border: '1px solid #22c55e44',
                      }}
                    >
                      إشعار واتساب
                    </a>
                    <button
                      type="button"
                      onClick={() => { dismissAdminAlert(a.id); setAiTick((x) => x + 1); }}
                      style={{
                        background: 'var(--c-card2)', border: '1px solid var(--c-border)', borderRadius: 8,
                        padding: '6px 12px', fontSize: 12, cursor: 'pointer',
                      }}
                    >
                      تمت المعالجة
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          {/* Top Products */}
          <div style={{ flex: '1 1 400px', background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 20 }}>
            <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 14 }}>🏆 الأكثر مبيعاً</div>
            {topProducts.map((p, i) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: i < 4 ? '1px solid var(--c-border)' : 'none' }}>
                <span style={{ width: 24, height: 24, borderRadius: '50%', background: i === 0 ? 'var(--c-accent)' : 'var(--c-card2)', color: i === 0 ? '#000' : 'var(--c-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 900 }}>{i + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.titleAr}</div>
                </div>
                <span style={{ fontSize: 12, color: 'var(--c-accent)', fontWeight: 700, fontFamily: 'var(--f-mono)' }}>{p.orders}</span>
              </div>
            ))}
          </div>

          {/* Categories */}
          <div style={{ flex: '1 1 300px', background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 20 }}>
            <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 14 }}>📁 الفئات</div>
            {Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([cat, count]) => (
              <div key={cat} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13 }}>
                <span>{cat}</span>
                <span style={{ fontWeight: 700, color: 'var(--c-accent)', fontFamily: 'var(--f-mono)' }}>{count}</span>
              </div>
            ))}

            <div style={{ fontSize: 14, fontWeight: 800, marginTop: 20, marginBottom: 14 }}>🏷️ العلامات التجارية</div>
            {Object.entries(brands).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([brand, orders]) => (
              <div key={brand} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13 }}>
                <span>{brand}</span>
                <span style={{ fontWeight: 700, color: '#22c55e', fontFamily: 'var(--f-mono)' }}>{orders} طلب</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================
//  إدارة الـ prompts الإضافية لرسالة النظام (OpenAI)
// ============================================
function CustomPromptsManager() {
  const [list, setList] = useState(() => loadCustomPrompts());
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [hint, setHint] = useState('');

  useEffect(() => {
    const sync = () => setList(loadCustomPrompts());
    window.addEventListener('nm-system-prompts-changed', sync);
    return () => window.removeEventListener('nm-system-prompts-changed', sync);
  }, []);

  const onSave = () => {
    const r = addCustomPrompt({ title, content });
    if (r.ok) {
      setTitle('');
      setContent('');
      setHint('تم حفظ التعليمات.');
      setList(loadCustomPrompts());
    } else setHint(r.error || 'تعذر الحفظ');
  };

  return (
    <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 24, marginBottom: 20 }}>
      <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 8 }}>📎 تعليمات النظام الإضافية (Prompt)</div>
      <p style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 16, lineHeight: 1.85 }}>
        تُخزَّن في هذا المتصفح وتُلحق تلقائياً برسالة النظام المرسلة إلى OpenAI مع كل محادثة. تكدر تضيف أكثر من prompt وتفعّل أو تعطّل أو تحذف.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
        <div>
          <label className="nm-label">عنوان مختصر (للتمييز)</label>
          <input className="nm-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="مثال: أسلوب الكلام، سياسة الإرجاع" />
        </div>
        <div>
          <label className="nm-label">نص التعليمات</label>
          <textarea
            className="nm-input"
            value={content}
            onChange={e => setContent(e.target.value)}
            rows={6}
            style={{ resize: 'vertical' }}
            placeholder="اكتب هنا ما تريد أن يلتزم به الذكاء الاصطناعي (لهجة، ممنوعات، أولويات بيع…)"
          />
        </div>
        <button type="button" className="nm-btn-primary" onClick={onSave} style={{ alignSelf: 'flex-start', padding: '10px 22px' }}>
          حفظ في الذاكرة
        </button>
        {hint && (
          <div style={{ fontSize: 12, color: hint.startsWith('تم') ? '#22c55e' : '#ef4444' }}>{hint}</div>
        )}
      </div>

      <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 10 }}>المحفوظ ({list.length})</div>
      {list.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--c-dim)' }}>لا توجد تعليمات إضافية بعد.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {list.map((p) => (
            <div
              key={p.id}
              style={{
                border: '1px solid var(--c-border)',
                borderRadius: 12,
                padding: '12px 14px',
                background: 'var(--c-bg)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={p.enabled}
                    onChange={() => {
                      updateCustomPrompt(p.id, { enabled: !p.enabled });
                      setList(loadCustomPrompts());
                    }}
                  />
                  {p.title}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('حذف هذا الـ prompt نهائياً؟')) {
                      deleteCustomPrompt(p.id);
                      setList(loadCustomPrompts());
                      setHint('');
                    }
                  }}
                  style={{
                    background: '#ef444412',
                    color: '#ef4444',
                    border: '1px solid #ef444444',
                    borderRadius: 8,
                    padding: '6px 12px',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  حذف
                </button>
              </div>
              <pre style={{
                margin: '10px 0 0',
                fontSize: 11,
                color: 'var(--c-dim)',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxHeight: 100,
                overflow: 'auto',
                fontFamily: 'var(--f-mono)',
              }}>
                {p.content.length > 400 ? `${p.content.slice(0, 400)}…` : p.content}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================
//  pages/SettingsPage.jsx
// ============================================
export function SettingsPage({ config, setConfig }) {
  return (
    <div style={{ padding: 28, overflowY: 'auto', height: '100%' }}>
      <div style={{ maxWidth: 700, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--c-glow)', border: '1px solid var(--c-accent)33', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-accent)' }}>{Icons.settings}</div>
          <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0 }}>الإعدادات</h2>
        </div>

        {/* Bot Settings */}
        <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 24, marginBottom: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 18 }}>🤖 إعدادات البوت</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label className="nm-label">اسم البوت</label>
              <input className="nm-input" value={config.botName} onChange={e => setConfig({ ...config, botName: e.target.value })} />
            </div>
            <div>
              <label className="nm-label">رسالة الترحيب</label>
              <textarea
                className="nm-input"
                value={config.welcomeMsg}
                onChange={e => setConfig({ ...config, welcomeMsg: e.target.value })}
                rows={3}
                style={{ resize: 'vertical' }}
                placeholder="ترحيب قصير بدون قوائم منتجات — الاقتراح يظهر لاحقاً عندما يسأل الزبون عن منتج"
              />
            </div>
            <div>
              <label className="nm-label">رقم التواصل</label>
              <input className="nm-input" value={config.storePhone} onChange={e => setConfig({ ...config, storePhone: e.target.value })} style={{ direction: 'ltr', textAlign: 'left' }} />
            </div>
            <div>
              <label className="nm-label">رقم واتساب تنبيهات الأدمن (اختياري)</label>
              <input
                className="nm-input"
                value={config.adminNotifyPhone || ''}
                onChange={e => setConfig({ ...config, adminNotifyPhone: e.target.value })}
                placeholder="يُفترض رقم التواصل إذا تركت فارغاً"
                style={{ direction: 'ltr', textAlign: 'left' }}
              />
            </div>
            <div>
              <label className="nm-label">اسم المتجر</label>
              <input className="nm-input" value={config.storeName || ''} onChange={e => setConfig({ ...config, storeName: e.target.value })} placeholder="متجر النمور" />
            </div>
          </div>
        </div>

        {/* AI */}
        <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>🧠 ربط الذكاء الاصطناعي</div>
          <p style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 16, lineHeight: 1.8 }}>
            الردود تتم عبر <b>OpenAI</b> (نموذج محادثة). بدون مفتاح API لا تُولَّد إجابات ذكية — أضف المفتاح من هنا.
          </p>
          <div>
            <label className="nm-label">API Key (OpenAI)</label>
            <input
              className="nm-input" type="password"
              value={config.apiKey || ''}
              onChange={e => setConfig({ ...config, apiKey: e.target.value })}
              placeholder="مفتاح يبدأ عادةً بـ sk-…"
              style={{ direction: 'ltr', textAlign: 'left', fontFamily: 'var(--f-mono)', fontSize: 12 }}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <label className="nm-label">نموذج OpenAI (اختياري)</label>
            <input
              className="nm-input"
              value={config.openAiModel || ''}
              onChange={(e) => setConfig({ ...config, openAiModel: e.target.value })}
              placeholder="gpt-5.5 — أو gpt-5 / gpt-4o-mini حسب حسابك"
              style={{ direction: 'ltr', textAlign: 'left', fontFamily: 'var(--f-mono)', fontSize: 12 }}
            />
            <p style={{ fontSize: 11, color: 'var(--c-muted)', marginTop: 6, lineHeight: 1.6 }}>
              الافتراضي الحالي <code>gpt-5.5</code> (أعلى جودة مدعومة عبر مسار المحادثة). إن رفضها API الحساب، جرّب <code>gpt-5</code> أو <code>gpt-5-chat-latest</code> أو <code>gpt-4o</code> لتوفير أو توافق.
            </p>
          </div>
          <div style={{ marginTop: 14, padding: '12px 16px', background: 'var(--c-bg)', borderRadius: 12, fontSize: 12, color: 'var(--c-dim)', lineHeight: 1.8 }}>
            <div>🧠 <b>مع مفتاح OpenAI:</b> كل ردود المحادثة تولَّد عبر API (بدون ذكاء محلي).</div>
            <div>⚠️ <b>بدون مفتاح:</b> تظهر رسالة تطلب الإعداد — لا ردود آلية محلية.</div>
            <div style={{ marginTop: 8 }}>عند تعذّر OpenAI يُعرض نص من <b>التدريب</b> إن وُجد تطابق، وإلا رسالة خطأ.</div>
          </div>
        </div>

        <CustomPromptsManager />
      </div>
    </div>
  );
}

// ============================================
//  pages/EmbedPage.jsx
// ============================================
export function EmbedPage({ config }) {
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const embedCode = `<!-- النمور شات بوت -->
<script>
(function(){
  var open=false;
  var f=document.createElement('iframe');
  f.src='${window.location.origin}/widget/${(config.botName||'chat').replace(/\\s+/g,'-')}';
  f.style.cssText='position:fixed;bottom:90px;right:20px;width:380px;height:560px;border:none;border-radius:20px;box-shadow:0 12px 48px rgba(0,0,0,0.5);z-index:99999;display:none;';
  document.body.appendChild(f);
  var b=document.createElement('div');
  b.innerHTML='🐆';
  b.style.cssText='position:fixed;bottom:20px;right:20px;width:60px;height:60px;background:linear-gradient(135deg,#f59e0b,#ea580c);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:28px;cursor:pointer;z-index:100000;box-shadow:0 6px 24px rgba(245,158,11,0.5);';
  b.onclick=function(){open=!open;f.style.display=open?'block':'none';b.innerHTML=open?'✕':'🐆';b.style.fontSize=open?'22px':'28px';};
  document.body.appendChild(b);
})();
</script>`;

  const widgetLink = `${window.location.origin}/chat/${(config.botName || 'chat').replace(/\s+/g, '-')}`;

  const copyCode = () => {
    navigator.clipboard.writeText(embedCode);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const copyLink = () => {
    navigator.clipboard.writeText(widgetLink);
    setCopiedLink(true); setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div style={{ padding: 28, overflowY: 'auto', height: '100%' }}>
      <div style={{ maxWidth: 750, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--c-glow)', border: '1px solid var(--c-accent)33', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-accent)' }}>{Icons.code}</div>
          <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0 }}>تضمين الشات بوت</h2>
        </div>

        {/* Embed Code */}
        <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 24, marginBottom: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>📋 كود التضمين</div>
          <p style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 16, lineHeight: 1.8 }}>
            انسخ الكود التالي والصقه قبل {"</body>"} في موقعك. سيظهر زر شات بوت في الزاوية.
          </p>
          <div style={{ position: 'relative' }}>
            <pre style={{
              background: 'var(--c-bg)', border: '1px solid var(--c-border)', borderRadius: 14,
              padding: 18, fontSize: 11, lineHeight: 1.7, overflowX: 'auto', maxHeight: 260,
              direction: 'ltr', textAlign: 'left', fontFamily: 'var(--f-mono)', color: '#22c55e',
            }}>
              {embedCode}
            </pre>
            <button onClick={copyCode} style={{
              position: 'absolute', top: 10, left: 10,
              background: copied ? '#22c55e' : 'var(--c-card2)',
              color: copied ? '#000' : 'var(--c-text)',
              border: '1px solid var(--c-border)', borderRadius: 8,
              padding: '6px 14px', fontSize: 12, fontWeight: 700,
              display: 'flex', alignItems: 'center', gap: 6,
            }}>
              {copied ? '✓ تم النسخ!' : '📋 نسخ'}
            </button>
          </div>
        </div>

        {/* Widget Link */}
        <div style={{ background: 'var(--c-card)', border: '1px solid var(--c-border)', borderRadius: 16, padding: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>🌐 رابط مباشر</div>
          <p style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 14, lineHeight: 1.8 }}>
            شارك هذا الرابط مع الزبائن عبر السوشيال ميديا أو الواتساب:
          </p>
          <div style={{
            background: 'var(--c-bg)', border: '1px solid var(--c-accent)44',
            borderRadius: 12, padding: '14px 18px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
          }}>
            <span style={{ fontFamily: 'var(--f-mono)', fontSize: 13, color: 'var(--c-accent)', direction: 'ltr', wordBreak: 'break-all' }}>
              {widgetLink}
            </span>
            <button onClick={copyLink} style={{
              background: copiedLink ? '#22c55e' : 'var(--c-card2)',
              color: copiedLink ? '#000' : 'var(--c-text)',
              border: '1px solid var(--c-border)', borderRadius: 8,
              padding: '6px 14px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
            }}>
              {copiedLink ? '✓ تم' : '📋 نسخ'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
