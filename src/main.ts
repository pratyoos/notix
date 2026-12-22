import 'dotenv/config';
import { LiveService } from './notification/live.service';
import type { Server } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap(): Promise<void> {
  if (process.env.NOTIX_MODE === 'worker') {
    const worker = await NestFactory.createApplicationContext(AppModule);
    worker.enableShutdownHooks();
    return;
  }
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const port = process.env.PORT ?? 3000;
  const logger = new Logger('Bootstrap');

  try {
    await app.init();
    app.get(LiveService).attach(app.getHttpServer() as Server);
    await app.listen(port);
    logger.log(`Application is running on port ${port}`);
  } catch (error) {
    logger.error('Failed to start application', error);
    process.exit(1);
  }
}

void bootstrap();
