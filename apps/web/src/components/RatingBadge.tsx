'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Icon } from './Icon';

/**
 * The other person's rating, next to their name in the chat: a filled star and
 * the average, with how many ratings it comes from when there is room.
 */
export function RatingBadge({ rating, count, showCount = false }: { rating: number; count: number; showCount?: boolean }) {
  const t = useTranslations('chat');
  const format = useFormatter();
  const value = format.number(rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const label = t('rating', { rating: value, count });
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="inline-flex items-center gap-1 rounded-full bg-sun-soft py-0.5 pl-2 pr-2.5 text-sm text-sun-ink"
    >
      <Icon name="star" size={15} className="fill-current text-ochre" />
      <span className="font-bold tabular-nums">{value}</span>
      {showCount && <span className="text-sun-ink/75">· {t('ratingCount', { count })}</span>}
    </span>
  );
}
