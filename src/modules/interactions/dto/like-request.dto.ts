import { IsUUID } from 'class-validator';

export class LikeRequestDto {
  @IsUUID('4', { message: 'userId must be a valid UUID v4' })
  userId: string;
}
