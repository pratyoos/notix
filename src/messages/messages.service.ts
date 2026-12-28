import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { IsNull, Not, Repository } from 'typeorm';
import { between } from '../common/between';
import { pageOptions } from '../common/pagination.dto';
import { EventPublisher } from '../messaging/publisher/event.publisher';
import { DeliveryService } from '../notification/delivery.service';
import type { NotificationType } from '../notification/dto/send-notification.dto';
import { Recipient } from '../recipients/recipient.entity';
import { RecipientsService } from '../recipients/recipients.service';
import {
  ListMessagesQueryDto,
  MessageDto,
  MessagePageDto,
  SendMessageDto,
} from './dto/message.dto';
import { Message } from './message.entity';
import { UsageService } from './usage.service';

function addressFor(recipient: Recipient, type: NotificationType) {
  switch (type) {
    case 'email':
      return recipient.email;
    case 'sms':
      return recipient.phone;
    case 'push':
      return recipient.pushTopic;
    case 'in-app':
      return null;
  }
}

const toDto = (row: Message, recipient = row.recipient): MessageDto => ({
  id: row.id,
  recipient: recipient.externalId,
  type: row.type,
  title: row.title,
  message: row.message,
  metadata: row.metadata,
  status: row.status,
  error: row.error,
  createdAt: row.createdAt,
  deliveredAt: row.deliveredAt,
  readAt: row.readAt,
});

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message) private readonly messages: Repository<Message>,
    private readonly recipients: RecipientsService,
    private readonly usage: UsageService,
    private readonly delivery: DeliveryService,
    private readonly publisher: EventPublisher,
  ) {}

  async send(ownerId: number, body: SendMessageDto): Promise<MessageDto> {
    const recipient = await this.recipients.get(ownerId, body.recipient);
    const type = body.type ?? 'in-app';
    const external = type !== 'in-app';
    if (external) {
      const address = addressFor(recipient, type);
      if (!address)
        throw new BadRequestException(
          `Recipient has no ${type === 'sms' ? 'phone number' : 'email address'}`,
        );
      this.delivery.assertAvailable(type, address);
    }

    const { row, day } = await this.messages.manager.transaction(
      async (manager) => {
        const day = external
          ? await this.usage.reserve(manager, ownerId)
          : undefined;
        const row = await manager.save(
          manager.create(Message, {
            id: randomUUID(),
            ownerId,
            recipientId: recipient.id,
            type,
            title: body.title ?? null,
            message: body.message,
            metadata: body.metadata ?? null,
            status: 'queued',
            error: null,
            deliveredAt: null,
            readAt: null,
          }),
        );
        return { row, day };
      },
    );

    // Publish after the commit, so the worker always finds the row.
    try {
      await this.publisher.publishNotification({ messageId: row.id });
    } catch (error) {
      await this.messages.manager.transaction(async (manager) => {
        const { affected } = await manager.delete(Message, {
          id: row.id,
          status: 'queued',
        });
        if (affected && day) await this.usage.release(manager, ownerId, day);
      });
      throw error;
    }
    return toDto(row, recipient);
  }

  /** Called by the worker. Throwing makes the queue retry. */
  async deliver(id: string): Promise<void> {
    await this.messages.manager.transaction(async (manager) => {
      // The lock stops a redelivered queue message from sending twice in parallel.
      const row = await manager.findOne(Message, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row) throw new BadRequestException('Message no longer exists');
      if (row.status !== 'queued') return;
      if (row.type !== 'in-app') {
        const recipient = await manager.findOneByOrFail(Recipient, {
          id: row.recipientId,
        });
        const address = addressFor(recipient, row.type);
        if (!address)
          throw new BadRequestException('Recipient address was removed');
        await this.delivery.deliver({
          id: row.id,
          type: row.type,
          address,
          title: row.title ?? undefined,
          message: row.message,
        });
      }
      await manager.update(
        Message,
        { id },
        { status: 'delivered', deliveredAt: new Date() },
      );
    });
  }

  /** Called by the worker when no retries are left. */
  async markFailed(id: string, reason: unknown): Promise<void> {
    await this.messages.update(
      { id, status: 'queued' },
      {
        status: 'failed',
        // Other errors can include provider internals, so keep them in the logs.
        error:
          reason instanceof BadRequestException
            ? reason.message
            : 'Provider unavailable after every retry',
      },
    );
  }

  async list(
    ownerId: number,
    query: ListMessagesQueryDto,
  ): Promise<MessagePageDto> {
    const { page, limit, skip } = pageOptions(query);
    const { recipient, type, status, read, from, to } = query;
    const [rows, total] = await this.messages.findAndCount({
      relations: { recipient: true },
      where: {
        ownerId,
        type,
        status,
        recipient: recipient ? { externalId: recipient } : undefined,
        readAt: read && (read === 'true' ? Not(IsNull()) : IsNull()),
        createdAt: between(from, to),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip,
      take: limit,
    });
    return { items: rows.map((row) => toDto(row)), total, page, limit };
  }

  async get(ownerId: number, id: string): Promise<MessageDto> {
    const row = await this.messages.findOne({
      relations: { recipient: true },
      where: { ownerId, id },
    });
    if (!row) throw new NotFoundException('Message not found');
    return toDto(row);
  }

  async markRead(ownerId: number, id: string): Promise<MessageDto> {
    await this.messages.update(
      { ownerId, id, readAt: IsNull() },
      { readAt: new Date() },
    );
    return this.get(ownerId, id);
  }
}
