import { Controller, Get, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { PostsService } from '../services/posts.service';
import { PostResponseDto } from '../dto/post-response.dto';

/**
 * PostsController
 *
 * Public API for retrieving post data.
 * Clean controller - all business logic delegated to service layer.
 */
@Controller('v1/posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  /**
   * GET /v1/posts/:id
   *
   * Returns post with real-time like count (from counter cache)
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async getPost(@Param('id') id: string): Promise<PostResponseDto> {
    return this.postsService.findById(id);
  }
}
