export class PostResponseDto {
  id: string;
  authorId: string;
  content: string;
  mediaUrl: string | null;
  likeCount: number;
  createdAt: Date;
  updatedAt: Date;

  static fromEntity(post: any): PostResponseDto {
    return {
      id: post.id,
      authorId: post.authorId,
      content: post.content,
      mediaUrl: post.mediaUrl,
      likeCount: post.likeCount,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
    };
  }
}
