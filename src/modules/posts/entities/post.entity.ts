import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Like } from '../../interactions/entities/like.entity';

/**
 * Post Entity
 *
 * Represents a social media post with optimized like counting.
 * Uses a counter cache (like_count) for O(1) read performance.
 */
@Entity('posts')
export class Post {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  authorId: string;

  @Column('text')
  content: string;

  @Column('varchar', { length: 500, nullable: true })
  mediaUrl: string | null;

  /**
   * Counter Cache Strategy:
   * - Incremented atomically via UPDATE posts SET like_count = like_count + 1
   * - Provides O(1) read performance instead of COUNT(*) query
   * - Reconciliation job can fix drift (though rare with atomic updates)
   */
  @Column('int', { default: 0 })
  likeCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relationship for ORM purposes (not typically loaded in read-heavy operations)
  @OneToMany(() => Like, (like) => like.post)
  likes: Like[];
}
