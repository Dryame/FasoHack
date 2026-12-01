'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { TeamInvitationItem, TeamSummary } from '@fasohack/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner } from '../../components/ui/primitives';

export default function TeamsPage() {
  const { dict, user } = useApp();
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [invitations, setInvitations] = useState<Record<string, TeamInvitationItem[]>>({});
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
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
      await sdk.teams.create({ name, description: description || undefined, isPublic: true });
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
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      <Card title={dict.workspace.createTeam}>
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-3 text-sm">
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de l'équipe" className="rounded-md border px-3 py-2" />
          <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description / compétences" className="rounded-md border px-3 py-2" />
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
            <Plus className="h-4 w-4" />
            {dict.common.create}
          </button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {teams.map((t) => (
          <Card key={t.id} title={t.name} subtitle={t.description ?? undefined}>
            <div className="space-y-3 text-xs">
              {t.members && (
                <div>
                  <p className="font-semibold text-slate-700 mb-1">Membres ({t.members.length}) :</p>
                  <ul className="space-y-1">
                    {t.members.map((m) => (
                      <li key={m.id} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                        <span>
                          {m.user ? `${m.user.firstName} ${m.user.lastName}` : m.userId} ({m.contextualRole?.code ?? m.status})
                        </span>
                        {m.userId !== user.id && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await sdk.teams.transferOwnership(t.id, m.userId);
                                await loadTeams();
                              }}
                              className="text-emerald-700 underline"
                            >
                              Transférer propriété
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await sdk.teams.removeMember(t.id, m.userId);
                                await loadTeams();
                              }}
                              className="text-rose-700 underline"
                            >
                              Retirer
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2 border-t">
                <button type="button" onClick={() => handleCreateInvite(t.id)} className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white">
                  Générer lien d’invitation
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await sdk.teams.leave(t.id);
                    await loadTeams();
                  }}
                  className="rounded border border-slate-300 px-3 py-1.5 font-semibold"
                >
                  Quitter
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await sdk.teams.remove(t.id);
                    await loadTeams();
                  }}
                  className="inline-flex items-center gap-1 rounded border border-rose-300 px-3 py-1.5 font-semibold text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {dict.common.delete}
                </button>
              </div>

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
