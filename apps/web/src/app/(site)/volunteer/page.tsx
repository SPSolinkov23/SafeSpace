'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ApplicationState } from '@liberhack/shared';
import { api } from '@/lib/api';
import { useRequireUser, useSession } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { VolunteerBadge } from '@/components/VolunteerBadge';
import { AccessKeyPanel } from '@/components/AccessKey';

interface Meta {
  volunteers: { quizPassPercent: number; probationChats: number };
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
  const errorText = useErrorText();
  const { me, ready } = useRequireUser();
  const { refresh } = useSession();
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

  if (!ready || !me || !meta) return null;

  const modules = meta.training.modules;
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

  const header = (
    <>
      <h1 className="page-title">{t('title')}</h1>
      <p className="mt-3 max-w-prose leading-relaxed text-slate">
        {t('intro', { percent: meta.volunteers.quizPassPercent, chats: meta.volunteers.probationChats })}
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate">
        {t('badgeIntro')} <VolunteerBadge />
      </p>
    </>
  );

  if (me.account.ageBracket !== 'adult') {
    return (
      <Shell>
        {header}
        <p className="notice notice-calm mt-8">{t('adultOnly')}</p>
      </Shell>
    );
  }

  if (isVolunteer) {
    return (
      <Shell>
        {header}
        <p className="notice notice-calm mt-8">{t('alreadyVolunteer')}</p>
        <Link href="/talk" className="btn btn-primary mt-6">
          {t('goHelp')}
        </Link>
      </Shell>
    );
  }

  if (app?.status === 'awaiting_review') {
    return (
      <Shell>
        {header}
        <p className="notice notice-calm mt-8">{t('awaiting', { code: app.reference })}</p>
      </Shell>
    );
  }

  if (!inTraining) {
    return (
      <Shell>
        {header}
        <ol className="mt-8 space-y-2">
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
        {app?.status === 'rejected' && <p className="notice notice-warn mt-6">{t('rejected')}</p>}
        {keyStep && (
          <section className="surface mt-8 p-5 sm:p-6">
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
        <button type="button" className="btn btn-primary mt-8" onClick={apply} disabled={!me.account.hasAccessKey}>
          {t('start')}
        </button>
      </Shell>
    );
  }

  const done = new Set(app?.modulesCompleted ?? []);
  const allRead = modules.every((m) => done.has(m));
  const current = step ?? (allRead ? 'quiz' : Math.max(0, modules.findIndex((m) => !done.has(m))));

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-12 md:grid-cols-[14rem_1fr]">
      <nav aria-label={t('contents')} className="md:sticky md:top-24 md:self-start">
        <ol className="space-y-1">
          {modules.map((m, i) => (
            <li key={m}>
              <button
                type="button"
                onClick={() => setStep(i)}
                aria-current={current === i ? 'step' : undefined}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left ${current === i ? 'bg-paper font-semibold' : 'hover:bg-paper/60'}`}
              >
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${done.has(m) ? 'bg-lagoon' : 'bg-line'}`} />
                {t(`modules.${m}.title`)}
                {done.has(m) && <span className="sr-only"> ({t('read')})</span>}
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              disabled={!allRead}
              onClick={() => setStep('quiz')}
              aria-current={current === 'quiz' ? 'step' : undefined}
              className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left disabled:opacity-50 ${current === 'quiz' ? 'bg-paper font-semibold' : 'hover:bg-paper/60'}`}
            >
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#D4A24C]" />
              {t('quizTitle')}
            </button>
          </li>
        </ol>
      </nav>

      <div className="min-w-0">
        {current === 'quiz' ? (
          <Quiz meta={meta} app={app!} onResult={(a) => setApp(a)} goToModule={(m) => setStep(modules.indexOf(m))} />
        ) : (
          <article>
            <p className="text-sm text-slate">{t('pageOf', { page: current + 1, total: modules.length })}</p>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight">{t(`modules.${modules[current]}.title`)}</h2>
            <div className="prose-calm mt-4 text-[1.06rem]">
              {(t.raw(`modules.${modules[current]}.paragraphs`) as string[]).map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
            {error && (
              <p role="alert" className="notice notice-urgent mt-6">
                {error}
              </p>
            )}
            <button type="button" className="btn btn-primary mt-10" onClick={() => completeModule(current)}>
              {current + 1 < modules.length ? t('nextPage') : t('toQuiz')}
            </button>
          </article>
        )}
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-2xl px-4 py-12">{children}</div>;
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

  if (result?.passed) {
    return (
      <div>
        <h2 className="text-3xl font-semibold tracking-tight">{t('passedTitle')}</h2>
        <p className="notice notice-calm mt-6">{t('passed', { score: result.score, code: result.application.reference })}</p>
      </div>
    );
  }

  const wrongModules = result ? [...new Set(questions.filter((q) => result.wrong.includes(q.id)).map((q) => q.module))] : [];

  return (
    <div>
      <h2 className="text-3xl font-semibold tracking-tight">{t('quizTitle')}</h2>
      <p className="mt-2 text-slate">{t('quizIntro', { percent: meta.volunteers.quizPassPercent })}</p>

      {result && !result.passed && (
        <div role="alert" className="notice notice-warn mt-6">
          <p>{t('failed', { score: result.score, percent: result.passPercent })}</p>
          <p className="mt-2">
            {t('review')}{' '}
            {wrongModules.map((m, i) => (
              <span key={m}>
                {i > 0 && ', '}
                <button type="button" className="underline underline-offset-2" onClick={() => goToModule(m)}>
                  {t(`modules.${m}.title`)}
                </button>
              </span>
            ))}
          </p>
        </div>
      )}
      {coolingDown && !result && (
        <p className="notice notice-warn mt-6">{t('cooldown', { time: format.dateTime(retryAt!, { timeStyle: 'short' }) })}</p>
      )}

      <ol className="mt-8 space-y-8">
        {questions.map((q, qi) => (
          <li key={q.id}>
            <fieldset>
              <legend className="font-semibold leading-snug">
                {qi + 1}. {tq(`${q.id}.question`)}
              </legend>
              <div className="mt-3 space-y-2">
                {(tq.raw(`${q.id}.options`) as string[]).slice(0, q.options).map((option, oi) => (
                  <label
                    key={option}
                    className={`flex cursor-pointer gap-3 rounded-xl bg-paper px-4 py-3 ring-[1.5px] ${answers[qi] === oi ? 'ring-lagoon' : 'ring-line'}`}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      className="mt-1 h-4 w-4 shrink-0 accent-[var(--lagoon)]"
                      checked={answers[qi] === oi}
                      onChange={() => setAnswers((prev) => prev.map((a, i) => (i === qi ? oi : a)))}
                    />
                    <span className="leading-snug">{option}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="notice notice-urgent mt-6">
          {error}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary mt-10"
        disabled={busy || coolingDown || answers.some((a) => a === null) || (result !== null && !result.passed)}
        onClick={submit}
      >
        {t('submitQuiz')}
      </button>
    </div>
  );
}
