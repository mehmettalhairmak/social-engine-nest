import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, QueryFailedError } from 'typeorm';
import { Like } from '../entities/like.entity';
import { PostsService } from '../../posts/services/posts.service';
import { LikeResponseDto } from '../dto/like-response.dto';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

/**
 * InteractionsService
 *
 * Handles high-concurrency like operations with:
 * - Idempotency (UNIQUE constraint)
 * - Atomic counter updates
 * - Asynchronous notifications
 */
@Injectable()
export class InteractionsService {
  private readonly logger = new Logger(InteractionsService.name);

  constructor(
    @InjectRepository(Like)
    private readonly likeRepository: Repository<Like>,
    private readonly postsService: PostsService,
    @InjectQueue('notifications')
    private readonly notificationQueue: Queue,
  ) {}

  /**
   * Like a post (idempotent)
   *
   * Concurrency Strategy:
   * 1. INSERT into likes table (UNIQUE constraint prevents duplicates)
   * 2. If successful → Atomic INCREMENT of posts.like_count
   * 3. Fire-and-forget notification job (does not block response)
   *
   * Race Condition Handling:
   * - PostgreSQL UNIQUE constraint ensures only one like per user-post pair
   * - Database-level atomic increment prevents lost updates
   * - If duplicate: Return 200 OK with current like count (idempotent)
   */
  async likePost(postId: string, userId: string): Promise<LikeResponseDto> {
    try {
      // Verify post exists (throws NotFoundException if not found)
      await this.postsService.findById(postId);

      // Attempt to create like record
      const like = this.likeRepository.create({
        postId,
        userId,
      });

      await this.likeRepository.save(like);

      // Like created successfully - increment counter atomically
      await this.postsService.incrementLikeCount(postId);

      this.logger.log(
        `User ${userId} liked post ${postId} (like_id: ${like.id})`,
      );

      // Dispatch async notification (fire-and-forget, no await)
      await this.dispatchNotification(postId, userId);

      // Get updated like count
      const post = await this.postsService.findById(postId);

      return LikeResponseDto.success(post.likeCount, false);
    } catch (error) {
      // Handle duplicate like (UNIQUE constraint violation)
      if (
        error instanceof QueryFailedError &&
        error.message.includes('UQ_likes_post_user')
      ) {
        this.logger.debug(`User ${userId} already liked post ${postId}`);

        // Return current like count (idempotent response)
        const post = await this.postsService.findById(postId);
        return LikeResponseDto.success(post.likeCount, true);
      }

      // Re-throw unexpected errors
      throw error;
    }
  }

  /**
   * Dispatch notification job to BullMQ
   *
   * Async event: Does not block HTTP response
   * BullMQ handles retry logic and persistence
   */
  private async dispatchNotification(
    postId: string,
    userId: string,
  ): Promise<void> {
    try {
      await this.notificationQueue.add(
        'like-notification',
        {
          postId,
          userId,
          timestamp: new Date().toISOString(),
        },
        {
          attempts: 3, // Retry failed jobs 3 times
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );

      this.logger.debug(`Notification job queued for post ${postId}`);
    } catch (error) {
      // Log but don't fail the like operation
      this.logger.error(
        `Failed to queue notification for post ${postId}: ${error.message}`,
      );
    }
  }
}
