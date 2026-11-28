'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSession } from '@/lib/session';
import { LogoMark, LogoWordmark } from './Logo';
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
      {/* In a chat the page is an app that fills the window, so the header spans it too. */}
      <div className={`mx-auto flex h-14 items-center gap-3 px-4 sm:px-6 ${inChat ? 'max-w-none' : 'max-w-6xl'}`}>
        <Link href="/" className="flex items-center gap-2 rounded-lg text-xl">
          <LogoMark size={30} />
          <LogoWordmark name={t('brand.name')} />
        </Link>

        <nav aria-label={t('nav.main')} className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <LocaleSwitcher className="hidden sm:flex" />
          <LocaleSwitcher compact className="sm:hidden" />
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
          {/* Phones: the page's own start button carries this; the space goes to the language toggle. */}
          {!loading && !me && (
            <Link href="/talk" className="btn btn-primary btn-small hidden sm:inline-flex">
              {t('nav.start')}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
