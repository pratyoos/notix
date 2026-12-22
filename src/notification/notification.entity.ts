import { Entity, PrimaryColumn, Column, Index } from 'typeorm';

@Entity()
@Index(['recipientId', 'sentAt'])
export class Notification {
  @PrimaryColumn('uuid') id: string;
  @Column() recipientId: number;
  @Column({ default: 'in-app' }) type: string;
  @Column('timestamptz', { nullable: true }) readAt: Date | null;
  @Column() message: string;
  @Column({ nullable: true }) title?: string;
  @Column('jsonb', { nullable: true }) metadata?: object;
  @Column('timestamptz') sentAt: Date;
}
