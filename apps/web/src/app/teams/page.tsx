'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatOuagadougouDate } from '@fasohack/i18n';
import { TEAM_PERMISSIONS, TeamInvitationItem, TeamSummary, sanitizePlainText } from '@fasohack/shared';
import {
  ArrowRight,
  Calendar,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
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

  if (!user) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  return (
    <div className="overflow-hidden rounded-3xl border border-emerald-950/10 bg-white shadow-[0_14px_40px_rgba(4,93,47,0.07)] grid lg:grid-cols-[260px_1fr]">
      {/* Colonne latérale vert profond fidèle à equipe.png */}
      <aside className="relative flex flex-col justify-between bg-gradient-to-b from-[#024B27] via-[#045D2F] to-[#02351B] p-7 text-white overflow-hidden">
        <div className="fh-dot-grid absolute inset-0 opacity-35 pointer-events-none" />
        <div className="relative z-10 space-y-6">
          <div className="inline-flex rounded-xl bg-white px-3 py-1.5 shadow-sm">
            <img src="/images/logo.png" alt="FasoHack" className="h-7 w-auto object-contain" />
          </div>

          <div className="space-y-3 pt-4">
            <h2 className="text-2xl font-extrabold leading-snug">
              Ensemble, construisons la souveraineté numérique{' '}
              <span className="text-[#F5B700]">au Burkina Faso.</span>
            </h2>
            <div className="h-1 w-12 rounded-full bg-[#F5B700]" />
            <p className="text-xs font-medium text-emerald-100/85">
              Hackathon • Innovation • Impact
            </p>
          </div>
        </div>

        <svg
          aria-hidden="true"
          viewBox="0 0 260 90"
          className="pointer-events-none relative z-10 mt-10 w-full h-16"
          preserveAspectRatio="none"
        >
          <path d="M0 90 C 90 90, 170 20, 260 15 L260 90 Z" fill="#F5B700" opacity="0.9" />
          <path d="M80 90 C 145 90, 200 45, 260 40 L260 90 Z" fill="#0B7A40" opacity="0.6" />
        </svg>
      </aside>

      {/* Contenu principal Mes équipes */}
      <div className="bg-[#F7FBF9] p-6 sm:p-8 space-y-6 fh-dot-grid-light">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#DDF2E5] border border-[#BDE4CC] text-[#045D2F] shadow-sm">
            <Users className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#0B1B2B]">{dict.workspace.teamsTitle}</h1>
            <p className="text-sm text-slate-600">
              Gérez vos équipes et participez ensemble aux hackathons.{' '}
              <span className="text-xs text-slate-500">({dict.workspace.rg65Notice})</span>
            </p>
          </div>
        </div>

        {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

        {/* Barre Créer / Rechercher / Filtrer */}
        <div className="rounded-2xl border border-emerald-950/10 bg-white p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                aria-label={dict.workspace.createTeam}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#045D2F] text-white hover:bg-[#034724] transition shadow-sm"
              >
                <Plus className="h-5 w-5" />
              </button>
              <div>
                <p className="text-sm font-bold text-[#0B1B2B]">{dict.workspace.createTeam}</p>
                <p className="text-xs text-slate-600">Formez votre équipe pour relever de nouveaux défis.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher une équipe..."
                  className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm"
                />
              </div>
              <select
                aria-label="Filtrer les équipes"
                value={visibilityFilter}
                onChange={(e) => setVisibilityFilter(e.target.value as 'ALL' | 'PUBLIC' | 'PRIVATE')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="ALL">Tous les statuts</option>
                <option value="PUBLIC">Équipes publiques</option>
                <option value="PRIVATE">Équipes privées</option>
              </select>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#045D2F] px-4 py-2 text-xs font-bold text-white hover:bg-[#034724] transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{dict.common.create}</span>
              </button>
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
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="text"
                aria-label="Description équipe"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description / compétences"
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#045D2F] px-4 py-2 font-semibold text-white hover:bg-[#034724]"
              >
                {dict.common.save}
              </button>
            </form>
          )}
        </div>

        {/* Grille 2 colonnes fidèle à equipe.png */}
        {filteredTeams.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            {dict.common.noData}
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {filteredTeams.map((t, idx) => {
              const memberCount = t.members?.length ?? 1;
              const isExpanded = expandedTeamId === t.id;
              const initials = t.name
                .split(/s+/)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() ?? '')
                .join('') || 'FH';

              return (
                <article
                  key={t.id}
                  className="rounded-2xl border border-emerald-950/10 bg-white p-5 shadow-[0_6px_22px_rgba(4,93,47,0.05)] space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge
                      label={t.isPublic ? 'Équipe publique' : 'Équipe active'}
                      tone={idx % 2 === 0 ? 'success' : 'info'}
                    />
                    <span className="text-xs font-medium text-slate-600">
                      Membre(s) <strong className="text-[#0B1B2B]">{memberCount}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div
                      className={`h-16 w-16 shrink-0 rounded-full flex items-center justify-center text-lg font-extrabold ${
                        idx % 2 === 0
                          ? 'bg-gradient-to-br from-[#DDF2E5] to-[#BCE4CD] text-[#045D2F]'
                          : 'bg-gradient-to-br from-[#D9ECFF] to-[#B7DAFF] text-[#0E56A8]'
                      }`}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-extrabold text-[#0B1B2B] truncate">{t.name}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {t.description || 'Innovation & collaboration FasoHack'}
                      </p>
                    </div>
                  </div>

                  <p className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-[#045D2F]" />
                    <span>Créée le {formatOuagadougouDate(t.createdAt, locale)}</span>
                  </p>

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

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setExpandedTeamId(isExpanded ? null : t.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0B1B2B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172D44] transition"
                    >
                      <span>{isExpanded ? 'Masquer détails' : 'Voir détails'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    <div className="flex items-center gap-2">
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
                                isTotp
                                  ? { totpCode: deleteSecret.trim() }
                                  : { currentPassword: deleteSecret },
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
                          <p className="font-bold text-slate-800 mb-1.5">Membres ({t.members.length}) :</p>
                          <ul className="space-y-1.5">
                            {t.members.map((m) => {
                              const key = `${t.id}:${m.id}`;
                              return (
                                <li key={m.id} className="rounded-lg bg-white border border-slate-100 px-2.5 py-2 space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-medium">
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
                        <div className="rounded-lg border border-[#BDE4CC] bg-[#EAF7EF] p-2.5 space-y-1">
                          {invitations[t.id].map((inv) => (
                            <div key={inv.id} className="flex items-center justify-between gap-2">
                              <code className="truncate font-mono">/invitations/{inv.token}</code>
                              <button
                                type="button"
                                onClick={async () => {
                                  await sdk.teams.revokeInvitation(t.id, inv.id);
                                  const updated = await sdk.teams.listInvitations(t.id);
                                  setInvitations((prev) => ({ ...prev, [t.id]: updated }));
                                }}
                                className="text-rose-700 underline shrink-0"
                              >
                                Révoquer
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
