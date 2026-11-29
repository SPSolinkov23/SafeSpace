import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Icon } from './Icon';

/** The primary call to action. One label for everyone, so it never changes after the page loads. */
export async function StartButton({ id }: { id?: string } = {}) {
  const t = await getTranslations('landing');
  return (
    <Link id={id} href="/talk" className="btn btn-primary h-12 px-7 text-[1.05rem]">
      <Icon name="chat" size={19} />
      {t('start')}
    </Link>
  );
}
