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
import { Bell, Download, Lock, Sparkles, UserCheck } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { downloadBlobFile, getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge, WorkspaceBanner } from '../../components/ui/primitives';

type ProfileTab = 'identity' | 'channels' | 'alerts' | 'security';

export default function ProfilePage() {
  const { locale, dict, user, refreshUser, logout } = useApp();
  const [activeTab, setActiveTab] = useState<ProfileTab>('identity');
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
    setFirstName(user.firstName ?? '');
    setLastName(user.lastName ?? '');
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

  const inputCls = 'w-full rounded-xl border border-slate-200 bg-[#FAFCFB] px-3.5 py-2 text-sm focus:bg-white';
  const tabs: Array<{ id: ProfileTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'identity', label: 'Identité & Parcours', icon: UserCheck },
    { id: 'channels', label: 'Canaux & Notifications', icon: Bell },
    { id: 'alerts', label: 'Alertes opportunités', icon: Sparkles },
    { id: 'security', label: 'Sécurité & Données', icon: Lock },
  ];

  const previewThemes = themesText.split(',').map((s) => s.trim()).filter(Boolean);
  const previewCities = citiesText.split(',').map((s) => s.trim()).filter(Boolean);

  return (
    <div className="w-full space-y-6">
      <WorkspaceBanner
        eyebrow={`${user.globalRole} • ${user.twoFactorEnabled ? '2FA Actif' : '2FA Recommandé'}`}
        title={`${user.firstName} ${user.lastName}`}
        subtitle={`${dict.enums.profileType[user.profileType]}${city ? ` • ${city}` : ''}${institution ? ` • ${institution}` : ''}`}
        icon={<UserCheck className="h-7 w-7" />}
        rightSlot={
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
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-4 py-2 text-xs font-bold text-white hover:bg-white/25 transition"
          >
            <Download className="h-4 w-4 text-[#F5B700]" />
            <span>{dict.extras.exportMyDataBtn}</span>
          </button>
        }
      />

      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      {/* Navigation structurée par onglets */}
      <div className="rounded-2xl border border-emerald-950/10 bg-white p-2 shadow-sm flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition ${
                active
                  ? 'bg-[#045D2F] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-[#F4FAF6] hover:text-[#045D2F]'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-[#F5B700]' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'identity' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card title="Informations personnelles (PRO-01 à PRO-04)" className="lg:col-span-7">
            <form onSubmit={handleSaveProfile} className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-fn" className="block text-xs font-semibold mb-1">{dict.auth.firstName}</label>
                  <input id="prof-fn" type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="prof-ln" className="block text-xs font-semibold mb-1">{dict.auth.lastName}</label>
                  <input id="prof-ln" type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} className={inputCls} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-inst" className="block text-xs font-semibold mb-1">Établissement</label>
                  <input id="prof-inst" type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Université / Entreprise" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="prof-city" className="block text-xs font-semibold mb-1">Ville</label>
                  <input id="prof-city" type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ouagadougou" className={inputCls} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-type" className="block text-xs font-semibold mb-1">{dict.auth.profileType}</label>
                  <select id="prof-type" value={profileType} onChange={(e) => setProfileType(e.target.value as ProfileType)} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm">
                    {Object.values(ProfileType).map((p) => (
                      <option key={p} value={p}>{dict.enums.profileType[p]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prof-lang" className="block text-xs font-semibold mb-1">Langue</label>
                  <select id="prof-lang" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)} className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm">
                    <option value={LanguageCode.FR}>Français</option>
                    <option value={LanguageCode.EN}>English</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="prof-bio" className="block text-xs font-semibold mb-1">Bio / Compétences</label>
                <textarea id="prof-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className={inputCls} />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={isPubliclyVisible} onChange={(e) => setIsPubliclyVisible(e.target.checked)} className="accent-[#045D2F]" />
                <span>{dict.extras.publicProfileVisible}</span>
              </label>
              <button type="submit" className="rounded-full bg-[#045D2F] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#034724] transition">
                {dict.common.save}
              </button>
            </form>

            {user.globalRole === GlobalRole.USER && (
              <div className="mt-6 border-t border-slate-100 pt-4 space-y-2.5 text-xs">
                <p className="font-bold text-[#0B1B2B]">Devenir Administrateur Client (§16.1 #6)</p>
                <p className="text-slate-600">
                  Permet de créer des organisations et des hackathons. Nécessite l’activation préalable du 2FA (RG04).
                </p>
                {!user.twoFactorEnabled ? (
                  <Link href="/2fa?mode=setup&redirect=/profile" className="inline-block rounded-full border border-[#045D2F]/30 bg-[#F4FAF6] px-4 py-2 font-bold text-[#045D2F] hover:bg-[#E7F5EC]">
                    Activer le 2FA maintenant
                  </Link>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      aria-label="Code 2FA pour promotion"
                      value={upgradeTotp}
                      onChange={(e) => setUpgradeTotp(e.target.value)}
                      placeholder="Code 2FA (6 chiffres)"
                      className="w-40 rounded-xl border border-slate-200 px-3 py-1.5 font-mono"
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
                      className="rounded-full bg-[#0B1B2B] px-4 py-1.5 font-semibold text-white hover:bg-[#172D44]"
                    >
                      Promouvoir en client_admin
                    </button>
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card title={dict.extras.participationHistoryTitle} className="lg:col-span-5">
            {history.length === 0 ? (
              <p className="text-sm text-slate-500">{dict.common.noData}</p>
            ) : (
              <ul className="space-y-3 text-xs">
                {history.map((item) => {
                  const tr =
                    item.hackathon.translations.find((t) => t.language.toLowerCase() === locale) ??
                    item.hackathon.translations[0];
                  return (
                    <li key={item.id} className="rounded-xl border border-slate-200 bg-[#FAFCFB] p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Link href={`/hackathons/${item.hackathon.slug}`} className="font-extrabold text-sm text-[#045D2F] hover:underline">
                          {tr?.title ?? item.hackathon.slug}
                        </Link>
                        <StatusBadge label={dict.enums.participationStatus[item.participation.status] ?? item.participation.status} tone="info" />
                      </div>
                      <p className="text-slate-600">
                        {item.participation.team.name} • {dict.enums.submissionStatus[item.participation.submissionStatus] ?? item.participation.submissionStatus}
                      </p>
                      {item.participation.laureates.length > 0 && (
                        <p className="font-bold text-[#926000]">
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
        </div>
      )}

      {activeTab === 'channels' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card title={dict.workspace.channelsTitle} className="lg:col-span-5">
            <div className="space-y-4 text-sm">
              <ul className="space-y-2">
                {channels.map((ch) => (
                  <li key={ch.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#FAFCFB] p-3 text-xs">
                    <div className="space-y-0.5">
                      <span className="font-extrabold text-[#0B1B2B]">{ch.channel}</span>
                      <p className="text-slate-600">
                        {ch.verifiedAt ? 'Vérifié' : 'En attente OTP'}
                        {ch.consentAt && !ch.consentRevokedAt ? ' • Consentement actif' : ''}
                      </p>
                    </div>
                    {ch.consentAt && !ch.consentRevokedAt && (
                      <button
                        type="button"
                        onClick={async () => {
                          await sdk.notifications.revokeConsent(ch.channel);
                          setFeedback({ kind: 'success', text: 'Consentement révoqué (RG46).' });
                        }}
                        className="font-semibold text-rose-700 hover:underline"
                      >
                        Révoquer
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="border-t border-slate-100 pt-3 space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  <select aria-label="Canal de notification" value={channelType} onChange={(e) => setChannelType(e.target.value as NotificationChannelType)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">
                    <option value={NotificationChannelType.SMS}>SMS</option>
                    <option value={NotificationChannelType.WHATSAPP}>WhatsApp</option>
                    <option value={NotificationChannelType.EMAIL}>Email</option>
                  </select>
                  <input type="text" aria-label="Identifiant du canal" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="+22670000000" className="flex-1 min-w-[140px] rounded-xl border border-slate-200 px-3 py-2 text-sm" />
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
                    className="rounded-full border border-[#045D2F]/30 bg-[#F4FAF6] px-4 py-2 text-xs font-bold text-[#045D2F] hover:bg-[#E7F5EC]"
                  >
                    OTP
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input type="text" aria-label="Code OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="Code OTP" className="w-28 rounded-xl border border-slate-200 px-3 py-1.5 text-sm" />
                  <label className="flex items-center gap-1.5 text-xs">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="accent-[#045D2F]" />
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
                    className="rounded-full bg-[#045D2F] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#034724]"
                  >
                    Valider
                  </button>
                </div>
              </div>
            </div>
          </Card>

          <Card title={dict.workspace.notificationMatrixTitle} className="lg:col-span-7">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-4 font-bold uppercase tracking-wider">Événement</th>
                    <th className="py-2.5 px-3 font-bold text-center uppercase tracking-wider">E-mail</th>
                    <th className="py-2.5 px-3 font-bold text-center uppercase tracking-wider">SMS</th>
                    <th className="py-2.5 px-3 font-bold text-center uppercase tracking-wider">WhatsApp</th>
                  </tr>
                </thead>
                <tbody>
                  {NOTIFICATION_EVENT_TYPES.map((evt) => (
                    <tr key={evt} className="border-b border-slate-100 last:border-0 hover:bg-[#F9FCFA]">
                      <td className="py-3 pr-4 font-semibold text-[#0B1B2B]">
                        {dict.enums.notificationEvents[evt] ?? evt}
                      </td>
                      {[
                        NotificationChannelType.EMAIL,
                        NotificationChannelType.SMS,
                        NotificationChannelType.WHATSAPP,
                      ].map((ch) => {
                        const label = `${dict.enums.notificationEvents[evt] ?? evt} - ${ch}`;
                        const enabled = isPrefEnabled(evt, ch);
                        return (
                          <td key={ch} className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              aria-label={label}
                              checked={enabled}
                              onChange={() => void handleTogglePreference(evt, ch)}
                              className="h-4 w-4 accent-[#045D2F] cursor-pointer"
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
        </div>
      )}

      {activeTab === 'alerts' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card title={dict.workspace.opportunityAlertsTitle} className="lg:col-span-7">
            <form onSubmit={handleSaveOpportunities} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Thèmes suivis (séparés par virgule)</label>
                <input type="text" aria-label="Thèmes d'alerte" value={themesText} onChange={(e) => setThemesText(e.target.value)} placeholder="Agritech, FinTech, IA" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Villes cibles (séparées par virgule)</label>
                <input type="text" aria-label="Villes d'alerte" value={citiesText} onChange={(e) => setCitiesText(e.target.value)} placeholder="Ouagadougou, Bobo-Dioulasso" className={inputCls} />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#0B1B2B]">
                <input type="checkbox" checked={alertActive} onChange={(e) => setAlertActive(e.target.checked)} className="h-4 w-4 accent-[#045D2F]" />
                <span>Recevoir des alertes de nouveaux hackathons correspondants</span>
              </label>
              <button type="submit" className="rounded-full bg-[#045D2F] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#034724]">
                {dict.common.save}
              </button>
            </form>
          </Card>

          <Card title="Aperçu de votre veille active" className="lg:col-span-5">
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-600">Statut de veille</span>
                <StatusBadge label={alertActive ? 'Alertes actives' : 'En pause'} tone={alertActive ? 'success' : 'neutral'} />
              </div>
              <div>
                <p className="font-bold text-slate-600 mb-1.5">Thèmes sélectionnés</p>
                <div className="flex flex-wrap gap-1.5">
                  {previewThemes.map((t) => (
                    <span key={t} className="rounded-full bg-[#E7F5EC] px-3 py-1 font-bold text-[#045D2F]">{t}</span>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-bold text-slate-600 mb-1.5">Villes surveillées</p>
                <div className="flex flex-wrap gap-1.5">
                  {previewCities.map((c) => (
                    <span key={c} className="rounded-full bg-[#FEF3D9] px-3 py-1 font-bold text-[#926000]">{c}</span>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="grid gap-6 lg:grid-cols-2">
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
                className="space-y-2.5"
              >
                <p className="font-bold text-[#0B1B2B]">{dict.extras.changePasswordBtn}</p>
                <input type="password" required value={pwdCurrent} onChange={(e) => setPwdCurrent(e.target.value)} placeholder="Mot de passe actuel" className={inputCls} />
                <input type="password" required minLength={8} value={pwdNew} onChange={(e) => setPwdNew(e.target.value)} placeholder="Nouveau mot de passe (min. 8 car.)" className={inputCls} />
                {user.twoFactorEnabled && (
                  <input type="text" maxLength={6} value={pwdTotp} onChange={(e) => setPwdTotp(e.target.value)} placeholder="Code 2FA (6 chiffres)" className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono" />
                )}
                <button type="submit" className="rounded-full bg-[#0B1B2B] px-5 py-2 font-bold text-white hover:bg-[#172D44]">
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
                className="space-y-2.5 border-t border-slate-100 pt-4"
              >
                <p className="font-bold text-[#0B1B2B]">{dict.extras.changeEmailBtn}</p>
                <input type="email" required value={emailNew} onChange={(e) => setEmailNew(e.target.value)} placeholder="Nouvelle adresse e-mail" className={inputCls} />
                <input type="password" value={emailStepUpPwd} onChange={(e) => setEmailStepUpPwd(e.target.value)} placeholder="Confirmation mot de passe actuel" className={inputCls} />
                {user.twoFactorEnabled && (
                  <input type="text" maxLength={6} value={emailStepUpTotp} onChange={(e) => setEmailStepUpTotp(e.target.value)} placeholder="Ou code 2FA (6 chiffres)" className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono" />
                )}
                <button type="submit" className="rounded-full border border-slate-300 px-5 py-2 font-semibold hover:bg-slate-50">
                  {dict.extras.changeEmailBtn}
                </button>
              </form>
            </div>
          </Card>

          <Card title={dict.auth.sessionsTitle}>
            <div className="space-y-3 text-xs">
              <button
                type="button"
                onClick={async () => {
                  await sdk.auth.revokeAllSessions();
                  await logout();
                }}
                className="rounded-full border border-rose-300 px-4 py-1.5 font-semibold text-rose-700 hover:bg-rose-50"
              >
                {dict.auth.revokeAllSessions}
              </button>
              <ul className="space-y-2">
                {sessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#FAFCFB] p-3">
                    <div>
                      <p className="font-semibold text-[#0B1B2B]">{s.ipAddress ?? 'IP inconnue'}</p>
                      <p className="text-slate-500">{formatOuagadougouDate(s.createdAt, locale)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await sdk.auth.revokeSession(s.id);
                        setSessions((prev) => prev.filter((x) => x.id !== s.id));
                      }}
                      className="font-semibold text-rose-700 hover:underline"
                    >
                      {dict.auth.revokeSession}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="border-t border-slate-100 pt-4">
                {!confirmAnonymize ? (
                  <button type="button" onClick={() => setConfirmAnonymize(true)} className="font-semibold text-rose-700 hover:underline">
                    Anonymiser définitivement mon compte (Loi CIL / AUT-13)
                  </button>
                ) : (
                  <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                    <p className="font-semibold text-rose-900">Confirmation renforcée (§7.4) :</p>
                    <input
                      type="password"
                      aria-label="Mot de passe actuel"
                      value={anonymizePassword}
                      onChange={(e) => setAnonymizePassword(e.target.value)}
                      placeholder="Mot de passe actuel"
                      className="w-full rounded-xl border border-rose-200 bg-white px-3 py-1.5"
                    />
                    {user.twoFactorEnabled && (
                      <input
                        type="text"
                        maxLength={6}
                        aria-label="Code 2FA anonymisation"
                        value={anonymizeTotp}
                        onChange={(e) => setAnonymizeTotp(e.target.value)}
                        placeholder="Ou code 2FA (6 chiffres)"
                        className="w-full rounded-xl border border-rose-200 bg-white px-3 py-1.5 font-mono"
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
                        className="rounded-full bg-rose-700 px-4 py-1.5 font-semibold text-white hover:bg-rose-800"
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
        </div>
      )}
    </div>
  );
}

