import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as cookieParser from 'cookie-parser';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import {
  assertRequiredEnv,
  loadServiceEnv,
} from '../../../libs/common/src/config/service-env';
import { assertDatabaseRuntime } from '../../../libs/service-config/src/database-runtime';
import { AppModule } from './app.module';
import { CHANGED_BY_HEADER } from './common/constants/lead-lifecycle.constants';
import { bindHost, requireInternalIdentity } from '../../../libs/common/src/auth/require-internal-identity';

loadServiceEnv('lead-service');
assertRequiredEnv(['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']);
assertDatabaseRuntime('lead');

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // refuse calls that do not come signed from the API Gateway or another DealPulse service
  app.use(requireInternalIdentity());
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.setGlobalPrefix('api/v1', {
    exclude: ['api/docs'],
  });
  app.enableCors();

  const config = new DocumentBuilder()
    .setTitle('DealPulse Lead Service API')
    .setDescription(
      `Lead CRUD, qualification, history, and lifecycle APIs for DealPulse. ` +
        `Authenticated user identity is expected via the \`${CHANGED_BY_HEADER}\` header until the shared JWT module (libs/security) is integrated.`,
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3002;
  await app.listen(port, bindHost());
}

void bootstrap();