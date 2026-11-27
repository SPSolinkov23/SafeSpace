'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { MAX_TAGS_PER_LIST, type MeResponse, type SupportStyle, type Topic } from '@liberhack/shared';
import { api } from '@/lib/api';
import { useRequireUser, useSession } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { Avatar } from '@/components/Avatar';
import { TopicPicker } from '@/components/TopicPicker';

export default function ProfilePage() {
  const t = useTranslations('profile');
  const ts = useTranslations('styles');
  const errorText = useErrorText();
  const router = useRouter();
  const { me, ready } = useRequireUser({ allowIncompleteProfile: true });
  const { setMe } = useSession();

  const [canHelp, setCanHelp] = useState<Topic[]>([]);
  const [needsHelp, setNeedsHelp] = useState<Topic[]>([]);
  const [style, setStyle] = useState<SupportStyle>('listen');
  const [busy, setBusy] = useState(false);
  const [rerolling, setRerolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (me && !loaded) {
      setCanHelp(me.profile.canHelp);
      setNeedsHelp(me.profile.needsHelp);
      setStyle(me.profile.style);
      setLoaded(true);
    }
  }, [me, loaded]);

  if (!ready || !me) return null;
  const firstTime = !me.profile.setupDone;

  const reroll = async () => {
    setRerolling(true);
    try {
      setMe(await api<MeResponse>('/me/reroll', { method: 'POST' }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setRerolling(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      setMe(await api<MeResponse>('/me/profile', { method: 'PUT', body: { canHelp, needsHelp, style } }));
      router.push(firstTime ? '/talk' : '/settings');
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="page-title">{firstTime ? t('titleNew') : t('title')}</h1>
      <p className="mt-3 max-w-prose leading-relaxed text-slate">{t('intro')}</p>

      <section aria-labelledby="identity" className="surface mt-8 flex flex-wrap items-center gap-5 p-5 sm:p-6">
        <Avatar avatar={me.profile.avatar} size={72} />
        <div className="min-w-0 flex-1">
          <h2 id="identity" className="text-sm text-slate">
            {t('youAre')}
          </h2>
          <p className="truncate text-2xl font-semibold tracking-tight" aria-live="polite">
            {me.profile.handle}
          </p>
        </div>
        <button type="button" className="btn btn-quiet" onClick={reroll} disabled={rerolling}>
          {t('reroll')}
        </button>
      </section>

      <section className="mt-10">
        <h2 id="can-help" className="text-lg font-semibold">
          {t('canHelp')}
        </h2>
        <p className="hint mb-3">{t('tagsHint', { max: MAX_TAGS_PER_LIST })}</p>
        <TopicPicker labelId="can-help" value={canHelp} onChange={setCanHelp} />
      </section>

      <section className="mt-10">
        <h2 id="needs-help" className="text-lg font-semibold">
          {t('needsHelp')}
        </h2>
        <p className="hint mb-3">{t('tagsHint', { max: MAX_TAGS_PER_LIST })}</p>
        <TopicPicker labelId="needs-help" value={needsHelp} onChange={setNeedsHelp} />
      </section>

      <fieldset className="mt-10">
        <legend className="text-lg font-semibold">{t('style')}</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {(['listen', 'advice'] as const).map((value) => (
            <label key={value} className="choice items-start">
              <input
                type="radio"
                name="style"
                className="mt-1 h-4 w-4 accent-[var(--lagoon)]"
                checked={style === value}
                onChange={() => setStyle(value)}
              />
              <span>
                <span className="block font-semibold">{ts(value)}</span>
                <span className="mt-0.5 block text-sm leading-snug text-slate">{ts(`${value}Hint`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="notice notice-urgent mt-6">
          {error}
        </p>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
          {firstTime ? t('saveAndContinue') : t('save')}
        </button>
        <p className="text-sm text-slate">{t('changeLater')}</p>
      </div>
    </div>
  );
}
