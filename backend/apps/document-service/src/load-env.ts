import { loadServiceEnv } from '../../../libs/common/src/config/service-env';

/**
 * Side-effect module: main.ts imports it first. Controllers read env values
 * (e.g. the Multer upload limit) when they are imported, which happens before
 * bootstrap() runs, so the service `.env` must be loaded before AppModule is.
 */
loadServiceEnv('document-service');
