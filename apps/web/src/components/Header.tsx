'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSession } from '@/lib/session';
import { LogoMark } from './Logo';
import { LocaleSwitcher } from './LocaleSwitcher';
import { Avatar } from './Avatar';
import { Icon } from './Icon';

export function Header() {
  const t = useTranslations();
  const { me, loading } = useSession();
  const pathname = usePathname();
  const inChat = pathname.startsWith('/chat/');

  return (
    <header className="sticky top-0 z-30 border-b border-line-soft bg-fog/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 rounded-lg text-lg font-semibold tracking-tight">
          <LogoMark />
          <span>{t('brand.name')}</span>
        </Link>

        <nav aria-label={t('nav.main')} className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Link
            href="/help"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ember px-3 text-sm font-semibold text-paper hover:opacity-90"
          >
            <Icon name="phone" size={16} />
            <span className="hidden min-[420px]:inline">{t('nav.urgentHelp')}</span>
            <span className="min-[420px]:hidden">{t('nav.urgentHelpShort')}</span>
          </Link>
          <LocaleSwitcher className="hidden sm:flex" />
          {!loading && me && (
            <>
              {!inChat && (
                <Link href={me.activeChatId ? `/chat/${me.activeChatId}` : '/talk'} className="btn btn-quiet btn-small hidden sm:inline-flex">
                  <Icon name="chat" size={16} />
                  {me.activeChatId ? t('nav.backToChat') : t('nav.talk')}
                </Link>
              )}
              <Link
                href="/settings"
                className="flex min-h-9 items-center gap-2 rounded-full p-0.5 pr-0.5 text-sm hover:bg-paper md:pr-3"
                aria-label={`${t('nav.settings')}: ${me.profile.handle}`}
              >
                <Avatar avatar={me.profile.avatar} size={32} />
                <span className="hidden max-w-36 truncate font-medium md:inline">{me.profile.handle}</span>
              </Link>
            </>
          )}
          {!loading && !me && (
            <Link href="/start" className="btn btn-primary btn-small">
              {t('nav.start')}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
