'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { t } from '@/lib/i18n';
import Avocado from './avocado';
import LangSwitch from './lang-switch';
import ThemeToggle from './toggle';
import SignOut from './signout';
import styles from './page.module.css';
import frame from './app-frame.module.css';

export function NavigationIcon({ name }) {
  const paths = {
    list: 'M8 6h12M8 12h12M8 18h12M3 6h1M3 12h1M3 18h1',
    mic: 'M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M8 22h8',
    people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    plug: 'M8 2v5M16 2v5M5 7h14v4a7 7 0 0 1-14 0ZM12 18v4',
    bin: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Z',
    upload: 'M12 3v12M7 10l5 5 5-5M4 15v6h16v-6',
  };
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export function AppNavigation({ lang, email }) {
  const pathname = usePathname();
  return <header className={styles.header}>
    <Link href="/" className={styles.brand} aria-label={t(lang, 'brand.name')}><Avocado /><span className={styles.brandText}><span className={styles.brandName}>{t(lang, 'brand.name')}</span></span></Link>
    <nav className={styles.headerNav} aria-label={t(lang, 'brand.name')}>
      {[
        ['/', 'nav.records', 'list'], ['/upload', 'nav.upload', 'mic'],
        ['/people', 'nav.people', 'people'], ['/connect', 'nav.connect', 'plug'],
        ['/bin', 'bin.nav', 'bin'], ['/settings', 'nav.settings', 'settings'],
      ].map(([href, label, icon]) => {
        const active = href === '/' ? pathname === '/' || pathname.startsWith('/meetings/') || pathname === '/records' : pathname === href || pathname.startsWith(href + '/');
        return <Link key={href} href={href} className={styles.settingsLink} data-active={active} aria-current={active ? 'page' : undefined}><NavigationIcon name={icon} />{t(lang, label)}</Link>;
      })}
    </nav>
    <div className={styles.headerActions}><LangSwitch /><ThemeToggle /><SignOut email={email} /></div>
  </header>;
}

export default function AppFrame({ children, lang }) {
  const pathname = usePathname();
  // The catalogue has its own contextual sidebar; login remains standalone.
  if (pathname === '/' || pathname === '/login' || pathname.startsWith('/auth/')) return children;
  const section = '/' + pathname.split('/')[1];
  return <div className={`${styles.shell} ${styles.darkNavigation} ${frame.frame}`}>
    <AppNavigation lang={lang} />
    <div className={frame.content} data-section={section}>{children}</div>
  </div>;
}
