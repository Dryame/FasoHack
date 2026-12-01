'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { OrganizationSummary } from '@fasohack/shared';
import { ExternalLink } from 'lucide-react';
import { useApp } from '../../../lib/context/app-context';
import { sdk } from '../../../lib/sdk';
import { Card, StatusBadge } from '../../../components/ui/primitives';

export default function OrganizationPublicPage() {
  const { slug } = useParams<{ slug: string }>();
  const { dict } = useApp();
  const [org, setOrg] = useState<OrganizationSummary | null>(null);

  useEffect(() => {
    if (!slug) return;
    void sdk.organizations.getPublic(slug).then(setOrg).catch(() => setOrg(null));
  }, [slug]);

  if (!org) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  return (
    <Card title={org.name} subtitle={dict.enums.organizationType[org.type]}>
      <div className="space-y-4 text-sm">
        <StatusBadge label={org.status} tone={org.status === 'ACTIVE' ? 'success' : 'danger'} />
        {org.description && <p className="whitespace-pre-line text-slate-700">{org.description}</p>}
        <div className="flex flex-wrap gap-4 text-slate-600">
          {org.contactEmail && <span>Contact : {org.contactEmail}</span>}
          {org.websiteUrl && (
            <a href={org.websiteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-emerald-700 hover:underline">
              Site officiel <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </Card>
  );
}
