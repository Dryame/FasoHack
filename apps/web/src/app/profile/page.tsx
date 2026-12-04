'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatOuagadougouDate } from '@fasohack/i18n';
import {
  GlobalRole,
  LanguageCode,
  LocationMode,
  NOTIFICATION_EVENT_TYPES,
  NotificationChannelItem,
  NotificationChannelType,
  NotificationPreferenceItem,
  OpportunityAlertConfig,
  ParticipationHistoryItem,
  ProfileType,
  SessionInfo,
  sanitizePlainText,
} from '@fasohack/shared';
import { useApp } from '../../lib/context/app-context';
import { downloadBlobFile, getErrorMessage, sdk } from '../../lib/sdk';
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
  const [isPubliclyVisible, setIsPubliclyVisible] = useState(true);
  const [history, setHistory] = useState<ParticipationHistoryItem[]>([]);
  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdTotp, setPwdTotp] = useState('');
  const [emailNew, setEmailNew] = useState('');
  const [emailStepUpPwd, setEmailStepUpPwd] = useState('');
  const [emailStepUpTotp, setEmailStepUpTotp] = useState('');
  const [channels, setChannels] = useState<NotificationChannelItem[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferenceItem[]>([]);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [channelType, setChannelType] = useState<NotificationChannelType>(NotificationChannelType.SMS);
  const [identifier, setIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [themesText, setThemesText] = useState('Agritech, FinTech');
  const [citiesText, setCitiesText] = useState('Ouagadougou, Bobo-Dioulasso');
  const [alertActive, setAlertActive] = useState(true);
  const [upgradeTotp, setUpgradeTotp] = useState('');
  const [confirmAnonymize, setConfirmAnonymize] = useState(false);
  const [anonymizePassword, setAnonymizePassword] = useState('');
  const [anonymizeTotp, setAnonymizeTotp] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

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
      setPreferences(res.preferences);
      if (res.opportunityAlert) {
        setThemesText(res.opportunityAlert.themes.join(', '));
        setCitiesText(res.opportunityAlert.cities.join(', '));
        setAlertActive(res.opportunityAlert.isActive);
      }
    }).catch(() => null);

    void sdk.auth.listSessions().then(setSessions).catch(() => null);
    void sdk.notifications.getMyHistory().then(setHistory).catch(() => null);
    void sdk.notifications
      .getMyProfile()
      .then((res) => {
        const nested = (res as unknown as { profile?: { isPubliclyVisible?: boolean }; isPubliclyVisible?: boolean });
        const vis = nested.profile?.isPubliclyVisible ?? nested.isPubliclyVisible;
        if (typeof vis === 'boolean') setIsPubliclyVisible(vis);
      })
      .catch(() => null);
  }, [user]);

  if (!user) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  const isPrefEnabled = (eventType: string, channel: NotificationChannelType) => {
    const found = preferences.find((p) => p.eventType === eventType && p.channel === channel);
    return found ? found.enabled : channel === NotificationChannelType.EMAIL;
  };

  const handleTogglePreference = async (eventType: string, channel: NotificationChannelType) => {
    const nextEnabled = !isPrefEnabled(eventType, channel);
    setPreferences((prev) => {
      const others = prev.filter((p) => !(p.eventType === eventType && p.channel === channel));
      return [...others, { eventType, channel, enabled: nextEnabled }];
    });
    try {
      await sdk.notifications.upsertPreference(eventType, channel, nextEnabled);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await sdk.notifications.updateMyProfile({
        firstName: sanitizePlainText(firstName),
        lastName: sanitizePlainText(lastName),
        institution: sanitizePlainText(institution) || undefined,
        city: sanitizePlainText(city) || undefined,
        bio: sanitizePlainText(bio) || undefined,
        profileType,
        preferredLanguage,
        isPubliclyVisible,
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
      themes: themesText.split(',').map((s) => sanitizePlainText(s)).filter(Boolean),
      cities: citiesText.split(',').map((s) => sanitizePlainText(s)).filter(Boolean),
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
              <div>
                <label htmlFor="prof-fn" className="block text-xs font-semibold mb-1">{dict.auth.firstName}</label>
                <input id="prof-fn" type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full rounded-md border px-3 py-2" />
              </div>
              <div>
                <label htmlFor="prof-ln" className="block text-xs font-semibold mb-1">{dict.auth.lastName}</label>
                <input id="prof-ln" type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full rounded-md border px-3 py-2" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-inst" className="block text-xs font-semibold mb-1">Établissement</label>
                <input id="prof-inst" type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Université / Entreprise" className="w-full rounded-md border px-3 py-2" />
              </div>
              <div>
                <label htmlFor="prof-city" className="block text-xs font-semibold mb-1">Ville</label>
                <input id="prof-city" type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ouagadougou" className="w-full rounded-md border px-3 py-2" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-type" className="block text-xs font-semibold mb-1">{dict.auth.profileType}</label>
                <select id="prof-type" value={profileType} onChange={(e) => setProfileType(e.target.value as ProfileType)} className="w-full rounded-md border px-3 py-2 bg-white">
                  {Object.values(ProfileType).map((p) => (
                    <option key={p} value={p}>{dict.enums.profileType[p]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prof-lang" className="block text-xs font-semibold mb-1">Langue</label>
                <select id="prof-lang" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)} className="w-full rounded-md border px-3 py-2 bg-white">
                  <option value={LanguageCode.FR}>Français</option>
                  <option value={LanguageCode.EN}>English</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="prof-bio" className="block text-xs font-semibold mb-1">Bio / Compétences</label>
              <textarea id="prof-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded-md border px-3 py-2" />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isPubliclyVisible}
                onChange={(e) => setIsPubliclyVisible(e.target.checked)}
              />
              <span>{dict.extras.publicProfileVisible}</span>
            </label>
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {dict.common.save}
            </button>
          </form>

          {user.globalRole === GlobalRole.USER && (
            <div className="mt-5 border-t pt-4 space-y-2 text-xs">
              <p className="font-bold text-slate-800">Devenir Administrateur Client (§16.1 #6)</p>
              <p className="text-slate-600">
                Permet de créer des organisations et des hackathons. Nécessite l’activation préalable du 2FA (RG04).
              </p>
              {!user.twoFactorEnabled ? (
                <Link href="/2fa?mode=setup&redirect=/profile" className="inline-block rounded-md border border-emerald-700 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50">
                  Activer le 2FA maintenant
                </Link>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    aria-label="Code 2FA pour promotion"
                    value={upgradeTotp}
                    onChange={(e) => setUpgradeTotp(e.target.value)}
                    placeholder="Code 2FA (6 chiffres)"
                    className="w-40 rounded-md border px-2.5 py-1.5 font-mono"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      setFeedback(null);
                      try {
                        const res = await sdk.auth.upgradeToClientAdmin(upgradeTotp.trim());
                        await refreshUser();
                        setUpgradeTotp('');
                        setFeedback({ kind: 'success', text: res.message ?? dict.common.savedSuccess });
                      } catch (err) {
                        setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                      }
                    }}
                    className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white"
                  >
                    Promouvoir en client_admin
                  </button>
                </div>
              )}
            </div>
          )}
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
                <select aria-label="Canal de notification" value={channelType} onChange={(e) => setChannelType(e.target.value as NotificationChannelType)} className="rounded-md border px-2 py-1.5 bg-white">
                  <option value={NotificationChannelType.SMS}>SMS</option>
                  <option value={NotificationChannelType.WHATSAPP}>WhatsApp</option>
                  <option value={NotificationChannelType.EMAIL}>Email</option>
                </select>
                <input type="text" aria-label="Identifiant du canal" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="+22670000000" className="flex-1 rounded-md border px-3 py-1.5" />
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
                <input type="text" aria-label="Code OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="Code OTP" className="w-28 rounded-md border px-2 py-1.5" />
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

        <Card title={dict.workspace.notificationMatrixTitle} className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b text-slate-600">
                  <th className="py-2 pr-4 font-semibold">Événement</th>
                  <th className="py-2 px-3 font-semibold text-center">E-mail</th>
                  <th className="py-2 px-3 font-semibold text-center">SMS</th>
                  <th className="py-2 px-3 font-semibold text-center">WhatsApp</th>
                </tr>
              </thead>
              <tbody>
                {NOTIFICATION_EVENT_TYPES.map((evt) => (
                  <tr key={evt} className="border-b last:border-0">
                    <td className="py-2.5 pr-4 font-medium text-slate-800">
                      {dict.enums.notificationEvents[evt] ?? evt}
                    </td>
                    {[
                      NotificationChannelType.EMAIL,
                      NotificationChannelType.SMS,
                      NotificationChannelType.WHATSAPP,
                    ].map((ch) => {
                      const label = `${dict.enums.notificationEvents[evt] ?? evt} - ${ch}`;
                      return (
                        <td key={ch} className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={label}
                            checked={isPrefEnabled(evt, ch)}
                            onChange={() => void handleTogglePreference(evt, ch)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title={dict.workspace.opportunityAlertsTitle}>
          <form onSubmit={handleSaveOpportunities} className="space-y-3 text-sm">
            <input type="text" aria-label="Thèmes d'alerte" value={themesText} onChange={(e) => setThemesText(e.target.value)} placeholder="Thèmes (séparés par virgule)" className="w-full rounded-md border px-3 py-2" />
            <input type="text" aria-label="Villes d'alerte" value={citiesText} onChange={(e) => setCitiesText(e.target.value)} placeholder="Villes" className="w-full rounded-md border px-3 py-2" />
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
                <div className="space-y-2 rounded border border-rose-200 bg-rose-50 p-3">
                  <p className="font-semibold text-rose-900">Confirmation renforcée (§7.4) :</p>
                  <input
                    type="password"
                    aria-label="Mot de passe actuel"
                    value={anonymizePassword}
                    onChange={(e) => setAnonymizePassword(e.target.value)}
                    placeholder="Mot de passe actuel"
                    className="w-full rounded border bg-white px-2.5 py-1.5"
                  />
                  {user.twoFactorEnabled && (
                    <input
                      type="text"
                      maxLength={6}
                      aria-label="Code 2FA anonymisation"
                      value={anonymizeTotp}
                      onChange={(e) => setAnonymizeTotp(e.target.value)}
                      placeholder="Ou code 2FA (6 chiffres)"
                      className="w-full rounded border bg-white px-2.5 py-1.5 font-mono"
                    />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await sdk.auth.anonymize({
                            currentPassword: anonymizePassword || undefined,
                            totpCode: anonymizeTotp || undefined,
                          });
                          await logout();
                        } catch (err) {
                          setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                        }
                      }}
                      className="rounded bg-rose-700 px-3 py-1 font-semibold text-white"
                    >
                      Confirmer anonymisation irréversible
                    </button>
                    <button type="button" onClick={() => setConfirmAnonymize(false)} className="underline">
                      {dict.common.cancel}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        <Card title={dict.extras.participationHistoryTitle}>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">{dict.common.noData}</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {history.map((item) => {
                const tr =
                  item.hackathon.translations.find((t) => t.language.toLowerCase() === locale) ??
                  item.hackathon.translations[0];
                return (
                  <li key={item.id} className="rounded border p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/hackathons/${item.hackathon.slug}`} className="font-bold text-emerald-800 hover:underline">
                        {tr?.title ?? item.hackathon.slug}
                      </Link>
                      <span className="text-slate-500">{dict.enums.participationStatus[item.participation.status] ?? item.participation.status}</span>
                    </div>
                    <p className="text-slate-600">
                      {item.participation.team.name} • {dict.enums.submissionStatus[item.participation.submissionStatus] ?? item.participation.submissionStatus}
                    </p>
                    {item.participation.laureates.length > 0 && (
                      <p className="font-semibold text-amber-800">
                        {item.participation.laureates
                          .map((l) => `#${l.rank ?? '*'} ${l.prize.translations[0]?.title ?? 'Prix'}`)
                          .join(' • ')}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title={dict.extras.credentialsSecurityTitle}>
          <div className="space-y-5 text-xs">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                try {
                  const res = await sdk.auth.changePassword({
                    currentPassword: pwdCurrent,
                    newPassword: pwdNew,
                    totpCode: pwdTotp.trim() || undefined,
                  });
                  setPwdCurrent('');
                  setPwdNew('');
                  setPwdTotp('');
                  setFeedback({ kind: 'success', text: res.message });
                } catch (err) {
                  setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                }
              }}
              className="space-y-2"
            >
              <p className="font-bold text-slate-800">{dict.extras.changePasswordBtn}</p>
              <input type="password" required value={pwdCurrent} onChange={(e) => setPwdCurrent(e.target.value)} placeholder="Mot de passe actuel" className="w-full rounded border px-2.5 py-1.5" />
              <input type="password" required minLength={8} value={pwdNew} onChange={(e) => setPwdNew(e.target.value)} placeholder="Nouveau mot de passe (min. 8 car.)" className="w-full rounded border px-2.5 py-1.5" />
              {user.twoFactorEnabled && (
                <input type="text" maxLength={6} value={pwdTotp} onChange={(e) => setPwdTotp(e.target.value)} placeholder="Code 2FA (6 chiffres)" className="w-full rounded border px-2.5 py-1.5 font-mono" />
              )}
              <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white">
                {dict.extras.changePasswordBtn}
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                try {
                  const res = await sdk.auth.changeEmail({
                    newEmail: emailNew,
                    currentPassword: emailStepUpPwd || undefined,
                    totpCode: emailStepUpTotp.trim() || undefined,
                  });
                  setEmailNew('');
                  setEmailStepUpPwd('');
                  setEmailStepUpTotp('');
                  setFeedback({ kind: 'success', text: res.message });
                } catch (err) {
                  setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                }
              }}
              className="space-y-2 border-t pt-3"
            >
              <p className="font-bold text-slate-800">{dict.extras.changeEmailBtn}</p>
              <input type="email" required value={emailNew} onChange={(e) => setEmailNew(e.target.value)} placeholder="Nouvelle adresse e-mail" className="w-full rounded border px-2.5 py-1.5" />
              <input type="password" value={emailStepUpPwd} onChange={(e) => setEmailStepUpPwd(e.target.value)} placeholder="Confirmation mot de passe actuel" className="w-full rounded border px-2.5 py-1.5" />
              {user.twoFactorEnabled && (
                <input type="text" maxLength={6} value={emailStepUpTotp} onChange={(e) => setEmailStepUpTotp(e.target.value)} placeholder="Ou code 2FA (6 chiffres)" className="w-full rounded border px-2.5 py-1.5 font-mono" />
              )}
              <button type="submit" className="rounded border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-50">
                {dict.extras.changeEmailBtn}
              </button>
            </form>

            <div className="border-t pt-3">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const blob = await sdk.auth.exportMyData();
                    downloadBlobFile(`fasohack-donnees-${user.id.slice(0, 8)}.json`, blob);
                    setFeedback({ kind: 'success', text: dict.common.savedSuccess });
                  } catch (err) {
                    setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                  }
                }}
                className="rounded border border-emerald-700 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50"
              >
                {dict.extras.exportMyDataBtn}
              </button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
