import { BadRequestException, Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import type { NotificationEvent } from './dto/notification-event.dto';
import type { NotificationType } from './dto/send-notification.dto';

type Routes = Record<string, { email?: string; sms?: string; push?: string }>;
type ExternalType = Exclude<NotificationType, 'in-app'>;

export interface Outgoing {
  id: string;
  type: ExternalType;
  address: string;
  title?: string;
  message: string;
}

@Injectable()
export class DeliveryService {
  private readonly routes = JSON.parse(
    process.env.NOTIX_DESTINATIONS || '{}',
  ) as Routes;

  /** The address configured in NOTIX_DESTINATIONS for an account's own notifications. */
  destination(id: number, type?: NotificationType) {
    if (!type || type === 'in-app') return '';
    const address = this.routes[id]?.[type];
    if (!address)
      throw new BadRequestException('Channel unavailable for this user');
    this.assertAvailable(type, address);
    return address;
  }

  /** Checks that the provider is configured and the address is safe to pass to it. */
  assertAvailable(type: ExternalType, address: string) {
    const env = process.env;
    const available = {
      email:
        env.SMTP_URL &&
        env.SMTP_FROM &&
        /^[^\s@,;<>]+@[^\s@,;<>]+$/.test(address),
      sms:
        env.TWILIO_ACCOUNT_SID &&
        env.TWILIO_AUTH_TOKEN &&
        env.TWILIO_FROM &&
        /^\+[1-9]\d{6,14}$/.test(address),
      push: env.NTFY_URL && env.NTFY_TOKEN && /^[\w-]+$/.test(address),
    };
    if (!available[type])
      throw new BadRequestException('Channel unavailable for this user');
  }

  async send(event: NotificationEvent) {
    const { recipientId, type, message, title, id } = event;
    const address = this.destination(recipientId, type);
    if (!address || !type || type === 'in-app') return;
    await this.deliver({ id, type, address, title, message });
  }

  async deliver({ id, type, address, title, message }: Outgoing) {
    this.assertAvailable(type, address);
    const env = process.env;
    if (type === 'email') {
      const smtp = createTransport({
        url: env.SMTP_URL!,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 15000,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      await smtp.sendMail({
        from: env.SMTP_FROM,
        to: { name: '', address },
        subject: title || 'Notification',
        text: message,
        messageId: '<' + id + '@notix.local>',
      });
      return;
    }
    if (type === 'sms') {
      const sid = env.TWILIO_ACCOUNT_SID!;
      await this.post(
        'https://api.twilio.com/2010-04-01/Accounts/' +
          encodeURIComponent(sid) +
          '/Messages.json',
        'Basic ' +
          Buffer.from(sid + ':' + env.TWILIO_AUTH_TOKEN).toString('base64'),
        new URLSearchParams({
          From: env.TWILIO_FROM!,
          To: address,
          Body: message,
        }),
      );
      return;
    }
    await this.post(
      env.NTFY_URL!,
      'Bearer ' + env.NTFY_TOKEN,
      JSON.stringify({ topic: address, title, message }),
    );
  }

  private async post(
    url: string,
    authorization: string,
    body: string | URLSearchParams,
  ) {
    const response = await fetch(url, {
      method: 'POST',
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: {
        authorization,
        ...(typeof body === 'string'
          ? { 'Content-Type': 'application/json' }
          : {}),
      },
    });
    await response.body?.cancel();
    if (response.ok) return;
    if (
      response.status >= 400 &&
      response.status < 500 &&
      ![408, 429].includes(response.status)
    )
      throw new BadRequestException('Provider rejected delivery');
    throw new Error('Provider temporarily unavailable');
  }
}
