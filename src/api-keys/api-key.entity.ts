import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity()
export class ApiKey {
  @PrimaryColumn('uuid') id: string;
  @Column() ownerId: number;
  @Column() name: string;
  /** The start of the key, so people can tell their keys apart. */
  @Column() prefix: string;
  /** SHA-256 of the key. The key itself is never stored. */
  @Column() hash: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @Column('timestamptz', { nullable: true }) lastUsedAt: Date | null;
}
