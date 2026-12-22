import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { connect, type ChannelModel, type ConfirmChannel } from 'amqplib';
import config from '../config/rabbitmq.config';

export const delays = [5000, 30000, 180000];
export const retryQueue = (delay: number) => config.queue + '.retry.' + delay;
@Injectable()
export class RabbitmqConnection implements OnModuleDestroy {
  private connection?: ChannelModel;
  private channel?: ConfirmChannel;
  private retry?: NodeJS.Timeout;
  private stopping = false;
  private readonly logger = new Logger(RabbitmqConnection.name);

  getChannel(): ConfirmChannel {
    if (!this.channel)
      throw new ServiceUnavailableException('Notification queue unavailable');
    return this.channel;
  }

  async start(
    subscribe: (channel: ConfirmChannel) => Promise<void>,
  ): Promise<void> {
    const reconnect = () => {
      if (this.stopping || this.retry) return;
      this.retry = setTimeout(() => {
        this.retry = undefined;
        void this.start(subscribe);
      }, 5000);
    };
    try {
      const connection = await connect(config.uri, { timeout: 5000 });
      connection.on('error', (error: Error) =>
        this.logger.error(error.message),
      );
      if (this.stopping) return await connection.close();
      this.connection = connection;
      connection.on('close', () => {
        this.channel = undefined;
        this.connection = undefined;
        reconnect();
      });
      const channel = await connection.createConfirmChannel();
      channel.on('error', (error: Error) => this.logger.error(error.message));
      channel.on('close', () => {
        this.channel = undefined;
        if (!this.stopping) void connection.close().catch(() => {});
      });
      await channel.assertQueue(config.queue, config.options);
      await channel.assertQueue(config.queue + '.failed', config.options);
      for (const delay of delays)
        await channel.assertQueue(retryQueue(delay), {
          durable: true,
          messageTtl: delay,
          deadLetterExchange: '',
          deadLetterRoutingKey: config.queue,
        });
      await subscribe(channel);
      this.channel = channel;
    } catch (error) {
      this.logger.error('RabbitMQ setup failed', error);
      await this.connection?.close().catch(() => {});
      reconnect();
    }
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearTimeout(this.retry);
    await this.connection?.close();
  }
}
