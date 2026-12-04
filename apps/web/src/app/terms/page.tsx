'use client';

import React from 'react';
import { useApp } from '../../lib/context/app-context';
import { Card } from '../../components/ui/primitives';

export default function TermsPage() {
  const { locale, dict } = useApp();
  const isEn = locale === 'en';
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{dict.legal.termsTitle}</h1>
      <Card>
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <p>
            {isEn
              ? 'By creating a FasoHack account, participants, jury members, mentors, and client organizations agree to uphold ethical competition rules, intellectual property declarations, and anti-conflict rules (RG33, RG42).'
              : 'En créant un compte FasoHack, les participants, jurés, mentors et organisations clientes s’engagent à respecter la déontologie des compétitions, la sincérité des livrables déposés et les règles d’absence de conflit d’intérêts (RG33, RG42).'}
          </p>
          <p>
            {isEn
              ? 'Private project files remain strictly confidential until winners are officially published and public visibility is explicitly selected by the project owner (RG38, RG53).'
              : 'Les livrables privés restent strictement confidentiels jusqu’à la publication officielle des résultats et le choix explicite de visibilité publique par les porteurs de projet (RG38, RG53).'}
          </p>
        </div>
      </Card>
    </div>
  );
}
