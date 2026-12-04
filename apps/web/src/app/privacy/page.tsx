'use client';

import React from 'react';
import Link from 'next/link';
import { useApp } from '../../lib/context/app-context';
import { Card } from '../../components/ui/primitives';

export default function PrivacyPage() {
  const { locale, dict } = useApp();
  const isEn = locale === 'en';
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{dict.legal.privacyTitle}</h1>
      <Card>
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <p>
            {isEn
              ? 'In accordance with Burkina Faso Law No. 001-2021/AN, FasoHack processes personal data solely for managing hackathon registrations, team coordination, multi-channel notifications (subject to explicit opt-in consent), and fair jury evaluation.'
              : 'Conformément à la Loi N° 001-2021/AN du Burkina Faso, FasoHack traite les données personnelles exclusivement pour la gestion des inscriptions aux hackathons, la coordination des équipes, les notifications multicanales (avec consentement explicite) et l’évaluation équitable des jurys.'}
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              {isEn
                ? 'Encryption & Security: SMS/WhatsApp identifiers and 2FA secrets are encrypted at rest (AES-256-GCM) with PostgreSQL Row-Level Security isolation.'
                : 'Chiffrement & Sécurité : les identifiants SMS/WhatsApp et secrets 2FA sont chiffrés au repos (AES-256-GCM) avec isolation PostgreSQL RLS.'}
            </li>
            <li>
              {isEn
                ? 'Right of access & portability (AUT-12): export your full personal dataset in JSON directly from your profile.'
                : 'Droit d’accès et de portabilité (AUT-12) : exportez l’intégralité de vos données personnelles au format JSON depuis votre profil.'}
            </li>
            <li>
              {isEn
                ? 'Right to erasure / anonymization (AUT-13): anonymize your account irreversibly from your profile while preserving audit integrity.'
                : 'Droit à l’effacement / anonymisation (AUT-13) : anonymisez votre compte de façon irréversible depuis votre profil tout en préservant la traçabilité d’audit.'}
            </li>
          </ul>
          <Link href="/profile" className="inline-block rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white">
            {dict.nav.profile}
          </Link>
        </div>
      </Card>
    </div>
  );
}
