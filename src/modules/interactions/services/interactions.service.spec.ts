import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { Repository, QueryFailedError } from 'typeorm';
import { InteractionsService } from './interactions.service';
import { Like } from '../entities/like.entity';
import { PostsService } from '../../posts/services/posts.service';

describe('InteractionsService', () => {
  let service: InteractionsService;
  let likeRepository: Repository<Like>;
  let postsService: PostsService;
  let notificationQueue: any;

  const mockPost = {
    id: 'post-123',
    authorId: 'author-456',
    content: 'Test post',
    mediaUrl: null,
    likeCount: 5,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockLike = {
    id: 'like-789',
    postId: 'post-123',
    userId: 'user-999',
    createdAt: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InteractionsService,
        {
          provide: getRepositoryToken(Like),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: PostsService,
          useValue: {
            findById: jest.fn(),
            incrementLikeCount: jest.fn(),
          },
        },
        {
          provide: getQueueToken('notifications'),
          useValue: {
            add: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<InteractionsService>(InteractionsService);
    likeRepository = module.get<Repository<Like>>(getRepositoryToken(Like));
    postsService = module.get<PostsService>(PostsService);
    notificationQueue = module.get(getQueueToken('notifications'));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('likePost', () => {
    it('should successfully like a post and increment counter', async () => {
      // Arrange
      jest.spyOn(postsService, 'findById').mockResolvedValue(mockPost as any);
      jest.spyOn(likeRepository, 'create').mockReturnValue(mockLike as any);
      jest.spyOn(likeRepository, 'save').mockResolvedValue(mockLike as any);
      jest.spyOn(postsService, 'incrementLikeCount').mockResolvedValue();
      jest.spyOn(notificationQueue, 'add').mockResolvedValue({} as any);

      const updatedPost = { ...mockPost, likeCount: 6 };
      jest
        .spyOn(postsService, 'findById')
        .mockResolvedValueOnce(mockPost as any)
        .mockResolvedValueOnce(updatedPost as any);

      // Act
      const result = await service.likePost('post-123', 'user-999');

      // Assert
      expect(result.success).toBe(true);
      expect(result.likeCount).toBe(6);
      expect(result.message).toBe('Post liked successfully');
      expect(result.alreadyLiked).toBe(false);
      expect(postsService.incrementLikeCount).toHaveBeenCalledWith('post-123');
      expect(notificationQueue.add).toHaveBeenCalledWith(
        'like-notification',
        expect.objectContaining({
          postId: 'post-123',
          userId: 'user-999',
        }),
        expect.any(Object),
      );
    });

    it('should handle duplicate like gracefully (idempotent)', async () => {
      // Arrange - Simulate UNIQUE constraint violation
      const duplicateError = new QueryFailedError(
        'INSERT INTO likes',
        [],
        new Error(
          'duplicate key value violates unique constraint "UQ_likes_post_user"',
        ),
      );

      jest.spyOn(postsService, 'findById').mockResolvedValue(mockPost as any);
      jest.spyOn(likeRepository, 'create').mockReturnValue(mockLike as any);
      jest.spyOn(likeRepository, 'save').mockRejectedValue(duplicateError);

      // Act
      const result = await service.likePost('post-123', 'user-999');

      // Assert - Should return success with alreadyLiked flag
      expect(result.success).toBe(true);
      expect(result.likeCount).toBe(5); // Original count
      expect(result.message).toBe('Post already liked');
      expect(result.alreadyLiked).toBe(true);
      expect(postsService.incrementLikeCount).not.toHaveBeenCalled();
    });

    it('should throw error if post does not exist', async () => {
      // Arrange
      jest
        .spyOn(postsService, 'findById')
        .mockRejectedValue(new Error('Post not found'));

      // Act & Assert
      await expect(service.likePost('invalid-post', 'user-999')).rejects.toThrow(
        'Post not found',
      );
    });
  });
});
