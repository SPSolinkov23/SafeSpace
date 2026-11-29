'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { Icon, type IconName } from '@/components/Icon';
import { LogoMark, LogoWordmark } from '@/components/Logo';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';

export interface AdminMe {
  username: string;
  role: 'moderator' | 'admin';
}

const AdminContext = createContext<AdminMe | null>(null);
export const useAdmin = () => useContext(AdminContext);

const NAV: ReadonlyArray<{ href: string; key: 'queue' | 'chats' | 'applications' | 'audit'; icon: IconName }> = [
  { href: '/admin', key: 'queue', icon: 'flag' },
  { href: '/admin/chats', key: 'chats', icon: 'chat' },
  { href: '/admin/applications', key: 'applications', icon: 'heart' },
  { href: '/admin/audit', key: 'audit', icon: 'lock' },
];

/**
 * The moderation area: a deep brand sidebar (matching the sign-in panel) and
 * a calm working surface. On small screens the sidebar becomes a top bar.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations('admin');
  const tBrand = useTranslations('brand');
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/admin/login';
  const [admin, setAdmin] = useState<AdminMe | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (isLogin) {
      setChecked(true);
      return;
    }
    api<AdminMe>('/admin/me')
      .then((a) => setAdmin(a))
      .catch(() => router.replace('/admin/login'))
      .finally(() => setChecked(true));
  }, [isLogin, router]);

  const logout = async () => {
    await api('/admin/logout', { method: 'POST' }).catch(() => {});
    router.replace('/admin/login');
  };

  // The sign-in screen is its own full-window layout.
  if (isLogin) return <AdminContext.Provider value={admin}>{children}</AdminContext.Provider>;

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' || pathname.startsWith('/admin/cases') || pathname.startsWith('/admin/users') : pathname.startsWith(href);

  const navLinks = (vertical: boolean) =>
    NAV.map((item) => {
      const active = isActive(item.href);
      return (
        <Link
          key={item.href}
          href={item.href}
          aria-current={active ? 'page' : undefined}
          className={`flex shrink-0 items-center gap-3 rounded-xl text-[0.95rem] transition-colors ${vertical ? 'px-3.5 py-2.5' : 'px-3 py-2'} ${
            active ? 'bg-white/10 font-semibold text-[#fff8f1]' : 'text-[#f4ece2]/70 hover:bg-white/5 hover:text-[#fff8f1]'
          }`}
        >
          <Icon name={item.icon} size={18} className={active ? 'text-[#e58a5c]' : ''} />
          {t(`nav.${item.key}`)}
        </Link>
      );
    });

  return (
    <AdminContext.Provider value={admin}>
      <div className="min-h-dvh bg-fog lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
        {/* Sidebar (large screens) */}
        <aside className="sticky top-0 hidden h-dvh flex-col bg-[#2e221d] px-4 py-6 text-[#f4ece2] lg:flex">
          <div className="flex items-center gap-2.5 px-2 text-xl">
            <LogoMark size={32} onDark />
            <LogoWordmark name={tBrand('name')} onDark />
          </div>
          <p className="mt-1 px-2 pl-[3.1rem] text-sm text-[#f4ece2]/55">{t('nav.label')}</p>

          {admin && (
            <nav aria-label={t('nav.label')} className="mt-10 flex flex-col gap-1">
              {navLinks(true)}
            </nav>
          )}

          {admin && (
            <div className="mt-auto border-t border-white/10 px-2 pt-5">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-[#e58a5c] font-semibold uppercase text-[#2e221d]">
                  {admin.username.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#fff8f1]">{admin.username}</p>
                  <p className="text-sm text-[#f4ece2]/55">{t(`roles.${admin.role}`)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-[#f4ece2]/80 ring-1 ring-white/15 transition-colors hover:bg-white/5 hover:text-[#fff8f1]"
              >
                <Icon name="leave" size={16} />
                {t('nav.logout')}
              </button>
            </div>
          )}
        </aside>

        <div className="flex min-w-0 flex-col">
          {/* Top bar (small screens) */}
          <header className="bg-[#2e221d] px-4 pb-3 pt-4 text-[#f4ece2] lg:hidden">
            <div className="flex items-center gap-2.5">
              <LogoMark size={28} onDark />
              <LogoWordmark name={tBrand('name')} onDark className="text-lg" />
              {admin && (
                <button type="button" onClick={logout} aria-label={t('nav.logout')} className="ml-auto grid h-9 w-9 place-items-center rounded-full ring-1 ring-white/15 hover:bg-white/5">
                  <Icon name="leave" size={16} />
                </button>
              )}
            </div>
            {admin && (
              <nav aria-label={t('nav.label')} className="-mx-1 mt-3 flex gap-1 overflow-x-auto">
                {navLinks(false)}
              </nav>
            )}
          </header>

          {/* Working surface */}
          <div className="flex justify-end px-4 pt-4 sm:px-8 lg:px-10 lg:pt-6">
            <LocaleSwitcher />
          </div>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12 pt-2 sm:px-8 lg:px-10">{checked && admin ? children : null}</main>
        </div>
      </div>
    </AdminContext.Provider>
  );
}
