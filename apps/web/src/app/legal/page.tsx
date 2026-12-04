'use client';

import React from 'react';
import { useApp } from '../../lib/context/app-context';
import { Card } from '../../components/ui/primitives';

export default function LegalPage() {
  const { locale, dict } = useApp();
  const isEn = locale === 'en';
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{dict.legal.legalNoticeTitle}</h1>
      <Card>
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <p>
            <strong>FasoHack</strong> —{' '}
            {isEn
              ? 'Central platform for managing innovation competitions and hackathons in Burkina Faso.'
              : 'Plateforme centrale de gestion des compétitions d’innovation et hackathons au Burkina Faso.'}
          </p>
          <p>
            <strong>{isEn ? 'Jurisdiction & Reference Timezone:' : 'Juridiction & Fuseau de référence :'}</strong>{' '}
            {isEn
              ? 'Burkina Faso — Law No. 001-2021/AN on the protection of personal data (Africa/Ouagadougou GMT).'
              : 'Burkina Faso — Loi N° 001-2021/AN portant protection des personnes à l’égard du traitement des données à caractère personnel (Africa/Ouagadougou GMT).'}
          </p>
          <p>
            <strong>{isEn ? 'Supervisory Authority:' : 'Autorité de contrôle :'}</strong>{' '}
            Commission de l’Informatique et des Libertés (CIL) — Ouagadougou, Burkina Faso.
          </p>
        </div>
      </Card>
    </div>
  );
}
