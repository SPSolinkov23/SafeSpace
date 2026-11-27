'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { LogoMark } from '@/components/Logo';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';

export interface AdminMe {
  username: string;
  role: 'moderator' | 'admin';
}

const AdminContext = createContext<AdminMe | null>(null);
export const useAdmin = () => useContext(AdminContext);

const NAV = [
  { href: '/admin', key: 'queue' },
  { href: '/admin/applications', key: 'applications' },
  { href: '/admin/audit', key: 'audit' },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations('admin');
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

  return (
    <AdminContext.Provider value={admin}>
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2 font-semibold">
            <LogoMark size={24} />
            {t('title')}
          </span>
          {admin && (
            <nav aria-label={t('nav.label')} className="flex flex-wrap gap-1">
              {NAV.map((item) => {
                const active = item.href === '/admin' ? pathname === '/admin' || pathname.startsWith('/admin/cases') : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`rounded-full px-3 py-1.5 text-sm ${active ? 'bg-ink text-fog' : 'text-slate hover:text-ink'}`}
                  >
                    {t(`nav.${item.key}`)}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3">
            <LocaleSwitcher />
            {admin && (
              <>
                <span className="text-sm text-slate">
                  {admin.username} ({t(`roles.${admin.role}`)})
                </span>
                <button type="button" onClick={logout} className="btn btn-quiet btn-small">
                  {t('nav.logout')}
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{checked && (isLogin || admin) ? children : null}</main>
    </AdminContext.Provider>
  );
}
