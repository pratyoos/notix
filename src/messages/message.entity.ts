import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import type { NotificationType } from '../notification/dto/send-notification.dto';
import { Recipient } from '../recipients/recipient.entity';

export const messageStatuses = ['queued', 'delivered', 'failed'] as const;
export type MessageStatus = (typeof messageStatuses)[number];

/** A message an API customer sent to one of their recipients. */
@Entity()
export class Message {
  @PrimaryColumn('uuid') id: string;
  @Column() ownerId: number;
  @Column('uuid') recipientId: string;
  @ManyToOne(() => Recipient)
  @JoinColumn({ name: 'recipientId' })
  recipient: Recipient;
  @Column('varchar') type: NotificationType;
  @Column('varchar', { nullable: true }) title: string | null;
  @Column() message: string;
  @Column('jsonb', { nullable: true }) metadata: object | null;
  @Column('varchar') status: MessageStatus;
  @Column('varchar', { nullable: true }) error: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Column('timestamptz', { nullable: true }) deliveredAt: Date | null;
  @Column('timestamptz', { nullable: true }) readAt: Date | null;
}
