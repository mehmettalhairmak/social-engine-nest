import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export default registerAs(
  'database',
  (): TypeOrmModuleOptions => ({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'social_user',
    password: process.env.DB_PASSWORD || 'social_pass',
    database: process.env.DB_NAME || 'social_engine',
    entities: [__dirname + '/../../**/*.entity{.ts,.js}'],
    synchronize: process.env.DB_SYNCHRONIZE === 'true',
    logging: process.env.DB_LOGGING === 'true',
    // Connection pool configuration for high concurrency
    extra: {
      max: 20, // Maximum connections in pool
      min: 5, // Minimum connections in pool
      idleTimeoutMillis: 30000,
    },
  }),
);
