import { Scope } from '@prisma/client';

export interface PermissionSeed {
  code: string;
  scope: Scope;
  description: string;
}

export interface RoleSeed {
  code: string;
  label: string;
  scope: Scope;
  permissionCodes: readonly string[];
}

export const PERMISSIONS_SEED: readonly PermissionSeed[] = [
  { code: 'hackathon.create', scope: Scope.ORGANIZATION, description: 'Créer ou dupliquer un hackathon' },
  { code: 'organisation.members.manage', scope: Scope.ORGANIZATION, description: "Gérer les membres de l'organisation" },
  { code: 'organisation.audit.read', scope: Scope.ORGANIZATION, description: "Consulter le journal d'audit de l'organisation" },
  { code: 'hackathon.update', scope: Scope.HACKATHON, description: 'Modifier informations, calendrier et règlement' },
  { code: 'hackathon.publish', scope: Scope.HACKATHON, description: 'Publier le hackathon et les annonces' },
  { code: 'hackathon.cancel', scope: Scope.HACKATHON, description: 'Annuler le hackathon (RG71)' },
  { code: 'hackathon.archive', scope: Scope.HACKATHON, description: 'Archiver le hackathon (RG87)' },
  { code: 'hackathon.delete_draft', scope: Scope.HACKATHON, description: 'Supprimer un brouillon' },
  { code: 'hackathon.staff.manage', scope: Scope.HACKATHON, description: 'Désigner organisateurs, jury, mentors (RG65)' },
  { code: 'hackathon.participants.manage', scope: Scope.HACKATHON, description: "Valider, rejeter, gérer liste d'attente" },
  { code: 'hackathon.checkin.manage', scope: Scope.HACKATHON, description: 'Pointer la présence des participants' },
  { code: 'hackathon.monitor', scope: Scope.HACKATHON, description: 'Suivre la compétition en temps réel' },
  { code: 'hackathon.criteria.manage', scope: Scope.HACKATHON, description: 'Définir critères, quorum, affectation, prix' },
  { code: 'results.publish', scope: Scope.HACKATHON, description: 'Publier classement et lauréats (niveau a)' },
  { code: 'results.publish_details', scope: Scope.HACKATHON, description: 'Publier notes détaillées et commentaires (niveau b)' },
  { code: 'evaluation.score', scope: Scope.HACKATHON, description: 'Noter les soumissions' },
  { code: 'support.handle', scope: Scope.HACKATHON, description: 'Traiter les demandes de support' },
  { code: 'team.update', scope: Scope.TEAM, description: "Modifier l'équipe" },
  { code: 'team.delete', scope: Scope.TEAM, description: "Supprimer l'équipe (RG73)" },
  { code: 'team.transfer_owner', scope: Scope.TEAM, description: 'Transférer la propriété (RG72)' },
  { code: 'team.members.manage', scope: Scope.TEAM, description: 'Gérer les membres' },
  { code: 'team.permissions.manage', scope: Scope.TEAM, description: 'Attribuer des permissions aux membres (RG65)' },
  { code: 'team.invite', scope: Scope.TEAM, description: "Créer et révoquer des liens d'invitation" },
  { code: 'team.register', scope: Scope.TEAM, description: "Inscrire ou retirer l'équipe" },
  { code: 'project.manage', scope: Scope.TEAM, description: 'Créer et modifier le projet' },
  { code: 'project.visibility', scope: Scope.TEAM, description: 'Régler la visibilité du projet (RG82)' },
  { code: 'project.view_private', scope: Scope.TEAM, description: 'Voir le projet privé (RG82)' },
  { code: 'submission.create', scope: Scope.TEAM, description: 'Déposer une soumission' },
  { code: 'platform.suspend', scope: Scope.PLATFORM, description: 'Suspendre organisation, hackathon, compte (RG08)' },
  { code: 'platform.audit.read', scope: Scope.PLATFORM, description: "Consulter le journal d'audit global" },
  { code: 'platform.metrics.read', scope: Scope.PLATFORM, description: 'Consulter performance, maintenance, UX' },
];

export const CONTEXTUAL_ROLES_SEED: readonly RoleSeed[] = [
  {
    code: 'ORG_ADMIN',
    label: "Administrateur d'organisation",
    scope: Scope.ORGANIZATION,
    permissionCodes: ['hackathon.create', 'organisation.members.manage', 'organisation.audit.read'],
  },
  {
    code: 'ORG_MEMBER',
    label: "Membre d'organisation",
    scope: Scope.ORGANIZATION,
    permissionCodes: [],
  },
  {
    code: 'HACKATHON_LEAD_ORGANIZER',
    label: 'Organisateur principal',
    scope: Scope.HACKATHON,
    permissionCodes: [
      'hackathon.update', 'hackathon.publish', 'hackathon.cancel', 'hackathon.archive',
      'hackathon.delete_draft', 'hackathon.staff.manage', 'hackathon.participants.manage',
      'hackathon.checkin.manage', 'hackathon.monitor', 'hackathon.criteria.manage',
      'results.publish', 'results.publish_details',
    ],
  },
  {
    code: 'HACKATHON_DELEGATE_ORGANIZER',
    label: 'Organisateur délégué',
    scope: Scope.HACKATHON,
    permissionCodes: [
      'hackathon.participants.manage', 'hackathon.checkin.manage',
      'hackathon.monitor', 'support.handle',
    ],
  },
  {
    code: 'HACKATHON_JURY',
    label: 'Membre du jury',
    scope: Scope.HACKATHON,
    permissionCodes: ['evaluation.score'],
  },
  {
    code: 'HACKATHON_MENTOR',
    label: 'Mentor',
    scope: Scope.HACKATHON,
    permissionCodes: ['support.handle'],
  },
  {
    code: 'TEAM_OWNER',
    label: "Propriétaire d'équipe",
    scope: Scope.TEAM,
    permissionCodes: [
      'team.update', 'team.delete', 'team.transfer_owner', 'team.members.manage',
      'team.permissions.manage', 'team.invite', 'team.register', 'project.manage',
      'project.visibility', 'project.view_private', 'submission.create',
    ],
  },
  {
    code: 'TEAM_ADMIN',
    label: "Administrateur d'équipe",
    scope: Scope.TEAM,
    permissionCodes: [
      'team.update', 'team.members.manage', 'team.invite', 'team.register',
      'project.manage', 'project.visibility', 'project.view_private', 'submission.create',
    ],
  },
  {
    code: 'TEAM_MEMBER',
    label: "Membre d'équipe",
    scope: Scope.TEAM,
    permissionCodes: ['project.manage', 'submission.create'],
  },
];
