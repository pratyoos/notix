import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, randomUUID } from 'node:crypto';
import { ILike, Repository } from 'typeorm';
import { contains } from '../common/like';
import { pageOptions } from '../common/pagination.dto';
import {
  ListRecipientsQueryDto,
  RecipientDto,
  RecipientPageDto,
  SaveRecipientDto,
} from './dto/recipient.dto';
import { Recipient } from './recipient.entity';

export const toRecipientDto = (recipient: Recipient): RecipientDto => ({
  id: recipient.externalId,
  email: recipient.email,
  phone: recipient.phone,
  pushTopic: recipient.pushTopic,
  createdAt: recipient.createdAt,
});

@Injectable()
export class RecipientsService {
  constructor(
    @InjectRepository(Recipient)
    private readonly recipients: Repository<Recipient>,
  ) {}

  /** Creates the recipient, or replaces the contact details of an existing one. */
  async save(
    ownerId: number,
    externalId: string,
    { email, phone }: SaveRecipientDto,
  ): Promise<Recipient> {
    await this.recipients
      .createQueryBuilder()
      .insert()
      .values({
        id: randomUUID(),
        ownerId,
        externalId,
        email: email ?? null,
        phone: phone ?? null,
        // Generated, so customers sharing a push server cannot reach each other's topics.
        pushTopic: 'ntx-' + randomBytes(16).toString('hex'),
      })
      .orUpdate(['email', 'phone'], ['ownerId', 'externalId'])
      .execute();
    return this.get(ownerId, externalId);
  }

  async get(ownerId: number, externalId: string): Promise<Recipient> {
    const found = await this.recipients.findOneBy({ ownerId, externalId });
    if (!found) throw new NotFoundException('Recipient not found');
    return found;
  }

  async list(
    ownerId: number,
    query: ListRecipientsQueryDto,
  ): Promise<RecipientPageDto> {
    const { page, limit, skip } = pageOptions(query);
    const match = query.search ? ILike(contains(query.search)) : undefined;
    const [rows, total] = await this.recipients.findAndCount({
      where: match
        ? [
            { ownerId, externalId: match },
            { ownerId, email: match },
          ]
        : { ownerId },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip,
      take: limit,
    });
    return { items: rows.map(toRecipientDto), total, page, limit };
  }

  async remove(ownerId: number, externalId: string): Promise<void> {
    const { affected } = await this.recipients.delete({ ownerId, externalId });
    if (!affected) throw new NotFoundException('Recipient not found');
  }
}
