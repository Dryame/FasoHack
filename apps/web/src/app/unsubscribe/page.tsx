'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { NotificationChannelType } from '@fasohack/shared';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner } from '../../components/ui/primitives';

function UnsubscribeInner() {
  const sp = useSearchParams();
  const { dict } = useApp();
  const uid = sp.get('uid') || '';
  const eventType = sp.get('eventType') || '';
  const channel = (sp.get('channel') || NotificationChannelType.EMAIL) as NotificationChannelType;
  const sig = sp.get('sig') || '';
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!uid || !eventType || !sig) {
      setStatus({ kind: 'error', text: dict.common.errorGeneric });
      return;
    }
    void sdk.notifications
      .unsubscribeOneClick(uid, eventType, channel, sig)
      .then((res) => setStatus({ kind: 'success', text: res.message }))
      .catch((err) => setStatus({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) }));
  }, [uid, eventType, channel, sig, dict.common.errorGeneric]);

  return (
    <div className="mx-auto max-w-md py-8">
      <Card title={dict.extras.unsubscribeTitle}>
        <div className="space-y-4 text-sm">
          {status ? (
            <FeedbackBanner kind={status.kind} message={status.text} />
          ) : (
            <p className="text-slate-600">{dict.common.loading}</p>
          )}
          <Link href="/profile" className="block text-center rounded-md border border-slate-300 py-2 font-semibold hover:bg-slate-100">
            {dict.nav.profile}
          </Link>
        </div>
      </Card>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">...</div>}>
      <UnsubscribeInner />
    </Suspense>
  );
}
