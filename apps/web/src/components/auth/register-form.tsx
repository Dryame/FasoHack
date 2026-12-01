'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { GlobalRole, LanguageCode, ProfileType } from '@fasohack/shared';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner } from '../ui/primitives';

export function RegisterForm() {
  const searchParams = useSearchParams();
  const { locale, dict } = useApp();
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [profileType, setProfileType] = useState<ProfileType>(ProfileType.STUDENT);
  const [globalRole, setGlobalRole] = useState<GlobalRole.USER | GlobalRole.CLIENT_ADMIN>(GlobalRole.USER);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await sdk.auth.register({
        firstName,
        lastName,
        email,
        password,
        profileType,
        globalRole,
        preferredLanguage: locale === 'en' ? LanguageCode.EN : LanguageCode.FR,
        termsAccepted,
        privacyAccepted,
      });
      setSuccess(res.message);
    } catch (err) {
      setError(getErrorMessage(err, dict.common.errorGeneric));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg py-6">
      <Card title={dict.auth.registerTitle}>
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {error && <FeedbackBanner kind="error" message={error} />}
          {success && <FeedbackBanner kind="success" message={success} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-slate-700">{dict.auth.firstName}</label>
              <input type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-medium text-slate-700">{dict.auth.lastName}</label>
              <input type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700">{dict.auth.email}</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-700">{dict.auth.password} (min. 12 caractères, RG06)</label>
            <input type="password" required minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-slate-700">{dict.auth.profileType}</label>
              <select value={profileType} onChange={(e) => setProfileType(e.target.value as ProfileType)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 bg-white">
                {Object.values(ProfileType).map((p) => (
                  <option key={p} value={p}>{dict.enums.profileType[p]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700">{dict.auth.accountType}</label>
              <select value={globalRole} onChange={(e) => setGlobalRole(e.target.value as GlobalRole.USER | GlobalRole.CLIENT_ADMIN)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 bg-white">
                <option value={GlobalRole.USER}>{dict.auth.participantRole}</option>
                <option value={GlobalRole.CLIENT_ADMIN}>{dict.auth.organizerRole}</option>
              </select>
            </div>
          </div>
          <label className="flex items-start gap-2">
            <input type="checkbox" required checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} className="mt-1" />
            <span>{dict.auth.acceptTerms}</span>
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" required checked={privacyAccepted} onChange={(e) => setPrivacyAccepted(e.target.checked)} className="mt-1" />
            <span>{dict.auth.acceptPrivacy}</span>
          </label>
          <button type="submit" disabled={submitting} className="w-full rounded-md bg-emerald-700 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
            {submitting ? dict.common.loading : dict.nav.register}
          </button>
          <p className="text-center text-xs text-slate-600">
            Déjà inscrit ? <Link href={`/login?redirect=${encodeURIComponent(redirect)}`} className="text-emerald-700 font-semibold hover:underline">{dict.nav.login}</Link>
          </p>
        </form>
      </Card>
    </div>
  );
}
