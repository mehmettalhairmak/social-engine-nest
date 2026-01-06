import { DataSource } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Post } from '../src/modules/posts/entities/post.entity';
import { Like } from '../src/modules/interactions/entities/like.entity';

/**
 * Simple seed script to create test posts
 * Run: ts-node -r tsconfig-paths/register scripts/seed.ts
 */

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'social_user',
  password: process.env.DB_PASSWORD || 'social_pass',
  database: process.env.DB_NAME || 'social_engine',
  entities: [Post, Like],
  synchronize: true, // Auto-create tables
  logging: false, // Less verbose
});

async function seed() {
  try {
    await dataSource.initialize();
    console.log('✅ Connected to database');

    // Create sample posts
    const posts = [
      {
        id: uuidv4(),
        authorId: uuidv4(), // UUID format
        content: 'Beautiful sunset at the beach! 🌅',
        mediaUrl: 'https://example.com/sunset.jpg',
        likeCount: 0,
      },
      {
        id: uuidv4(),
        authorId: uuidv4(), // UUID format
        content: 'Just finished my morning run! Feeling energized 💪',
        mediaUrl: null,
        likeCount: 0,
      },
      {
        id: uuidv4(),
        authorId: uuidv4(), // UUID format
        content: 'Check out this amazing recipe I tried today!',
        mediaUrl: 'https://example.com/recipe.jpg',
        likeCount: 0,
      },
    ];

    for (const post of posts) {
      await dataSource.query(
        `INSERT INTO posts (id, "authorId", content, "mediaUrl", "likeCount", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
         ON CONFLICT (id) DO NOTHING`,
        [post.id, post.authorId, post.content, post.mediaUrl, post.likeCount],
      );
      console.log(`📝 Created post: ${post.id}`);
      console.log(`   Content: "${post.content}"`);
    }

    console.log('\n✅ Seed completed successfully!');
    console.log('\n🔗 Test the API:');
    posts.forEach((post) => {
      console.log(`   GET  http://localhost:3000/v1/posts/${post.id}`);
      console.log(`   POST http://localhost:3000/v1/posts/${post.id}/like`);
      console.log('');
    });

    await dataSource.destroy();
  } catch (error) {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  }
}

seed();
