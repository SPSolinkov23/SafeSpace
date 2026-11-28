'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ApplicationState } from '@safespace/shared';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { VolunteerBadge } from '@/components/VolunteerBadge';
import { AccessKeyPanel } from '@/components/AccessKey';
import { Turnstile, captchaEnabled } from '@/components/Turnstile';
import { Icon } from '@/components/Icon';

interface Meta {
  volunteers: { quizPassPercent: number; probationChats: number; minRatings: number; minAverageRating: number };
  training: { modules: string[]; quiz: Array<{ id: string; module: string; options: number }> };
}

interface QuizResult {
  score: number;
  passed: boolean;
  wrong: string[];
  passPercent: number;
  application: ApplicationState;
}

export default function VolunteerPage() {
  const t = useTranslations('volunteer');
  const tTalk = useTranslations('talk');
  const errorText = useErrorText();
  // Open to visitors without an identity too: they get an intro and can start from here.
  const { me, loading, refresh } = useSession();
  const [accept, setAccept] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onToken = useCallback((token: string | null) => setCaptchaToken(token), []);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [app, setApp] = useState<ApplicationState | null>(null);
  const [step, setStep] = useState<number | 'quiz' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Meta>('/meta').then(setMeta).catch(() => {});
  }, []);
  useEffect(() => {
    if (me) setApp(me.application);
  }, [me]);
  // Keep the access-key step on screen after the key is created, so it can be copied.
  const [keyStep, setKeyStep] = useState<boolean | null>(null);
  useEffect(() => {
    if (me && keyStep === null) setKeyStep(!me.account.hasAccessKey);
  }, [me, keyStep]);

  if (loading || !meta) return null;

  const modules = meta.training.modules;

  const header = (
    <>
      <h1 className="page-title">{t('title')}</h1>
      <p className="mx-auto mt-3 max-w-[54ch] leading-relaxed text-slate">
        {t('intro', { percent: meta.volunteers.quizPassPercent, chats: meta.volunteers.probationChats })}
      </p>
      <p className="mx-auto mt-2 max-w-[54ch] text-sm leading-relaxed text-slate">
        {t('ratingRule', { min: meta.volunteers.minRatings, avg: meta.volunteers.minAverageRating })}
      </p>
      <p className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm text-slate">
        {t('badgeIntro')} <VolunteerBadge />
      </p>
    </>
  );

  const outline = (
    <ol className="mx-auto mt-8 w-fit space-y-2 text-left">
      {modules.map((m, i) => (
        <li key={m} className="flex gap-3">
          <span className="w-6 shrink-0 text-right tabular-nums text-slate">{i + 1}.</span>
          {t(`modules.${m}.title`)}
        </li>
      ))}
      <li className="flex gap-3">
        <span className="w-6 shrink-0 text-right tabular-nums text-slate">{modules.length + 1}.</span>
        {t('quizTitle')}
      </li>
    </ol>
  );

  /* No anonymous identity yet: show the course and let them begin here. */
  if (!me) {
    const begin = async () => {
      setError(null);
      setBusy(true);
      try {
        await api('/auth/start', { body: { acceptTerms: accept, captchaToken } });
        await refresh();
      } catch (err) {
        setError(errorText(err));
      } finally {
        setBusy(false);
      }
    };
    return (
      <Shell>
        {header}
        {outline}
        <p className="mt-6 text-sm text-slate">{t('adultsOnly')}</p>
        <div className="mt-6 flex flex-col items-center gap-5">
          <label className="flex w-fit items-start gap-3 text-left">
            <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--lagoon)]" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
            <span className="leading-relaxed">
              {tTalk.rich('accept', {
                terms: (chunks) => (
                  <Link href="/terms" target="_blank" className="link">
                    {chunks}
                  </Link>
                ),
                privacy: (chunks) => (
                  <Link href="/privacy" target="_blank" className="link">
                    {chunks}
                  </Link>
                ),
              })}
            </span>
          </label>
          <Turnstile onToken={onToken} />
        </div>
        {error && (
          <p role="alert" className="notice notice-urgent mt-6">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary mt-8 h-12 px-7" onClick={begin} disabled={busy || !accept || (captchaEnabled && !captchaToken)}>
          {t('startCourse')}
        </button>
      </Shell>
    );
  }
  const isVolunteer = me.volunteer && me.volunteer.status !== 'revoked';
  const inTraining = app?.status === 'training';

  const apply = async () => {
    setError(null);
    try {
      const res = await api<{ application: ApplicationState }>('/volunteer/apply', { method: 'POST' });
      setApp(res.application);
      setStep(0);
      await refresh();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const completeModule = async (index: number) => {
    setError(null);
    try {
      const res = await api<{ application: ApplicationState }>(`/volunteer/modules/${modules[index]}/complete`, { method: 'POST' });
      setApp(res.application);
      setStep(index + 1 < modules.length ? index + 1 : 'quiz');
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (isVolunteer) {
    return (
      <Shell>
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-lagoon text-on-lagoon">
          <Icon name="heart" size={28} />
        </span>
        <h1 className="page-title mt-6">{t('title')}</h1>
        <div className="mt-4 flex justify-center">
          <VolunteerBadge />
        </div>
        <p className="mx-auto mt-5 max-w-[46ch] text-[1.05rem] leading-relaxed text-slate">{t('alreadyVolunteer')}</p>
        <Link href="/talk" className="btn btn-primary mt-8 h-12 px-7">
          {t('goHelp')}
        </Link>
      </Shell>
    );
  }

  /* Passed and waiting for the identity check: the same calm close as right after the quiz. */
  if (app?.status === 'awaiting_review') {
    return (
      <Shell>
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-lagoon text-on-lagoon">
          <Icon name="check" size={30} />
        </span>
        <h1 className="page-title mt-6">{t('passedTitle')}</h1>
        <p className="mx-auto mt-4 max-w-[48ch] text-[1.05rem] leading-relaxed text-slate">{t('awaiting', { code: app.reference })}</p>
      </Shell>
    );
  }

  if (!inTraining) {
    return (
      <Shell>
        {header}
        {outline}
        {app?.status === 'rejected' && <p className="notice notice-warn mt-6">{t('rejected')}</p>}
        {keyStep && (
          <section className="surface mx-auto mt-8 max-w-lg p-5 text-left sm:p-6">
            <h2 className="text-lg font-semibold">{t('keyTitle')}</h2>
            <p className="mt-1 max-w-prose leading-relaxed text-slate">{t('keyText')}</p>
            <AccessKeyPanel hasKey={false} compact />
          </section>
        )}
        {error && (
          <p role="alert" className="notice notice-urgent mt-6">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary mt-8 h-12 px-7" onClick={apply} disabled={!me.account.hasAccessKey}>
          {t('start')}
        </button>
      </Shell>
    );
  }

  const done = new Set(app?.modulesCompleted ?? []);
  const allRead = modules.every((m) => done.has(m));
  const current = step ?? (allRead ? 'quiz' : Math.max(0, modules.findIndex((m) => !done.has(m))));

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
      {/* Progress through the course: five pages, then the quiz. Finished steps can be revisited. */}
      <nav aria-label={t('contents')}>
        <ol className="flex gap-1.5">
          {modules.map((m, i) => (
            <li key={m} className="flex-1">
              <button
                type="button"
                onClick={() => setStep(i)}
                disabled={!done.has(m) && current !== i}
                aria-current={current === i ? 'step' : undefined}
                aria-label={`${i + 1}. ${t(`modules.${m}.title`)}${done.has(m) ? ` (${t('read')})` : ''}`}
                title={t(`modules.${m}.title`)}
                className="block w-full py-2 disabled:cursor-default"
              >
                <span
                  className={`block h-1.5 rounded-full transition-colors ${
                    current === i ? 'bg-lagoon-strong' : done.has(m) ? 'bg-lagoon' : 'bg-line'
                  }`}
                />
              </button>
            </li>
          ))}
          <li className="flex-1">
            <button
              type="button"
              disabled={!allRead}
              onClick={() => setStep('quiz')}
              aria-current={current === 'quiz' ? 'step' : undefined}
              aria-label={t('quizTitle')}
              title={t('quizTitle')}
              className="block w-full py-2 disabled:cursor-default"
            >
              <span className={`block h-1.5 rounded-full transition-colors ${current === 'quiz' ? 'bg-[#D4A24C]' : 'bg-[#D4A24C]/30'}`} />
            </button>
          </li>
        </ol>
      </nav>

      {current === 'quiz' ? (
        <Quiz meta={meta} app={app!} onResult={(a) => setApp(a)} goToModule={(m) => setStep(modules.indexOf(m))} />
      ) : (
        <article className="mt-10">
          <p className="text-center text-sm font-medium text-slate">{t('pageOf', { page: current + 1, total: modules.length })}</p>
          <h1 className="mt-2 text-center text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t(`modules.${modules[current]}.title`)}</h1>
          <div className="prose-calm mx-auto mt-8 max-w-[62ch] text-[1.08rem] [&_p]:mt-5 [&_p]:leading-[1.75]">
            {(t.raw(`modules.${modules[current]}.paragraphs`) as string[]).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          {error && (
            <p role="alert" className="notice notice-urgent mt-6">
              {error}
            </p>
          )}
          <div className="mt-12 flex flex-wrap items-center justify-center gap-3">
            {current > 0 && (
              <button type="button" className="btn btn-quiet h-12 px-6" onClick={() => setStep(current - 1)}>
                {t('back')}
              </button>
            )}
            <button type="button" className="btn btn-primary h-12 px-7" onClick={() => completeModule(current)}>
              {current + 1 < modules.length ? t('nextPage') : t('toQuiz')}
            </button>
          </div>
        </article>
      )}
    </div>
  );
}

/** The course's simple screens: one centred column. */
function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-2xl px-4 py-12 text-center sm:py-16">{children}</div>;
}

function Quiz({
  meta,
  app,
  onResult,
  goToModule,
}: {
  meta: Meta;
  app: ApplicationState;
  onResult: (a: ApplicationState) => void;
  goToModule: (module: string) => void;
}) {
  const t = useTranslations('volunteer');
  const tq = useTranslations('volunteer.quiz');
  const format = useFormatter();
  const errorText = useErrorText();
  const { refresh } = useSession();
  const questions = meta.training.quiz;
  const [answers, setAnswers] = useState<Array<number | null>>(() => questions.map(() => null));
  const [result, setResult] = useState<QuizResult | null>(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const retryAt = app.retryAvailableAt ? new Date(app.retryAvailableAt) : null;
  const coolingDown = retryAt !== null && retryAt.getTime() > Date.now();

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<QuizResult>('/volunteer/quiz', { body: { answers } });
      setResult(res);
      onResult(res.application);
      if (res.passed) await refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  /* Passed: a calm close with the next step. */
  if (result?.passed) {
    return (
      <div role="status" className="mt-14 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-lagoon text-on-lagoon">
          <Icon name="check" size={30} />
        </span>
        <h1 className="page-title mt-6">{t('passedTitle')}</h1>
        <p className="mx-auto mt-4 max-w-[48ch] text-[1.05rem] leading-relaxed text-slate">
          {t('passed', { score: result.score, code: result.application.reference })}
        </p>
      </div>
    );
  }

  /* Not passed: the score and the pages worth reading again. */
  if (result) {
    const wrongModules = [...new Set(questions.filter((q) => result.wrong.includes(q.id)).map((q) => q.module))];
    const retry = result.application.retryAvailableAt ? new Date(result.application.retryAvailableAt) : null;
    return (
      <div role="alert" className="mt-14 text-center">
        <p className="text-5xl font-semibold tracking-tight tabular-nums">{result.score}%</p>
        <p className="mx-auto mt-4 max-w-[44ch] text-[1.05rem] leading-relaxed text-slate">
          {t('failed', { score: result.score, percent: result.passPercent })}
        </p>
        <p className="mt-8 font-medium">{t('review')}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {wrongModules.map((m) => (
            <button key={m} type="button" className="chip" onClick={() => goToModule(m)}>
              {t(`modules.${m}.title`)}
            </button>
          ))}
        </div>
        {retry && retry.getTime() > Date.now() && (
          <p className="mt-8 text-sm text-slate">{t('cooldown', { time: format.dateTime(retry, { timeStyle: 'short' }) })}</p>
        )}
      </div>
    );
  }

  /* One question at a time. */
  const q = questions[index];
  const isLast = index === questions.length - 1;
  const chosen = answers[index];

  return (
    <div className="mt-10">
      <h1 className="sr-only">{t('quizTitle')}</h1>
      <div className="text-center">
        <p className="text-sm font-medium text-slate">{t('questionOf', { n: index + 1, total: questions.length })}</p>
        {index === 0 && <p className="mx-auto mt-1 max-w-[44ch] text-sm text-slate">{t('quizIntro', { percent: meta.volunteers.quizPassPercent })}</p>}
      </div>

      {coolingDown && (
        <p className="notice notice-warn mx-auto mt-6 max-w-md text-center">{t('cooldown', { time: format.dateTime(retryAt!, { timeStyle: 'short' }) })}</p>
      )}

      <fieldset key={q.id} className="mt-6">
        <legend className="mx-auto max-w-[36ch] text-center text-2xl font-semibold leading-snug tracking-tight text-balance">
          {tq(`${q.id}.question`)}
        </legend>
        <div className="mt-8 space-y-3">
          {(tq.raw(`${q.id}.options`) as string[]).slice(0, q.options).map((option, oi) => (
            <label key={option} className="choice items-center gap-4 px-5 py-4">
              <input
                type="radio"
                name={q.id}
                className="sr-only"
                checked={chosen === oi}
                onChange={() => setAnswers((prev) => prev.map((a, i) => (i === index ? oi : a)))}
              />
              <span
                aria-hidden="true"
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition-colors ${
                  chosen === oi ? 'border-lagoon bg-lagoon text-on-lagoon' : 'border-line'
                }`}
              >
                {chosen === oi && <Icon name="check" size={14} />}
              </span>
              <span className="leading-snug">{option}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="notice notice-urgent mt-6">
          {error}
        </p>
      )}

      <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
        {index > 0 && (
          <button type="button" className="btn btn-quiet h-12 px-6" onClick={() => setIndex(index - 1)}>
            {t('back')}
          </button>
        )}
        {isLast ? (
          <button type="button" className="btn btn-primary h-12 px-7" disabled={busy || coolingDown || answers.some((a) => a === null)} onClick={submit}>
            {t('submitQuiz')}
          </button>
        ) : (
          <button type="button" className="btn btn-primary h-12 px-7" disabled={chosen === null} onClick={() => setIndex(index + 1)}>
            {t('next')}
          </button>
        )}
      </div>
    </div>
  );
}
