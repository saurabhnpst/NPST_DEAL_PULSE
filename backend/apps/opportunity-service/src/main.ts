import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { assertDatabaseRuntime } from '../../../libs/service-config/src/database-runtime';
import { loadEnvFiles } from './config/load-env';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { bindHost, requireInternalIdentity } from '../../../libs/common/src/auth/require-internal-identity';

loadEnvFiles();
assertDatabaseRuntime('opportunity');

function listenPort(): number {
  const raw = process.env.OPPORTUNITY_SERVICE_PORT || process.env.PORT || '3003';
  const port = Number(raw);
  return Number.isFinite(port) && port > 0 ? port : 3003;
}

async function bootstrap() {
  const port = listenPort();
  const app = await NestFactory.create(AppModule);
  // refuse calls that do not come signed from the API Gateway or another DealPulse service
  app.use(requireInternalIdentity());
  configureApp(app);
  const swagger = new DocumentBuilder()
    .setTitle('DealPulse Opportunity Service')
    .setDescription('Opportunities pipeline and stage workflows')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swagger));
  await app.listen(port, bindHost());
  // eslint-disable-next-line no-console
  console.log(`opportunity-service listening on http://localhost:${port}/api/v1/health`);
}

bootstrap().catch((err: NodeJS.ErrnoException) => {
  const port = listenPort();
  if (err?.code === 'EADDRINUSE') {
    // eslint-disable-next-line no-console
    console.error(
      `Port ${port} is already in use. Stop the other instance (e.g. fuser -k ${port}/tcp) or set OPPORTUNITY_SERVICE_PORT.`,
    );
    process.exit(1);
  }
  throw err;
});