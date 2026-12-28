import { DeliveryService } from './delivery.service';
import { InboxEvents } from './inbox-events.service';
import {
  NotFoundException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { ILike, IsNull, Not, Repository } from 'typeorm';
import { EventPublisher } from '../messaging/publisher/event.publisher';
import {
  NotificationEvent,
  QueuedNotificationDto,
  parseEvent,
} from './dto/notification-event.dto';
import {
  NotificationContent,
  SendNotificationDto,
} from './dto/send-notification.dto';
import { between } from '../common/between';
import { contains } from '../common/like';
import { pageOptions } from '../common/pagination.dto';
import {
  ListNotificationsQueryDto,
  NotificationPageDto,
  UpdatedCountDto,
} from './dto/list-notifications.dto';
import { Notification } from './notification.entity';

@Injectable()
export class NotificationService {
  constructor(
    private readonly publisher: EventPublisher,
    @InjectRepository(Notification)
    private readonly inbox: Repository<Notification>,
    private readonly delivery: DeliveryService,
    private readonly events: InboxEvents,
  ) {}

  /** Called by the worker. Throwing makes the queue retry. */
  async receive(payload: unknown): Promise<void> {
    const event = parseEvent(payload);
    const { id, recipientId, title, message, metadata, sentAt } = event;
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
    if (created)
      await this.events.changed(recipientId, { event: 'created', id });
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
    if (result.affected)
      await this.events.changed(recipientId, { event: 'read', id });
    return this.get(recipientId, id);
  }

  async markUnread(recipientId: number, id: string) {
    const result = await this.inbox.update(
      { id, recipientId, readAt: Not(IsNull()) },
      { readAt: null },
    );
    if (result.affected)
      await this.events.changed(recipientId, { event: 'unread', id });
    return this.get(recipientId, id);
  }

  async readAll(recipientId: number): Promise<UpdatedCountDto> {
    const { affected } = await this.inbox.update(
      { recipientId, readAt: IsNull() },
      { readAt: new Date() },
    );
    if (affected) await this.events.changed(recipientId, { event: 'read-all' });
    return { updated: affected ?? 0 };
  }

  async get(recipientId: number, id: string) {
    const row = await this.inbox.findOneBy({ recipientId, id });
    if (!row) throw new NotFoundException('Notification not found');
    return row;
  }

  async remove(recipientId: number, id: string): Promise<void> {
    const { affected } = await this.inbox.delete({ recipientId, id });
    if (!affected) throw new NotFoundException('Notification not found');
    await this.events.changed(recipientId, { event: 'deleted', id });
  }

  async sendNotification(
    body: SendNotificationDto,
    recipientId: number,
  ): Promise<QueuedNotificationDto> {
    if (
      body.recipientId !== undefined &&
      body.recipientId !== recipientId &&
      body.recipientId !== String(recipientId)
    )
      throw new ForbiddenException();
    return this.enqueue(body, recipientId);
  }

  /** Callers must have checked that the sender may notify this recipient. */
  async enqueue(
    body: NotificationContent,
    recipientId: number,
  ): Promise<QueuedNotificationDto> {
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

  async list(
    recipientId: number,
    query: ListNotificationsQueryDto,
  ): Promise<NotificationPageDto> {
    const { page, limit, skip } = pageOptions(query);
    const { type, status, search, from, to } = query;
    const filters = {
      recipientId,
      type,
      readAt: status && (status === 'unread' ? IsNull() : Not(IsNull())),
      sentAt: between(from, to),
    };
    const match = search ? ILike(contains(search)) : undefined;
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    const [items, total] = await this.inbox.findAndCount({
      where: match
        ? [
            { ...filters, title: match },
            { ...filters, message: match },
          ]
        : filters,
      // The ID keeps pages stable when entries share a timestamp.
      order: { sentAt: direction, id: direction },
      skip,
      take: limit,
    });
    return { items, total, page, limit };
  }
}
