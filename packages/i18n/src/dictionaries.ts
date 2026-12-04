export type AppLocale = 'fr' | 'en';

export interface TranslationDictionary {
  brand: {
    name: string;
    tagline: string;
    country: string;
    timezoneLabel: string;
  };
  nav: {
    home: string;
    hackathons: string;
    dashboard: string;
    teams: string;
    profile: string;
    organizer: string;
    jury: string;
    admin: string;
    login: string;
    register: string;
    logout: string;
    skipToContent: string;
  };
  common: {
    loading: string;
    save: string;
    cancel: string;
    confirm: string;
    delete: string;
    edit: string;
    create: string;
    search: string;
    filter: string;
    all: string;
    back: string;
    next: string;
    previous: string;
    submit: string;
    exportCsv: string;
    exportIcal: string;
    fallbackBanner: string;
    maintenanceBanner: string;
    offlineBanner: string;
    noData: string;
    errorGeneric: string;
    savedSuccess: string;
    pageLabel: string;
    resultsCount: string;
  };
  auth: {
    loginTitle: string;
    registerTitle: string;
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    profileType: string;
    accountType: string;
    participantRole: string;
    organizerRole: string;
    acceptTerms: string;
    acceptPrivacy: string;
    forgotPassword: string;
    resetPasswordTitle: string;
    verifyEmailTitle: string;
    twoFactorTitle: string;
    twoFactorSetupTitle: string;
    twoFactorCodeLabel: string;
    verifyCodeBtn: string;
    sessionsTitle: string;
    revokeSession: string;
    revokeAllSessions: string;
  };
  enums: {
    hackathonStatus: Record<string, string>;
    locationMode: Record<string, string>;
    profileType: Record<string, string>;
    organizationType: Record<string, string>;
    participationStatus: Record<string, string>;
    submissionStatus: Record<string, string>;
    supportStatus: Record<string, string>;
    scanStatus: Record<string, string>;
    visibility: Record<string, string>;
    notificationEvents: Record<string, string>;
    permissionLabels: Record<string, string>;
  };
  publicZone: {
    heroTitle: string;
    heroSubtitle: string;
    browseHackathons: string;
    becomeOrganizer: string;
    openRegistrations: string;
    resultsPublishedTitle: string;
    publicGalleryTitle: string;
    organizationProfileTitle: string;
    registrationDeadline: string;
    submissionDeadline: string;
    teamConstraints: string;
    rulesTab: string;
    faqTab: string;
    resultsTab: string;
    projectsTab: string;
  };
  workspace: {
    teamsTitle: string;
    createTeam: string;
    inviteLink: string;
    soloRegister: string;
    teamRegister: string;
    checkEligibility: string;
    projectWorkspace: string;
    newSubmissionVersion: string;
    uploadDeliverable: string;
    liveRoomTitle: string;
    supportRequestsTitle: string;
    newSupportRequest: string;
    juryWorkspaceTitle: string;
    publishLevelA: string;
    publishLevelB: string;
    notificationsTitle: string;
    channelsTitle: string;
    notificationMatrixTitle: string;
    opportunityAlertsTitle: string;
    adminConsoleTitle: string;
    rg53Notice: string;
    rg63Notice: string;
    rg65Notice: string;
  };
  wizard: {
    title: string;
    myHackathonsTitle: string;
    step1: string;
    step2: string;
    step3: string;
    step4: string;
    step5: string;
    step6: string;
    step7: string;
    publicPreview: string;
    saveStep: string;
    publishNow: string;
    deleteDraft: string;
    cancelHackathon: string;
    archiveHackathon: string;
  };
  legal: {
    legalNoticeLink: string;
    privacyLink: string;
    termsLink: string;
    legalNoticeTitle: string;
    privacyTitle: string;
    termsTitle: string;
  };
  extras: {
    publicProfileVisible: string;
    participationHistoryTitle: string;
    credentialsSecurityTitle: string;
    changePasswordBtn: string;
    changeEmailBtn: string;
    exportMyDataBtn: string;
    exportPdfBtn: string;
    remindJuryBtn: string;
    orgDashboardTitle: string;
    reportContentBtn: string;
    reportReasonPlaceholder: string;
    moderationTitle: string;
    hideContentBtn: string;
    restoreContentBtn: string;
    unsubscribeTitle: string;
  };
}

