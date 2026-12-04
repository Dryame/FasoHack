'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { GlobalRole, LanguageCode, ProfileType } from '@fasohack/shared';
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { AuthSplitLayout } from './auth-split-layout';
import { FeedbackBanner } from '../ui/primitives';

export function RegisterForm() {
  const searchParams = useSearchParams();
  const { locale, dict } = useApp();
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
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
    <AuthSplitLayout maxWidth="max-w-lg">
      <div className="space-y-5">
        <div className="text-center space-y-1.5">
          <img src="/images/logo.png" alt="FasoHack" className="h-10 w-auto mx-auto object-contain" />
          <h2 className="text-2xl font-extrabold text-[#0B1B2B]">{dict.auth.registerTitle}</h2>
          <p className="text-xs text-slate-600">
            Renseignez vos informations pour activer votre espace <span className="font-bold text-[#045D2F]">FasoHack</span>.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          {error && <FeedbackBanner kind="error" message={error} />}
          {success && <FeedbackBanner kind="success" message={success} />}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="relative">
              <User className="absolute left-3 top-2.5 h-4 w-4 text-[#045D2F]" />
              <input
                type="text"
                required
                aria-label={dict.auth.firstName}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={dict.auth.firstName}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2.5 focus:bg-white"
              />
            </div>
            <div className="relative">
              <User className="absolute left-3 top-2.5 h-4 w-4 text-[#045D2F]" />
              <input
                type="text"
                required
                aria-label={dict.auth.lastName}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder={dict.auth.lastName}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2.5 focus:bg-white"
              />
            </div>
          </div>

          <div className="relative">
            <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#045D2F]" />
            <input
              type="email"
              required
              aria-label={dict.auth.email}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={dict.auth.email}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2.5 focus:bg-white"
            />
          </div>

          <div className="relative">
            <Lock className="absolute left-3 top-2.5 h-4 w-4 text-[#045D2F]" />
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={12}
              aria-label={dict.auth.password}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={`${dict.auth.password} (min. 12 caractères, RG06)`}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-10 py-2.5 focus:bg-white"
            />
            <button
              type="button"
              aria-label={showPwd ? 'Masquer' : 'Afficher'}
              onClick={() => setShowPwd((v) => !v)}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-[#045D2F]"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{dict.auth.profileType}</label>
              <select
                value={profileType}
                onChange={(e) => setProfileType(e.target.value as ProfileType)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                {Object.values(ProfileType).map((p) => (
                  <option key={p} value={p}>{dict.enums.profileType[p]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{dict.auth.accountType}</label>
              <select
                value={globalRole}
                onChange={(e) => setGlobalRole(e.target.value as GlobalRole.USER | GlobalRole.CLIENT_ADMIN)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                <option value={GlobalRole.USER}>{dict.auth.participantRole}</option>
                <option value={GlobalRole.CLIENT_ADMIN}>{dict.auth.organizerRole}</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 text-xs text-slate-700 pt-1">
            <label className="flex items-start gap-2">
              <input type="checkbox" required checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} className="mt-0.5 accent-[#045D2F]" />
              <span>{dict.auth.acceptTerms}</span>
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" required checked={privacyAccepted} onChange={(e) => setPrivacyAccepted(e.target.checked)} className="mt-0.5 accent-[#045D2F]" />
              <span>{dict.auth.acceptPrivacy}</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[#045D2F] py-3 text-sm font-bold text-white hover:bg-[#034724] disabled:opacity-50 transition"
          >
            {submitting ? dict.common.loading : dict.nav.register}
          </button>

          <p className="text-center text-xs text-slate-600 pt-1">
            Déjà inscrit ?{' '}
            <Link href={`/login?redirect=${encodeURIComponent(redirect)}`} className="inline-flex items-center gap-1 font-bold text-[#045D2F] hover:underline">
              <span>{dict.nav.login}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </p>
        </form>
      </div>
    </AuthSplitLayout>
  );
}

