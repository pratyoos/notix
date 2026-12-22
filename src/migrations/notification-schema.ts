import type { MigrationInterface, QueryRunner } from 'typeorm';

export class NotificationSchema1797800000000 implements MigrationInterface {
  async up(query: QueryRunner) {
    await query.query(`CREATE TABLE IF NOT EXISTS "user" (
 id serial PRIMARY KEY, email varchar NOT NULL UNIQUE,
 password varchar NOT NULL, role varchar NOT NULL DEFAULT 'user'
 )`);
    await query.query(`CREATE TABLE IF NOT EXISTS notification (
 id uuid PRIMARY KEY, "recipientId" integer NOT NULL,
 message varchar NOT NULL, title varchar, metadata jsonb,
 "sentAt" timestamptz NOT NULL
 )`);
    await query.query(`ALTER TABLE notification
 ADD COLUMN IF NOT EXISTS type varchar NOT NULL DEFAULT 'in-app',
 ADD COLUMN IF NOT EXISTS "readAt" timestamptz`);
    await query.query(
      `CREATE INDEX IF NOT EXISTS inbox_by_time ON notification ("recipientId","sentAt")`,
    );
    await query.query(
      `CREATE INDEX IF NOT EXISTS inbox_unread ON notification ("recipientId") WHERE "readAt" IS NULL`,
    );
  }
  down(): Promise<void> {
    throw new Error(
      'Forward-only baseline. Restore a database backup to roll back.',
    );
  }
}
