// ============================================
//  pages/OrdersPage.jsx
//  إدارة الطلبات (للأدمن)
// ============================================

import { useState, useEffect, useCallback } from 'react';
import { Icons } from '../components/Icons';
import { formatPrice } from '../utils/searchEngine';
import { fetchAdminOrders, updateAdminOrderStatus } from '../utils/serverApi';

const STATUS_LABELS = {
  new: { label: 'جديد', color: '#3b82f6', bg: '#3b82f622' },
  confirmed: { label: 'مؤكد', color: '#22c55e', bg: '#22c55e22' },
  shipping: { label: 'جاري التوصيل', color: '#eab308', bg: '#eab30822' },
  delivered: { label: 'تم التسليم', color: '#10b981', bg: '#10b98122' },
  cancelled: { label: 'ملغي', color: '#ef4444', bg: '#ef444422' },
};

const formatDate = (ms) => {
  try {
    return new Date(ms).toLocaleString('en-GB', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
  } catch {
    return '';
  }
};

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await fetchAdminOrders();
      setOrders(r.orders || []);
    } catch (e) {
      setError(e?.message || 'تعذر تحميل الطلبات');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000); // تحديث كل 30 ثانية
    return () => clearInterval(t);
  }, [load]);

  const updateStatus = async (id, status) => {
    try {
      await updateAdminOrderStatus(id, status);
      await load();
    } catch (e) {
      alert(`تعذر التحديث: ${e?.message}`);
    }
  };

  const filtered = filter === 'all' ? orders : orders.filter((o) => o.status === filter);

  const stats = orders.reduce((acc, o) => {
    acc.total += 1;
    acc[o.status] = (acc[o.status] || 0) + 1;
    if (o.status !== 'cancelled') acc.revenue += Number(o.total) || 0;
    return acc;
  }, { total: 0, revenue: 0 });

  return (
    <div style={{ padding: 28, overflowY: 'auto', height: '100%' }}>
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 12,
              background: 'var(--c-glow)', border: '1px solid var(--c-accent)33',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-accent)',
            }}>📦</div>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0 }}>الطلبات</h2>
              <p style={{ fontSize: 12, color: 'var(--c-dim)', margin: 0 }}>
                {stats.total} طلب • إيراد: {formatPrice(stats.revenue)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            style={{
              background: 'var(--c-card2)', color: 'var(--c-text)',
              border: '1px solid var(--c-border)', borderRadius: 10,
              padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer',
            }}
          >
            ↻ تحديث
          </button>
        </div>

        {/* Filter */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18 }}>
          {[
            { id: 'all', label: 'الكل', count: stats.total },
            { id: 'new', label: 'جديد', count: stats.new || 0 },
            { id: 'confirmed', label: 'مؤكد', count: stats.confirmed || 0 },
            { id: 'shipping', label: 'جاري التوصيل', count: stats.shipping || 0 },
            { id: 'delivered', label: 'تم التسليم', count: stats.delivered || 0 },
            { id: 'cancelled', label: 'ملغي', count: stats.cancelled || 0 },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              style={{
                background: filter === tab.id ? 'var(--c-accent)' : 'var(--c-card)',
                color: filter === tab.id ? '#000' : 'var(--c-dim)',
                border: '1px solid var(--c-border)',
                borderRadius: 20, padding: '6px 14px',
                fontSize: 12, fontWeight: 700, cursor: 'pointer',
              }}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {error && (
          <div style={{ background: '#ef444412', border: '1px solid #ef444433', color: '#f87171', padding: 12, borderRadius: 10, marginBottom: 12, fontSize: 13 }}>
            ⚠️ {error}
          </div>
        )}

        {loading && !orders.length ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--c-dim)' }}>
            <span className="nm-pulse">⏳ جاري التحميل...</span>
          </div>
        ) : !filtered.length ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--c-muted)' }}>
            لا توجد طلبات في هذه الفئة
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filtered.map((o) => {
              const statusInfo = STATUS_LABELS[o.status] || STATUS_LABELS.new;
              const expanded = expandedId === o.id;
              return (
                <div
                  key={o.id}
                  style={{
                    background: 'var(--c-card)',
                    border: '1px solid var(--c-border)',
                    borderRadius: 14,
                    padding: '14px 18px',
                  }}
                >
                  <div
                    onClick={() => setExpandedId(expanded ? null : o.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', flexWrap: 'wrap' }}
                  >
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>
                        {o.customer.name}
                        <span style={{ fontSize: 11, color: 'var(--c-muted)', marginInlineStart: 8, fontFamily: 'var(--f-mono)' }}>
                          {o.id}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--c-dim)', marginTop: 2, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <span>📱 {o.customer.phone}</span>
                        <span>📍 {o.customer.governorate} — {o.customer.area}</span>
                        <span>🕒 {formatDate(o.createdAt)}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{
                        background: statusInfo.bg, color: statusInfo.color,
                        padding: '4px 10px', borderRadius: 20,
                        fontSize: 11, fontWeight: 800,
                      }}>
                        {statusInfo.label}
                      </span>
                      <span style={{ fontWeight: 900, fontSize: 14, color: 'var(--c-accent)', fontFamily: 'var(--f-mono)' }}>
                        {formatPrice(o.total)}
                      </span>
                      <span style={{ color: 'var(--c-muted)' }}>{expanded ? '▴' : '▾'}</span>
                    </div>
                  </div>

                  {expanded && (
                    <div className="nm-fade" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px dashed var(--c-border)' }}>
                      {/* الموقع */}
                      {o.customer.landmark && (
                        <div style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 10 }}>
                          🗺 علامة دالّة: <span style={{ color: 'var(--c-text)' }}>{o.customer.landmark}</span>
                        </div>
                      )}
                      {o.note && (
                        <div style={{ fontSize: 12, color: 'var(--c-dim)', marginBottom: 10 }}>
                          📝 ملاحظة: <span style={{ color: 'var(--c-text)' }}>{o.note}</span>
                        </div>
                      )}

                      {/* المنتجات */}
                      <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
                        المنتجات ({o.items.length}):
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 14 }}>
                        {o.items.map((it) => (
                          <div key={it.productId} style={{
                            display: 'flex', justifyContent: 'space-between', gap: 8,
                            padding: '6px 10px', background: 'var(--c-bg)', borderRadius: 8, fontSize: 12,
                          }}>
                            <span>{it.titleAr} × {it.qty}</span>
                            <span style={{ color: 'var(--c-accent)', fontFamily: 'var(--f-mono)' }}>
                              {formatPrice(it.lineTotal)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* تحديث الحالة */}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {Object.entries(STATUS_LABELS).map(([key, info]) => (
                          <button
                            key={key}
                            onClick={() => updateStatus(o.id, key)}
                            disabled={o.status === key}
                            style={{
                              background: o.status === key ? info.bg : 'var(--c-card2)',
                              color: o.status === key ? info.color : 'var(--c-dim)',
                              border: '1px solid ' + (o.status === key ? info.color + '44' : 'var(--c-border)'),
                              borderRadius: 8, padding: '5px 10px',
                              fontSize: 11, fontWeight: 700,
                              cursor: o.status === key ? 'default' : 'pointer',
                              opacity: o.status === key ? 1 : 0.85,
                            }}
                          >
                            {info.label}
                          </button>
                        ))}
                        <a
                          href={`https://wa.me/${String(o.customer.phone).replace(/\D/g, '')}?text=${encodeURIComponent(`السلام عليكم ${o.customer.name}، بخصوص طلبك ${o.id}`)}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            background: '#22c55e22', color: '#22c55e',
                            border: '1px solid #22c55e44',
                            borderRadius: 8, padding: '5px 12px',
                            fontSize: 11, fontWeight: 700, textDecoration: 'none',
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                          }}
                        >
                          واتساب الزبون
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
