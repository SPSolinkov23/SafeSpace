'use client';

import { useTranslations } from 'next-intl';
import { MAX_TAGS_PER_LIST, TOPICS, type Topic } from '@safespace/shared';

export function TopicPicker({
  value,
  onChange,
  labelId,
}: {
  value: Topic[];
  onChange: (next: Topic[]) => void;
  labelId: string;
}) {
  const t = useTranslations('topics');
  const full = value.length >= MAX_TAGS_PER_LIST;
  const toggle = (topic: Topic) => {
    if (value.includes(topic)) onChange(value.filter((x) => x !== topic));
    else if (!full) onChange([...value, topic]);
  };
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-2">
      {TOPICS.map((topic) => {
        const on = value.includes(topic);
        return (
          <button
            key={topic}
            type="button"
            className="chip disabled:cursor-not-allowed disabled:opacity-50"
            aria-pressed={on}
            disabled={!on && full}
            onClick={() => toggle(topic)}
          >
            {t(topic)}
          </button>
        );
      })}
    </div>
  );
}
