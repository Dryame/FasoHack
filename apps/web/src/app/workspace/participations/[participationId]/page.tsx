'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import { ProjectItem, ProjectVisibility } from '@fasohack/shared';
import { Upload } from 'lucide-react';
import { useApp } from '../../../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge } from '../../../../components/ui/primitives';

export default function ProjectWorkspacePage() {
  const { participationId } = useParams<{ participationId: string }>();
  const { dict } = useApp();

  const [project, setProject] = useState<ProjectItem | null>(null);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [license, setLicense] = useState('MIT');
  const [subTitle, setSubTitle] = useState('');
  const [subDesc, setSubDesc] = useState('');
  const [codeRepoUrl, setCodeRepoUrl] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const handleUpsertProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const proj = await sdk.projects.upsertProject(participationId, {
        title: projectTitle,
        description: projectDesc,
        license: license || undefined,
      });
      const full = await sdk.projects.getProject(proj.id);
      setProject(full);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleCreateSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setFeedback(null);
    try {
      await sdk.projects.createSubmission(project.id, {
        title: subTitle,
        description: subDesc,
        codeRepoUrl: codeRepoUrl || undefined,
        demoUrl: demoUrl || undefined,
      });
      const updated = await sdk.projects.getProject(project.id);
      setProject(updated);
      setFeedback({ kind: 'success', text: 'Nouvelle version soumise avec succès.' });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleFileUpload = async (submissionId: string, file: File) => {
    if (!project) return;
    setFeedback(null);
    setUploadProgress(0);
    try {
      const { fileId, uploadUrl } = await sdk.projects.requestFileUpload(submissionId, {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      });

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', uploadUrl);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Échec upload S3')));
        xhr.onerror = () => reject(new Error('Erreur réseau upload S3'));
        xhr.send(file);
      });

      const confirmed = await sdk.projects.confirmFileUpload(fileId);
      const updated = await sdk.projects.getProject(project.id);
      setProject(updated);
      setFeedback({ kind: 'success', text: `Fichier confirmé : ${dict.enums.scanStatus[confirmed.scanStatus]}` });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    } finally {
      setUploadProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{dict.workspace.projectWorkspace}</h1>
      {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

      <Card title="1. Fiche projet (PRJ-01 / PRJ-10)">
        <form onSubmit={handleUpsertProject} className="space-y-3 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <input type="text" required value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} placeholder="Titre du projet" className="rounded-md border px-3 py-2" />
            <input type="text" value={license} onChange={(e) => setLicense(e.target.value)} placeholder="Licence (MIT, Apache-2.0...)" className="rounded-md border px-3 py-2" />
          </div>
          <textarea required rows={3} value={projectDesc} onChange={(e) => setProjectDesc(e.target.value)} placeholder="Description détaillée de la solution" className="w-full rounded-md border px-3 py-2" />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 font-semibold text-white">
              {dict.common.save}
            </button>
            {project && (
              <select
                value={project.visibility}
                onChange={async (e) => {
                  const updated = await sdk.projects.updateVisibility(project.id, e.target.value as ProjectVisibility);
                  setProject(updated);
                }}
                className="rounded-md border px-3 py-2 bg-white"
              >
                {Object.values(ProjectVisibility).map((v) => (
                  <option key={v} value={v}>{dict.enums.visibility[v]}</option>
                ))}
              </select>
            )}
          </div>
        </form>
      </Card>

      {project && (
        <>
          <Card title={`2. ${dict.workspace.newSubmissionVersion}`}>
            <form onSubmit={handleCreateSubmission} className="space-y-3 text-sm">
              <input type="text" required value={subTitle} onChange={(e) => setSubTitle(e.target.value)} placeholder="Titre de la version (ex: Prototype v1.0)" className="w-full rounded-md border px-3 py-2" />
              <textarea required rows={2} value={subDesc} onChange={(e) => setSubDesc(e.target.value)} placeholder="Notes de version & architecture" className="w-full rounded-md border px-3 py-2" />
              <div className="grid gap-3 sm:grid-cols-2">
                <input type="url" value={codeRepoUrl} onChange={(e) => setCodeRepoUrl(e.target.value)} placeholder="URL dépôt Git" className="rounded-md border px-3 py-2" />
                <input type="url" value={demoUrl} onChange={(e) => setDemoUrl(e.target.value)} placeholder="URL démo" className="rounded-md border px-3 py-2" />
              </div>
              <button type="submit" className="rounded-md bg-slate-900 px-4 py-2 font-semibold text-white">
                {dict.common.submit}
              </button>
            </form>
          </Card>

          <Card title="3. Versions déposées & Livrables (ClamAV)">
            {uploadProgress !== null && (
              <div className="mb-3 w-full rounded bg-slate-200 h-2">
                <div className="bg-emerald-600 h-2 rounded" style={{ width: `${uploadProgress}%` }} />
              </div>
            )}
            <div className="space-y-4">
              {(project.submissions ?? []).map((sub) => (
                <div key={sub.id} className="rounded-lg border p-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Version {sub.version} — {sub.title}</span>
                    {sub.isCurrent && <StatusBadge label="Version active" tone="success" />}
                  </div>
                  <p className="text-slate-600">{sub.description}</p>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{dict.workspace.uploadDeliverable}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleFileUpload(sub.id, file);
                      }}
                    />
                  </label>
                  {(sub.files ?? []).length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs">
                      {sub.files!.map((f) => (
                        <li key={f.id} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1">
                          <span>{f.fileName} ({Math.round(f.sizeBytes / 1024)} Ko)</span>
                          <StatusBadge
                            label={dict.enums.scanStatus[f.scanStatus] ?? f.scanStatus}
                            tone={f.scanStatus === 'CLEAN' ? 'success' : f.scanStatus === 'INFECTED' ? 'danger' : 'warning'}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
