import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiKeysModule } from '../api-keys/api-keys.module';
import { MessagingModule } from '../messaging/messaging.module';
import { NotificationModule } from '../notification/notification.module';
import { RateLimiterModule } from '../rate-limiter/rate-limiter.module';
import { RecipientsModule } from '../recipients/recipients.module';
import { UserModule } from '../user/user.module';
import { Message } from './message.entity';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import { UsageService } from './usage.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Message]),
    ApiKeysModule,
    MessagingModule,
    NotificationModule,
    RateLimiterModule,
    RecipientsModule,
    UserModule,
  ],
  controllers: [MessagesController],
  providers: [MessagesService, UsageService],
  exports: [MessagesService],
})
export class MessagesModule {}
