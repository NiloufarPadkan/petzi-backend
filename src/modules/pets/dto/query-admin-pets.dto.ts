import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { PetStatus } from '../../../common/enums/pet-status.enum.js';
import { PetType } from '../../../common/enums/pet-type.enum.js';
import { trim } from '../../../common/utils/transform.js';
import { CreatePetDto } from './update-pet.dto.js';

export class QueryAdminPetsDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Search by pet name, breed, owner name, or owner phone',
    example: 'میلو',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: PetType })
  @IsOptional()
  @IsEnum(PetType)
  type?: PetType;

  @ApiPropertyOptional({ enum: PetStatus })
  @IsOptional()
  @IsEnum(PetStatus)
  status?: PetStatus;

  @ApiPropertyOptional({ description: 'Filter by pet owner UUID' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class CreateAdminPetDto extends CreatePetDto {
  @ApiProperty({ description: 'Pet owner (user) UUID' })
  @IsUUID()
  @IsNotEmpty()
  ownerId: string;
}

export class AdminPetListOwnerDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional({ nullable: true })
  fullName: string | null;

  @ApiProperty()
  phoneNumber: string;

  @ApiPropertyOptional({ nullable: true })
  profilePictureUrl: string | null;
}

export class AdminPetListItemDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional({ nullable: true })
  name: string | null;

  @ApiPropertyOptional({ enum: PetType, nullable: true })
  type: PetType | null;

  @ApiPropertyOptional({ nullable: true, example: 'گربه' })
  typeLabel: string | null;

  @ApiPropertyOptional({ nullable: true })
  breed: string | null;

  @ApiPropertyOptional({ nullable: true })
  photoUrl: string | null;

  @ApiProperty({ enum: PetStatus })
  status: PetStatus;

  @ApiProperty({ example: 'فعال' })
  statusLabel: string;

  @ApiProperty({ type: AdminPetListOwnerDto })
  owner: AdminPetListOwnerDto;

  @ApiProperty()
  createdAt: Date;
}

export class AdminPetListResponseDto {
  @ApiProperty({ type: [AdminPetListItemDto] })
  items: AdminPetListItemDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;
}
