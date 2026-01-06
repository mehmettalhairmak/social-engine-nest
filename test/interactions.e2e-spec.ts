import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PostsService } from '../src/modules/posts/services/posts.service';
import { DataSource } from 'typeorm';

/**
 * E2E Test: Like Interaction Flow
 *
 * Tests the complete interaction lifecycle:
 * 1. Create a post
 * 2. Like the post
 * 3. Verify like count increments
 * 4. Test idempotency (duplicate like)
 * 5. Verify final state
 */
describe('Interactions E2E', () => {
  let app: INestApplication;
  let postsService: PostsService;
  let dataSource: DataSource;
  let testPostId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();

    postsService = moduleFixture.get<PostsService>(PostsService);
    dataSource = moduleFixture.get<DataSource>(DataSource);
  });

  afterAll(async () => {
    // Cleanup: Drop all data
    await dataSource.dropDatabase();
    await app.close();
  });

  beforeEach(async () => {
    // Create a test post for each test
    const post = await postsService.create(
      'test-author-123',
      'This is a test post for E2E testing',
      null,
    );
    testPostId = post.id;
  });

  describe('POST /v1/posts/:id/like', () => {
    it('should successfully like a post', async () => {
      const response = await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({ userId: 'test-user-456' })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        likeCount: 1,
        message: 'Post liked successfully',
        alreadyLiked: false,
      });
    });

    it('should handle duplicate like idempotently', async () => {
      // First like
      await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({ userId: 'test-user-789' })
        .expect(200);

      // Duplicate like (should be idempotent)
      const response = await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({ userId: 'test-user-789' })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        likeCount: 1, // Should still be 1, not 2
        message: 'Post already liked',
        alreadyLiked: true,
      });
    });

    it('should increment like count correctly with multiple users', async () => {
      // User 1 likes
      await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({ userId: 'user-1' })
        .expect(200);

      // User 2 likes
      await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({ userId: 'user-2' })
        .expect(200);

      // User 3 likes
      const response = await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({ userId: 'user-3' })
        .expect(200);

      expect(response.body.likeCount).toBe(3);
    });

    it('should return 404 for non-existent post', async () => {
      await request(app.getHttpServer())
        .post('/v1/posts/00000000-0000-0000-0000-000000000000/like')
        .send({ userId: 'test-user-999' })
        .expect(404);
    });

    it('should validate request body (missing userId)', async () => {
      await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({}) // Missing userId
        .expect(400);
    });
  });

  describe('GET /v1/posts/:id', () => {
    it('should return post with correct like count after likes', async () => {
      // Like the post twice with different users
      await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({ userId: 'user-alpha' })
        .expect(200);

      await request(app.getHttpServer())
        .post(`/v1/posts/${testPostId}/like`)
        .send({ userId: 'user-beta' })
        .expect(200);

      // Verify GET endpoint returns correct count
      const response = await request(app.getHttpServer())
        .get(`/v1/posts/${testPostId}`)
        .expect(200);

      expect(response.body).toMatchObject({
        id: testPostId,
        authorId: 'test-author-123',
        content: 'This is a test post for E2E testing',
        likeCount: 2,
      });
    });

    it('should return 404 for non-existent post', async () => {
      await request(app.getHttpServer())
        .get('/v1/posts/00000000-0000-0000-0000-000000000000')
        .expect(404);
    });
  });
});