export const frDictionary: TranslationDictionary = {
  brand: {
    name: 'FasoHack',
    tagline: 'Plateforme centrale de gestion des hackathons au Burkina Faso',
    country: 'Burkina Faso',
    timezoneLabel: 'Heure de Ouagadougou (GMT)',
  },
  nav: {
    home: 'Accueil',
    hackathons: 'Hackathons',
    dashboard: 'Tableau de bord',
    teams: 'Équipes',
    profile: 'Profil & Alertes',
    organizer: 'Organisateur',
    jury: 'Espace Jury',
    admin: 'Super-Admin',
    login: 'Connexion',
    register: 'Inscription',
    logout: 'Déconnexion',
    skipToContent: 'Aller au contenu principal',
  },
  common: {
    loading: 'Chargement en cours...',
    save: 'Enregistrer',
    cancel: 'Annuler',
    confirm: 'Confirmer',
    delete: 'Supprimer',
    edit: 'Modifier',
    create: 'Créer',
    search: 'Rechercher',
    filter: 'Filtrer',
    all: 'Tous',
    back: 'Retour',
    next: 'Suivant',
    previous: 'Précédent',
    submit: 'Soumettre',
    exportCsv: 'Exporter CSV',
    exportIcal: 'Ajouter au calendrier (.ics)',
    fallbackBanner: 'Contenu affiché dans la langue disponible par défaut (traduction manquante).',
    maintenanceBanner: 'Maintenance programmée : certaines opérations d’écriture sont temporairement suspendues.',
    offlineBanner: 'Mode hors ligne : seules les informations publiques déjà consultées sont disponibles.',
    noData: 'Aucune donnée disponible.',
    errorGeneric: 'Une erreur est survenue lors de l’opération.',
    savedSuccess: 'Modifications enregistrées.',
    pageLabel: 'Page',
    resultsCount: 'résultat(s)',
  },
  auth: {
    loginTitle: 'Connexion à FasoHack',
    registerTitle: 'Créer un compte FasoHack',
    email: 'Adresse e-mail',
    password: 'Mot de passe',
    firstName: 'Prénom',
    lastName: 'Nom',
    profileType: 'Profil',
    accountType: 'Type de compte',
    participantRole: 'Participant / Innovateur',
    organizerRole: 'Organisateur (Université / Entreprise / Startup)',
    acceptTerms: 'J’accepte les Conditions Générales d’Utilisation',
    acceptPrivacy: 'J’accepte la Politique de confidentialité (CIL Burkina Faso)',
    forgotPassword: 'Mot de passe oublié ?',
    resetPasswordTitle: 'Réinitialiser le mot de passe',
    verifyEmailTitle: 'Vérification de l’adresse e-mail',
    twoFactorTitle: 'Vérification à deux facteurs (2FA)',
    twoFactorSetupTitle: 'Activation obligatoire du 2FA (TOTP)',
    twoFactorCodeLabel: 'Code à 6 chiffres',
    verifyCodeBtn: 'Valider le code',
    sessionsTitle: 'Sessions actives',
    revokeSession: 'Révoquer cette session',
    revokeAllSessions: 'Déconnecter tous les appareils',
  },
  enums: {
    hackathonStatus: {
      DRAFT: 'Brouillon',
      PUBLISHED: 'Publié',
      REGISTRATION_OPEN: 'Inscriptions ouvertes',
      IN_PROGRESS: 'En cours',
      EVALUATION: 'Évaluation',
      CLOSED: 'Clôturé',
      RESULTS_PUBLISHED: 'Résultats publiés',
      ARCHIVED: 'Archivé',
      CANCELLED: 'Annulé',
    },
    locationMode: {
      ONSITE: 'Présentiel',
      ONLINE: 'En ligne',
      HYBRID: 'Hybride',
    },
    profileType: {
      STUDENT: 'Étudiant',
      PUPIL: 'Élève',
      SELF_TAUGHT: 'Autodidacte',
      STARTUP: 'Porteur de projet / Startup',
    },
    organizationType: {
      UNIVERSITY: 'Université / École',
      COMPANY: 'Entreprise',
      STARTUP: 'Startup / Incubateur',
      OTHER: 'Institution / Association',
    },
    participationStatus: {
      REGISTERED: 'Inscrite',
      WAITLISTED: 'Liste d’attente',
      ACCEPTED: 'Acceptée',
      REJECTED: 'Refusée',
      WITHDRAWN: 'Retirée',
      CANCELLED: 'Disqualifiée / Annulée',
    },
    submissionStatus: {
      NOT_SUBMITTED: 'Non soumise',
      SUBMITTED: 'Soumise',
      NOT_SUBMITTED_AFTER_DEADLINE: 'Hors délai (non soumise)',
      LOCKED: 'Verrouillée pour évaluation',
    },
    supportStatus: {
      OPEN: 'Ouverte',
      IN_PROGRESS: 'Prise en charge',
      RESOLVED: 'Résolue',
      CANCELLED: 'Annulée',
    },
    scanStatus: {
      PENDING: 'Analyse antivirus en cours',
      CLEAN: 'Fichier sain vérifié',
      INFECTED: 'Fichier bloqué (menace détectée)',
      ERROR: 'Erreur d’analyse',
    },
    visibility: {
      PRIVATE: 'Privé (équipe)',
      TEAM: 'Équipe uniquement',
      PUBLIC: 'Public (galerie)',
    },
    notificationEvents: {
      INVITATION: 'Invitations d’équipe',
      PARTICIPATION_STATUS: 'Statut de participation',
      WAITLIST_DECISION: 'Décision liste d’attente',
      ANNOUNCEMENT: 'Annonces en direct',
      MILESTONE_REMINDER: 'Rappels de jalons',
      RESULTS_PUBLISHED: 'Publication des résultats',
      NEW_OPPORTUNITY: 'Nouvelles opportunités',
    },
    permissionLabels: {
      'hackathon.create': 'Créer / dupliquer un hackathon',
      'organisation.members.manage': 'Gérer les membres de l’organisation',
      'organisation.audit.read': 'Lire le journal d’audit organisation',
      'hackathon.update': 'Modifier infos, calendrier & règlement',
      'hackathon.publish': 'Publier le hackathon & annonces',
      'hackathon.cancel': 'Annuler le hackathon (RG71)',
      'hackathon.archive': 'Archiver le hackathon (RG87)',
      'hackathon.delete_draft': 'Supprimer un brouillon',
      'hackathon.staff.manage': 'Désigner staff, jury & mentors',
      'hackathon.participants.manage': 'Valider / rejeter participations',
      'hackathon.checkin.manage': 'Gérer le check-in présentiel',
      'hackathon.monitor': 'Suivre la compétition en direct',
      'hackathon.criteria.manage': 'Configurer critères, quorum & prix',
      'results.publish': 'Publier le palmarès (Niveau A)',
      'results.publish_details': 'Publier notes détaillées (Niveau B)',
      'evaluation.score': 'Noter les soumissions (0–10)',
      'support.handle': 'Traiter les demandes de support',
      'team.update': 'Modifier l’équipe',
      'team.delete': 'Supprimer l’équipe (RG73)',
      'team.transfer_owner': 'Transférer la propriété (RG72)',
      'team.members.manage': 'Gérer les membres',
      'team.permissions.manage': 'Attribuer des permissions (RG65)',
      'team.invite': 'Créer / révoquer des invitations',
      'team.register': 'Inscrire / retirer l’équipe',
      'project.manage': 'Gérer le projet d’équipe',
      'project.visibility': 'Régler la visibilité (RG82)',
      'project.view_private': 'Voir le projet privé (RG82)',
      'submission.create': 'Déposer une soumission',
    },
  },
  publicZone: {
    heroTitle: 'Innover ensemble pour le numérique au Burkina Faso',
    heroSubtitle: 'Découvrez les hackathons nationaux et institutionnels, formez votre équipe, déposez vos livrables et suivez les résultats en toute transparence.',
    browseHackathons: 'Explorer les hackathons',
    becomeOrganizer: 'Organiser un hackathon',
    openRegistrations: 'Inscriptions ouvertes',
    resultsPublishedTitle: 'Palmarès officiel & Lauréats',
    publicGalleryTitle: 'Galerie publique des projets',
    organizationProfileTitle: 'Profil de l’organisation',
    registrationDeadline: 'Clôture des inscriptions',
    submissionDeadline: 'Date limite de soumission',
    teamConstraints: 'Taille d’équipe',
    rulesTab: 'Règlement',
    faqTab: 'Questions fréquentes',
    resultsTab: 'Palmarès',
    projectsTab: 'Projets publics',
  },
  workspace: {
    teamsTitle: 'Mes équipes',
    createTeam: 'Créer une équipe',
    inviteLink: 'Lien d’invitation',
    soloRegister: 'Inscription solo',
    teamRegister: 'Inscrire une équipe',
    checkEligibility: 'Vérifier l’éligibilité',
    projectWorkspace: 'Espace projet & livrables',
    newSubmissionVersion: 'Déposer une nouvelle version',
    uploadDeliverable: 'Téléverser un fichier (S3 sécurisé)',
    liveRoomTitle: 'Suivi en direct',
    supportRequestsTitle: 'Demandes d’assistance (Mentors)',
    newSupportRequest: 'Demander de l’aide',
    juryWorkspaceTitle: 'Notation & délibération',
    publishLevelA: 'Publier le palmarès officiel (Niveau A)',
    publishLevelB: 'Publier les notes détaillées (Niveau B)',
    notificationsTitle: 'Centre de notifications',
    channelsTitle: 'Canaux vérifiés & consentements',
    notificationMatrixTitle: 'Préférences par événement et canal (RG47)',
    opportunityAlertsTitle: 'Alertes d’opportunités',
    adminConsoleTitle: 'Console d’administration plateforme',
    rg53Notice: 'Conformément à la règle RG53, le Super-Admin n’accède jamais au contenu des projets ni aux livrables privés.',
    rg63Notice: 'Conformément à la règle RG63, aucun classement intermédiaire n’est divulgué avant la publication officielle.',
    rg65Notice: 'Règle anti-escalade RG65 : vous ne pouvez déléguer que les permissions que vous détenez vous-même.',
  },
  wizard: {
    title: 'Assistant de création en 7 étapes (Brouillon & Publication)',
    myHackathonsTitle: 'Mes hackathons (brouillons et publiés)',
    step1: '1. Infos générales',
    step2: '2. Participants',
    step3: '3. Calendrier & Phases',
    step4: '4. Règlement & Sponsors',
    step5: '5. Staff & Jury',
    step6: '6. Critères & Prix',
    step7: '7. Aperçu & Publication',
    publicPreview: 'Aperçu public avant publication',
    saveStep: 'Enregistrer cette étape',
    publishNow: 'Publier le hackathon',
    deleteDraft: 'Supprimer le brouillon',
    cancelHackathon: 'Annuler (RG71)',
    archiveHackathon: 'Archiver (RG87)',
  },
  legal: {
    legalNoticeLink: 'Mentions légales',
    privacyLink: 'Confidentialité (Loi 001-2021)',
    termsLink: 'CGU',
    legalNoticeTitle: 'Mentions légales — FasoHack',
    privacyTitle: 'Politique de confidentialité & Protection des données (Loi N° 001-2021/AN)',
    termsTitle: 'Conditions Générales d’Utilisation (CGU)',
  },
  extras: {
    publicProfileVisible: 'Afficher mon nom dans les galeries et palmarès publics (PRO-02)',
    participationHistoryTitle: 'Historique de mes participations & palmarès (PRO-06)',
    credentialsSecurityTitle: 'Sécurité des identifiants (AUT-08) & Portabilité (AUT-12)',
    changePasswordBtn: 'Mettre à jour le mot de passe',
    changeEmailBtn: 'Changer l’adresse e-mail',
    exportMyDataBtn: 'Télécharger mes données personnelles (JSON)',
    exportPdfBtn: 'Exporter PDF (Résultats)',
    remindJuryBtn: 'Relancer les jurés en retard (EVA-07)',
    orgDashboardTitle: 'Tableau de bord global de l’organisation (ORG-06)',
    reportContentBtn: 'Signaler ce contenu',
    reportReasonPlaceholder: 'Motif du signalement (ex. plagiat, contenu inapproprié)...',
    moderationTitle: 'Modération des contenus publics (PRJ-11 / ADM-08)',
    hideContentBtn: 'Masquer',
    restoreContentBtn: 'Réafficher',
    unsubscribeTitle: 'Désinscription des notifications',
  },
};

