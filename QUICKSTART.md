# Quick Start Guide

Get the Social Engine up and running in 5 minutes!

## Prerequisites

- Node.js 18+ installed
- Docker and Docker Compose installed
- Terminal/Command line access

## Step-by-Step Setup

### 1. Install Dependencies

```bash
yarn install
```

### 2. Start Infrastructure

Start PostgreSQL and Redis containers:

```bash
docker-compose up -d
```

Verify containers are running:

```bash
docker-compose ps
```

You should see both `social-engine-postgres` and `social-engine-redis` with status "Up (healthy)".

### 3. Start the Application

```bash
yarn start:dev
```

The API will be available at `http://localhost:3000`

You should see:
```
🚀 Social Engine is running on: http://localhost:3000
```

### 4. Seed Test Data

In a new terminal window, create sample posts:

```bash
yarn seed
```

This will create 3 test posts and print their IDs.

### 5. Test the API

#### Get a Post

```bash
curl http://localhost:3000/v1/posts/<POST_ID>
```

Example response:
```json
{
  "id": "uuid",
  "authorId": "author-123",
  "content": "Beautiful sunset at the beach! 🌅",
  "mediaUrl": "https://example.com/sunset.jpg",
  "likeCount": 0,
  "createdAt": "2025-01-06T12:00:00Z",
  "updatedAt": "2025-01-06T12:00:00Z"
}
```

#### Like a Post

```bash
curl -X POST http://localhost:3000/v1/posts/<POST_ID>/like \
  -H "Content-Type: application/json" \
  -d '{"userId": "user-123"}'
```

Example response:
```json
{
  "success": true,
  "likeCount": 1,
  "message": "Post liked successfully",
  "alreadyLiked": false
}
```

#### Like Again (Idempotent)

```bash
curl -X POST http://localhost:3000/v1/posts/<POST_ID>/like \
  -H "Content-Type: application/json" \
  -d '{"userId": "user-123"}'
```

Example response:
```json
{
  "success": true,
  "likeCount": 1,
  "message": "Post already liked",
  "alreadyLiked": true
}
```

### 6. Verify Background Notifications

Check the application logs to see BullMQ processing notifications:

```bash
# In the terminal where the app is running, you'll see:
[NotificationProcessor] Processing job <job-id> - like-notification
[NotificationProcessor] Notification sent for post <post-id> (user: <user-id>)
```

## Interactive Test Script

For a guided test experience, use the provided test script:

```bash
./test-api.sh
```

This will walk you through:
1. Creating a post
2. Liking it with multiple users
3. Testing idempotency
4. Verifying final state

## Running Tests

### Unit Tests

```bash
yarn test
```

### E2E Tests

```bash
yarn test:e2e
```

## Cleanup

Stop and remove containers:

```bash
docker-compose down -v
```

(The `-v` flag removes volumes, wiping all data)

## Troubleshooting

### Port Already in Use

If ports 3000, 5432, or 6379 are already in use:

1. Stop the conflicting service
2. Or modify `.env` to use different ports

### Database Connection Error

Ensure Docker containers are running:

```bash
docker-compose ps
```

If not healthy, restart:

```bash
docker-compose restart
```

### TypeScript Errors

Rebuild the project:

```bash
yarn build
```

## Next Steps

- Add authentication (JWT)
- Implement rate limiting
- Add database migrations
- Set up monitoring (Prometheus + Grafana)
- Deploy to production (AWS, GCP, Azure)

Refer to the main [README.md](./README.md) for detailed architecture documentation and production considerations.
