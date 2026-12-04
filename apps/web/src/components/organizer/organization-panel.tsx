'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatOuagadougouDate } from '@fasohack/i18n';
import {
  AuditLogItem,
  ORGANIZATION_PERMISSIONS,
  OrganizationDashboardStats,
  OrganizationMemberItem,
  OrganizationSummary,
  OrganizationType,
  UserLookupResult,
  sanitizeSafeUrl,
} from '@fasohack/shared';
import { useApp } from '../../lib/context/app-context';
import { getErrorMessage, sdk } from '../../lib/sdk';
import { Card, FeedbackBanner, StatusBadge } from '../ui/primitives';

export function OrganizationPanel({
  orgs,
  selectedOrgId,
  onSelectOrg,
  onOrgsChanged,
}: {
  orgs: OrganizationSummary[];
  selectedOrgId: string;
  onSelectOrg: (id: string) => void;
  onOrgsChanged: () => Promise<void>;
}) {
  const { locale, dict } = useApp();
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>(OrganizationType.UNIVERSITY);
  const [orgWebsite, setOrgWebsite] = useState('');
  const [members, setMembers] = useState<OrganizationMemberItem[]>([]);
  const [myPermissions, setMyPermissions] = useState<string[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [dashboard, setDashboard] = useState<OrganizationDashboardStats | null>(null);
  const [showAudit, setShowAudit] = useState(false);

  const [lookupEmail, setLookupEmail] = useState('');
  const [foundUser, setFoundUser] = useState<UserLookupResult | null>(null);
  const [newRoleCode, setNewRoleCode] = useState<'ORG_ADMIN' | 'ORG_MEMBER'>('ORG_MEMBER');
  const [selectedPerms, setSelectedPerms] = useState<string[]>(['hackathon.create']);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadOrgDetails = useCallback(async (orgId: string) => {
    if (!orgId) {
      setMembers([]);
      setMyPermissions([]);
      setAuditLogs([]);
      return;
    }
    try {
      const [res, dash] = await Promise.all([
        sdk.organizations.listMembers(orgId),
        sdk.organizations.getDashboard(orgId).catch(() => null),
      ]);
      setMembers(res.members);
      setMyPermissions(res.myPermissions);
      setDashboard(dash);
    } catch {
      setMembers([]);
      setMyPermissions([]);
    }
  }, []);

  useEffect(() => {
    void loadOrgDetails(selectedOrgId);
    setShowAudit(false);
    setAuditLogs([]);
  }, [selectedOrgId, loadOrgDetails]);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const safeUrl = orgWebsite.trim() ? sanitizeSafeUrl(orgWebsite) : null;
    if (orgWebsite.trim() && !safeUrl) {
      setFeedback({ kind: 'error', text: 'URL invalide (http:// ou https:// requis).' });
      return;
    }
    try {
      const created = await sdk.organizations.create({
        name: orgName,
        type: orgType,
        websiteUrl: safeUrl ?? undefined,
      });
      setOrgName('');
      setOrgWebsite('');
      await onOrgsChanged();
      onSelectOrg(created.id);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleLookup = async () => {
    setFeedback(null);
    setFoundUser(null);
    try {
      const user = await sdk.auth.lookupMemberByEmail(lookupEmail);
      setFoundUser(user);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const handleAddMember = async () => {
    if (!selectedOrgId || !foundUser) return;
    setFeedback(null);
    try {
      await sdk.organizations.addMember(selectedOrgId, {
        userId: foundUser.id,
        roleCode: newRoleCode,
        permissionCodes: selectedPerms,
      });
      setFoundUser(null);
      setLookupEmail('');
      await loadOrgDetails(selectedOrgId);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const toggleMemberPerm = async (member: OrganizationMemberItem, code: string) => {
    setFeedback(null);
    const next = member.permissions.includes(code)
      ? member.permissions.filter((c) => c !== code)
      : [...member.permissions, code];
    try {
      await sdk.organizations.updateMemberPermissions(selectedOrgId, member.id, next);
      await loadOrgDetails(selectedOrgId);
      setFeedback({ kind: 'success', text: dict.common.savedSuccess });
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const toggleAudit = async () => {
    if (!selectedOrgId) return;
    if (showAudit) {
      setShowAudit(false);
      return;
    }
    try {
      const logs = await sdk.organizations.getAuditLogs(selectedOrgId);
      setAuditLogs(logs);
      setShowAudit(true);
    } catch (err) {
      setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
    }
  };

  const canManageMembers = myPermissions.includes('organisation.members.manage');

  return (
    <Card title="1. Mes organisations & Permissions (RG21 / RG65 / ORG-07)">
      <div className="space-y-4 text-sm">
        {feedback && <FeedbackBanner kind={feedback.kind} message={feedback.text} />}

        <form onSubmit={handleCreateOrg} className="grid gap-2 sm:grid-cols-4">
          <input
            type="text"
            required
            aria-label="Nom de l'organisation"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            placeholder="Nom de l'organisation"
            className="rounded-md border px-3 py-1.5"
          />
          <select
            aria-label="Type d'organisation"
            value={orgType}
            onChange={(e) => setOrgType(e.target.value as OrganizationType)}
            className="rounded-md border px-2 py-1.5 bg-white"
          >
            {Object.values(OrganizationType).map((t) => (
              <option key={t} value={t}>
                {dict.enums.organizationType[t]}
              </option>
            ))}
          </select>
          <input
            type="url"
            aria-label="Site web organisation"
            value={orgWebsite}
            onChange={(e) => setOrgWebsite(e.target.value)}
            placeholder="https://exemple.bf"
            className="rounded-md border px-3 py-1.5"
          />
          <button type="submit" className="rounded-md bg-emerald-700 px-3 py-1.5 font-semibold text-white">
            {dict.common.create}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {orgs.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => onSelectOrg(o.id)}
              className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs ${
                selectedOrgId === o.id ? 'border-emerald-700 bg-emerald-50 font-bold' : 'bg-white'
              }`}
            >
              <span>{o.name}</span>
              <StatusBadge label={o.status} tone={o.status === 'ACTIVE' ? 'success' : 'danger'} />
            </button>
          ))}
        </div>

        {selectedOrgId && (
          <div className="border-t pt-3 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-bold text-slate-800">Membres & Permissions ({members.length})</p>
              {myPermissions.includes('organisation.audit.read') && (
                <button type="button" onClick={toggleAudit} className="underline text-emerald-700 font-semibold">
                  {showAudit ? 'Masquer audit' : 'Journal d’audit (ORG-07)'}
                </button>
              )}
            </div>
            <p className="text-slate-500">{dict.workspace.rg65Notice}</p>

            {canManageMembers && (
              <div className="rounded-md border bg-slate-50 p-3 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="email"
                    aria-label="E-mail du membre à ajouter"
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="Rechercher par e-mail exact"
                    className="flex-1 rounded border bg-white px-2.5 py-1"
                  />
                  <button type="button" onClick={handleLookup} className="rounded bg-slate-900 px-3 py-1 font-semibold text-white">
                    {dict.common.search}
                  </button>
                </div>
                {foundUser && (
                  <div className="space-y-2 border-t pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-900">
                        {foundUser.firstName} {foundUser.lastName} ({dict.enums.profileType[foundUser.profileType]})
                      </span>
                      <select
                        aria-label="Rôle organisation"
                        value={newRoleCode}
                        onChange={(e) => setNewRoleCode(e.target.value as 'ORG_ADMIN' | 'ORG_MEMBER')}
                        className="rounded border bg-white px-2 py-1"
                      >
                        <option value="ORG_MEMBER">ORG_MEMBER</option>
                        <option value="ORG_ADMIN">ORG_ADMIN</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {ORGANIZATION_PERMISSIONS.map((code) => {
                        const allowed = myPermissions.includes(code);
                        return (
                          <label key={code} className={`flex items-center gap-1 ${allowed ? '' : 'opacity-45'}`}>
                            <input
                              type="checkbox"
                              disabled={!allowed}
                              checked={selectedPerms.includes(code)}
                              onChange={(e) =>
                                setSelectedPerms((prev) =>
                                  e.target.checked ? [...prev, code] : prev.filter((x) => x !== code),
                                )
                              }
                            />
                            <span>{dict.enums.permissionLabels[code] ?? code}</span>
                          </label>
                        );
                      })}
                    </div>
                    <button type="button" onClick={handleAddMember} className="rounded bg-emerald-700 px-3 py-1 font-semibold text-white">
                      Ajouter à l’organisation
                    </button>
                  </div>
                )}
              </div>
            )}

            <ul className="space-y-2">
              {members.map((m) => (
                <li key={m.id} className="rounded border p-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {m.user.firstName} {m.user.lastName} — {m.contextualRole.label}
                    </span>
                    {canManageMembers && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await sdk.organizations.removeMember(selectedOrgId, m.id);
                            await loadOrgDetails(selectedOrgId);
                          } catch (err) {
                            setFeedback({ kind: 'error', text: getErrorMessage(err, dict.common.errorGeneric) });
                          }
                        }}
                        className="text-rose-700 underline"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                  {canManageMembers && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {ORGANIZATION_PERMISSIONS.map((code) => {
                        const allowed = myPermissions.includes(code);
                        return (
                          <label key={code} className={`flex items-center gap-1 ${allowed ? '' : 'opacity-45'}`}>
                            <input
                              type="checkbox"
                              disabled={!allowed}
                              checked={m.permissions.includes(code)}
                              onChange={() => void toggleMemberPerm(m, code)}
                            />
                            <span>{dict.enums.permissionLabels[code] ?? code}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </li>
              ))}
            </ul>

            {showAudit && (
              <div className="max-h-48 overflow-y-auto rounded border bg-slate-50 p-2 space-y-1">
                {auditLogs.length === 0 ? (
                  <p className="text-slate-500">{dict.common.noData}</p>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} className="flex justify-between border-b py-1">
                      <span><strong>{log.action}</strong> ({log.targetType})</span>
                      <span className="text-slate-500">{formatOuagadougouDate(log.createdAt, locale)}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
