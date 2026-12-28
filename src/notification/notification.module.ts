import { AuthModule } from '../auth/auth.module';
import { RedisModule } from '../redis/redis.module';
import { RateLimiterModule } from '../rate-limiter/rate-limiter.module';
import { LiveService } from './live.service';
import { HealthController } from './health.controller';
import { DeliveryService } from './delivery.service';
import { InboxEvents } from './inbox-events.service';
import { Module } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { NotificationController } from './notification.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from './notification.entity';
import { MessagingModule } from '../messaging/messaging.module';

@Module({
  imports: [
    AuthModule,
    RedisModule,
    RateLimiterModule,
    TypeOrmModule.forFeature([Notification]),
    MessagingModule,
  ],
  controllers: [HealthController, NotificationController],
  providers: [DeliveryService, InboxEvents, LiveService, NotificationService],
  exports: [DeliveryService, NotificationService],
})
export class NotificationModule {}
