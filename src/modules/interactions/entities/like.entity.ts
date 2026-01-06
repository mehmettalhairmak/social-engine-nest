import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Post } from '../../posts/entities/post.entity';

/**
 * Like Entity
 *
 * Tracks user likes on posts with idempotency guarantee.
 * Composite unique constraint prevents duplicate likes.
 */
@Entity('likes')
@Unique('UQ_likes_post_user', ['postId', 'userId'])
@Index('IDX_likes_post_id', ['postId'])
@Index('IDX_likes_user_id', ['userId'])
export class Like {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  postId: string;

  @Column('uuid')
  userId: string;

  @CreateDateColumn()
  createdAt: Date;

  // Relationship for ORM purposes
  @ManyToOne(() => Post, (post) => post.likes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'postId' })
  post: Post;
}
