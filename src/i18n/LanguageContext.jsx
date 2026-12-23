import { createContext, useContext, useEffect, useState } from 'react';
import bsRtlUrl from 'bootstrap/dist/css/bootstrap.rtl.min.css?url';
import bsLtrUrl from 'bootstrap/dist/css/bootstrap.min.css?url';

const TRANSLATIONS = {
  ar: {
    pageTitle: 'يداً بيد — لوحة التحكم',
    brandFull: 'يداً بيد',
    adminConsole: 'لوحة مدير النظام',
    searchPlaceholder: 'ابحث عن صفحة...',
    goTo: 'انتقال',
    toggleSidebar: 'طي أو إظهار القائمة',
    darkMode: 'الوضع الداكن',
    lightMode: 'الوضع الفاتح',
    fullscreen: 'ملء الشاشة',
    notifications: 'الإشعارات',
    logout: 'تسجيل الخروج',
    switchLangTitle: 'Switch to English',
    switchLangBadge: 'EN',
    unavailableRoute: 'هذه الصفحة غير متاحة لحسابك.',
    backHome: 'العودة إلى الصفحة الرئيسية',
    sections: {
      general: 'عام',
      management: 'الإدارة',
      operations: 'العمليات',
    },
    nav: {
      dashboard: 'لوحة المؤشرات',
      reports: 'التقارير',
      shipments: 'الشحنات',
      users: 'العملاء',
      employees: 'الموظفون',
      jobs: 'الوظائف',
      locations: 'الفروع والمدن والتسعير',
      fleet: 'الأسطول والسائقون',
      trips: 'الرحلات',
      parcelTypes: 'أنواع الطرود',
      schedules: 'العطل وأيام العمل',
      notifications: 'الإشعارات',
      smsGateway: 'رسائل الهاتف النصية',
      rolePermissions: 'إدارة الصلاحيات',
    },
    common: {
      loading: 'جارٍ التحميل…',
      unexpectedError: 'حدث خطأ غير متوقع',
      retry: 'إعادة المحاولة',
      empty: 'لا توجد بيانات لعرضها',
      noChartData: 'لا توجد بيانات للرسم البياني',
      prev: 'السابق',
      next: 'التالي',
      page: 'صفحة',
      of: 'من',
      total: 'الإجمالي',
      close: 'إغلاق',
    },
    login: {
      subtitle: 'لوحة التحكم الموحّدة',
      phoneLabel: 'رقم الهاتف',
      passwordLabel: 'كلمة المرور',
      submit: 'تسجيل الدخول',
      submitting: 'جارٍ تسجيل الدخول…',
      errorFallback: 'تعذر تسجيل الدخول',
    },
    dashboard: {
      title: 'لوحة المؤشرات',
      subtitle: 'نظرة عامة على النظام: العملاء والموظفون، الفروع، الشحنات، والإيرادات',
      exportReport: 'تصدير التقرير',
      revenueBranchesTitle: 'ملخص الإيرادات والفروع',
      revenueBranchesSub: 'الأداء المالي والتشغيلي',
      liveBadge: 'مباشر',
      totalRevenue: 'إجمالي الإيرادات',
      monthRevenue: 'إيرادات هذا الشهر',
      todayRevenue: 'إيرادات اليوم',
      activeBranches: 'الفروع النشطة',
      deliveryRateTitle: 'نسبة تسليم الشحنات',
      totalShipments: 'إجمالي الشحنات',
      shipmentsBadge: 'الشحنات',
      completed: 'مكتملة',
      delivered: 'تم تسليمها',
      inProgressRemaining: 'قيد المعالجة / متبقية',
      other: 'أخرى',
      usersActivationTitle: 'الحسابات والتفعيل',
      pendingActivation: 'بانتظار التفعيل',
      rolesBadge: 'الأدوار',
      totalAccounts: 'إجمالي الحسابات',
      suspended: 'موقوفة',
      dailyRevenueTitle: 'إيرادات هذا الشهر — يومياً',
      dailyRevenueSub: 'تطور الإيرادات اليومية المسجلة',
      dailyBadge: 'يومي',
      shipmentsByStatusTitle: 'الشحنات حسب الحالة',
      shipmentsByStatusSub: 'توزيع الشحنات الحالية في النظام',
      shipmentUnit: 'شحنة',
      noStatusData: 'لا توجد بيانات حالات لعرضها',
      branchPerformanceTitle: 'أداء الفروع',
      branchPerformanceSub: 'ملخص الشحنات المرسلة والمستلمة والإيرادات لكل فرع',
      branchUnit: 'فرع',
      cols: {
        branch: 'الفرع',
        sent: 'مرسلة',
        received: 'مستلمة',
        delivered: 'سُلّمت',
        inProgress: 'قيد التنفيذ',
        revenue: 'الإيرادات',
        activeEmployees: 'موظفون نشطون',
      },
    },
  },
  en: {
    pageTitle: 'Ydan Biad — Admin Dashboard',
    brandFull: 'Ydan Biad',
    adminConsole: 'System Admin Console',
    searchPlaceholder: 'Search pages...',
    goTo: 'Open',
    toggleSidebar: 'Toggle sidebar',
    darkMode: 'Dark Mode',
    lightMode: 'Light Mode',
    fullscreen: 'Fullscreen',
    notifications: 'Notifications',
    logout: 'Log out',
    switchLangTitle: 'التبديل إلى العربية',
    switchLangBadge: 'ع',
    unavailableRoute: 'This page is not available for your account.',
    backHome: 'Back to Dashboard',
    sections: {
      general: 'General',
      management: 'Management',
      operations: 'Operations',
    },
    nav: {
      dashboard: 'Dashboard',
      reports: 'Reports',
      shipments: 'Shipments',
      users: 'Customers',
      employees: 'Employees',
      jobs: 'Jobs',
      locations: 'Branches, Cities & Pricing',
      fleet: 'Fleet & Drivers',
      trips: 'Trips',
      parcelTypes: 'Parcel Types',
      schedules: 'Holidays & Schedules',
      notifications: 'Notifications',
      smsGateway: 'Text Messages',
      rolePermissions: 'Manage Permissions',
    },
    common: {
      loading: 'Loading…',
      unexpectedError: 'An unexpected error occurred',
      retry: 'Retry',
      empty: 'No data to display',
      noChartData: 'No chart data available',
      prev: 'Previous',
      next: 'Next',
      page: 'Page',
      of: 'of',
      total: 'Total',
      close: 'Close',
    },
    login: {
      subtitle: 'Unified Console',
      phoneLabel: 'Phone Number',
      passwordLabel: 'Password',
      submit: 'Sign In',
      submitting: 'Signing in…',
      errorFallback: 'Unable to sign in',
    },
    dashboard: {
      title: 'Logistic Dashboard',
      subtitle: 'System overview: customers and employees, branches, shipments, and revenue',
      exportReport: 'Export Report',
      revenueBranchesTitle: 'Revenue & Branches',
      revenueBranchesSub: 'Financial and operational summary',
      liveBadge: 'Live',
      totalRevenue: 'Total Revenue',
      monthRevenue: 'This Month',
      todayRevenue: 'Today',
      activeBranches: 'Active Branches',
      deliveryRateTitle: 'Shipment Success',
      totalShipments: 'Total shipments',
      shipmentsBadge: 'Shipments',
      completed: 'Delivered',
      delivered: 'Delivered',
      inProgressRemaining: 'In progress / pending',
      other: 'Other',
      usersActivationTitle: 'Accounts & Activations',
      pendingActivation: 'Pending activation',
      rolesBadge: 'Roles',
      totalAccounts: 'Total accounts',
      suspended: 'Suspended',
      dailyRevenueTitle: 'Monthly Revenue — Daily',
      dailyRevenueSub: 'Daily recorded revenue trend',
      dailyBadge: 'Daily',
      shipmentsByStatusTitle: 'Shipments by Status',
      shipmentsByStatusSub: 'Current distribution across workflow stages',
      shipmentUnit: 'shipments',
      noStatusData: 'No status data available',
      branchPerformanceTitle: 'Branch Performance',
      branchPerformanceSub: 'Sent, received, delivered shipments and revenue per branch',
      branchUnit: 'branches',
      cols: {
        branch: 'Branch',
        sent: 'Sent',
        received: 'Received',
        delivered: 'Delivered',
        inProgress: 'In Progress',
        revenue: 'Revenue',
        activeEmployees: 'Active Staff',
      },
    },
  },
};

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('yb-lang') || 'ar');

  useEffect(() => {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title = TRANSLATIONS[lang]?.pageTitle || 'يداً بيد';
    localStorage.setItem('yb-lang', lang);

    // Prepend matching Bootstrap stylesheet before index.css so FleetYu tokens keep priority
    let link = document.getElementById('yb-bootstrap-css');
    if (!link) {
      link = document.createElement('link');
      link.id = 'yb-bootstrap-css';
      link.rel = 'stylesheet';
      document.head.prepend(link);
    }
    link.href = lang === 'ar' ? bsRtlUrl : bsLtrUrl;
  }, [lang]);

  const toggleLang = () => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'));

  const t = (path) =>
    path.split('.').reduce((acc, key) => acc?.[key], TRANSLATIONS[lang]) ?? path;

  const tr = (ar, en) => (lang === 'en' ? en : ar);

  const locName = (item, fallback = '—') => {
    if (!item) return fallback;
    return lang === 'en'
      ? item.name_en || item.name_ar || item.name || fallback
      : item.name_ar || item.name_en || item.name || fallback;
  };

  return (
    <LanguageContext.Provider
      value={{ lang, dir: lang === 'ar' ? 'rtl' : 'ltr', setLang, toggleLang, t, tr, locName }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLang must be used inside LanguageProvider');
  return ctx;
}
