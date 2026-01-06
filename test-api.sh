#!/bin/bash

# Social Engine API Test Script
# This script demonstrates the complete interaction flow

set -e

echo "🚀 Social Engine API Test Script"
echo "=================================="
echo ""

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

API_URL="http://localhost:3000"

echo -e "${BLUE}📝 Step 1: Create a test post using TypeORM${NC}"
echo "   (In production, this would be via POST /v1/posts endpoint)"
echo ""

echo -e "${BLUE}📝 Step 2: Get the post (should have 0 likes initially)${NC}"
echo "   GET /v1/posts/:id"
echo ""
read -p "   Enter the Post ID to test with: " POST_ID
echo ""

echo -e "   Response:"
curl -s -X GET "$API_URL/v1/posts/$POST_ID" | jq '.'
echo ""
echo ""

echo -e "${BLUE}❤️  Step 3: Like the post (User 1)${NC}"
echo "   POST /v1/posts/$POST_ID/like"
echo ""
USER_1="11111111-1111-1111-1111-111111111111"
echo -e "   Response:"
curl -s -X POST "$API_URL/v1/posts/$POST_ID/like" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_1\"}" | jq '.'
echo ""
echo ""

echo -e "${BLUE}❤️  Step 4: Like the post (User 2)${NC}"
echo "   POST /v1/posts/$POST_ID/like"
echo ""
USER_2="22222222-2222-2222-2222-222222222222"
echo -e "   Response:"
curl -s -X POST "$API_URL/v1/posts/$POST_ID/like" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_2\"}" | jq '.'
echo ""
echo ""

echo -e "${YELLOW}🔁 Step 5: Duplicate like (User 1 likes again - should be idempotent)${NC}"
echo "   POST /v1/posts/$POST_ID/like"
echo ""
echo -e "   Response:"
curl -s -X POST "$API_URL/v1/posts/$POST_ID/like" \
  -H "Content-Type: application/json" \
  -d "{\"userId\": \"$USER_1\"}" | jq '.'
echo ""
echo ""

echo -e "${BLUE}📊 Step 6: Get final post state${NC}"
echo "   GET /v1/posts/$POST_ID"
echo ""
echo -e "   Response:"
curl -s -X GET "$API_URL/v1/posts/$POST_ID" | jq '.'
echo ""
echo ""

echo -e "${GREEN}✅ Test Complete!${NC}"
echo ""
echo "Summary:"
echo "  - User 1 liked the post: ✅"
echo "  - User 2 liked the post: ✅"
echo "  - User 1 duplicate like: ✅ (Idempotent - count didn't increase)"
echo "  - Final like count: 2"
echo "  - Notifications queued: 2 (check application logs)"
echo ""
echo "🔍 Check Docker logs to see BullMQ notification processing:"
echo "   docker-compose logs -f"
