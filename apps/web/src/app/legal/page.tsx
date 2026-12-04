'use client';

import React from 'react';
import { Scale } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { Card, WorkspaceBanner } from '../../components/ui/primitives';

export default function LegalPage() {
  const { locale, dict } = useApp();
  const isEn = locale === 'en';
  return (
    <div className="w-full space-y-6">
      <WorkspaceBanner
        eyebrow="Burkina Faso • Cadre juridique"
        title={dict.legal.legalNoticeTitle}
        icon={<Scale className="h-7 w-7" />}
      />
      <Card>
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed max-w-4xl">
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

