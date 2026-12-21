import { NestFactory } from '@nestjs/core';
import * as cookieParser from 'cookie-parser';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import {
  assertRequiredEnv,
  loadServiceEnv,
} from '../../../libs/common/src/config/service-env';
import { assertDatabaseRuntime } from '../../../libs/service-config/src/database-runtime';
import { AppModule } from './app.module';
import { DomainErrorFilter } from './shared/domain-error.filter';
import { bindHost, requireInternalIdentity } from '../../../libs/common/src/auth/require-internal-identity';

loadServiceEnv('approval-service');
assertRequiredEnv(['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']);
assertDatabaseRuntime('approval');

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // refuse calls that do not come signed from the API Gateway or another DealPulse service
  app.use(requireInternalIdentity());
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new DomainErrorFilter());
  app.enableCors();

  const config = new DocumentBuilder()
    .setTitle('DealPulse Approval Service')
    .setDescription('Scope 1 approval and decision mock API')
    .setVersion('1.0')
    .addApiKey({ type: 'apiKey', name: 'x-mock-token', in: 'header' }, 'mock-token')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(process.env['PORT'] ?? 3006, bindHost());
}
void bootstrap();