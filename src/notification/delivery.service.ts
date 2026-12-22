import { BadRequestException, Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import type {
  NotificationEvent,
  SendNotificationDto,
} from './dto/send-notification.dto';

type Routes = Record<string, { email?: string; sms?: string; push?: string }>;
@Injectable()
export class DeliveryService {
  private readonly routes = JSON.parse(
    process.env.NOTIX_DESTINATIONS || '{}',
  ) as Routes;

  destination(id: number, type: SendNotificationDto['type']) {
    if (!type || type === 'in-app') return '';
    const address = this.routes[id]?.[type];
    const env = process.env;
    if (
      !address ||
      (type === 'email' &&
        (!env.SMTP_URL ||
          !env.SMTP_FROM ||
          !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(address))) ||
      (type === 'sms' &&
        (!env.TWILIO_ACCOUNT_SID ||
          !env.TWILIO_AUTH_TOKEN ||
          !env.TWILIO_FROM ||
          !/^\+[1-9]\d{6,14}$/.test(address))) ||
      (type === 'push' &&
        (!env.NTFY_URL || !env.NTFY_TOKEN || !/^[\w-]+$/.test(address)))
    )
      throw new BadRequestException('Channel unavailable for this user');
    return address;
  }

  async send(event: NotificationEvent) {
    const { recipientId, type, message, title, id } = event;
    const address = this.destination(recipientId, type);
    const env = process.env;
    if (!address) return;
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
