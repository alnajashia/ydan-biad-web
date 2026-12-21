import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  BarChart3,
  Package,
  Users,
  UserCheck,
  Briefcase,
  MapPin,
  Truck,
  Navigation,
  Box,
  CalendarClock,
  Bell, Smartphone, ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Globe,
  Moon,
  Sun,
  Maximize2,
  Minimize2,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { notificationsApi } from '../api/endpoints';
import { ROLES, label } from '../utils/labels';
import { useLang } from '../i18n/LanguageContext';

// Admin navigation, each entry gated by its permission (any-of):
// an explicit deny — against an admin too — removes the entry (and
// the search result) completely. Notifications have no catalog code.
const ADMIN_NAV = [
  { sectionKey: 'sections.general' },
  { href: '#/admin/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard, permissions: ['reports.view'] },
  { href: '#/admin/reports', labelKey: 'nav.reports', icon: BarChart3, permissions: ['reports.view'] },
  { href: '#/admin/shipments', labelKey: 'nav.shipments', icon: Package, permissions: ['shipments.view'] },
  { sectionKey: 'sections.management' },
  { href: '#/admin/users', labelKey: 'nav.users', icon: Users, permissions: ['users.view'] },
  { href: '#/admin/employees', labelKey: 'nav.employees', icon: UserCheck, permissions: ['employees.view'] },
  { href: '#/admin/jobs', labelKey: 'nav.jobs', icon: Briefcase, permissions: ['jobs.manage'] },
  { href: '#/admin/locations', labelKey: 'nav.locations', icon: MapPin, permissions: ['branches.view', 'branches.manage', 'locations.manage', 'prices.manage'] },
  { href: '#/admin/fleet', labelKey: 'nav.fleet', icon: Truck, permissions: ['vehicles.manage', 'vehicle_types.manage', 'drivers.view'] },
  { sectionKey: 'sections.operations' },
  { href: '#/admin/trips', labelKey: 'nav.trips', icon: Navigation, permissions: ['trips.manage'] },
  { href: '#/admin/parcel-types', labelKey: 'nav.parcelTypes', icon: Box, permissions: ['parcel_types.manage'] },
  { href: '#/admin/schedules', labelKey: 'nav.schedules', icon: CalendarClock, permissions: ['schedules.manage'] },
  { href: '#/admin/notifications', labelKey: 'nav.notifications', icon: Bell },
  { href: '#/admin/sms-gateway', labelKey: 'nav.smsGateway', icon: Smartphone, permissions: ['settings.manage'] },
  { href: '#/admin/role-permissions', labelKey: 'nav.rolePermissions', icon: ShieldCheck, permissions: ['permissions.manage'] },
];

export default function Layout({ route, children }) {
  const { user, logout, loggingOut, isAdmin, canManagePermissions, hasPermission } = useAuth();
  // A non-admin holder of «إدارة الصلاحيات» reaches only the
  // role-permissions page here; every other admin entry point stays
  // hidden. For an admin, each entry exists only while its
  // permission is not explicitly denied. Empty sections disappear.
  const visibleNav = (() => {
    const items = ADMIN_NAV.filter((item) => {
      if (item.sectionKey) return true;
      if (item.href === '#/admin/role-permissions') return canManagePermissions;
      if (!isAdmin) return false;
      return !item.permissions || item.permissions.some((code) => hasPermission(code));
    });
    return items.filter((item, i) => !item.sectionKey
      || items.slice(i + 1).some((next) => !next.sectionKey
        && items.indexOf(next) < (items.findIndex((x, j) => j > i && x.sectionKey) === -1
          ? items.length
          : items.findIndex((x, j) => j > i && x.sectionKey))));
  })();
  const { lang, toggleLang, t } = useLang();
  const [unread, setUnread] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('yb-theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-bs-theme', theme);
    localStorage.setItem('yb-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let alive = true;
    const load = () => {
      notificationsApi
        .list(1, 1)
        .then((res) => {
          if (alive) setUnread(res.unread_count || 0);
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [route, isAdmin]);

  const navLinks = useMemo(
    () =>
      visibleNav.filter((item) => !item.sectionKey).map((item) => ({
        ...item,
        text: t(item.labelKey),
      })),
    [lang, isAdmin, canManagePermissions, visibleNav], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return navLinks.filter((item) => item.text.toLowerCase().includes(q));
  }, [navLinks, searchQuery]);

  const handleToggleSidebar = () => {
    if (window.innerWidth < 992) {
      setMobileOpen((prev) => !prev);
    } else {
      setCollapsed((prev) => !prev);
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Browser prevented fullscreen mode
    }
  };

  const userInitial = (user?.full_name || 'A').trim().charAt(0);

  return (
    <div className="app-shell admin-console">
      {mobileOpen && (
        <div
          className="fy-mobile-backdrop d-lg-none"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${
          mobileOpen ? 'mobile-open' : ''
        }`}
      >
        <div className="brand">
          <img src="/logo-ydan-biad.png" alt={t('brandFull')} className="logo-img" />
          {!collapsed && (
            <div className="overflow-hidden">
              <div className="brand-title text-truncate">{t('brandFull')}</div>
              <div className="sub text-truncate">{t('adminConsole')}</div>
            </div>
          )}
        </div>

        <nav aria-label="Primary navigation">
          {visibleNav.map((item, i) => {
            if (item.sectionKey) {
              return !collapsed ? (
                <div key={i} className="nav-section">
                  {t(item.sectionKey)}
                </div>
              ) : null;
            }
            const Icon = item.icon;
            const text = t(item.labelKey);
            const isActive = route === item.href.slice(1);
            return (
              <a
                key={i}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={isActive ? 'active' : ''}
                title={collapsed ? text : undefined}
              >
                <Icon size={17} strokeWidth={2} style={{ flexShrink: 0 }} />
                {!collapsed && <span className="text-truncate">{text}</span>}
              </a>
            );
          })}
        </nav>
      </aside>

      <div className={`main ${collapsed ? 'sidebar-collapsed' : ''}`}>
        <header className="topbar">
          <div className="d-flex align-items-center gap-3">
            <button
              type="button"
              className="fy-icon-btn"
              onClick={handleToggleSidebar}
              aria-label={t('toggleSidebar')}
              title={t('toggleSidebar')}
            >
              {lang === 'en'
                ? (collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />)
                : (collapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />)}
            </button>

            <div className="fy-search-box d-none d-md-flex">
              <Search size={15} className="fy-text-muted flex-shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchPlaceholder')}
              />
              {searchMatches.length > 0 && (
                <div className="fy-search-results">
                  {searchMatches.map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      className="fy-search-item"
                      onClick={() => setSearchQuery('')}
                    >
                      <span>{item.text}</span>
                      <span className="fy-text-muted" style={{ fontSize: '0.72rem' }}>
                        {t('goTo')}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="user-box">
            <button
              type="button"
              className="fy-icon-btn w-auto px-2 gap-1 fw-bold"
              style={{ fontSize: '0.78rem' }}
              onClick={toggleLang}
              title={t('switchLangTitle')}
              aria-label={t('switchLangTitle')}
            >
              <Globe size={15} />
              <span>{t('switchLangBadge')}</span>
            </button>

            <button
              type="button"
              className="fy-icon-btn"
              onClick={() => setTheme((cur) => (cur === 'light' ? 'dark' : 'light'))}
              title={theme === 'light' ? t('darkMode') : t('lightMode')}
              aria-label={theme === 'light' ? t('darkMode') : t('lightMode')}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <button
              type="button"
              className="fy-icon-btn d-none d-sm-inline-flex"
              onClick={handleToggleFullscreen}
              title={t('fullscreen')}
              aria-label={t('fullscreen')}
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>

            {isAdmin && (
            <a
              className="fy-icon-btn"
              href="#/admin/notifications"
              title={t('notifications')}
              aria-label={t('notifications')}
            >
              <Bell size={16} />
              {unread > 0 && <span className="bell-dot fy-tabular">{unread}</span>}
            </a>
            )}

            <button
              type="button"
              className="fy-icon-btn fy-icon-btn-solid"
              onClick={logout} disabled={loggingOut}
              title={t('logout')}
              aria-label={t('logout')}
            >
              <LogOut size={16} />
            </button>

            <div className="d-flex align-items-center gap-2 ms-1">
              <div className="fy-avatar-circle" aria-hidden="true">
                {userInitial}
                <span className="fy-avatar-online" />
              </div>
              <div className="d-none d-sm-block text-start">
                <div className="user-name">{user?.full_name || '—'}</div>
                <div className="user-role fy-tabular">
                  {label(ROLES, user?.role, lang)}
                  {user?.phone ? ` — ${user.phone}` : ''}
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}
