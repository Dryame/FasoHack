import { LanguageCode } from '@prisma/client';

export type NotificationEventType =
  | 'SECURITY_ALERT'
  | 'INVITATION'
  | 'PARTICIPATION_STATUS'
  | 'WAITLIST_DECISION'
  | 'ANNOUNCEMENT'
  | 'MILESTONE_REMINDER'
  | 'RESULTS_PUBLISHED'
  | 'SUPPORT_RESOLVED'
  | 'NEW_OPPORTUNITY';

// NOT-05 : Modèles WhatsApp pré-approuvés (tout message hors liste est bloqué)
export const APPROVED_WHATSAPP_TEMPLATES: ReadonlySet<NotificationEventType> = new Set([
  'PARTICIPATION_STATUS',
  'WAITLIST_DECISION',
  'ANNOUNCEMENT',
  'MILESTONE_REMINDER',
  'RESULTS_PUBLISHED',
  'SUPPORT_RESOLVED',
  'NEW_OPPORTUNITY',
]);

interface RenderedTemplate {
  title: string;
  body: string;
}

const TEMPLATES: Record<NotificationEventType, Record<LanguageCode, RenderedTemplate>> = {
  SECURITY_ALERT: {
    FR: {
      title: 'Alerte de sécurité FasoHack',
      body: 'Une action sensible a été effectuée sur votre compte.',
    },
    EN: {
      title: 'FasoHack Security Alert',
      body: 'A sensitive security action occurred on your account.',
    },
  },
  INVITATION: {
    FR: {
      title: "Invitation à rejoindre une équipe",
      body: 'Vous avez reçu une invitation pour rejoindre une équipe sur FasoHack.',
    },
    EN: {
      title: 'Team Invitation',
      body: 'You have been invited to join a team on FasoHack.',
    },
  },
  PARTICIPATION_STATUS: {
    FR: {
      title: 'Mise à jour de participation',
      body: 'Le statut de votre participation au hackathon a été mis à jour.',
    },
    EN: {
      title: 'Participation Status Update',
      body: 'Your team participation status has been updated.',
    },
  },
  WAITLIST_DECISION: {
    FR: {
      title: "Décision sur votre liste d'attente",
      body: "L'organisateur a statué sur votre inscription en liste d'attente.",
    },
    EN: {
      title: 'Waitlist Decision',
      body: 'The organizer made a decision on your waitlisted registration.',
    },
  },
  ANNOUNCEMENT: {
    FR: {
      title: 'Nouvelle annonce hackathon',
      body: 'Une nouvelle annonce a été publiée par les organisateurs.',
    },
    EN: {
      title: 'New Hackathon Announcement',
      body: 'A new announcement has been published by the organizers.',
    },
  },
  MILESTONE_REMINDER: {
    FR: {
      title: "Rappel d'échéance hackathon",
      body: 'Un jalon important approche bientôt. Pensez à vérifier votre soumission.',
    },
    EN: {
      title: 'Hackathon Milestone Reminder',
      body: 'An important hackathon milestone is approaching soon.',
    },
  },
  RESULTS_PUBLISHED: {
    FR: {
      title: 'Résultats publiés',
      body: 'Les résultats et lauréats du hackathon sont désormais disponibles.',
    },
    EN: {
      title: 'Results Published',
      body: 'The hackathon results and laureates are now available.',
    },
  },
  SUPPORT_RESOLVED: {
    FR: {
      title: 'Demande de support résolue',
      body: 'Votre demande de support a été traitée par un mentor ou organisateur.',
    },
    EN: {
      title: 'Support Request Resolved',
      body: 'Your support request has been resolved.',
    },
  },
  NEW_OPPORTUNITY: {
    FR: {
      title: 'Nouvelle opportunité de hackathon',
      body: 'Un nouveau hackathon correspondant à vos critères vient d’être publié.',
    },
    EN: {
      title: 'New Hackathon Opportunity',
      body: 'A new hackathon matching your alert criteria has been published.',
    },
  },
};

export function renderNotificationTemplate(
  eventType: string,
  language: LanguageCode,
  customDetail?: string,
): RenderedTemplate {
  const key = (eventType in TEMPLATES ? eventType : 'ANNOUNCEMENT') as NotificationEventType;
  const base = TEMPLATES[key][language] ?? TEMPLATES[key][LanguageCode.FR];
  return {
    title: base.title,
    body: customDetail ? `${base.body} ${customDetail}` : base.body,
  };
}
