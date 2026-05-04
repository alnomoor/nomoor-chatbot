// ============================================
//  components/OrderModal.jsx
//  مودال تثبيت الطلب (5 حقول + ملاحظة)
// ============================================

import { useState, useEffect } from 'react';
import { formatPrice } from '../utils/searchEngine';

const IRAQI_GOVERNORATES = [
  'بغداد', 'البصرة', 'نينوى', 'أربيل', 'النجف', 'كربلاء', 'الأنبار',
  'بابل', 'ذي قار', 'ديالى', 'كركوك', 'دهوك', 'السليمانية', 'المثنى',
  'القادسية', 'ميسان', 'صلاح الدين', 'واسط',
];

export default function OrderModal({ open, onClose, cart, prefilled, onSubmit, error }) {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    governorate: 'بغداد',
    area: '',
    landmark: '',
    note: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && prefilled) {
      setForm((f) => ({
        ...f,
        name: prefilled.name || f.name,
        phone: prefilled.phone || f.phone,
        governorate: prefilled.governorate || f.governorate,
        area: prefilled.area || f.area,
        landmark: prefilled.landmark || f.landmark,
      }));
    }
  }, [open, prefilled]);

  if (!open) return null;

  const total = (cart || []).reduce((s, c) => s + (c.lineTotal || 0), 0);
  const totalQty = (cart || []).reduce((s, c) => s + (c.qty || 0), 0);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await onSubmit(form);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(5, 5, 15, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="nm-slideUp"
        style={{
          background: 'var(--c-card)',
          border: '1px solid var(--c-border)',
          borderRadius: 18,
          width: '100%', maxWidth: 520,
          maxHeight: '92vh',
          overflow: 'auto',
          padding: 24,
          boxShadow: '0 30px 80px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <h2 style={{ fontSize: 18, fontWeight: 900, margin: 0 }}>📋 تثبيت الطلب</h2>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent', border: '1px solid var(--c-border)',
              color: 'var(--c-dim)', borderRadius: 10, padding: '6px 12px',
              cursor: 'pointer', fontSize: 13,
            }}
          >
            إلغاء
          </button>
        </div>

        {/* ملخص السلة */}
        <div style={{
          background: 'var(--c-bg)',
          border: '1px solid var(--c-border)',
          borderRadius: 12,
          padding: 12,
          marginBottom: 16,
          fontSize: 12,
        }}>
          <div style={{ fontWeight: 800, marginBottom: 6 }}>🛒 ملخص الطلب ({totalQty} قطعة)</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, color: 'var(--c-dim)' }}>
            {(cart || []).map((c) => (
              <div key={c.productId} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{
                  flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  marginInlineEnd: 8,
                }}>
                  {c.titleAr} × {c.qty}
                </span>
                <span style={{ color: 'var(--c-accent)', fontFamily: 'var(--f-mono)' }}>
                  {formatPrice(c.lineTotal)}
                </span>
              </div>
            ))}
          </div>
          <div style={{
            marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--c-border)',
            display: 'flex', justifyContent: 'space-between', fontWeight: 900,
          }}>
            <span>الإجمالي</span>
            <span style={{ color: 'var(--c-accent)', fontFamily: 'var(--f-mono)' }}>
              {formatPrice(total)}
            </span>
          </div>
        </div>

        {/* الحقول */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="nm-label">الاسم الكامل *</label>
            <input
              className="nm-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="مثال: أحمد علي"
            />
          </div>
          <div>
            <label className="nm-label">رقم التلفون *</label>
            <input
              className="nm-input"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="07712345678"
              style={{ direction: 'ltr', textAlign: 'left', fontFamily: 'var(--f-mono)' }}
            />
          </div>
          <div>
            <label className="nm-label">المحافظة *</label>
            <select
              className="nm-input"
              value={form.governorate}
              onChange={(e) => setForm({ ...form, governorate: e.target.value })}
            >
              {IRAQI_GOVERNORATES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="nm-label">المنطقة *</label>
            <input
              className="nm-input"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              placeholder="مثال: الكاظمية، الجادرية…"
            />
          </div>
          <div>
            <label className="nm-label">علامة دالة (Landmark)</label>
            <input
              className="nm-input"
              value={form.landmark}
              onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              placeholder="مثال: قرب جامع الإمام، مقابل صيدلية النور…"
            />
          </div>
          <div>
            <label className="nm-label">ملاحظة (اختياري)</label>
            <textarea
              className="nm-input"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              rows={2}
              style={{ resize: 'vertical' }}
              placeholder="وقت التوصيل المفضّل، أي ملاحظة أخرى…"
            />
          </div>
        </div>

        {error && (
          <div className="nm-fade" style={{
            marginTop: 14,
            background: '#ef444412', border: '1px solid #ef444433',
            color: '#f87171', padding: '10px 14px', borderRadius: 10, fontSize: 13,
          }}>
            ⚠️ {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="nm-btn-primary"
          style={{ width: '100%', marginTop: 18, padding: '14px', fontSize: 15, opacity: submitting ? 0.6 : 1 }}
        >
          {submitting ? '⏳ جاري إرسال الطلب...' : `✓ تأكيد الطلب — ${formatPrice(total)}`}
        </button>

        <p style={{ textAlign: 'center', color: 'var(--c-muted)', fontSize: 11, marginTop: 12, lineHeight: 1.6 }}>
          سيتم التواصل معك خلال 24 ساعة لتأكيد الطلب وموعد التوصيل
        </p>
      </div>
    </div>
  );
}
