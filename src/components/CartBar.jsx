// ============================================
//  components/CartBar.jsx
//  شريط السلة في أعلى المحادثة + زر تثبيت الطلب
// ============================================

import { formatPrice } from '../utils/searchEngine';

export default function CartBar({ cart = [], onCheckout, onChangeQty, onRemove, onClear }) {
  if (!cart.length) return null;
  const totalQty = cart.reduce((s, c) => s + (c.qty || 0), 0);
  const total = cart.reduce((s, c) => s + (c.lineTotal || 0), 0);

  return (
    <div className="nm-fade" style={{
      borderBottom: '1px solid var(--c-border)',
      background: 'linear-gradient(90deg, var(--c-glow), transparent 70%)',
      padding: '10px 16px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--c-accent)' }}>
          🛒 السلة
        </span>
        <span style={{ fontSize: 11, color: 'var(--c-dim)' }}>
          {totalQty} قطعة • {formatPrice(total)}
        </span>
        <div style={{ marginInlineStart: 'auto', display: 'flex', gap: 6 }}>
          <button
            type="button"
            onClick={onClear}
            style={{
              background: 'transparent',
              border: '1px solid var(--c-border)',
              color: 'var(--c-dim)',
              borderRadius: 8,
              padding: '5px 10px',
              fontSize: 11,
              cursor: 'pointer',
            }}
          >
            تفريغ
          </button>
          <button
            type="button"
            onClick={onCheckout}
            className="nm-btn-primary"
            style={{ padding: '6px 16px', fontSize: 12 }}
          >
            ✓ تثبيت الطلب
          </button>
        </div>
      </div>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        maxHeight: 130,
        overflowY: 'auto',
      }}>
        {cart.map((c) => (
          <div key={c.productId} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '5px 10px',
            background: 'var(--c-card)',
            borderRadius: 8,
            border: '1px solid var(--c-border)',
            fontSize: 12,
          }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {c.titleAr}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                onClick={() => onChangeQty(c.productId, c.qty - 1)}
                disabled={c.qty <= 1}
                style={{
                  width: 22, height: 22, border: '1px solid var(--c-border)',
                  background: 'var(--c-card2)', color: 'var(--c-text)', borderRadius: 6,
                  cursor: c.qty <= 1 ? 'not-allowed' : 'pointer', fontSize: 13,
                }}
              >−</button>
              <span style={{ minWidth: 22, textAlign: 'center', fontWeight: 700, fontFamily: 'var(--f-mono)' }}>
                {c.qty}
              </span>
              <button
                type="button"
                onClick={() => onChangeQty(c.productId, c.qty + 1)}
                disabled={c.qty >= (c.stock || 0)}
                style={{
                  width: 22, height: 22, border: '1px solid var(--c-border)',
                  background: 'var(--c-card2)', color: 'var(--c-text)', borderRadius: 6,
                  cursor: c.qty >= (c.stock || 0) ? 'not-allowed' : 'pointer', fontSize: 13,
                }}
              >+</button>
            </div>
            <span style={{ minWidth: 80, textAlign: 'left', color: 'var(--c-accent)', fontWeight: 700, fontFamily: 'var(--f-mono)' }}>
              {formatPrice(c.lineTotal)}
            </span>
            <button
              type="button"
              onClick={() => onRemove(c.productId)}
              title="حذف"
              style={{
                background: 'transparent', border: 'none',
                color: '#ef4444', cursor: 'pointer', fontSize: 14,
              }}
            >×</button>
          </div>
        ))}
      </div>
    </div>
  );
}
