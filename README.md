# Social Engine (NestJS)

A production-ready, high-performance backend foundation for a social network platform. This project demonstrates best practices for handling scalable interactions, atomic operations, and event-driven architecture using NestJS, PostgreSQL, Redis, and BullMQ.

## Business Context

This social engine handles high-traffic user interactions on short-form posts, similar to platforms like Twitter, Instagram, or TikTok. The architecture prioritizes:

- **Read-heavy workloads** (users scroll feeds constantly)
- **High concurrency** (thousands of simultaneous likes)
- **Data consistency** (no duplicate likes, accurate counts)
- **Async processing** (notifications don't block user experience)

## Architecture Highlights

### Counter Cache Strategy

**The Problem**: Counting likes with `SELECT COUNT(*)` becomes slow at scale (O(n) complexity).

**Our Solution**: Optimistic counter cache with atomic increments
- ✅ `posts.like_count` column provides O(1) read performance
- ✅ Database-level atomic increment: `UPDATE posts SET like_count = like_count + 1`
- ✅ UNIQUE constraint prevents duplicate likes
- ✅ Eventual consistency safety net via reconciliation jobs (future)

### Concurrency Handling

```
User A and B like simultaneously:
┌─────────────────────────────────────────┐
│ Transaction 1 (User A)                  │
│ 1. INSERT INTO likes (UNIQUE check)     │
│ 2. UPDATE posts SET count = count + 1   │  ← Atomic operation
└─────────────────────────────────────────┘
┌─────────────────────────────────────────┐
│ Transaction 2 (User B)                  │
│ 1. INSERT INTO likes (UNIQUE check)     │
│ 2. UPDATE posts SET count = count + 1   │  ← Row-level locking prevents lost updates
└─────────────────────────────────────────┘
```

PostgreSQL guarantees:
- UNIQUE constraint enforces idempotency
- Row-level locks prevent race conditions
- Atomic increment prevents lost updates

### Event-Driven Notifications

```
POST /v1/posts/:id/like
     ↓
[Controller] → [Service]
     ↓
1. Create Like (UNIQUE constraint check)
2. Increment Counter (Atomic operation)
     ↓
3. ✅ Return 200 OK immediately (fast response)
     ↓
4. Queue BullMQ Job (fire-and-forget)
     ↓
[Background Worker]
     ↓
Process notification (push, email, WebSocket)
```

**Benefits**:
- HTTP response time: ~50ms (not blocked by notification)
- BullMQ handles retries and persistence
- Horizontal scaling: Add more workers independently

## Tech Stack

- **Framework**: NestJS (TypeScript)
- **Database**: PostgreSQL 16 (with connection pooling)
- **ORM**: TypeORM
- **Cache/Queue**: Redis + BullMQ
- **Validation**: class-validator
- **Testing**: Jest (unit + E2E)
- **Containerization**: Docker & Docker Compose

## Project Structure

```
src/
├── common/
│   └── config/              # Database, Redis, Queue configs
├── modules/
│   ├── posts/
│   │   ├── entities/        # Post entity (with like_count)
│   │   ├── services/        # Business logic
│   │   └── controllers/     # REST endpoints
│   ├── interactions/
│   │   ├── entities/        # Like entity (UNIQUE constraint)
│   │   ├── services/        # Like logic (idempotent)
│   │   └── controllers/     # POST /like endpoint
│   └── notifications/
│       └── processors/      # BullMQ background workers
└── main.ts
```

## Getting Started

### Prerequisites

- Node.js 18+
- Docker & Docker Compose
- Yarn or npm

### 1. Clone and Install

```bash
git clone <repo-url>
cd social-engine-nest
yarn install
```

### 2. Start Infrastructure (PostgreSQL + Redis)

```bash
docker-compose up -d
```

This starts:
- PostgreSQL on `localhost:5432`
- Redis on `localhost:6379`

### 3. Configure Environment

The `.env` file is already created with default values:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=social_user
DB_PASSWORD=social_pass
DB_NAME=social_engine
REDIS_HOST=localhost
REDIS_PORT=6379
```

### 4. Run the Application

```bash
# Development mode (auto-reload)
yarn start:dev

# Production mode
yarn build
yarn start:prod
```

The API will be available at `http://localhost:3000`

## API Endpoints

### GET /v1/posts/:id

Retrieve a post with its like count.

**Response**:
```json
{
  "id": "uuid",
  "authorId": "uuid",
  "content": "Amazing sunset!",
  "mediaUrl": "https://...",
  "likeCount": 42,
  "createdAt": "2025-01-06T12:00:00Z",
  "updatedAt": "2025-01-06T12:30:00Z"
}
```

### POST /v1/posts/:id/like

Like a post (idempotent operation).

**Request**:
```json
{
  "userId": "uuid"
}
```

**Response (Success)**:
```json
{
  "success": true,
  "likeCount": 43,
  "message": "Post liked successfully",
  "alreadyLiked": false
}
```

**Response (Duplicate - Idempotent)**:
```json
{
  "success": true,
  "likeCount": 43,
  "message": "Post already liked",
  "alreadyLiked": true
}
```

## Testing

```bash
# Unit tests
yarn test

# E2E tests (requires running database)
yarn test:e2e

# Test coverage
yarn test:cov
```

### Test Coverage

- **Unit Test**: `interactions.service.spec.ts`
  - Tests like creation logic
  - Tests duplicate like handling (idempotency)
  - Tests error cases (non-existent posts)

- **E2E Test**: `interactions.e2e-spec.ts`
  - Tests complete interaction flow
  - Tests concurrent likes from multiple users
  - Tests validation and error responses

## Database Schema

### Posts Table

```sql
CREATE TABLE posts (
  id UUID PRIMARY KEY,
  author_id UUID NOT NULL,
  content TEXT NOT NULL,
  media_url VARCHAR(500),
  like_count INTEGER DEFAULT 0,  -- Counter cache
  created_at TIMESTAMP NOT NULL,
  updated_at TIMESTAMP NOT NULL
);

CREATE INDEX idx_posts_author ON posts(author_id);
```

### Likes Table

```sql
CREATE TABLE likes (
  id UUID PRIMARY KEY,
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  created_at TIMESTAMP NOT NULL,
  CONSTRAINT UQ_likes_post_user UNIQUE (post_id, user_id)  -- Idempotency
);

CREATE INDEX idx_likes_post_id ON likes(post_id);
CREATE INDEX idx_likes_user_id ON likes(user_id);
```

## Performance Considerations

### Read Performance (GET /posts/:id)
- **Complexity**: O(1) - Single index lookup
- **Query**: `SELECT * FROM posts WHERE id = ?`
- **No COUNT(*)**, **No JOIN** - Just read the cached counter
- **Latency**: ~5-10ms

### Write Performance (POST /posts/:id/like)
- **Complexity**: O(1) - Two index operations
- **Operations**:
  1. INSERT into likes (UNIQUE check)
  2. Atomic UPDATE of like_count
- **Latency**: ~20-50ms (including notification queue)

### Horizontal Scaling
- Add read replicas for GET endpoints
- Add more BullMQ workers for notifications
- Connection pooling handles concurrent writes (configured: 5-20 connections)

## Monitoring & Observability (Future)

Recommended additions:
- **Metrics**: Prometheus + Grafana (track like rate, queue length)
- **Tracing**: OpenTelemetry (trace request flow)
- **Logging**: Structured logs (JSON format for aggregation)
- **Alerts**: Monitor counter drift (reconciliation job)

## Production Checklist

- [ ] Add JWT authentication (currently accepts userId in body)
- [ ] Implement rate limiting (prevent spam likes)
- [ ] Add database migrations (TypeORM migrations)
- [ ] Set up CI/CD pipeline
- [ ] Configure environment-specific configs (dev/staging/prod)
- [ ] Add health check endpoints
- [ ] Implement graceful shutdown
- [ ] Add monitoring and alerting
- [ ] Set up database backups
- [ ] Implement counter reconciliation job (cron)

## License

This project is open-source and available under the MIT License.
