import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAreaDto {
  @ApiProperty({ example: 'north-campus' })
  name: string;

  @ApiProperty({ example: '123 Main Street' })
  address: string;

  @ApiPropertyOptional({ default: true })
  isActive?: boolean;
}

export class UpdateAreaDto {
  @ApiPropertyOptional({ example: 'north-campus' })
  name?: string;

  @ApiPropertyOptional({ example: '123 Main Street' })
  address?: string;

  @ApiPropertyOptional()
  isActive?: boolean;
}
