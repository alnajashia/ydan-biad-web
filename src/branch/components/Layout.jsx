import { useEffect, useMemo, useState } from 'react';
import {
  Package,
  PackageCheck,
  Truck,
  Navigation,
  UserCheck,
  CalendarClock,
  CalendarDays,
  Building2,
  SearchCheck,
  PackagePlus,
  Warehouse,
  Bell,
  ShieldCheck,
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

// Role-gated navigation (admin design system): manager-only pages are
// NOT rendered at all for employees. Backend enforces the same rules.
const MANAGER_NAV = [
  { sectionKey: 'sections.operations' },
  { href: '#/branch/trips', labelKey: 'nav.trips', icon: Navigation, permissions: ['trips.manage'] },
  { href: '#/branch/shipments', labelKey: 'nav.shipments', icon: Package, permissions: ['shipments.view'] },
  { href: '#/branch/pickup-queue', labelKey: 'nav.pickupQueue', icon: Truck, permissions: ['shipments.assign_courier'] },
  { href: '#/branch/pickup-tracking', labelKey: 'nav.pickupTracking', icon: PackageCheck, permissions: ['shipments.view'] },
  { href: '#/branch/couriers', labelKey: 'nav.couriers', icon: Truck, permissions: ['shipments.assign_courier'] },
  { sectionKey: 'sections.management' },
  { href: '#/branch/employees', labelKey: 'nav.employees', icon: UserCheck, permissions: ['employees.view'] },
  { href: '#/branch/holidays', labelKey: 'nav.holidays', icon: CalendarClock, permissions: ['schedules.manage'] },
  { href: '#/branch/working-days', labelKey: 'nav.workingDays', icon: CalendarDays, permissions: ['schedules.manage'] },
  { href: '#/branch/branch', labelKey: 'nav.branch', icon: Building2 },
  { sectionKey: 'sections.general' },
  { href: '#/branch/notifications', labelKey: 'nav.notifications', icon: Bell },
];

const EMPLOYEE_NAV = [
  { sectionKey: 'sections.console' },
  { href: '#/branch/console', labelKey: 'nav.console', icon: SearchCheck, permissions: ['shipments.view'] },
  { href: '#/branch/console/receive', labelKey: 'nav.receive', icon: PackageCheck, permissions: ['shipments.custody'] },
  { href: '#/branch/console/driver-receipt', labelKey: 'nav.driverReceipt', icon: Truck, permissions: ['trips.handover'] },
  { href: '#/branch/console/transfer', labelKey: 'nav.transfer', icon: Warehouse, permissions: ['warehouse.transfer'] },
  { href: '#/branch/console/create', labelKey: 'nav.create', icon: PackagePlus, permissions: ['shipments.create'] },
  { href: '#/branch/trips', labelKey: 'nav.trips', icon: Navigation, permissions: ['trips.manage'] },
  { href: '#/branch/notifications', labelKey: 'nav.notifications', icon: Bell },
];

export default function Layout({ route, children }) {
  const { user, logout, loggingOut, isBranchManager, canManagePermissions, hasPermission } = useAuth();
  const baseNav = (isBranchManager ? MANAGER_NAV : EMPLOYEE_NAV)
    .filter((item) => item.sectionKey || !item.permissions
      || item.permissions.some((code) => hasPermission(code)));
  // «إدارة الصلاحيات» entry point exists only for its holders; an
  // explicit deny removes it. Empty sections disappear.
  const withPermissions = canManagePermissions
    ? [...baseNav, { sectionKey: 'sections.management' }, { href: '#/admin/role-permissions', labelKey: 'nav.rolePermissions', icon: ShieldCheck }]
    : baseNav;
  const NAV = withPermissions.filter((item, i) => !item.sectionKey
    || withPermissions.slice(i + 1).some((next) => !next.sectionKey
      && withPermissions.indexOf(next) < (withPermissions.findIndex((x, j) => j > i && x.sectionKey) === -1
        ? withPermissions.length
        : withPermissions.findIndex((x, j) => j > i && x.sectionKey))));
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
  }, [route]);

  const navLinks = useMemo(
    () =>
      NAV.filter((item) => !item.sectionKey).map((item) => ({
        ...item,
        text: t(item.labelKey),
      })),
    [lang, isBranchManager, canManagePermissions, NAV], // eslint-disable-line react-hooks/exhaustive-deps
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
    <div className="app-shell">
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
              <div className="sub text-truncate">{isBranchManager ? t('branchManager') : t('branchEmployee')}</div>
            </div>
          )}
        </div>

        <nav aria-label="Primary navigation">
          {NAV.map((item, i) => {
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

            <a
              className="fy-icon-btn"
              href="#/branch/notifications"
              title={t('notifications')}
              aria-label={t('notifications')}
            >
              <Bell size={16} />
              {unread > 0 && <span className="bell-dot fy-tabular">{unread}</span>}
            </a>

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
