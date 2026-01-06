export class LikeResponseDto {
  success: boolean;
  likeCount: number;
  message: string;
  alreadyLiked?: boolean;

  static success(likeCount: number, alreadyLiked = false): LikeResponseDto {
    return {
      success: true,
      likeCount,
      message: alreadyLiked ? 'Post already liked' : 'Post liked successfully',
      alreadyLiked,
    };
  }
}
