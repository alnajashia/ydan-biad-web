import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { notificationsApi } from '../api/endpoints';
import { ROLES, label } from '../utils/labels';

// Admin-only navigation. The employee branch console used to live here;
// it moved to the branch-manager repo — this console serves role=admin only.
const ADMIN_NAV = [
  { section: 'عام' },
  { href: '#/dashboard', text: 'لوحة المؤشرات' },
  { href: '#/reports', text: 'التقارير' },
  { href: '#/shipments', text: 'الشحنات' },
  { section: 'الإدارة' },
  { href: '#/users', text: 'المستخدمون' },
  { href: '#/employees', text: 'الموظفون' },
  { href: '#/jobs', text: 'الوظائف' },
  { href: '#/locations', text: 'الفروع والمدن والتسعير' },
  { href: '#/fleet', text: 'الأسطول والسائقون' },
  { section: 'العمليات' },
  { href: '#/trips', text: 'الرحلات' },
  { href: '#/parcel-types', text: 'طلبات أنواع الطرود' },
  { href: '#/schedules', text: 'العطل وأيام العمل' },
  { href: '#/notifications', text: 'الإشعارات' },
];

export default function Layout({ route, children }) {
  const { user, logout } = useAuth();
  const [unread, setUnread] = useState(0);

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
          <img src="/logo-ydan-biad.png" alt="يد بيد" className="logo-img" />
          <div className="sub">لوحة مدير النظام</div>
        </div>
        <nav>
          {ADMIN_NAV.map((item, i) =>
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
