import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { IsInt, IsISO8601, IsUUID, Min, validateSync } from 'class-validator';
import { NotificationContent } from './send-notification.dto';

/** The message that travels through RabbitMQ. */
export class NotificationEvent extends NotificationContent {
  @IsUUID('4')
  id: string;

  @IsInt()
  @Min(1)
  recipientId: number;

  @IsISO8601({ strict: true })
  sentAt: string;
}

export class QueuedNotificationDto {
  /** @example queued */
  status: string;
  data: NotificationEvent;
}

/** Queue messages bypass the HTTP validation pipe, so check them here. */
export function parseEvent(payload: unknown): NotificationEvent {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    throw new BadRequestException('Invalid notification event');
  const event = plainToInstance(NotificationEvent, payload);
  if (validateSync(event).length)
    throw new BadRequestException('Invalid notification event');
  return event;
}
