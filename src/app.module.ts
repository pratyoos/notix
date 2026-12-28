import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from './admin/admin.module';
import { ApiKeysModule } from './api-keys/api-keys.module';
import { MessagesModule } from './messages/messages.module';
import { RecipientsModule } from './recipients/recipients.module';
import { WorkerModule } from './worker/worker.module';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import databaseConfig from './config/database.config';
import { RateLimiterModule } from './rate-limiter/rate-limiter.module';
import { RedisModule } from './redis/redis.module';
import { NotificationModule } from './notification/notification.module';

const db = databaseConfig().database;

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: db.host,
      port: db.port,
      username: db.username,
      password: db.password,
      database: db.database,
      autoLoadEntities: true,
      synchronize: false,
    }),
    AdminModule,
    AuthModule,
    UserModule,
    RedisModule,
    RateLimiterModule,
    NotificationModule,
    ApiKeysModule,
    RecipientsModule,
    MessagesModule,
    WorkerModule,
  ],
})
export class AppModule {}
