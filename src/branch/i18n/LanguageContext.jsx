import { createContext, useContext, useEffect, useState } from 'react';
import bsRtlUrl from 'bootstrap/dist/css/bootstrap.rtl.min.css?url';
import bsLtrUrl from 'bootstrap/dist/css/bootstrap.min.css?url';

const TRANSLATIONS = {
  ar: {
    pageTitle: 'يداً بيد — مدير الفرع',
    brandFull: 'يداً بيد',
    branchManager: 'مدير الفرع',
    branchEmployee: 'موظف الفرع',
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
    sections: { operations: 'عمليات الفرع', management: 'إدارة الفرع', general: 'عام', console: 'وحدة تحكم الفرع' },
    nav: {
      trips: 'الرحلات', shipments: 'شحنات الفرع', pickupQueue: 'شحنات تحتاج توصيل',
      pickupTracking: 'متابعة التوصيل', couriers: 'الموصلون', employees: 'الموظفون',
      holidays: 'العطل', workingDays: 'أيام العمل', branch: 'ملف الفرع',
      notifications: 'الإشعارات', console: 'بحث الشحنات', receive: 'استلام شحنة',
      driverReceipt: 'استلام شحنات من السائق', transfer: 'تحويل للمخزن', create: 'إنشاء شحنة في الفرع',
      rolePermissions: 'إدارة الصلاحيات',
    },
    common: {
      loading: 'جارٍ التحميل…', unexpectedError: 'حدث خطأ غير متوقع', retry: 'إعادة المحاولة',
      empty: 'لا توجد بيانات لعرضها', prev: 'السابق', next: 'التالي', page: 'صفحة',
      of: 'من', total: 'الإجمالي', close: 'إغلاق',
    },
    login: {
      subtitle: 'مدير الفرع', phoneLabel: 'رقم الهاتف', passwordLabel: 'كلمة المرور',
      submit: 'تسجيل الدخول', submitting: 'جارٍ تسجيل الدخول…', errorFallback: 'تعذر تسجيل الدخول',
    },
  },
  en: {
    pageTitle: 'Ydan Biad — Branch Manager',
    brandFull: 'Ydan Biad',
    branchManager: 'Branch Manager',
    branchEmployee: 'Branch Employee',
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
    sections: { operations: 'Branch Operations', management: 'Branch Management', general: 'General', console: 'Branch Console' },
    nav: {
      trips: 'Trips', shipments: 'Branch Shipments', pickupQueue: 'Shipments Needing Pickup',
      pickupTracking: 'Pickup Tracking', couriers: 'Couriers', employees: 'Employees',
      holidays: 'Holidays', workingDays: 'Working Days', branch: 'Branch Profile',
      notifications: 'Notifications', console: 'Search Shipments', receive: 'Receive Shipment',
      driverReceipt: 'Receive from Driver', transfer: 'Transfer to Warehouse', create: 'Create Branch Shipment',
      rolePermissions: 'Manage Permissions',
    },
    common: {
      loading: 'Loading…', unexpectedError: 'An unexpected error occurred', retry: 'Retry',
      empty: 'No data to display', prev: 'Previous', next: 'Next', page: 'Page',
      of: 'of', total: 'Total', close: 'Close',
    },
    login: {
      subtitle: 'Branch Manager', phoneLabel: 'Phone Number', passwordLabel: 'Password',
      submit: 'Sign In', submitting: 'Signing in…', errorFallback: 'Unable to sign in',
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
