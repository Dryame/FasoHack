'use client';

import React, { useEffect, useState } from 'react';
import { HackathonPublicSummary, HackathonStatus, ProjectItem, SubmissionItem } from '@fasohack/shared';
import { Award, CheckCircle2, ClipboardList, ExternalLink, Scale, ShieldCheck } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge, WorkspaceBanner } from '../../components/ui/primitives';

export default function JuryPage() {
  const { dict, user } = useApp();
  const [hackathonId, setHackathonId] = useState('');
  const [availableHackathons, setAvailableHackathons] = useState<HackathonPublicSummary[]>([]);
  const [items, setItems] = useState<Array<{ participationId: string; submission: SubmissionItem; project: ProjectItem }>>([]);
  const [criterionId, setCriterionId] = useState('');
  const [score, setScore] = useState(8);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void sdk.hackathons
      .listDirectory({ status: HackathonStatus.EVALUATION, limit: 12 })
      .then((res) => setAvailableHackathons(res.items))
      .catch(() => setAvailableHackathons([]));
  }, []);

  const loadById = async (targetId: string) => {
    if (!targetId.trim()) return;
    setHackathonId(targetId.trim());
    setFeedback(null);
    setLoading(true);
    try {
      const data = await sdk.evaluation.getJurySubmissions(targetId.trim());
      setItems(data);
    } catch (err) {
      setItems([]);
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    } finally {
      setLoading(false);
    }
  };

  const loadAssigned = async (e: React.FormEvent) => {
    e.preventDefault();
    await loadById(hackathonId);
  };

  const handleScore = async (submissionId: string, finalize: boolean) => {
    setFeedback(null);
    try {
      await sdk.evaluation.submitScore(hackathonId.trim(), submissionId, {
        criterionId: criterionId.trim(),
        score: Math.trunc(Number(score)),
        comment: comment || undefined,
        finalize,
      });
      setFeedback({ kind: 'success', text: finalize ? 'Note finalisée et scellée (RG41).' : 'Brouillon enregistré.' });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  if (!user) return <p className="text-sm text-slate-500">{dict.common.loading}</p>;

  return (
    <div className="w-full space-y-6">
      <WorkspaceBanner
        eyebrow="Délibération & Évaluation Confidentielle (RG41 / RG75)"
        title={dict.workspace.juryWorkspaceTitle}
        subtitle="Sélectionnez un hackathon en phase d’évaluation, examinez les livrables assignés et attribuez vos notes entières sur 10."
        icon={<Award className="h-7 w-7" />}
        rightSlot={
          <div className="rounded-2xl bg-white/10 border border-white/20 px-4 py-2 text-xs font-bold text-white">
            Soumissions chargées : <span className="text-[#F5B700]">{items.length}</span>
          </div>
        }
      />

      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      <Card title="Sélection du hackathon à évaluer" subtitle="Sélection rapide ou saisie directe de l’identifiant UUID">
        <div className="space-y-4">
          {availableHackathons.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {availableHackathons.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => void loadById(h.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                    hackathonId === h.id
                      ? 'border-[#045D2F] bg-[#045D2F] text-white'
                      : 'border-[#BDE3CB] bg-[#F4FAF6] text-[#045D2F] hover:bg-[#E7F5EC]'
                  }`}
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>{h.title ?? h.slug}</span>
                </button>
              ))}
            </div>
          )}

          <form onSubmit={loadAssigned} className="flex flex-wrap gap-3 text-sm">
            <input
              type="text"
              required
              value={hackathonId}
              onChange={(e) => setHackathonId(e.target.value)}
              placeholder="UUID du hackathon en évaluation"
              className="flex-1 min-w-[240px] rounded-xl border border-slate-200 bg-[#FAFCFB] px-4 py-2 font-mono text-xs focus:bg-white"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-full bg-[#045D2F] px-6 py-2 text-xs font-bold text-white hover:bg-[#034724] disabled:opacity-50 transition"
            >
              {loading ? dict.common.loading : 'Charger les soumissions'}
            </button>
          </form>
        </div>
      </Card>

      {items.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 space-y-2 shadow-sm">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F5EC] text-[#045D2F]">
              <ClipboardList className="h-5 w-5" />
            </span>
            <h3 className="text-sm font-extrabold text-[#0B1B2B]">1. Charger les projets</h3>
            <p className="text-xs text-slate-600">Choisissez un hackathon ci-dessus pour afficher les dossiers qui vous sont assignés.</p>
          </div>
          <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 space-y-2 shadow-sm">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF3D9] text-[#926000]">
              <Scale className="h-5 w-5" />
            </span>
            <h3 className="text-sm font-extrabold text-[#0B1B2B]">2. Noter sur 10 (RG75)</h3>
            <p className="text-xs text-slate-600">Attribuez une note entière par critère avec un commentaire justificatif clair.</p>
          </div>
          <div className="rounded-2xl border border-emerald-950/10 bg-white p-5 space-y-2 shadow-sm">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#045D2F] text-[#F5B700]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <h3 className="text-sm font-extrabold text-[#0B1B2B]">3. Sceller la note (RG41)</h3>
            <p className="text-xs text-slate-600">Enregistrez en brouillon ou finalisez définitivement votre évaluation.</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {items.map((item) => {
            const subExtra = item.submission as SubmissionItem & { codeRepoUrl?: string | null; demoUrl?: string | null };
            return (
              <Card
                key={item.submission.id}
                title={item.project.title}
                subtitle={`Version ${item.submission.version} — ${item.submission.title}`}
              >
                <div className="space-y-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge label={`Version ${item.submission.version}`} tone="info" />
                    <div className="flex gap-2 text-xs">
                      {subExtra.codeRepoUrl && (
                        <a href={subExtra.codeRepoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-[#045D2F] hover:underline">
                          <ExternalLink className="h-3.5 w-3.5" /> Dépôt Code
                        </a>
                      )}
                      {subExtra.demoUrl && (
                        <a href={subExtra.demoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-[#045D2F] hover:underline">
                          <ExternalLink className="h-3.5 w-3.5" /> Démo
                        </a>
                      )}
                    </div>
                  </div>

                  <p className="rounded-xl bg-[#F4FAF6] border border-[#D4EADF] p-3 text-xs text-slate-700 leading-relaxed">
                    {item.submission.description}
                  </p>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">UUID Critère d’évaluation</label>
                      <input
                        type="text"
                        value={criterionId}
                        onChange={(e) => setCriterionId(e.target.value)}
                        placeholder="Coller l'UUID du critère"
                        className="w-full rounded-xl border border-slate-200 bg-[#FAFCFB] px-3.5 py-2 font-mono text-xs focus:bg-white"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-700">Note entière sur 10 (RG75)</label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={1}
                          value={score}
                          onChange={(e) => setScore(Math.min(10, Math.max(0, Math.trunc(Number(e.target.value)))))}
                          aria-label="Note entière sur 10 (RG75)"
                          className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center font-black text-[#045D2F]"
                        />
                      </div>
                      <div className="grid grid-cols-11 gap-1">
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setScore(val)}
                            className={`rounded-lg py-1.5 text-xs font-extrabold transition ${
                              score === val
                                ? 'bg-[#045D2F] text-[#F5B700] shadow-sm'
                                : 'bg-slate-100 text-slate-700 hover:bg-[#E7F5EC]'
                            }`}
                          >
                            {val}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Commentaire justificatif</label>
                      <textarea
                        rows={2}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Points forts, axes d'amélioration..."
                        className="w-full rounded-xl border border-slate-200 bg-[#FAFCFB] px-3.5 py-2 text-xs focus:bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleScore(item.submission.id, false)}
                      className="flex-1 rounded-full border border-slate-300 bg-white py-2.5 text-xs font-bold text-[#0B1B2B] hover:bg-slate-50"
                    >
                      Brouillon
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScore(item.submission.id, true)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#045D2F] py-2.5 text-xs font-bold text-white hover:bg-[#034724]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#F5B700]" />
                      <span>Finaliser la note</span>
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
