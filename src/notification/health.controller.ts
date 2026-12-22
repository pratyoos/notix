import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  RabbitmqConnection,
  delays,
  retryQueue,
} from '../messaging/rabbitmq.connection';
import { RedisService } from '../redis/redis.service';
import config from '../config/rabbitmq.config';

@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DataSource,
    private readonly redis: RedisService,
    private readonly broker: RabbitmqConnection,
  ) {}
  @Get() live() {
    return { status: 'ok' };
  }
  @Get('ready') async ready() {
    try {
      const channel = this.broker.getChannel();
      await Promise.all([
        this.db.query('SELECT 1'),
        this.redis.getClient().ping(),
      ]);
      const { consumerCount, messageCount } = await channel.checkQueue(
        config.queue,
      );
      const failed = await channel.checkQueue(config.queue + '.failed');
      const retry = await Promise.all(
        delays.map((ms) => channel.checkQueue(retryQueue(ms))),
      );
      const metrics = {
        workers: consumerCount,
        queued: messageCount,
        failed: failed.messageCount,
        retrying: retry.reduce((n, q) => n + q.messageCount, 0),
      };
      if (!consumerCount)
        throw new ServiceUnavailableException({
          status: 'no workers',
          ...metrics,
        });
      return { status: 'ready', ...metrics };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('Dependency unavailable');
    }
  }
}
