import {
  Controller,
  Post,
  Param,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { InteractionsService } from '../services/interactions.service';
import { LikeRequestDto } from '../dto/like-request.dto';
import { LikeResponseDto } from '../dto/like-response.dto';

/**
 * InteractionsController
 *
 * Handles user interactions (likes) on posts.
 * Clean REST API with proper HTTP status codes.
 */
@Controller('v1/posts')
export class InteractionsController {
  constructor(private readonly interactionsService: InteractionsService) {}

  /**
   * POST /v1/posts/:id/like
   *
   * Like a post (idempotent operation)
   * Returns 200 OK regardless of whether this is a new or duplicate like
   */
  @Post(':id/like')
  @HttpCode(HttpStatus.OK)
  async likePost(
    @Param('id') postId: string,
    @Body() likeRequest: LikeRequestDto,
  ): Promise<LikeResponseDto> {
    return this.interactionsService.likePost(postId, likeRequest.userId);
  }
}
