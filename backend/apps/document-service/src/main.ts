// Must stay the first import: loads apps/document-service/.env before any
// controller module reads process.env at import time (upload size limit).
import './load-env';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as cookieParser from 'cookie-parser';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { assertRequiredEnv } from '../../../libs/common/src/config/service-env';
import { assertDatabaseRuntime } from '../../../libs/service-config/src/database-runtime';
import { AppModule } from './app.module';
import { bindHost, requireInternalIdentity } from '../../../libs/common/src/auth/require-internal-identity';

assertRequiredEnv(['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']);
assertDatabaseRuntime('document');

async function bootstrap() {
 const app = await NestFactory.create(AppModule);
 // refuse calls that do not come signed from the API Gateway or another DealPulse service
 app.use(requireInternalIdentity());
 app.use(cookieParser());
 app.setGlobalPrefix('api/v1');
 app.useGlobalPipes(
   new ValidationPipe({
     whitelist: true,
     forbidNonWhitelisted: true,
     transform: true,
     transformOptions: { enableImplicitConversion: true },
   }),
 );
 app.enableCors();
 const config = new DocumentBuilder()
   .setTitle('DealPulse Document Service API')
   .setDescription('API documentation for DealPulse Document Service')
   .setVersion('1.0')
   .addBearerAuth()
   .build();
 const document = SwaggerModule.createDocument(app, config);
 SwaggerModule.setup('api/docs', app, document);
 const port = Number(process.env.PORT ?? 3005);
 await app.listen(port, bindHost());
}
bootstrap();