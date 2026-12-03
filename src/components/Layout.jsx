import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { notificationsApi } from '../api/endpoints';
import { ROLES, label } from '../utils/labels';

const ADMIN_NAV = [
  { section: 'عام' },
  { href: '#/dashboard', text: 'لوحة المؤشرات' },
  { href: '#/reports', text: 'التقارير' },
  { href: '#/shipments', text: 'الشحنات' },
  { section: 'الإدارة' },
  { href: '#/users', text: 'المستخدمون' },
  { href: '#/employees', text: 'الموظفون' },
  { href: '#/locations', text: 'الفروع والمدن والتسعير' },
  { href: '#/fleet', text: 'الأسطول والسائقون' },
  { section: 'العمليات' },
  { href: '#/trips', text: 'الرحلات' },
  { href: '#/notifications', text: 'الإشعارات' },
];

const EMPLOYEE_NAV = [
  { section: 'وحدة تحكم الفرع' },
  { href: '#/console', text: 'بحث الشحنات' },
  { href: '#/console/create', text: 'إنشاء شحنة في الفرع' },
  { href: '#/trips', text: 'الرحلات' },
  { href: '#/notifications', text: 'الإشعارات' },
];

export default function Layout({ route, children }) {
  const { user, logout, isAdmin } = useAuth();
  const [unread, setUnread] = useState(0);
  const nav = isAdmin ? ADMIN_NAV : EMPLOYEE_NAV;

  useEffect(() => {
    let alive = true;
    const load = () => {
      notificationsApi.list(1, 1)
        .then((res) => { if (alive) setUnread(res.unread_count || 0); })
        .catch(() => {});
    };
    load();
    const t = setInterval(load, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [route]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">يداً <span>بيد</span></div>
          <div className="sub">{isAdmin ? 'لوحة مدير النظام' : 'وحدة تحكم موظفي الفروع'}</div>
        </div>
        <nav>
          {nav.map((item, i) =>
            item.section ? (
              <div key={i} className="nav-section">{item.section}</div>
            ) : (
              <a key={i} href={item.href} className={route === item.href.slice(1) ? 'active' : ''}>
                {item.text}
              </a>
            ),
          )}
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="user-box">
            <div>
              <div className="user-name">{user?.full_name || '—'}</div>
              <div className="user-role">{label(ROLES, user?.role)} — {user?.phone || ''}</div>
            </div>
          </div>
          <div className="user-box">
            <a className="bell" href="#/notifications" title="الإشعارات">
              🔔{unread > 0 && <span className="dot">{unread}</span>}
            </a>
            <button className="btn small" onClick={logout}>تسجيل الخروج</button>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
