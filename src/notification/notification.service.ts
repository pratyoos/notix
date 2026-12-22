import { DeliveryService } from './delivery.service';
import { InboxEvents } from './inbox-events.service';
import {
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { EventPublisher } from '../messaging/publisher/event.publisher';
import { EventConsumer } from '../messaging/consumer/event.consumer';
import {
  NotificationEvent,
  SendNotificationDto,
  validateBody,
} from './dto/send-notification.dto';
import { Notification } from './notification.entity';

@Injectable()
export class NotificationService implements OnModuleInit {
  constructor(
    private readonly publisher: EventPublisher,
    private readonly consumer: EventConsumer,
    @InjectRepository(Notification)
    private readonly inbox: Repository<Notification>,
    private readonly delivery: DeliveryService,
    private readonly events: InboxEvents,
  ) {}

  onModuleInit() {
    return this.consumer.consumeNotifications(async (payload) => {
      const event = payload as NotificationEvent;
      validateBody(event);
      const { id, recipientId, title, message, metadata, sentAt } = event;
      if (
        typeof id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          id,
        ) ||
        !Number.isSafeInteger(recipientId) ||
        recipientId <= 0 ||
        typeof sentAt !== 'string' ||
        !Number.isFinite(Date.parse(sentAt))
      )
        throw new BadRequestException('Invalid notification event');
      // A unique insert serializes concurrent deliveries. Roll back on provider failure.
      const created = await this.inbox.manager.transaction(async (manager) => {
        const result = await manager
          .createQueryBuilder()
          .insert()
          .into(Notification)
          .values({
            id,
            recipientId,
            message,
            title,
            metadata,
            type: event.type ?? 'in-app',
            sentAt: new Date(sentAt),
          })
          .orIgnore()
          .returning('id')
          .execute();
        if (!(result.raw as unknown[]).length) return false;
        await this.delivery.send(event);
        return true;
      });
      if (created) await this.events.changed(recipientId, id, 'created');
    });
  }

  unread(recipientId: number) {
    return this.events.unread(recipientId, () =>
      this.inbox.countBy({ recipientId, readAt: IsNull() }),
    );
  }
  async read(recipientId: number, id: string) {
    const result = await this.inbox.update(
      { id, recipientId, readAt: IsNull() },
      { readAt: new Date() },
    );
    if (result.affected) await this.events.changed(recipientId, id, 'read');
    const row = await this.inbox.findOneBy({ recipientId, id });
    if (!row) throw new NotFoundException();
    return row;
  }

  async sendNotification(body: SendNotificationDto, recipientId: number) {
    validateBody(body);
    if (
      body.recipientId !== undefined &&
      body.recipientId !== recipientId &&
      body.recipientId !== String(recipientId)
    )
      throw new ForbiddenException();
    const { title, message, metadata } = body;
    const data: NotificationEvent = {
      id: randomUUID(),
      recipientId,
      message,
      title,
      metadata,
      type: body.type ?? 'in-app',
      sentAt: new Date().toISOString(),
    };
    this.delivery.destination(recipientId, data.type);
    await this.publisher.publishNotification(data);
    return { status: 'queued', data };
  }

  list(recipientId: number) {
    if (!Number.isSafeInteger(recipientId) || recipientId <= 0)
      throw new ForbiddenException();
    return this.inbox.find({
      where: { recipientId },
      order: { sentAt: 'DESC' },
      take: 50,
    });
  }
}
