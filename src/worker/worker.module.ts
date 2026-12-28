import { Module } from '@nestjs/common';
import { MessagesModule } from '../messages/messages.module';
import { MessagingModule } from '../messaging/messaging.module';
import { NotificationModule } from '../notification/notification.module';
import { WorkerService } from './worker.service';

@Module({
  imports: [MessagesModule, MessagingModule, NotificationModule],
  providers: [WorkerService],
})
export class WorkerModule {}
