import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { ConfirmChannel } from 'amqplib';
import config from '../../config/rabbitmq.config';
import { RabbitmqConnection } from '../rabbitmq.connection';
import type { NotificationEvent } from '../../notification/dto/notification-event.dto';

export function publishConfirmed(
  channel: ConfirmChannel,
  queue: string,
  body: Buffer,
  attempt = 0,
) {
  return new Promise<void>((resolve, reject) => {
    channel.sendToQueue(
      queue,
      body,
      {
        persistent: true,
        headers: { 'x-notix-attempt': attempt },
        contentType: 'application/json',
      },
      (error: Error | null) => (error ? reject(error) : resolve()),
    );
  });
}

@Injectable()
export class EventPublisher {
  constructor(private readonly broker: RabbitmqConnection) {}

  async publishNotification(
    payload: NotificationEvent | { messageId: string },
  ) {
    try {
      await publishConfirmed(
        this.broker.getChannel(),
        config.queue,
        Buffer.from(JSON.stringify(payload)),
      );
    } catch {
      throw new ServiceUnavailableException('Notification publish unconfirmed');
    }
  }
}
