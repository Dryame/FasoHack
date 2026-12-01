'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { formatOuagadougouDate } from '@fasohack/i18n';
import { TeamInvitationItem } from '@fasohack/shared';
import { useApp } from '../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../lib/sdk';
import { Card, FeedbackBanner } from '../../../components/ui/primitives';

export default function InvitationAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { locale, dict, user } = useApp();
  const [invitation, setInvitation] = useState<TeamInvitationItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    void sdk.teams
      .previewInvitation(token)
      .then(setInvitation)
      .catch((err) => setError(getErrorMessage(err, dict.common.errorGeneric)));
  }, [token, dict.common.errorGeneric]);

  const handleAccept = async () => {
    if (!token) return;
    setError(null);
    try {
      await sdk.teams.acceptInvitation(token);
      router.push('/teams');
    } catch (err) {
      setError(getErrorMessage(err, dict.common.errorGeneric));
    }
  };

  const redirectTarget = encodeURIComponent(`/invitations/${token}`);

  return (
    <div className="mx-auto max-w-lg py-8">
      <Card title={dict.workspace.inviteLink}>
        {error && <FeedbackBanner kind="error" message={error} />}
        {invitation && (
          <div className="mt-3 space-y-4 text-sm">
            <p className="text-lg font-bold text-slate-900">{invitation.team?.name ?? 'Équipe FasoHack'}</p>
            {invitation.team?.description && <p className="text-slate-600">{invitation.team.description}</p>}
            <p className="text-xs text-slate-500">
              Expire le {formatOuagadougouDate(invitation.expiresAt, locale)} • Utilisations : {invitation.usedCount}/{invitation.maxUses}
            </p>
            {user ? (
              <button
                type="button"
                onClick={handleAccept}
                className="w-full rounded-md bg-emerald-700 py-2 font-semibold text-white hover:bg-emerald-800"
              >
                Rejoindre cette équipe
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-amber-800">RG50 : Connectez-vous ou inscrivez-vous pour accepter cette invitation.</p>
                <div className="flex gap-2">
                  <Link href={`/login?redirect=${redirectTarget}`} className="flex-1 text-center rounded-md bg-emerald-700 py-2 font-semibold text-white">
                    {dict.nav.login}
                  </Link>
                  <Link href={`/register?redirect=${redirectTarget}`} className="flex-1 text-center rounded-md border border-slate-300 py-2 font-semibold">
                    {dict.nav.register}
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
