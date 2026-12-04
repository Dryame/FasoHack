'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatOuagadougouDate } from '@fasohack/i18n';
import { TEAM_PERMISSIONS, TeamInvitationItem, TeamSummary, sanitizePlainText } from '@fasohack/shared';
import {
  ArrowRight,
  Calendar,
  Check,
  Copy,
  Crown,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { FeedbackBanner, StatusBadge } from '../../components/ui/primitives';

export default function TeamsPage() {
  const { locale, dict, user } = useApp();
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [invitations, setInvitations] = useState<Record<string, TeamInvitationItem[]>>({});
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [search, setSearch] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'ALL' | 'PUBLIC' | 'PRIVATE'>('ALL');
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [permEditorKey, setPermEditorKey] = useState<string | null>(null);
  const [memberPerms, setMemberPerms] = useState<string[]>([]);
  const [promoteAdmin, setPromoteAdmin] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleteSecret, setDeleteSecret] = useState('');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadTeams = useCallback(async () => {
    try {
      const list = await sdk.teams.listMine();
      setTeams(list);
    } catch {
      setTeams([]);
    }
  }, []);

  useEffect(() => {
    if (user) void loadTeams();
  }, [user, loadTeams]);

  const filteredTeams = useMemo(() => {
    return teams.filter((t) => {
      const matchesQuery =
        !search.trim() ||
        t.name.toLowerCase().includes(search.toLowerCase()) ||
        (t.description ?? '').toLowerCase().includes(search.toLowerCase());
      const matchesVis =
        visibilityFilter === 'ALL' ||
        (visibilityFilter === 'PUBLIC' && t.isPublic) ||
        (visibilityFilter === 'PRIVATE' && !t.isPublic);
      return matchesQuery && matchesVis;
    });
  }, [teams, search, visibilityFilter]);

  const totalMembersCount = useMemo(
    () => teams.reduce((acc, t) => acc + (t.members?.length ?? 1), 0),
    [teams],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await sdk.teams.create({
        name: sanitizePlainText(name),
        description: sanitizePlainText(description) || undefined,
        isPublic: true,
      });
      setName('');
      setDescription('');
      setShowCreateForm(false);
      await loadTeams();
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleCreateInvite = async (teamId: string) => {
    try {
      const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
      await sdk.teams.createInvitation(teamId, { maxUses: 5, expiresAt });
      const list = await sdk.teams.listInvitations(teamId);
      setInvitations((prev) => ({ ...prev, [teamId]: list }));
      setExpandedTeamId(teamId);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  if (!user) return <p className="p-8 text-sm text-slate-500">{dict.common.loading}</p>;

  return (
    <div className="flex-1 w-full grid lg:grid-cols-[290px_1fr] xl:grid-cols-[310px_1fr]">
      <aside className="bg-gradient-to-b from-[#023B1E] via-[#045D2F] to-[#022E17] px-7 py-8 lg:py-10 text-white flex flex-col justify-between">
        <div className="space-y-6">
          <div className="inline-flex rounded-xl bg-white px-3 py-1.5 shadow-sm">
            <img src="/images/logo.png" alt="FasoHack" className="h-8 w-auto object-contain" />
          </div>
          <div className="space-y-3">
            <h2 className="text-2xl font-black leading-snug">
              Ensemble, construisons la souveraineté numérique{' '}
              <span className="text-[#F5B700]">au Burkina Faso.</span>
            </h2>
            <div className="h-1 w-12 rounded-full bg-[#F5B700]" />
            <p className="text-xs font-medium text-emerald-100/85">
              Hackathon • Innovation • Impact
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <p className="text-[10px] font-bold uppercase text-emerald-200">Équipes</p>
              <p className="text-2xl font-black text-white">{teams.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <p className="text-[10px] font-bold uppercase text-emerald-200">Membres</p>
              <p className="text-2xl font-black text-[#F5B700]">{totalMembersCount}</p>
            </div>
          </div>
        </div>

        <p className="mt-8 pt-6 border-t border-white/10 text-xs text-emerald-100/75">
          {dict.workspace.rg65Notice}
        </p>
      </aside>

      <div className="bg-[#EAF4EE] px-4 py-6 sm:px-8 lg:px-10 lg:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#045D2F] text-[#F5B700] shadow-sm">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-[#0B1B2B]">{dict.workspace.teamsTitle}</h1>
              <p className="text-sm text-slate-600">
                Gérez vos équipes, invitez vos coéquipiers et répartissez les rôles de projet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-5 py-2.5 text-xs font-extrabold text-[#0B1B2B] hover:bg-[#E2A900] transition shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>{dict.workspace.createTeam}</span>
          </button>
        </div>

        {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

        <div className="rounded-2xl border border-emerald-950/15 bg-white p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher une équipe par nom ou description..."
                className="w-full rounded-full border border-slate-200 bg-[#FAFCFB] pl-10 pr-4 py-2 text-sm focus:bg-white"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filtrer les équipes"
                value={visibilityFilter}
                onChange={(e) => setVisibilityFilter(e.target.value as 'ALL' | 'PUBLIC' | 'PRIVATE')}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Tous les statuts</option>
                <option value="PUBLIC">Équipes publiques</option>
                <option value="PRIVATE">Équipes privées</option>
              </select>
            </div>
          </div>

          {showCreateForm && (
            <form onSubmit={handleCreate} className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 text-sm">
              <input
                type="text"
                required
                aria-label="Nom de l'équipe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nom de l'équipe"
                className="rounded-xl border border-slate-300 px-3.5 py-2"
              />
              <input
                type="text"
                aria-label="Description équipe"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description / compétences recherchées"
                className="rounded-xl border border-slate-300 px-3.5 py-2"
              />
              <button
                type="submit"
                className="rounded-full bg-[#045D2F] px-5 py-2 font-bold text-white hover:bg-[#034724]"
              >
                {dict.common.save}
              </button>
            </form>
          )}
        </div>

        {filteredTeams.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600 space-y-2">
            <Users className="h-8 w-8 mx-auto text-[#045D2F]" />
            <p className="font-bold text-[#0B1B2B]">{dict.common.noData}</p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {filteredTeams.map((t, idx) => {
              const memberCount = t.members?.length ?? 1;
              const isExpanded = expandedTeamId === t.id;
              const initials =
                t.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() ?? '')
                  .join('') || 'FH';

              return (
                <article
                  key={t.id}
                  className="rounded-2xl border border-emerald-950/15 bg-white shadow-[0_10px_28px_rgba(4,93,47,0.08)] overflow-hidden flex flex-col justify-between"
                >
                  {/* Header émeraude épuré */}
                  <div className="bg-gradient-to-r from-[#023B1E] to-[#045D2F] px-5 py-4 text-white flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-11 w-11 shrink-0 rounded-xl flex items-center justify-center text-sm font-black ${
                          idx % 2 === 0 ? 'bg-[#F5B700] text-[#0B1B2B]' : 'bg-white text-[#045D2F]'
                        }`}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-black truncate">{t.name}</h3>
                        <p className="text-[11px] text-emerald-100/85 truncate">
                          {t.description || 'Innovation & collaboration FasoHack'}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      label={t.isPublic ? 'Publique' : 'Privée'}
                      tone={t.isPublic ? 'success' : 'neutral'}
                    />
                  </div>

                  <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                    {/* Aperçu membres en direct */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <Users className="h-3.5 w-3.5 text-[#045D2F]" />
                          {memberCount} membre{memberCount > 1 ? 's' : ''}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#045D2F]" />
                          {formatOuagadougouDate(t.createdAt, locale)}
                        </span>
                      </div>

                      {t.members && t.members.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {t.members.slice(0, 4).map((m) => {
                            const fullName = m.user ? `${m.user.firstName} ${m.user.lastName}` : m.userId.slice(0, 8);
                            const isOwner = m.contextualRole?.code === 'OWNER' || m.contextualRole?.code === 'TEAM_ADMIN';
                            return (
                              <span
                                key={m.id}
                                className="inline-flex items-center gap-1 rounded-full border border-[#CBE4D4] bg-[#F4FAF6] px-2.5 py-1 text-[11px] font-semibold text-[#0B1B2B]"
                              >
                                {isOwner && <Crown className="h-3 w-3 text-[#F5B700]" />}
                                <span className="truncate max-w-[130px]">{fullName}</span>
                              </span>
                            );
                          })}
                          {t.members.length > 4 && (
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                              +{t.members.length - 4}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {editingTeamId === t.id && (
                      <div className="rounded-xl border bg-[#F4FAF6] p-3 space-y-2 text-xs">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Nouveau nom"
                          className="w-full rounded-lg border bg-white px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Nouvelle description"
                          className="w-full rounded-lg border bg-white px-2.5 py-1.5"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await sdk.teams.update(t.id, {
                                  name: sanitizePlainText(editName),
                                  description: sanitizePlainText(editDesc) || undefined,
                                });
                                setEditingTeamId(null);
                                await loadTeams();
                                setFeedback({ kind: 'success', text: dict.common.savedSuccess });
                              } catch (err) {
                                setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                              }
                            }}
                            className="rounded-full bg-[#045D2F] px-3 py-1 font-semibold text-white"
                          >
                            {dict.common.save}
                          </button>
                          <button type="button" onClick={() => setEditingTeamId(null)} className="underline">
                            {dict.common.cancel}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setExpandedTeamId(isExpanded ? null : t.id)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0B1B2B] px-4 py-2 text-xs font-bold text-white hover:bg-[#172D44] transition"
                      >
                        <span>{isExpanded ? 'Fermer gestion' : 'Gérer & Inviter'}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Inviter"
                          onClick={() => void handleCreateInvite(t.id)}
                          className="rounded-xl border border-[#BDE3CB] bg-[#F4FAF6] p-2 text-[#045D2F] hover:bg-[#E7F5EC]"
                        >
                          <UserPlus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={dict.common.edit}
                          onClick={() => {
                            setEditingTeamId(t.id);
                            setEditName(t.name);
                            setEditDesc(t.description ?? '');
                          }}
                          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={dict.common.delete}
                          onClick={() => {
                            setDeleteTargetId(deleteTargetId === t.id ? null : t.id);
                            setDeleteSecret('');
                          }}
                          className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {deleteTargetId === t.id && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-2 text-xs">
                        <p className="font-semibold text-rose-900">
                          Confirmation renforcée (§7.4) — mot de passe ou code 2FA :
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="password"
                            value={deleteSecret}
                            onChange={(e) => setDeleteSecret(e.target.value)}
                            placeholder="Mot de passe ou 6 chiffres 2FA"
                            className="flex-1 rounded-lg border bg-white px-2.5 py-1"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const isTotp = /^\d{6}$/.test(deleteSecret.trim());
                                await sdk.teams.remove(
                                  t.id,
                                  isTotp ? { totpCode: deleteSecret.trim() } : { currentPassword: deleteSecret },
                                );
                                setDeleteTargetId(null);
                                await loadTeams();
                              } catch (err) {
                                setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                              }
                            }}
                            className="rounded-full bg-rose-700 px-3 py-1 font-semibold text-white"
                          >
                            {dict.common.confirm}
                          </button>
                        </div>
                      </div>
                    )}

                    {isExpanded && (
                      <div className="rounded-xl border border-slate-200 bg-[#FAFCFB] p-3.5 space-y-3 text-xs">
                        {t.members && (
                          <div>
                            <p className="font-bold text-[#0B1B2B] mb-1.5">Membres ({t.members.length}) :</p>
                            <ul className="space-y-1.5">
                              {t.members.map((m) => {
                                const key = `${t.id}:${m.id}`;
                                return (
                                  <li key={m.id} className="rounded-lg bg-white border border-slate-100 px-2.5 py-2 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-semibold">
                                        {m.user ? `${m.user.firstName} ${m.user.lastName}` : m.userId} (
                                        {m.contextualRole?.code ?? m.status})
                                      </span>
                                      {m.userId !== user.id && (
                                        <div className="flex flex-wrap gap-2">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setPermEditorKey(permEditorKey === key ? null : key);
                                              setMemberPerms(['project.manage', 'submission.create']);
                                              setPromoteAdmin(m.contextualRole?.code === 'TEAM_ADMIN');
                                            }}
                                            className="inline-flex items-center gap-1 text-slate-800 underline"
                                          >
                                            <Shield className="h-3 w-3" />
                                            Permissions
                                          </button>
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              try {
                                                await sdk.teams.transferOwnership(t.id, m.userId);
                                                await loadTeams();
                                                setFeedback({ kind: 'success', text: 'Propriété transférée (RG72).' });
                                              } catch (err) {
                                                setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                                              }
                                            }}
                                            className="text-[#045D2F] underline"
                                          >
                                            Transférer propriété
                                          </button>
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              try {
                                                await sdk.teams.removeMember(t.id, m.userId);
                                                await loadTeams();
                                              } catch (err) {
                                                setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                                              }
                                            }}
                                            className="text-rose-700 underline"
                                          >
                                            Retirer
                                          </button>
                                        </div>
                                      )}
                                    </div>

                                    {permEditorKey === key && (
                                      <div className="rounded-lg border bg-[#F4FAF6] p-2.5 space-y-2">
                                        <label className="flex items-center gap-1.5 font-semibold">
                                          <input
                                            type="checkbox"
                                            checked={promoteAdmin}
                                            onChange={(e) => setPromoteAdmin(e.target.checked)}
                                          />
                                          <span>Rôle TEAM_ADMIN (RG21)</span>
                                        </label>
                                        <div className="flex flex-wrap gap-2">
                                          {TEAM_PERMISSIONS.map((code) => (
                                            <label key={code} className="flex items-center gap-1">
                                              <input
                                                type="checkbox"
                                                checked={memberPerms.includes(code)}
                                                onChange={(e) =>
                                                  setMemberPerms((prev) =>
                                                    e.target.checked ? [...prev, code] : prev.filter((x) => x !== code),
                                                  )
                                                }
                                              />
                                              <span>{dict.enums.permissionLabels[code] ?? code}</span>
                                            </label>
                                          ))}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await sdk.teams.updateMemberPermissions(t.id, m.id, {
                                                promoteToAdmin: promoteAdmin,
                                                permissionCodes: memberPerms,
                                              });
                                              setPermEditorKey(null);
                                              await loadTeams();
                                              setFeedback({ kind: 'success', text: 'Permissions mises à jour (RG65).' });
                                            } catch (err) {
                                              setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                                            }
                                          }}
                                          className="rounded-full bg-[#045D2F] px-3 py-1 font-semibold text-white"
                                        >
                                          {dict.common.save}
                                        </button>
                                      </div>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                          <button
                            type="button"
                            onClick={() => handleCreateInvite(t.id)}
                            className="rounded-full bg-[#045D2F] px-3.5 py-1.5 font-semibold text-white"
                          >
                            Générer lien d’invitation
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await sdk.teams.leave(t.id);
                                await loadTeams();
                              } catch (err) {
                                setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                              }
                            }}
                            className="rounded-full border border-slate-300 bg-white px-3.5 py-1.5 font-semibold"
                          >
                            Quitter l’équipe
                          </button>
                        </div>

                        {invitations[t.id] && invitations[t.id].length > 0 && (
                          <div className="rounded-lg border border-[#BDE4CC] bg-[#EAF7EF] p-2.5 space-y-1.5">
                            {invitations[t.id].map((inv) => {
                              const inviteUrl =
                                typeof window !== 'undefined'
                                  ? `${window.location.origin}/invitations/${inv.token}`
                                  : `/invitations/${inv.token}`;
                              return (
                                <div key={inv.id} className="flex items-center justify-between gap-2">
                                  <code className="truncate font-mono text-[11px]">/invitations/{inv.token}</code>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (navigator.clipboard) {
                                          void navigator.clipboard.writeText(inviteUrl);
                                          setCopiedToken(inv.id);
                                          window.setTimeout(() => setCopiedToken(null), 1500);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 font-semibold text-[#045D2F] border border-[#BDE4CC]"
                                    >
                                      {copiedToken === inv.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                      <span>{copiedToken === inv.id ? 'Copié' : 'Copier'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await sdk.teams.revokeInvitation(t.id, inv.id);
                                        const updated = await sdk.teams.listInvitations(t.id);
                                        setInvitations((prev) => ({ ...prev, [t.id]: updated }));
                                      }}
                                      className="text-rose-700 underline"
                                    >
                                      Révoquer
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

