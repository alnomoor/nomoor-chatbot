// ============================================
//  components/ProductCard.jsx
//  بطاقة المنتج
// ============================================

import { useState } from 'react';
import { formatPrice } from '../utils/searchEngine';

export default function ProductCard({ product, score, compact }) {
  const [expanded, setExpanded] = useState(false);
  const pct = score ? Math.min(Math.round(score / 80 * 100), 100) : null;

  return (
    <div
      onClick={() => setExpanded(!expanded)}
      className="nm-fade"
      style={{
        background: 'var(--c-card2)',
        border: '1px solid var(--c-border)',
        borderRadius: 14,
        padding: compact ? '12px 14px' : '16px 18px',
        cursor: 'pointer',
        transition: 'all 0.25s cubic-bezier(.4,0,.2,1)',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.borderColor = 'var(--c-accent)';
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 8px 28px var(--c-glow)';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = 'var(--c-border)';
        e.currentTarget.style.transform = 'none';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* شريط العرض */}
      {product.highlight && (
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0,
          background: 'linear-gradient(90deg, var(--c-accent), #ea580c)',
          color: '#000', fontSize: 10, fontWeight: 900,
          padding: '3px 0', textAlign: 'center', letterSpacing: 0.5,
        }}>
          {product.highlight}
        </div>
      )}

      <div style={{ marginTop: product.highlight ? 18 : 0, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 14, lineHeight: 1.5 }}>{product.titleAr}</div>
          <div style={{ fontSize: 11, color: 'var(--c-dim)', marginTop: 2 }}>{product.titleEn}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
          {product.brandAr && (
            <span style={{ fontSize: 10, background: 'var(--c-glow)', color: 'var(--c-accent)', padding: '2px 8px', borderRadius: 20, fontWeight: 700 }}>
              {product.brandAr}
            </span>
          )}
          {pct && (
            <span style={{
              fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
              background: pct > 70 ? '#22c55e22' : pct > 40 ? '#eab30822' : '#ef444422',
              color: pct > 70 ? '#22c55e' : pct > 40 ? '#eab308' : '#ef4444',
            }}>
              تطابق {pct}%
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
        <span style={{ fontWeight: 900, fontSize: compact ? 15 : 17, color: 'var(--c-accent)', fontFamily: 'var(--f-mono)' }}>
          {formatPrice(product.price)}
        </span>
        {product.comparePrice && (
          <span style={{ fontSize: 12, color: 'var(--c-dim)', textDecoration: 'line-through' }}>
            {formatPrice(product.comparePrice)}
          </span>
        )}
      </div>

      {expanded && (
        <div className="nm-fade" style={{
          marginTop: 10, paddingTop: 10,
          borderTop: '1px dashed var(--c-border)',
          fontSize: 12, color: 'var(--c-dim)', lineHeight: 1.9,
        }}>
          {product.specs && <div>📋 {product.specs}</div>}
          <div style={{ marginTop: 6, display: 'flex', gap: 14, fontSize: 11, opacity: 0.8 }}>
            <span>📦 {product.orders || 0} طلب</span>
            <span>🛡️ ضمان {product.warranty || 12} شهر</span>
            {product.categoryAr && <span>📁 {product.categoryAr}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
