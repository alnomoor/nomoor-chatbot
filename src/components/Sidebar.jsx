// ============================================
//  components/Sidebar.jsx
//  القائمة الجانبية
// ============================================

import { useState, useEffect } from 'react';
import { Icons } from './Icons';
import { getUnreadAlertCount } from '../utils/aiAnalytics';

const TABS = [
  { id: 'chat',     icon: Icons.chat,      label: 'محادثة العملاء' },
  { id: 'orders',   icon: '📦',            label: 'الطلبات' },
  { id: 'training', icon: Icons.train,     label: 'التدريب' },
  { id: 'products', icon: Icons.products,  label: 'المنتجات' },
  { id: 'api',      icon: Icons.api,       label: 'ربط API' },
  { id: 'analytics',icon: Icons.analytics, label: 'الإحصائيات' },
  { id: 'settings', icon: Icons.settings,  label: 'الإعدادات' },
  { id: 'embed',    icon: Icons.code,      label: 'التضمين' },
];

export default function Sidebar({ activeTab, setActiveTab, onLogout, collapsed, setCollapsed }) {
  const [alertCount, setAlertCount] = useState(0);
  useEffect(() => {
    const sync = () => setAlertCount(getUnreadAlertCount());
    sync();
    window.addEventListener('nm-ai-alert', sync);
    window.addEventListener('nm-ai-analytics', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('nm-ai-alert', sync);
      window.removeEventListener('nm-ai-analytics', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return (
    <aside style={{
      width: collapsed ? 64 : 230,
      background: 'var(--c-surface)',
      borderLeft: '1px solid var(--c-border)',
      display: 'flex', flexDirection: 'column',
      padding: collapsed ? '16px 8px' : '16px 12px',
      position: 'sticky', top: 0, height: '100vh',
      transition: 'width 0.3s cubic-bezier(.4,0,.2,1)',
      flexShrink: 0, overflow: 'hidden',
    }}>
      {/* Logo */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: collapsed ? '8px 4px' : '8px 6px', marginBottom: 28,
        cursor: 'pointer',
      }} onClick={() => setCollapsed(!collapsed)}>
        <span style={{ fontSize: 30, flexShrink: 0 }}>🐆</span>
        {!collapsed && (
          <div className="nm-fade">
            <div style={{ fontWeight: 900, fontSize: 17, color: 'var(--c-accent)', letterSpacing: -0.5 }}>النمور</div>
            <div style={{ fontSize: 8, color: 'var(--c-muted)', letterSpacing: 2, fontFamily: 'var(--f-mono)' }}>SMART CHATBOT</div>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
        {TABS.map(tab => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              title={collapsed ? tab.label + (tab.id === 'analytics' && alertCount ? ` (${alertCount} تنبيه)` : '') : ''}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                width: '100%', padding: collapsed ? '11px 0' : '11px 14px',
                justifyContent: collapsed ? 'center' : 'flex-start',
                borderRadius: 10,
                background: active ? 'var(--c-glow)' : 'transparent',
                color: active ? 'var(--c-accent)' : 'var(--c-dim)',
                border: active ? '1px solid var(--c-accent)33' : '1px solid transparent',
                fontSize: 13, fontWeight: active ? 800 : 500,
                transition: 'all 0.2s',
                position: 'relative',
              }}
              onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'var(--c-hover)'; }}
              onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}
            >
              <span style={{ flexShrink: 0, position: 'relative' }}>
                {tab.icon}
                {collapsed && tab.id === 'analytics' && alertCount > 0 && (
                  <span style={{
                    position: 'absolute', top: -4, left: -2, width: 8, height: 8, borderRadius: '50%',
                    background: '#ef4444', border: '2px solid var(--c-surface)',
                  }} />
                )}
              </span>
              {!collapsed && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {tab.label}
                  {tab.id === 'analytics' && alertCount > 0 && (
                    <span style={{
                      minWidth: 18, height: 18, padding: '0 5px', borderRadius: 99,
                      background: '#ef4444', color: '#fff', fontSize: 10, fontWeight: 900,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {alertCount > 9 ? '9+' : alertCount}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Logout */}
      <button
        onClick={onLogout}
        title={collapsed ? 'تسجيل خروج' : ''}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: collapsed ? '10px 0' : '10px 14px',
          justifyContent: collapsed ? 'center' : 'flex-start',
          borderRadius: 10, background: 'transparent',
          color: '#ef4444', fontSize: 13, fontWeight: 600,
          border: 'none', width: '100%',
        }}
        onMouseEnter={e => e.currentTarget.style.background = '#ef444412'}
        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
      >
        {Icons.logout}
        {!collapsed && <span>تسجيل خروج</span>}
      </button>
    </aside>
  );
}
