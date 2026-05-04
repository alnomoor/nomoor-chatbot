// ============================================
//  pages/LoginPage.jsx
//  صفحة تسجيل الدخول
// ============================================

import { useState } from 'react';

export default function LoginPage({ onLogin }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    if (!form.email.trim() || form.password.length < 4) {
      setError('أدخل بريد صحيح وكلمة مرور (4 حروف على الأقل)');
      setLoading(false);
      return;
    }
    try {
      await onLogin({ email: form.email.trim(), password: form.password });
    } catch (e) {
      setError(e?.message || 'تعذر تسجيل الدخول — تحقق من تشغيل السيرفر');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'radial-gradient(ellipse at top, #131325 0%, var(--c-bg) 70%)',
      padding: 20,
    }}>
      {/* Decorative dots */}
      <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none', opacity: 0.04 }}>
        {Array.from({ length: 40 }).map((_, i) => (
          <div key={i} style={{
            position: 'absolute',
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            width: 3, height: 3, borderRadius: '50%',
            background: 'var(--c-accent)',
          }} />
        ))}
      </div>

      <div className="nm-slideUp" style={{ width: '100%', maxWidth: 440, position: 'relative', zIndex: 1 }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <div style={{
            width: 80, height: 80, margin: '0 auto 16px',
            background: 'var(--c-glow)',
            border: '2px solid var(--c-accent)44',
            borderRadius: 24,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 44,
          }}>
            🐆
          </div>
          <h1 style={{ fontSize: 32, fontWeight: 900, color: 'var(--c-accent)', margin: '0 0 6px', letterSpacing: -1 }}>النمور</h1>
          <p style={{ color: 'var(--c-dim)', fontSize: 14, margin: 0 }}>نظام الشات بوت الذكي للتجارة الإلكترونية</p>
        </div>

        {/* Card */}
        <div style={{
          background: 'var(--c-card)',
          border: '1px solid var(--c-border)',
          borderRadius: 20,
          padding: '36px 32px',
          backdropFilter: 'blur(12px)',
        }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="22" height="22" fill="none" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="3" stroke="currentColor" strokeWidth="2"/><path d="M7 11V7a5 5 0 0110 0v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
            تسجيل الدخول
          </h2>

          <div style={{ marginBottom: 18 }}>
            <label className="nm-label">البريد الإلكتروني</label>
            <input
              type="email"
              className="nm-input"
              value={form.email}
              onChange={e => setForm({ ...form, email: e.target.value })}
              placeholder="admin@nomoor.store"
              onKeyDown={e => e.key === 'Enter' && handleSubmit()}
            />
          </div>

          <div style={{ marginBottom: 22 }}>
            <label className="nm-label">كلمة المرور</label>
            <input
              type="password"
              className="nm-input"
              value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
              onKeyDown={e => e.key === 'Enter' && handleSubmit()}
            />
          </div>

          {error && (
            <div className="nm-fade" style={{
              background: '#ef444418', border: '1px solid #ef444433',
              borderRadius: 12, padding: '10px 14px', marginBottom: 18,
              fontSize: 13, color: '#f87171',
            }}>
              ⚠️ {error}
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={loading}
            className="nm-btn-primary"
            style={{ width: '100%', padding: '14px', fontSize: 16, opacity: loading ? 0.6 : 1 }}
          >
            {loading ? (
              <span className="nm-pulse">جاري الدخول...</span>
            ) : 'دخول إلى لوحة التحكم'}
          </button>
        </div>

        <p style={{ textAlign: 'center', color: 'var(--c-muted)', fontSize: 11, marginTop: 20, lineHeight: 1.8 }}>
          🔒 بيانات الدخول تُضبط في ملف <code style={{ color: 'var(--c-accent)' }}>.env</code> على السيرفر
        </p>
      </div>
    </div>
  );
}
