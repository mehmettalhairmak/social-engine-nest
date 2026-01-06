import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Post } from '../entities/post.entity';
import { PostResponseDto } from '../dto/post-response.dto';

/**
 * PostsService
 *
 * Handles post retrieval with optimized like count reads.
 * Read-heavy operations leverage the counter cache for performance.
 */
@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
  ) {}

  /**
   * Get post by ID
   *
   * Performance: O(1) index lookup, no JOIN, no COUNT(*)
   * Returns cached like_count directly from posts table
   */
  async findById(id: string): Promise<PostResponseDto> {
    const post = await this.postRepository.findOne({
      where: { id },
    });

    if (!post) {
      throw new NotFoundException(`Post with ID ${id} not found`);
    }

    return PostResponseDto.fromEntity(post);
  }

  /**
   * Create a sample post (for testing purposes)
   */
  async create(
    authorId: string,
    content: string,
    mediaUrl?: string,
  ): Promise<Post> {
    const post = this.postRepository.create({
      authorId,
      content,
      mediaUrl: mediaUrl || null,
      likeCount: 0,
    });

    return this.postRepository.save(post);
  }

  /**
   * Increment like count atomically
   *
   * Critical: Uses database-level atomic increment to prevent race conditions
   * UPDATE posts SET like_count = like_count + 1 WHERE id = ?
   */
  async incrementLikeCount(postId: string): Promise<void> {
    await this.postRepository.increment({ id: postId }, 'likeCount', 1);
  }
}
