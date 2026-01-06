import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { Like } from './entities/like.entity';
import { InteractionsService } from './services/interactions.service';
import { InteractionsController } from './controllers/interactions.controller';
import { PostsModule } from '../posts/posts.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Like]),
    PostsModule,
    BullModule.registerQueue({
      name: 'notifications',
    }),
  ],
  controllers: [InteractionsController],
  providers: [InteractionsService],
  exports: [InteractionsService],
})
export class InteractionsModule {}
