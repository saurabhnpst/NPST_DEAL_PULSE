import { config as loadEnv } from 'dotenv';
import { resolve } from 'path';

import { DataSource } from 'typeorm';

import {
  buildMysqlSslFromEnv,
  findBackendRoot,
} from '../../libs/service-config/src';
import { Document } from './src/entities/document.entity';
import { DocumentAttachment } from './src/entities/document-attachment.entity';
import { DocumentVersion } from './src/entities/document-version.entity';

const backendRoot = findBackendRoot(__dirname);
loadEnv({ path: resolve(backendRoot, 'apps', 'document-service', '.env') });

const ssl = buildMysqlSslFromEnv(backendRoot, process.env);

export default new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 3306),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  entities: [Document, DocumentVersion, DocumentAttachment],
  migrations: [resolve(__dirname, 'src/migrations/*.{ts,js}')],
  migrationsTableName: 'migrations',
  synchronize: false,
  ...(ssl ? { ssl } : {}),
});
 