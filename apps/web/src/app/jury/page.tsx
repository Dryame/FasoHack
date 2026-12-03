'use client';

import React, { useState } from 'react';
import { ProjectItem, SubmissionItem } from '@fasohack/shared';
import { Award } from 'lucide-react';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner } from '../../components/ui/primitives';

export default function JuryPage() {
  const { dict, user } = useApp();
  const [hackathonId, setHackathonId] = useState('');
  const [items, setItems] = useState<Array<{ participationId: string; submission: SubmissionItem; project: ProjectItem }>>([]);
  const [criterionId, setCriterionId] = useState('');
  const [score, setScore] = useState(8);
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadAssigned = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const data = await sdk.evaluation.getJurySubmissions(hackathonId.trim());
      setItems(data);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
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
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
        <Award className="h-6 w-6 text-amber-600" />
        {dict.workspace.juryWorkspaceTitle}
      </h1>
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      <Card title="Charger les soumissions assignées">
        <form onSubmit={loadAssigned} className="flex flex-wrap gap-2 text-sm">
          <input type="text" required value={hackathonId} onChange={(e) => setHackathonId(e.target.value)} placeholder="UUID du hackathon en évaluation" className="flex-1 rounded-md border px-3 py-2 font-mono text-xs" />
          <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
            Charger
          </button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {items.map((item) => (
          <Card key={item.submission.id} title={item.project.title} subtitle={`Version ${item.submission.version} — ${item.submission.title}`}>
            <div className="space-y-3 text-sm">
              <p className="text-slate-600">{item.submission.description}</p>
              <input type="text" value={criterionId} onChange={(e) => setCriterionId(e.target.value)} placeholder="UUID Critère" className="w-full rounded border px-3 py-1.5 font-mono text-xs" />
              <div className="flex gap-2">
                <input type="number" min={0} max={10} step={1} value={score} onChange={(e) => setScore(Math.min(10, Math.max(0, Math.trunc(Number(e.target.value)))))} aria-label="Note entière sur 10 (RG75)" className="w-24 rounded border px-3 py-1.5" />
                <input type="text" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Commentaire justificatif" className="flex-1 rounded border px-3 py-1.5" />
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => handleScore(item.submission.id, false)} className="flex-1 rounded border py-1.5 text-xs font-semibold">
                  Brouillon
                </button>
                <button type="button" onClick={() => handleScore(item.submission.id, true)} className="flex-1 rounded bg-emerald-700 py-1.5 text-xs font-semibold text-white">
                  Finaliser la note
                </button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
