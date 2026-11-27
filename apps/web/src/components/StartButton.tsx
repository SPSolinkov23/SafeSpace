'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useSession } from '@/lib/session';
import { Icon } from './Icon';

export function StartButtons({ secondary = true }: { secondary?: boolean }) {
  const t = useTranslations('landing');
  const { me } = useSession();
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <Link href={me ? '/talk' : '/start'} className="btn btn-primary h-12 px-7 text-[1.05rem]">
        <Icon name="chat" size={19} />
        {me ? t('continueTalking') : t('start')}
      </Link>
      {secondary && !me && (
        <Link href="/restore" className="text-sm text-slate underline decoration-line underline-offset-4 hover:text-ink">
          {t('haveKey')}
        </Link>
      )}
    </div>
  );
}
