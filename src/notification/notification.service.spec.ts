import { DeliveryService } from './delivery.service';
import type { InboxEvents } from './inbox-events.service';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { EventConsumer } from '../messaging/consumer/event.consumer';
import type { EventPublisher } from '../messaging/publisher/event.publisher';
import { NotificationService } from './notification.service';
import type { Notification } from './notification.entity';

describe('NotificationService', () => {
  const publishNotification = jest.fn();
  const service = new NotificationService(
    { publishNotification } as unknown as EventPublisher,
    {} as EventConsumer,
    {} as Repository<Notification>,
    new DeliveryService(),
    {} as InboxEvents,
  );

  it('rejects invalid content and cross-user sends before publishing', async () => {
    await expect(service.sendNotification({ message: ' ' }, 1)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.sendNotification({ message: 'hi', recipientId: '2' }, 1),
    ).rejects.toThrow(ForbiddenException);
    expect(publishNotification).not.toHaveBeenCalled();
  });

  it('returns the published ID and assigns the authenticated recipient', async () => {
    const result = await service.sendNotification({ message: 'hello' }, 1);
    expect(result.data.recipientId).toBe(1);
    expect(result.data.id).toBeTruthy();
    expect(publishNotification).toHaveBeenCalledWith(result.data);
  });

  it('propagates unconfirmed publishes', async () => {
    publishNotification.mockRejectedValueOnce(new Error('unconfirmed'));
    await expect(
      service.sendNotification({ message: 'hi' }, 1),
    ).rejects.toThrow('unconfirmed');
  });
});
