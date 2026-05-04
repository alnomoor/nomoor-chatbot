// ============================================
//  components/StatusBar.jsx
//  شريط الحالة في أعلى لوحة التحكم
// ============================================

const dotStyle = (color) => ({
  width: 8,
  height: 8,
  borderRadius: '50%',
  background: color,
  boxShadow: `0 0 8px ${color}`,
  flexShrink: 0,
});

const SaveBadge = ({ status }) => {
  if (status === 'saving') {
    return (
      <span className="nm-pulse" style={{ color: 'var(--c-dim)', fontSize: 11 }}>
        ⟳ جاري الحفظ…
      </span>
    );
  }
  if (status === 'saved') {
    return <span style={{ color: '#22c55e', fontSize: 11 }}>✓ محفوظ</span>;
  }
  if (status === 'error') {
    return <span style={{ color: '#ef4444', fontSize: 11 }}>⚠ خطأ بالحفظ</span>;
  }
  return <span style={{ color: 'var(--c-muted)', fontSize: 11 }}>—</span>;
};

export default function StatusBar({
  online,
  productsCount,
  trainingCount,
  openAiMode, // 'server' | 'client' | 'off'
  saveStatus,
  storeName,
}) {
  const openAiText =
    openAiMode === 'server'
      ? '🧠 OpenAI (سيرفر)'
      : openAiMode === 'client'
        ? '🧠 OpenAI (مفتاح المتصفح)'
        : '⚠ بدون OpenAI';
  const openAiColor = openAiMode === 'off' ? 'var(--c-accent)' : '#22c55e';

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '8px 18px',
        borderBottom: '1px solid var(--c-border)',
        background: 'var(--c-surface)',
        fontSize: 12,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={dotStyle(online ? '#22c55e' : '#ef4444')} />
        <span style={{ color: 'var(--c-dim)' }}>
          {online ? 'متصل بالسيرفر' : 'لا يوجد اتصال'}
        </span>
      </div>

      {storeName && (
        <span style={{ color: 'var(--c-muted)', fontSize: 11 }}>
          🏪 {storeName}
        </span>
      )}

      <span style={{ color: 'var(--c-dim)' }}>
        📦 <b style={{ color: 'var(--c-text)' }}>{productsCount.toLocaleString('ar-IQ')}</b> منتج
      </span>

      <span style={{ color: 'var(--c-dim)' }}>
        🧠 <b style={{ color: 'var(--c-text)' }}>{trainingCount}</b> تدريب
      </span>

      <span style={{ color: openAiColor, fontWeight: 700 }}>{openAiText}</span>

      <div style={{ marginInlineStart: 'auto' }}>
        <SaveBadge status={saveStatus} />
      </div>
    </div>
  );
}
