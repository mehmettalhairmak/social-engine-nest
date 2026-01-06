# Architecture Deep Dive

This document explains the technical decisions and architectural patterns used in the Social Engine.

## Table of Contents

1. [System Overview](#system-overview)
2. [Database Design](#database-design)
3. [Performance Strategy](#performance-strategy)
4. [Concurrency Control](#concurrency-control)
5. [Event-Driven Architecture](#event-driven-architecture)
6. [Scalability Considerations](#scalability-considerations)

## System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     Client Applications                      │
│              (Web, Mobile, Third-party APIs)                 │
└─────────────────────┬───────────────────────────────────────┘
                      │ HTTP/HTTPS
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                      NestJS Application                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │    Posts     │  │ Interactions │  │Notifications │      │
│  │   Module     │  │    Module    │  │   Module     │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────┬──────────────────┬─────────────────┬──────────────┘
          │                  │                 │
          ▼                  ▼                 ▼
┌─────────────────┐  ┌──────────────┐  ┌──────────────┐
│   PostgreSQL    │  │    Redis     │  │   BullMQ     │
│   (Persistent)  │  │   (Cache)    │  │  (Queue)     │
└─────────────────┘  └──────────────┘  └──────────────┘
```

## Database Design

### Entity Relationship

```
┌─────────────────────────────────────┐
│             Posts                   │
├─────────────────────────────────────┤
│ id (PK)           UUID              │
│ author_id         UUID              │◄─────┐
│ content           TEXT              │      │
│ media_url         VARCHAR           │      │
│ like_count        INTEGER (CACHE)   │      │
│ created_at        TIMESTAMP         │      │
│ updated_at        TIMESTAMP         │      │
└─────────────────────────────────────┘      │
                    △                        │
                    │                        │
                    │ FK                     │
                    │                        │
┌─────────────────────────────────────┐      │
│             Likes                   │      │
├─────────────────────────────────────┤      │
│ id (PK)           UUID              │      │
│ post_id (FK)      UUID              ├──────┘
│ user_id           UUID              │
│ created_at        TIMESTAMP         │
│ UNIQUE(post_id, user_id)            │  ← Idempotency
└─────────────────────────────────────┘
```

### Key Design Decisions

1. **UUID Primary Keys**
   - Distributed system friendly
   - No auto-increment race conditions
   - Can be generated client-side

2. **Composite UNIQUE Constraint**
   - Enforces one like per user per post
   - Database-level idempotency
   - No application-level checks needed

3. **Denormalized like_count**
   - Trade consistency for performance
   - Acceptable for read-heavy workloads
   - Can reconcile via background jobs

## Performance Strategy

### Like Count: Counter Cache vs COUNT(*)

#### Option 1: COUNT(*) Query (Real-time, Slow)

```sql
SELECT COUNT(*) FROM likes WHERE post_id = ?
```

**Pros:**
- Always accurate
- No data drift
- Simple to implement

**Cons:**
- O(n) complexity (scans all like records)
- Locks during count
- Slow at scale (millions of likes)

#### Option 2: Counter Cache (Our Choice)

```sql
-- Read (O(1))
SELECT like_count FROM posts WHERE id = ?

-- Write (Atomic)
UPDATE posts SET like_count = like_count + 1 WHERE id = ?
```

**Pros:**
- O(1) read performance
- No JOIN or COUNT needed
- Scales to billions of posts

**Cons:**
- Potential drift (mitigated by atomic updates)
- Requires reconciliation job (future)

**Why This Works:**
- Social feeds are 99% reads, 1% writes
- Users scroll constantly (read)
- Likes are infrequent (write)
- Atomic INCREMENT prevents most drift

### Benchmarks (Estimated)

| Operation | COUNT(*) | Counter Cache |
|-----------|----------|---------------|
| Read (1M likes) | ~500ms | ~5ms |
| Write | ~50ms | ~20ms |
| Concurrent reads | Locks | No locks |

## Concurrency Control

### Problem: Race Conditions

```
Timeline:
T1: User A likes post → Read count (5) → Increment (6) → Write (6)
T2: User B likes post → Read count (5) → Increment (6) → Write (6)

Result: Lost update! Count should be 7, not 6.
```

### Solution 1: Optimistic Locking (Not Used)

```typescript
// Check version before update
UPDATE posts
SET like_count = like_count + 1, version = version + 1
WHERE id = ? AND version = ?
```

**Problem:** High contention = many retries

### Solution 2: Atomic Increment (Our Choice)

```typescript
// Database-level atomic operation
await postRepository.increment({ id: postId }, 'likeCount', 1);
```

**SQL Generated:**
```sql
UPDATE posts SET like_count = like_count + 1 WHERE id = ?
```

**Guarantees:**
- PostgreSQL row-level locking
- Atomic read-modify-write
- No lost updates

### Idempotency via UNIQUE Constraint

```typescript
try {
  await likeRepository.save({ postId, userId });
  await incrementLikeCount(); // Only if insert succeeds
} catch (UniqueViolationError) {
  // Already liked, return current count
}
```

**Database enforces:**
```sql
CREATE UNIQUE INDEX idx_likes_post_user ON likes(post_id, user_id);
```

**Flow:**
```
Request: Like post
    ↓
INSERT INTO likes (UNIQUE check)
    ├─ Success → Increment counter → Return 200
    └─ Duplicate → Get current count → Return 200 (idempotent)
```

## Event-Driven Architecture

### Synchronous vs Asynchronous

#### Synchronous Notification (Bad)

```typescript
async likePost() {
  await createLike();
  await incrementCounter();
  await sendNotification(); // ❌ Blocks HTTP response
  return response;
}
```

**Problems:**
- Slow response (notification takes 500ms+)
- Failures affect user experience
- Doesn't scale

#### Asynchronous Notification (Our Approach)

```typescript
async likePost() {
  await createLike();
  await incrementCounter();
  await queue.add('notification', data); // Fire-and-forget
  return response; // ✅ Fast response (50ms)
}
```

**Benefits:**
- Fast HTTP response
- Notifications processed independently
- Retry logic built-in (BullMQ)
- Horizontal scaling

### BullMQ Architecture

```
┌────────────────┐
│   Producer     │  (InteractionsService)
│  (Add jobs)    │
└────────┬───────┘
         │
         ▼
┌────────────────┐
│   Redis        │  (Job queue + persistence)
│   - Queue      │
│   - Priority   │
│   - Delayed    │
└────────┬───────┘
         │
         ▼
┌────────────────┐
│   Consumer     │  (NotificationProcessor)
│  (Process jobs)│
│  - Retry 3x    │
│  - Exponential │
│    backoff     │
└────────────────┘
```

### Notification Flow

```typescript
// 1. Queue job
await notificationQueue.add(
  'like-notification',
  { postId, userId },
  {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
  }
);

// 2. Process in background (separate process/container)
@Processor('notifications')
class NotificationProcessor {
  async process(job: Job) {
    await sendPushNotification(job.data);
    await sendEmailNotification(job.data);
    await updateWebSocket(job.data);
  }
}
```

## Scalability Considerations

### Horizontal Scaling

```
┌──────────────────────────────────────────────────────────────┐
│                    Load Balancer (Nginx)                     │
└────────┬─────────────────────┬─────────────────────┬─────────┘
         │                     │                     │
         ▼                     ▼                     ▼
┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
│  NestJS App 1   │   │  NestJS App 2   │   │  NestJS App 3   │
└────────┬────────┘   └────────┬────────┘   └────────┬────────┘
         │                     │                     │
         └─────────────────────┴─────────────────────┘
                               │
                ┌──────────────┴──────────────┐
                │                             │
                ▼                             ▼
       ┌─────────────────┐          ┌─────────────────┐
       │  PostgreSQL     │          │     Redis       │
       │  (Master+Slaves)│          │   (Cluster)     │
       └─────────────────┘          └─────────────────┘
```

### Database Scaling

1. **Read Replicas**
   ```
   GET /posts/:id → Read Replica
   POST /like → Master (write)
   ```

2. **Connection Pooling**
   ```typescript
   extra: {
     max: 20,  // Max connections
     min: 5,   // Min connections
     idleTimeoutMillis: 30000,
   }
   ```

3. **Partitioning (Future)**
   - Partition likes by post_id
   - Partition posts by created_at

### Queue Scaling

```
Multiple Workers (Independent Processes):

Worker 1 ─┐
Worker 2 ─┼─► Redis Queue
Worker 3 ─┘

Each worker processes different jobs in parallel
```

### Cache Strategy (Future)

```typescript
// Cache GET /posts/:id for 60 seconds
@CacheKey('post')
@CacheTTL(60)
async getPost(id: string) {
  return this.postService.findById(id);
}
```

**Cache Invalidation:**
```typescript
// Invalidate cache when like_count changes
await cacheManager.del(`post:${postId}`);
```

## Trade-offs Summary

| Decision | Pro | Con | Mitigation |
|----------|-----|-----|------------|
| Counter cache | Fast reads | Potential drift | Atomic updates + reconciliation |
| Async notifications | Fast response | Eventual delivery | Retry logic + monitoring |
| UNIQUE constraint | Idempotency | DB round-trip | Acceptable for correctness |
| No optimistic locking | Simpler code | More DB load | Atomic operations |

## Future Enhancements

1. **Metrics & Monitoring**
   - Track like rate (likes/second)
   - Monitor queue length
   - Alert on counter drift

2. **Counter Reconciliation Job**
   ```sql
   UPDATE posts
   SET like_count = (SELECT COUNT(*) FROM likes WHERE post_id = posts.id)
   WHERE like_count != (SELECT COUNT(*) FROM likes WHERE post_id = posts.id)
   ```

3. **Sharding**
   - Shard likes table by post_id
   - Distribute across multiple databases

4. **CDC (Change Data Capture)**
   - Stream database changes to Kafka
   - Build materialized views
   - Real-time analytics

## References

- [PostgreSQL Row-Level Locking](https://www.postgresql.org/docs/current/explicit-locking.html)
- [BullMQ Documentation](https://docs.bullmq.io/)
- [Counter Cache Pattern](https://guides.rubyonrails.org/association_basics.html#options-for-belongs-to-counter-cache)
- [Database Normalization vs Denormalization](https://en.wikipedia.org/wiki/Denormalization)
