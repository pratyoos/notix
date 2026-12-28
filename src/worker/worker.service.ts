import { Injectable, OnModuleInit } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { MessagesService } from '../messages/messages.service';
import { EventConsumer } from '../messaging/consumer/event.consumer';
import { NotificationService } from '../notification/notification.service';

/** The queue carries API messages by ID and account notifications in full. */
export function messageIdOf(payload: unknown): string | undefined {
  const id = (payload as { messageId?: unknown } | null)?.messageId;
  return isUUID(id) ? (id as string) : undefined;
}

@Injectable()
export class WorkerService implements OnModuleInit {
  constructor(
    private readonly consumer: EventConsumer,
    private readonly notifications: NotificationService,
    private readonly messages: MessagesService,
  ) {}

  onModuleInit() {
    return this.consumer.consumeNotifications(
      (payload) => {
        const id = messageIdOf(payload);
        return id
          ? this.messages.deliver(id)
          : this.notifications.receive(payload);
      },
      async (payload, reason) => {
        const id = messageIdOf(payload);
        if (id) await this.messages.markFailed(id, reason);
      },
    );
  }
}
