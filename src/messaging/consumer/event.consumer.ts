import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import config from '../../config/rabbitmq.config';
import { delays, retryQueue, RabbitmqConnection } from '../rabbitmq.connection';
import { publishConfirmed } from '../publisher/event.publisher';

@Injectable()
export class EventConsumer {
  private readonly logger = new Logger(EventConsumer.name);
  constructor(private readonly broker: RabbitmqConnection) {}

  /** `onFailed` runs once a message will not be retried again. */
  consumeNotifications(
    handler: (payload: unknown) => Promise<void>,
    onFailed: (payload: unknown, reason: unknown) => Promise<void>,
  ) {
    if (process.env.NOTIX_MODE === 'api')
      return this.broker.start(() => Promise.resolve());
    return this.broker.start(async (channel) => {
      await channel.prefetch(10);
      await channel.consume(
        config.queue,
        (message) => {
          if (!message) {
            void channel.close().catch(() => {});
            return;
          }
          const processMessage = async () => {
            let payload: unknown;
            try {
              payload = JSON.parse(message.content.toString());
              await handler(payload);
            } catch (error) {
              const attempt = Number(
                message.properties.headers?.['x-notix-attempt'] ?? 0,
              );
              const delay = delays[attempt];
              const retry =
                delay &&
                !(
                  error instanceof BadRequestException ||
                  error instanceof SyntaxError
                );
              const target = retry
                ? retryQueue(delay)
                : config.queue + '.failed';
              this.logger.warn('Routing attempt ' + attempt + ' to ' + target);
              if (!retry) await onFailed(payload, error);
              await publishConfirmed(
                channel,
                target,
                message.content,
                attempt + 1,
              );
            }
            channel.ack(message);
          };
          // Closing requeues outstanding deliveries if the failed copy was unconfirmed.
          void processMessage().catch(() => channel.close().catch(() => {}));
        },
        { noAck: false },
      );
    });
  }
}