export const enDictionary: TranslationDictionary = {
  brand: {
    name: 'FasoHack',
    tagline: 'Central Hackathon Management Platform in Burkina Faso',
    country: 'Burkina Faso',
    timezoneLabel: 'Ouagadougou Time (GMT)',
  },
  nav: {
    home: 'Home',
    hackathons: 'Hackathons',
    dashboard: 'Dashboard',
    teams: 'Teams',
    profile: 'Profile & Alerts',
    organizer: 'Organizer',
    jury: 'Jury Space',
    admin: 'Super-Admin',
    login: 'Sign in',
    register: 'Register',
    logout: 'Sign out',
    skipToContent: 'Skip to main content',
  },
  common: {
    loading: 'Loading...',
    save: 'Save',
    cancel: 'Cancel',
    confirm: 'Confirm',
    delete: 'Delete',
    edit: 'Edit',
    create: 'Create',
    search: 'Search',
    filter: 'Filter',
    all: 'All',
    back: 'Back',
    next: 'Next',
    previous: 'Previous',
    submit: 'Submit',
    exportCsv: 'Export CSV',
    exportIcal: 'Add to calendar (.ics)',
    fallbackBanner: 'Displayed in default available language (translation missing).',
    maintenanceBanner: 'Scheduled maintenance: write operations are temporarily paused.',
    offlineBanner: 'Offline mode: only previously viewed public data is available.',
    noData: 'No data available.',
    errorGeneric: 'An error occurred while processing the request.',
    savedSuccess: 'Changes saved.',
    pageLabel: 'Page',
    resultsCount: 'result(s)',
  },
  auth: {
    loginTitle: 'Sign in to FasoHack',
    registerTitle: 'Create a FasoHack account',
    email: 'Email address',
    password: 'Password',
    firstName: 'First name',
    lastName: 'Last name',
    profileType: 'Profile',
    accountType: 'Account type',
    participantRole: 'Participant / Innovator',
    organizerRole: 'Organizer (University / Company / Startup)',
    acceptTerms: 'I accept the Terms of Service',
    acceptPrivacy: 'I accept the Privacy Policy (CIL Burkina Faso)',
    forgotPassword: 'Forgot password?',
    resetPasswordTitle: 'Reset your password',
    verifyEmailTitle: 'Email verification',
    twoFactorTitle: 'Two-Factor Authentication (2FA)',
    twoFactorSetupTitle: 'Mandatory 2FA Setup (TOTP)',
    twoFactorCodeLabel: '6-digit code',
    verifyCodeBtn: 'Verify code',
    sessionsTitle: 'Active sessions',
    revokeSession: 'Revoke session',
    revokeAllSessions: 'Sign out all devices',
  },
  enums: {
    hackathonStatus: {
      DRAFT: 'Draft',
      PUBLISHED: 'Published',
      REGISTRATION_OPEN: 'Registration open',
      IN_PROGRESS: 'In progress',
      EVALUATION: 'Evaluation',
      CLOSED: 'Closed',
      RESULTS_PUBLISHED: 'Results published',
      ARCHIVED: 'Archived',
      CANCELLED: 'Cancelled',
    },
    locationMode: {
      ONSITE: 'On-site',
      ONLINE: 'Online',
      HYBRID: 'Hybrid',
    },
    profileType: {
      STUDENT: 'Student',
      PUPIL: 'High school student',
      SELF_TAUGHT: 'Self-taught',
      STARTUP: 'Startup / Founder',
    },
    organizationType: {
      UNIVERSITY: 'University / School',
      COMPANY: 'Company',
      STARTUP: 'Startup / Incubator',
      OTHER: 'Institution / NGO',
    },
    participationStatus: {
      REGISTERED: 'Registered',
      WAITLISTED: 'Waitlisted',
      ACCEPTED: 'Accepted',
      REJECTED: 'Rejected',
      WITHDRAWN: 'Withdrawn',
      CANCELLED: 'Disqualified / Cancelled',
    },
    submissionStatus: {
      NOT_SUBMITTED: 'Not submitted',
      SUBMITTED: 'Submitted',
      NOT_SUBMITTED_AFTER_DEADLINE: 'Missed deadline',
      LOCKED: 'Locked for evaluation',
    },
    supportStatus: {
      OPEN: 'Open',
      IN_PROGRESS: 'In progress',
      RESOLVED: 'Resolved',
      CANCELLED: 'Cancelled',
    },
    scanStatus: {
      PENDING: 'Antivirus scan in progress',
      CLEAN: 'Clean file verified',
      INFECTED: 'Blocked file (threat detected)',
      ERROR: 'Scan error',
    },
    visibility: {
      PRIVATE: 'Private (team)',
      TEAM: 'Team only',
      PUBLIC: 'Public (gallery)',
    },
    notificationEvents: {
      INVITATION: 'Team invitations',
      PARTICIPATION_STATUS: 'Participation status',
      WAITLIST_DECISION: 'Waitlist decisions',
      ANNOUNCEMENT: 'Live announcements',
      MILESTONE_REMINDER: 'Milestone reminders',
      RESULTS_PUBLISHED: 'Results publication',
      NEW_OPPORTUNITY: 'New opportunities',
    },
    permissionLabels: {
      'hackathon.create': 'Create / duplicate hackathon',
      'organisation.members.manage': 'Manage organization members',
      'organisation.audit.read': 'Read organization audit log',
      'hackathon.update': 'Edit details, calendar & rules',
      'hackathon.publish': 'Publish hackathon & announcements',
      'hackathon.cancel': 'Cancel hackathon (RG71)',
      'hackathon.archive': 'Archive hackathon (RG87)',
      'hackathon.delete_draft': 'Delete draft',
      'hackathon.staff.manage': 'Assign organizers, jury & mentors',
      'hackathon.participants.manage': 'Manage participants & waitlist',
      'hackathon.checkin.manage': 'Manage on-site check-in',
      'hackathon.monitor': 'Live monitoring',
      'hackathon.criteria.manage': 'Configure criteria, quorum & prizes',
      'results.publish': 'Publish winners (Level A)',
      'results.publish_details': 'Publish detailed scores (Level B)',
      'evaluation.score': 'Score submissions (0–10)',
      'support.handle': 'Handle mentor support requests',
      'team.update': 'Edit team details',
      'team.delete': 'Delete team (RG73)',
      'team.transfer_owner': 'Transfer ownership (RG72)',
      'team.members.manage': 'Manage members',
      'team.permissions.manage': 'Assign permissions (RG65)',
      'team.invite': 'Create / revoke invitation links',
      'team.register': 'Register / withdraw team',
      'project.manage': 'Manage team project',
      'project.visibility': 'Configure visibility (RG82)',
      'project.view_private': 'View private project (RG82)',
      'submission.create': 'Create submission',
    },
  },
  publicZone: {
    heroTitle: 'Innovating together for digital impact in Burkina Faso',
    heroSubtitle: 'Explore national and institutional hackathons, form your team, submit deliverables, and track official results transparently.',
    browseHackathons: 'Browse hackathons',
    becomeOrganizer: 'Host a hackathon',
    openRegistrations: 'Open registrations',
    resultsPublishedTitle: 'Official Winners & Laureates',
    publicGalleryTitle: 'Public Project Gallery',
    organizationProfileTitle: 'Organization Profile',
    registrationDeadline: 'Registration closes',
    submissionDeadline: 'Submission deadline',
    teamConstraints: 'Team size',
    rulesTab: 'Rules',
    faqTab: 'FAQ',
    resultsTab: 'Results',
    projectsTab: 'Public projects',
  },
  workspace: {
    teamsTitle: 'My Teams',
    createTeam: 'Create a team',
    inviteLink: 'Invitation link',
    soloRegister: 'Solo registration',
    teamRegister: 'Register a team',
    checkEligibility: 'Check eligibility',
    projectWorkspace: 'Project & Deliverables',
    newSubmissionVersion: 'Submit new version',
    uploadDeliverable: 'Upload deliverable (Secure S3)',
    liveRoomTitle: 'Live Tracking',
    supportRequestsTitle: 'Support Requests (Mentors)',
    newSupportRequest: 'Request support',
    juryWorkspaceTitle: 'Scoring & Deliberation',
    publishLevelA: 'Publish official winners (Level A)',
    publishLevelB: 'Publish detailed scores (Level B)',
    notificationsTitle: 'Notification Center',
    channelsTitle: 'Verified Channels & Consent',
    notificationMatrixTitle: 'Preferences by event and channel (RG47)',
    opportunityAlertsTitle: 'Opportunity Alerts',
    adminConsoleTitle: 'Platform Super-Admin Console',
    rg53Notice: 'Per rule RG53, Super-Admins never access private project contents or submission files.',
    rg63Notice: 'Per rule RG63, live rankings are never exposed before official publication.',
    rg65Notice: 'Anti-escalation RG65: you may only delegate permissions you hold yourself.',
  },
  wizard: {
    title: '7-Step Creation Wizard (Draft & Publish)',
    myHackathonsTitle: 'My Hackathons (Drafts & Published)',
    step1: '1. General Info',
    step2: '2. Participants',
    step3: '3. Calendar & Phases',
    step4: '4. Rules & Sponsors',
    step5: '5. Staff & Jury',
    step6: '6. Criteria & Prizes',
    step7: '7. Preview & Publish',
    publicPreview: 'Public preview before publishing',
    saveStep: 'Save this step',
    publishNow: 'Publish hackathon',
    deleteDraft: 'Delete draft',
    cancelHackathon: 'Cancel (RG71)',
    archiveHackathon: 'Archive (RG87)',
  },
  legal: {
    legalNoticeLink: 'Legal Notice',
    privacyLink: 'Privacy Policy (Law 001-2021)',
    termsLink: 'Terms of Use',
    legalNoticeTitle: 'Legal Notice — FasoHack',
    privacyTitle: 'Privacy & Data Protection Policy (Burkina Faso Law No. 001-2021/AN)',
    termsTitle: 'Terms of Use (ToU)',
  },
  extras: {
    publicProfileVisible: 'Display my name on public project galleries and rankings (PRO-02)',
    participationHistoryTitle: 'My Participation & Awards History (PRO-06)',
    credentialsSecurityTitle: 'Account Security (AUT-08) & Data Portability (AUT-12)',
    changePasswordBtn: 'Update Password',
    changeEmailBtn: 'Request Email Change',
    exportMyDataBtn: 'Download My Personal Data (JSON)',
    exportPdfBtn: 'Export PDF (Results)',
    remindJuryBtn: 'Remind Overdue Jurors (EVA-07)',
    orgDashboardTitle: 'Organization Global Dashboard (ORG-06)',
    reportContentBtn: 'Report content',
    reportReasonPlaceholder: 'Reason for reporting (e.g., plagiarism, abuse)...',
    moderationTitle: 'Public Content Moderation (PRJ-11 / ADM-08)',
    hideContentBtn: 'Hide',
    restoreContentBtn: 'Restore',
    unsubscribeTitle: 'Notification Unsubscribe',
  },
};
