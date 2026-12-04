import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LanguageCode, NotificationChannelType } from '@prisma/client';
import type { EnvConfig } from '../../../config/env.validation';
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
  language?: LanguageCode;
}

const HTTP_TIMEOUT_MS = 10_000;

@Injectable()
export class ChannelDeliveryAdapter {
  private readonly logger = new Logger(ChannelDeliveryAdapter.name);

  constructor(
    private readonly mailer: MailerService,
    @Optional() private readonly configService?: ConfigService<EnvConfig, true>,
  ) {}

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
        await this.sendViaWhatsAppCloudApi(payload);
        return;

      case NotificationChannelType.SMS:
        await this.sendViaSmsGateway(payload);
        return;
    }
  }

  private async sendViaWhatsAppCloudApi(payload: DeliveryPayload): Promise<void> {
    const apiUrl = this.configService?.get('WHATSAPP_API_URL', { infer: true }) ?? '';
    const phoneNumberId =
      this.configService?.get('WHATSAPP_PHONE_NUMBER_ID', { infer: true }) ?? '';
    const accessToken = this.configService?.get('WHATSAPP_ACCESS_TOKEN', { infer: true }) ?? '';

    if (!apiUrl || !phoneNumberId || !accessToken) {
      this.logger.log(
        `Mode bac à sable WhatsApp (modèle ${payload.eventType}) — identifiants Cloud API non configurés.`,
      );
      return;
    }

    const endpoint = `${apiUrl.replace(/\/+$/, '')}/${phoneNumberId}/messages`;
    const langCode = payload.language === LanguageCode.EN ? 'en' : 'fr';
    const templateName = `fasohack_${payload.eventType.toLowerCase()}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: payload.destination.replace(/[^0-9+]/g, ''),
        type: 'template',
        template: {
          name: templateName,
          language: { code: langCode },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: payload.title.slice(0, 120) },
                { type: 'text', text: payload.body.slice(0, 900) },
              ],
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`WhatsApp Cloud API HTTP ${response.status}: ${errorText.slice(0, 200)}`);
    }
  }

  private async sendViaSmsGateway(payload: DeliveryPayload): Promise<void> {
    const provider = this.configService?.get('SMS_PROVIDER', { infer: true }) ?? 'LOG';
    const apiUrl = this.configService?.get('SMS_API_URL', { infer: true }) ?? '';
    const apiKey = this.configService?.get('SMS_API_KEY', { infer: true }) ?? '';
    const senderId = this.configService?.get('SMS_SENDER_ID', { infer: true }) ?? 'FasoHack';
    const message = `${payload.title} — ${payload.body}`.slice(0, 480);

    if (provider === 'LOG' || !apiUrl) {
      this.logger.log(
        `Mode bac à sable SMS (${payload.eventType}) — passerelle HTTP non configurée.`,
      );
      return;
    }

    if (provider === 'TWILIO') {
      const form = new URLSearchParams({
        To: payload.destination,
        From: senderId,
        Body: message,
      });
      const headers: Record<string, string> = {
        'Content-Type': 'application/x-www-form-urlencoded',
      };
      if (apiKey) {
        headers.Authorization = `Basic ${Buffer.from(apiKey).toString('base64')}`;
      }
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: form.toString(),
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });
      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`Passerelle SMS Twilio HTTP ${response.status}: ${errorText.slice(0, 200)}`);
      }
      return;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: payload.destination,
        sender: senderId,
        message,
        eventType: payload.eventType,
      }),
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`Passerelle SMS HTTP ${response.status}: ${errorText.slice(0, 200)}`);
    }
  }
}
