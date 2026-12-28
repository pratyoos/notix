import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiKeysModule } from '../api-keys/api-keys.module';
import { RateLimiterModule } from '../rate-limiter/rate-limiter.module';
import { Recipient } from './recipient.entity';
import { RecipientsController } from './recipients.controller';
import { RecipientsService } from './recipients.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Recipient]),
    ApiKeysModule,
    RateLimiterModule,
  ],
  controllers: [RecipientsController],
  providers: [RecipientsService],
  exports: [RecipientsService],
})
export class RecipientsModule {}
