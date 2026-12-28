import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
export const topic = (process.env.DB_NAME || 'notix') + ':events';

export type InboxChange =
  | { event: 'created' | 'read' | 'unread' | 'deleted'; id: string }
  | { event: 'read-all' };

@Injectable()
export class InboxEvents {
  constructor(private readonly redis: RedisService) {}
  private readonly logger = new Logger(InboxEvents.name);
  async changed(userId: number, change: InboxChange) {
    const client = this.redis.getClient();
    try {
      await client
        .multi()
        .del('notix:unread:' + userId)
        .publish(topic, JSON.stringify({ userId, ...change }))
        .exec();
    } catch {
      this.logger.warn('Redis unavailable, inbox clients should refresh');
    }
  }
  async unread(userId: number, load: () => Promise<number>) {
    const client = this.redis.getClient();
    const key = 'notix:unread:' + userId;
    const cached = await client.get(key).catch(() => null);
    if (cached !== null && cached !== 'loading') return Number(cached);
    // Invalidation removes the placeholder too, so an older query cannot refill an empty key.
    const claimed = await client
      .set(key, 'loading', 'EX', 15, 'NX')
      .catch(() => null);
    const count = await load();
    if (claimed)
      await client
        .eval(
          "if redis.call('GET',KEYS[1]) == 'loading' then return redis.call('SET',KEYS[1],ARGV[1],'EX',15) end",
          1,
          key,
          count,
        )
        .catch(() => null);
    return count;
  }
}
