import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { notificationsApi } from '../api/endpoints';
import { ROLES, label } from '../utils/labels';

// Keeper-only navigation. No admin/employee pages exist in this console.
const KEEPER_NAV = [
  { section: 'المخزن' },
  { href: '#/warehouse/transfers', text: 'تحويلات المخزن المعلّقة', permissions: ['warehouse.manage'] },
  { section: 'الرحلات' },
  { href: '#/warehouse/handover', text: 'تسليم شحنات للسائق', permissions: ['trips.handover'] },
  { href: '#/warehouse/receive', text: 'استلام شحنات من السائق', permissions: ['trips.arrive'] },
  { section: 'عام' },
  { href: '#/warehouse/notifications', text: 'الإشعارات' },
  { href: '#/warehouse/change-password', text: 'تغيير كلمة المرور' },
];

export default function Layout({ route, children }) {
  const { user, logout, loggingOut, canManagePermissions, hasPermission } = useAuth();
  const baseNav = KEEPER_NAV.filter((item) => item.section || !item.permissions
    || item.permissions.some((code) => hasPermission(code)));
  const withPermissions = canManagePermissions
    ? [...baseNav, { section: 'الصلاحيات' }, { href: '#/admin/role-permissions', text: 'إدارة الصلاحيات' }]
    : baseNav;
  const nav = withPermissions.filter((item, i) => !item.section
    || withPermissions.slice(i + 1).some((next) => !next.section
      && withPermissions.indexOf(next) < (withPermissions.findIndex((x, j) => j > i && x.section) === -1
        ? withPermissions.length
        : withPermissions.findIndex((x, j) => j > i && x.section))));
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
          <div className="sub">وحدة تحكم أمين المخزن</div>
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
            <a className="bell" href="#/warehouse/notifications" title="الإشعارات">
              🔔{unread > 0 && <span className="dot">{unread}</span>}
            </a>
            <button className="btn small" disabled={loggingOut} onClick={logout}>{loggingOut ? 'جارٍ تسجيل الخروج…' : 'تسجيل الخروج'}</button>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
