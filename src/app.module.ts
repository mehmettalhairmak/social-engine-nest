import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import databaseConfig from './common/config/database.config';
import redisConfig from './common/config/redis.config';
import queueConfig from './common/config/queue.config';
import { PostsModule } from './modules/posts/posts.module';
import { InteractionsModule } from './modules/interactions/interactions.module';
import { NotificationsModule } from './modules/notifications/notifications.module';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      load: [databaseConfig, redisConfig, queueConfig],
    }),

    // Database
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): TypeOrmModuleOptions => {
        const config = configService.get<TypeOrmModuleOptions>('database');
        if (!config) {
          throw new Error('Database configuration not found');
        }
        return config;
      },
    }),

    // Queue (BullMQ with Redis)
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const redisConf = configService.get('redis');
        if (!redisConf) {
          throw new Error('Redis configuration not found');
        }
        return { connection: redisConf };
      },
    }),

    // Feature Modules
    PostsModule,
    InteractionsModule,
    NotificationsModule,
  ],
})
export class AppModule {}
