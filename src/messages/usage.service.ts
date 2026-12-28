import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { UserService } from '../user/user.service';
import { UsageDto } from './dto/message.dto';

const today = () => new Date().toISOString().slice(0, 10);

/** Counts the messages that cost money or can be abused: email, SMS and push. */
@Injectable()
export class UsageService {
  constructor(
    private readonly db: DataSource,
    private readonly users: UserService,
  ) {}

  /** Takes one message from today's limit. A single statement, so parallel requests cannot exceed it. */
  async reserve(manager: EntityManager, ownerId: number): Promise<string> {
    const day = today();
    const rows = await manager.query<unknown[]>(
      `INSERT INTO api_usage ("ownerId", day, sent)
       SELECT id, $2::date, 1 FROM "user" WHERE id = $1 AND "dailyLimit" > 0
       ON CONFLICT ("ownerId", day) DO UPDATE SET sent = api_usage.sent + 1
       WHERE api_usage.sent < (SELECT "dailyLimit" FROM "user" WHERE id = $1)
       RETURNING sent`,
      [ownerId, day],
    );
    if (rows.length) return day;
    const { dailyLimit } = await this.users.getById(ownerId);
    if (!dailyLimit)
      throw new ForbiddenException(
        'Email, SMS and push are not enabled for this account. Ask the operator for a daily limit.',
      );
    throw new HttpException(
      `Daily limit of ${dailyLimit} messages reached. It resets at midnight UTC.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  async release(manager: EntityManager, ownerId: number, day: string) {
    await manager.query(
      `UPDATE api_usage SET sent = sent - 1
       WHERE "ownerId" = $1 AND day = $2::date AND sent > 0`,
      [ownerId, day],
    );
  }

  async get(ownerId: number): Promise<UsageDto> {
    const day = today();
    const { dailyLimit } = await this.users.getById(ownerId);
    const rows = await this.db.query<{ sent: number }[]>(
      `SELECT sent FROM api_usage WHERE "ownerId" = $1 AND day = $2::date`,
      [ownerId, day],
    );
    return { day, sent: rows[0]?.sent ?? 0, dailyLimit };
  }
}
