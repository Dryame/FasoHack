'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { TEAM_PERMISSIONS, TeamInvitationItem, TeamSummary, sanitizePlainText } from '@fasohack/shared';
import { Pencil, Plus, Shield, Trash2 } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner } from '../../components/ui/primitives';

export default function TeamsPage() {
  const { dict, user } = useApp();
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [invitations, setInvitations] = useState<Record<string, TeamInvitationItem[]>>({});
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
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  if (!user) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{dict.workspace.teamsTitle}</h1>
      <p className="text-xs text-slate-600">{dict.workspace.rg65Notice}</p>
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      <Card title={dict.workspace.createTeam}>
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-3 text-sm">
          <input type="text" required aria-label="Nom de l'équipe" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de l'équipe" className="rounded-md border px-3 py-2" />
          <input type="text" aria-label="Description équipe" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description / compétences" className="rounded-md border px-3 py-2" />
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {dict.common.create}
          </button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {teams.map((t) => (
          <Card key={t.id} title={t.name} subtitle={t.description ?? undefined}>
            <div className="space-y-3 text-xs">
              {editingTeamId === t.id && (
                <div className="rounded border bg-slate-50 p-2.5 space-y-2">
                  <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Nouveau nom" className="w-full rounded border bg-white px-2 py-1" />
                  <input type="text" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="Nouvelle description" className="w-full rounded border bg-white px-2 py-1" />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await sdk.teams.update(t.id, { name: sanitizePlainText(editName), description: sanitizePlainText(editDesc) || undefined });
                          setEditingTeamId(null);
                          await loadTeams();
                          setFeedback({ kind: 'success', text: dict.common.savedSuccess });
                        } catch (err) {
                          setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                        }
                      }}
                      className="rounded bg-emerald-700 px-3 py-1 font-semibold text-white"
                    >
                      {dict.common.save}
                    </button>
                    <button type="button" onClick={() => setEditingTeamId(null)} className="underline">{dict.common.cancel}</button>
                  </div>
                </div>
              )}

              {t.members && (
                <div>
                  <p className="font-semibold text-slate-700 mb-1">Membres ({t.members.length}) :</p>
                  <ul className="space-y-1.5">
                    {t.members.map((m) => {
                      const key = `${t.id}:${m.id}`;
                      return (
                        <li key={m.id} className="rounded bg-slate-50 px-2.5 py-1.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              {m.user ? `${m.user.firstName} ${m.user.lastName}` : m.userId} ({m.contextualRole?.code ?? m.status})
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
                                  <Shield className="h-3 w-3" aria-hidden="true" />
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
                                  className="text-emerald-700 underline"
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
                            <div className="rounded border bg-white p-2 space-y-2">
                              <label className="flex items-center gap-1.5 font-semibold">
                                <input type="checkbox" checked={promoteAdmin} onChange={(e) => setPromoteAdmin(e.target.checked)} />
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
                                className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white"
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

              <div className="flex flex-wrap gap-2 pt-2 border-t">
                <button type="button" onClick={() => handleCreateInvite(t.id)} className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white">
                  Générer lien d’invitation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTeamId(t.id);
                    setEditName(t.name);
                    setEditDesc(t.description ?? '');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 px-3 py-1.5 font-semibold"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  {dict.common.edit}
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
                  className="rounded border border-slate-300 px-3 py-1.5 font-semibold"
                >
                  Quitter
                </button>
                <button
                  type="button"
                  onClick={() => { setDeleteTargetId(t.id); setDeleteSecret(''); }}
                  className="inline-flex items-center gap-1 rounded border border-rose-300 px-3 py-1.5 font-semibold text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {dict.common.delete}
                </button>
              </div>

              {deleteTargetId === t.id && (
                <div className="rounded border border-rose-200 bg-rose-50 p-2.5 space-y-2">
                  <p className="font-semibold text-rose-900">Confirmation renforcée (§7.4) — mot de passe ou code 2FA :</p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={deleteSecret}
                      onChange={(e) => setDeleteSecret(e.target.value)}
                      placeholder="Mot de passe ou 6 chiffres 2FA"
                      className="flex-1 rounded border bg-white px-2 py-1"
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
                      className="rounded bg-rose-700 px-3 py-1 font-semibold text-white"
                    >
                      {dict.common.confirm}
                    </button>
                  </div>
                </div>
              )}

              {invitations[t.id] && invitations[t.id].length > 0 && (
                <div className="rounded border border-emerald-200 bg-emerald-50 p-2 space-y-1">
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
          </Card>
        ))}
      </div>
    </div>
  );
}
