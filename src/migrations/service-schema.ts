import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ServiceSchema1798500000000 implements MigrationInterface {
  async up(query: QueryRunner) {
    // Zero keeps email, SMS and push off until an admin sets a limit.
    await query.query(
      `ALTER TABLE "user" ADD COLUMN "dailyLimit" integer NOT NULL DEFAULT 0`,
    );
    await query.query(`CREATE TABLE api_key (
 id uuid PRIMARY KEY,
 "ownerId" integer NOT NULL REFERENCES "user" ON DELETE CASCADE,
 name varchar NOT NULL, prefix varchar NOT NULL, hash varchar NOT NULL UNIQUE,
 "createdAt" timestamptz NOT NULL DEFAULT now(), "lastUsedAt" timestamptz
 )`);
    await query.query(`CREATE INDEX api_key_owner ON api_key ("ownerId")`);
    await query.query(`CREATE TABLE recipient (
 id uuid PRIMARY KEY,
 "ownerId" integer NOT NULL REFERENCES "user" ON DELETE CASCADE,
 "externalId" varchar NOT NULL, email varchar, phone varchar,
 "pushTopic" varchar NOT NULL UNIQUE,
 "createdAt" timestamptz NOT NULL DEFAULT now(),
 UNIQUE ("ownerId", "externalId")
 )`);
    await query.query(`CREATE TABLE message (
 id uuid PRIMARY KEY,
 "ownerId" integer NOT NULL REFERENCES "user" ON DELETE CASCADE,
 "recipientId" uuid NOT NULL REFERENCES recipient ON DELETE CASCADE,
 type varchar NOT NULL, title varchar, message varchar NOT NULL,
 metadata jsonb, status varchar NOT NULL DEFAULT 'queued', error varchar,
 "createdAt" timestamptz NOT NULL DEFAULT now(),
 "deliveredAt" timestamptz, "readAt" timestamptz
 )`);
    await query.query(
      `CREATE INDEX message_by_time ON message ("ownerId", "createdAt")`,
    );
    await query.query(
      `CREATE INDEX message_recipient ON message ("recipientId", "createdAt")`,
    );
    await query.query(`CREATE TABLE api_usage (
 "ownerId" integer NOT NULL REFERENCES "user" ON DELETE CASCADE,
 day date NOT NULL, sent integer NOT NULL,
 PRIMARY KEY ("ownerId", day)
 )`);
  }
  down(): Promise<void> {
    throw new Error('Forward-only. Restore a database backup to roll back.');
  }
}
