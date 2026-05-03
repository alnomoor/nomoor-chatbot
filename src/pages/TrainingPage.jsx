// ============================================
//  pages/TrainingPage.jsx
//  صفحة التدريب
// ============================================

import { useState } from 'react';
import { Icons } from '../components/Icons';

export default function TrainingPage({ training, setTraining }) {
  const [newQ, setNewQ] = useState('');
  const [newA, setNewA] = useState('');
  const [editId, setEditId] = useState(null);
  const [editQ, setEditQ] = useState('');
  const [editA, setEditA] = useState('');
  const [search, setSearch] = useState('');

  const add = () => {
    if (!newQ.trim() || !newA.trim()) return;
    setTraining(prev => [...prev, { id: `t-${Date.now()}`, q: newQ.trim(), a: newA.trim() }]);
    setNewQ(''); setNewA('');
  };

  const remove = (id) => setTraining(prev => prev.filter(t => t.id !== id));

  const startEdit = (item) => { setEditId(item.id); setEditQ(item.q); setEditA(item.a); };

  const saveEdit = () => {
    setTraining(prev => prev.map(t => t.id === editId ? { ...t, q: editQ.trim(), a: editA.trim() } : t));
    setEditId(null);
  };

  const filtered = search.trim()
    ? training.filter(t => t.q.includes(search) || t.a.includes(search))
    : training;

  return (
    <div style={{ padding: 28, overflowY: 'auto', height: '100%' }}>
      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 12,
            background: 'var(--c-glow)', border: '1px solid var(--c-accent)33',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--c-accent)',
          }}>{Icons.train}</div>
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 900, margin: 0 }}>تدريب البوت</h2>
            <p style={{ fontSize: 12, color: 'var(--c-dim)', margin: 0 }}>{training.length} سؤال وجواب محفوظ</p>
          </div>
        </div>
        <p style={{ color: 'var(--c-dim)', fontSize: 13, marginBottom: 24, lineHeight: 1.8 }}>
          أضف الأسئلة الشائعة وأجوبتها. عندما يسأل الزبون سؤال مشابه، البوت يرد تلقائياً بالجواب المحفوظ.
        </p>

        {/* Add Form */}
        <div style={{
          background: 'var(--c-card)', border: '1px solid var(--c-border)',
          borderRadius: 16, padding: 24, marginBottom: 24,
        }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 16, color: 'var(--c-accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
            {Icons.plus} إضافة سؤال وجواب جديد
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="nm-label">السؤال</label>
              <input className="nm-input" value={newQ} onChange={e => setNewQ(e.target.value)} placeholder="مثال: شلون اطلب؟" />
            </div>
            <div>
              <label className="nm-label">الجواب</label>
              <textarea className="nm-input" value={newA} onChange={e => setNewA(e.target.value)} placeholder="الجواب الذي يرد به البوت..." rows={3} style={{ resize: 'vertical' }} />
            </div>
            <button onClick={add} className="nm-btn-primary" style={{ alignSelf: 'flex-start', padding: '10px 28px' }}>
              حفظ التدريب
            </button>
          </div>
        </div>

        {/* Search */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ position: 'relative' }}>
            <input
              className="nm-input"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="ابحث في التدريبات..."
              style={{ paddingRight: 40 }}
            />
            <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--c-muted)' }}>{Icons.search}</span>
          </div>
        </div>

        {/* List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((item) => (
            <div key={item.id} className="nm-fade" style={{
              background: 'var(--c-card)', border: '1px solid var(--c-border)',
              borderRadius: 14, padding: 18, transition: 'all 0.2s',
            }}>
              {editId === item.id ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input className="nm-input" value={editQ} onChange={e => setEditQ(e.target.value)} />
                  <textarea className="nm-input" value={editA} onChange={e => setEditA(e.target.value)} rows={3} style={{ resize: 'vertical' }} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={saveEdit} className="nm-btn-primary" style={{ padding: '8px 20px', fontSize: 12 }}>حفظ</button>
                    <button onClick={() => setEditId(null)} style={{ background: 'var(--c-card2)', color: 'var(--c-dim)', border: '1px solid var(--c-border)', borderRadius: 10, padding: '8px 20px', fontSize: 12 }}>إلغاء</button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--c-accent)', marginBottom: 6 }}>❓ {item.q}</div>
                    <div style={{ fontSize: 13, color: 'var(--c-dim)', lineHeight: 1.8 }}>💬 {item.a}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button onClick={() => startEdit(item)} style={{ background: 'transparent', color: 'var(--c-dim)', padding: 6, borderRadius: 8 }} title="تعديل">
                      <svg width="14" height="14" fill="none" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" stroke="currentColor" strokeWidth="2"/><path d="M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4 9.5-9.5z" stroke="currentColor" strokeWidth="2"/></svg>
                    </button>
                    <button onClick={() => remove(item.id)} style={{ background: 'transparent', color: '#ef4444', padding: 6, borderRadius: 8 }} title="حذف">
                      {Icons.trash}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--c-muted)', fontSize: 14 }}>
              {search ? 'لا توجد نتائج' : 'لا توجد تدريبات. أضف أول سؤال وجواب!'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
