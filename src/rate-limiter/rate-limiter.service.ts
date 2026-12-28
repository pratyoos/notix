import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

export interface RateLimitResult {
  allowed: boolean;
  current: number;
  limit: number;
  windowSeconds: number;
}

@Injectable()
export class RateLimiterService {
  private readonly defaultLimit = Number(process.env.RATE_LIMIT_MAX) || 5;
  /** Applies to API key requests, counted per account. */
  readonly apiLimit = Number(process.env.API_RATE_LIMIT_MAX) || 120;
  private readonly defaultWindow = Number(process.env.RATE_LIMIT_WINDOW) || 60;

  constructor(private readonly redisService: RedisService) {}

  async checkLimit(
    identifier: string,
    limit = this.defaultLimit,
    windowSeconds = this.defaultWindow,
  ): Promise<RateLimitResult> {
    const client = this.redisService.getClient();
    const key = `rate_limit:${identifier}`;
    const current = Number(
      await client.eval(
        `
      local n = redis.call('INCR',KEYS[1])
      if n == 1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end
      return n
    `,
        1,
        key,
        windowSeconds,
      ),
    );

    return {
      allowed: current <= limit,
      current,
      limit,
      windowSeconds,
    };
  }
}
