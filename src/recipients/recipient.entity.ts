import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** Someone an API customer sends messages to. */
@Entity()
export class Recipient {
  @PrimaryColumn('uuid') id: string;
  @Column() ownerId: number;
  @Column() externalId: string;
  @Column('varchar', { nullable: true }) email: string | null;
  @Column('varchar', { nullable: true }) phone: string | null;
  @Column() pushTopic: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
