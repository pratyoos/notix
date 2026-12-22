import { BadRequestException } from '@nestjs/common';

export interface SendNotificationDto {
  recipientId?: string | number;
  message: string;
  title?: string;
  type?: 'in-app' | 'email' | 'sms' | 'push';
  metadata?: Record<string, unknown>;
}

export interface NotificationEvent extends SendNotificationDto {
  id: string;
  recipientId: number;
  sentAt: string;
}

export function validateBody(body: SendNotificationDto) {
  if (
    !body ||
    typeof body.message !== 'string' ||
    !body.message.trim() ||
    body.message.length > 4000 ||
    (body.title !== undefined &&
      (typeof body.title !== 'string' ||
        /[\r\n]/.test(body.title) ||
        body.title.length > 200)) ||
    (body.metadata !== undefined &&
      (!body.metadata ||
        typeof body.metadata !== 'object' ||
        Array.isArray(body.metadata)))
  ) {
    throw new BadRequestException('Invalid notification content');
  }
  if (
    body.type !== undefined &&
    !['in-app', 'email', 'sms', 'push'].includes(body.type)
  )
    throw new BadRequestException('Unsupported notification type');
}
