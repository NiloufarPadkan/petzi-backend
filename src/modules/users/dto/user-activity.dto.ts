import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UserActivityItemDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({
    enum: ['reservation', 'message', 'pet', 'payment', 'other'],
    example: 'reservation',
  })
  type: 'reservation' | 'message' | 'pet' | 'payment' | 'other';

  @ApiProperty({ example: 'رزرو جدید در کلینیک دامپزشکی پاستور' })
  title: string;

  @ApiPropertyOptional({ example: 'واکسیناسیون سالانه (پفی)', nullable: true })
  subtitle: string | null;

  @ApiProperty({ example: '2024-05-07T08:00:00.000Z' })
  occurredAt: Date;
}

export class UserActivityListResponseDto {
  @ApiProperty({ type: [UserActivityItemDto] })
  items: UserActivityItemDto[];
}
