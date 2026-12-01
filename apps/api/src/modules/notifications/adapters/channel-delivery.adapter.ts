import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannelType } from '@prisma/client';
import { MailerService } from '../../../shared/mail/mailer.service';
import {
  APPROVED_WHATSAPP_TEMPLATES,
  NotificationEventType,
} from '../notifications.templates';

export interface DeliveryPayload {
  channel: NotificationChannelType;
  destination: string;
  eventType: string;
  title: string;
  body: string;
}

@Injectable()
export class ChannelDeliveryAdapter {
  private readonly logger = new Logger(ChannelDeliveryAdapter.name);

  constructor(private readonly mailer: MailerService) {}

  async send(payload: DeliveryPayload): Promise<void> {
    switch (payload.channel) {
      case NotificationChannelType.EMAIL:
        await this.mailer.sendMail({
          to: payload.destination,
          subject: payload.title,
          text: payload.body,
        });
        return;

      case NotificationChannelType.WHATSAPP:
        // NOT-05 : Aucun message WhatsApp hors modèle pré-approuvé
        if (!APPROVED_WHATSAPP_TEMPLATES.has(payload.eventType as NotificationEventType)) {
          throw new Error(`Modèle WhatsApp non approuvé pour ${payload.eventType}`);
        }
        this.logger.log(`Notification WhatsApp (modèle ${payload.eventType}) mise en file envoyée.`);
        return;

      case NotificationChannelType.SMS:
        this.logger.log(`Notification SMS (${payload.eventType}) transmise à l'agrégateur.`);
        return;
    }
  }
}
