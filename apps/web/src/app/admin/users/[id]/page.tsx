'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/use-error';
import { useReasonText } from '../../ReasonList';
import { UserActions, type UserSummary } from '../../UserActions';

export default function AdminUserPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('admin.userPage');
  const format = useFormatter();
  const reasonText = useReasonText();
  const errorText = useErrorText();
  const [user, setUser] = useState<UserSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<UserSummary>(`/admin/users/${id}`)
      .then(setUser)
      .catch((err) => setError(errorText(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (error) return <p className="notice notice-urgent">{error}</p>;
  if (!user) return null;

  return (
    <div className="max-w-3xl">
      <Link href="/admin" className="link text-sm">
        {t('back')}
      </Link>
      <h1 className="page-title mt-3">{t('title')}</h1>
      <div className="mt-6">
        <UserActions user={user} onChange={setUser} />
      </div>
      <section className="mt-8">
        <h2 className="font-semibold">{t('cases')}</h2>
        {user.cases.length === 0 ? (
          <p className="mt-2 text-slate">{t('noCases')}</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm">
            {user.cases.map((c) => (
              <li key={c.id} className="rounded-xl bg-paper px-3 py-2">
                <Link href={`/admin/cases/${c.id}`} className="link">
                  {c.reasons.map(reasonText).join(', ')}
                </Link>{' '}
                <span className="text-slate">
                  {format.dateTime(new Date(c.created_at), { dateStyle: 'short' })}, {t(`status.${c.status}`)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
