import { Module } from '@nestjs/common';
import { NotificationModule } from '../notification/notification.module';
import { RateLimiterModule } from '../rate-limiter/rate-limiter.module';
import { UserModule } from '../user/user.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [NotificationModule, RateLimiterModule, UserModule],
  controllers: [AdminController],
})
export class AdminModule {}
