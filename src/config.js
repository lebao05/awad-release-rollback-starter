const env = process.env.APP_ENV ?? 'development';
const adminToken = process.env.ADMIN_TOKEN ?? 'dev-secret';

if (env === 'production' && (!adminToken.trim() || adminToken === 'dev-secret')) {
  throw new Error('Invalid production configuration: ADMIN_TOKEN must be set to a non-default value');
}

export const config = {
  env,
  port: 3000,
  dbPath: process.env.DB_PATH ?? './data/app.db',
  baseUrl: process.env.BASE_URL ?? 'http://localhost:3000',
  adminToken,
  version: process.env.APP_VERSION ?? 'dev',
};
