import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { join } from 'node:path';

export function configureApp(app: NestExpressApplication): void {
  // Number of reverse proxies in front of the API. Rate limits need the real client IP.
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || 0);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  // Homepage and guide.
  app.useStaticAssets(join(__dirname, '..', 'public'));

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Notix API')
      .setDescription(
        'New here? Start with the [guide](/docs/) or go back to the [homepage](/). To try the /v1 endpoints, create a key with /api-keys and paste it under Authorize. The other endpoints use the token from /auth/login.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .addApiKey({ type: 'apiKey', in: 'header', name: 'X-API-Key' }, 'api-key')
      .build(),
  );
  SwaggerModule.setup('reference', app, document, {
    jsonDocumentUrl: 'openapi.json',
    customSiteTitle: 'Notix API reference',
    customfavIcon: '/favicon.svg',
    customCss: '.swagger-ui .topbar { display: none }',
  });
}
