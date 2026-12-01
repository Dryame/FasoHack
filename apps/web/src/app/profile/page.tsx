'use client';

import React, { useEffect, useState } from 'react';
import { formatOuagadougouDate } from '@fasohack/i18n';
import {
  LanguageCode,
  LocationMode,
  NotificationChannelItem,
  NotificationChannelType,
  OpportunityAlertConfig,
  ProfileType,
  SessionInfo,
} from '@fasohack/shared';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner } from '../../components/ui/primitives';

export default function ProfilePage() {
  const { locale, dict, user, refreshUser, logout } = useApp();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [institution, setInstitution] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [profileType, setProfileType] = useState<ProfileType>(ProfileType.STUDENT);
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(LanguageCode.FR);
  const [channels, setChannels] = useState<NotificationChannelItem[]>([]);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [channelType, setChannelType] = useState<NotificationChannelType>(NotificationChannelType.SMS);
  const [identifier, setIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [themesText, setThemesText] = useState('Agritech, FinTech');
  const [citiesText, setCitiesText] = useState('Ouagadougou, Bobo-Dioulasso');
  const [alertActive, setAlertActive] = useState(true);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [confirmAnonymize, setConfirmAnonymize] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFirstName(user.firstName);
    setLastName(user.lastName);
    setInstitution(user.institution ?? '');
    setCity(user.city ?? '');
    setBio(user.bio ?? '');
    setProfileType(user.profileType);
    setPreferredLanguage(user.preferredLanguage);

    void sdk.notifications.listChannelsAndPreferences().then((res) => {
      setChannels(res.channels);
      if (res.opportunityAlert) {
        setThemesText(res.opportunityAlert.themes.join(', '));
        setCitiesText(res.opportunityAlert.cities.join(', '));
        setAlertActive(res.opportunityAlert.isActive);
      }
    }).catch(() => null);

    void sdk.auth.listSessions().then(setSessions).catch(() => null);
  }, [user]);

  if (!user) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await sdk.notifications.updateMyProfile({
        firstName,
        lastName,
        institution: institution || undefined,
        city: city || undefined,
        bio: bio || undefined,
        profileType,
        preferredLanguage,
      });
      await refreshUser();
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleSaveOpportunities = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: OpportunityAlertConfig = {
      themes: themesText.split(',').map((s) => s.trim()).filter(Boolean),
      cities: citiesText.split(',').map((s) => s.trim()).filter(Boolean),
      allowedProfiles: [profileType],
      locationModes: [LocationMode.ONSITE, LocationMode.HYBRID, LocationMode.ONLINE],
      isActive: alertActive,
    };
    try {
      await sdk.notifications.upsertOpportunityAlert(payload);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{dict.nav.profile}</h1>
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Informations personnelles (PRO-01 à PRO-04)">
          <form onSubmit={handleSaveProfile} className="space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <input type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder={dict.auth.firstName} className="rounded-md border px-3 py-2" />
              <input type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder={dict.auth.lastName} className="rounded-md border px-3 py-2" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Université / Établissement" className="rounded-md border px-3 py-2" />
              <input type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ville (ex: Ouagadougou)" className="rounded-md border px-3 py-2" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <select value={profileType} onChange={(e) => setProfileType(e.target.value as ProfileType)} className="rounded-md border px-3 py-2 bg-white">
                {Object.values(ProfileType).map((p) => (
                  <option key={p} value={p}>{dict.enums.profileType[p]}</option>
                ))}
              </select>
              <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)} className="rounded-md border px-3 py-2 bg-white">
                <option value={LanguageCode.FR}>Français</option>
                <option value={LanguageCode.EN}>English</option>
              </select>
            </div>
            <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Bio / Compétences" className="w-full rounded-md border px-3 py-2" />
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {dict.common.save}
            </button>
          </form>
        </Card>

        <Card title={dict.workspace.channelsTitle}>
          <div className="space-y-4 text-sm">
            <ul className="space-y-2">
              {channels.map((ch) => (
                <li key={ch.id} className="flex items-center justify-between rounded-md border p-2.5 text-xs">
                  <div>
                    <span className="font-bold">{ch.channel}</span>
                    {ch.verifiedAt ? ' • Vérifié' : ' • En attente OTP'}
                    {ch.consentAt && !ch.consentRevokedAt ? ' • Consentement actif' : ''}
                  </div>
                  {ch.consentAt && !ch.consentRevokedAt && (
                    <button
                      type="button"
                      onClick={async () => {
                        await sdk.notifications.revokeConsent(ch.channel);
                        setFeedback({ kind: 'success', text: 'Consentement révoqué (RG46).' });
                      }}
                      className="text-rose-700 underline"
                    >
                      Révoquer
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div className="border-t pt-3 space-y-2">
              <div className="flex gap-2">
                <select value={channelType} onChange={(e) => setChannelType(e.target.value as NotificationChannelType)} className="rounded-md border px-2 py-1.5 bg-white">
                  <option value={NotificationChannelType.SMS}>SMS</option>
                  <option value={NotificationChannelType.WHATSAPP}>WhatsApp</option>
                  <option value={NotificationChannelType.EMAIL}>Email</option>
                </select>
                <input type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="+22670000000" className="flex-1 rounded-md border px-3 py-1.5" />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await sdk.notifications.registerChannel(channelType, identifier);
                      setFeedback({ kind: 'success', text: 'Code OTP envoyé.' });
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded-md border px-3 py-1.5 font-semibold"
                >
                  OTP
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input type="text" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="Code OTP" className="w-28 rounded-md border px-2 py-1.5" />
                <label className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  <span>Consentement explicite (RG46)</span>
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await sdk.notifications.verifyChannel(channelType, otpCode, consent);
                      setFeedback({ kind: 'success', text: 'Canal vérifié.' });
                    } catch (err) {
                      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                    }
                  }}
                  className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Valider
                </button>
              </div>
            </div>
          </div>
        </Card>

        <Card title={dict.workspace.opportunityAlertsTitle}>
          <form onSubmit={handleSaveOpportunities} className="space-y-3 text-sm">
            <input type="text" value={themesText} onChange={(e) => setThemesText(e.target.value)} placeholder="Thèmes (séparés par virgule)" className="w-full rounded-md border px-3 py-2" />
            <input type="text" value={citiesText} onChange={(e) => setCitiesText(e.target.value)} placeholder="Villes" className="w-full rounded-md border px-3 py-2" />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={alertActive} onChange={(e) => setAlertActive(e.target.checked)} />
              <span>Recevoir des alertes de nouveaux hackathons correspondants</span>
            </label>
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {dict.common.save}
            </button>
          </form>
        </Card>

        <Card title={dict.auth.sessionsTitle}>
          <div className="space-y-3 text-xs">
            <button
              type="button"
              onClick={async () => {
                await sdk.auth.revokeAllSessions();
                await logout();
              }}
              className="rounded-md border border-rose-300 px-3 py-1.5 font-semibold text-rose-700"
            >
              {dict.auth.revokeAllSessions}
            </button>
            <ul className="space-y-2">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between rounded border p-2">
                  <div>
                    <p className="font-semibold">{s.ipAddress ?? 'IP inconnue'}</p>
                    <p className="text-slate-500">{formatOuagadougouDate(s.createdAt, locale)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await sdk.auth.revokeSession(s.id);
                      setSessions((prev) => prev.filter((x) => x.id !== s.id));
                    }}
                    className="text-rose-700 underline"
                  >
                    {dict.auth.revokeSession}
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t pt-3">
              {!confirmAnonymize ? (
                <button type="button" onClick={() => setConfirmAnonymize(true)} className="text-rose-700 underline">
                  Anonymiser définitivement mon compte (Loi CIL / AUT-13)
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await sdk.auth.anonymize();
                      await logout();
                    }}
                    className="rounded bg-rose-700 px-3 py-1 font-semibold text-white"
                  >
                    Confirmer anonymisation irréversible
                  </button>
                  <button type="button" onClick={() => setConfirmAnonymize(false)} className="underline">
                    {dict.common.cancel}
                  </button>
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
