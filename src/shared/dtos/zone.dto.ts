import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateZoneDto {
  @ApiProperty({ example: 'emergency' })
  name: string;

  @ApiProperty({ example: '123 Main Street, Building A' })
  address: string;

  @ApiPropertyOptional({
    example: '665f1a4bb8f4e2c6d334a123',
    description: 'ID of the area this zone belongs to',
    nullable: true,
  })
  areaId?: string | null;

  @ApiPropertyOptional({ default: true })
  isActive?: boolean;
}

export class UpdateZoneDto {
  @ApiPropertyOptional({ example: 'emergency' })
  name?: string;

  @ApiPropertyOptional({ example: '123 Main Street, Building A' })
  address?: string;

  @ApiPropertyOptional({
    example: '665f1a4bb8f4e2c6d334a123',
    description:
      'ID of the area this zone belongs to; null clears the association',
    nullable: true,
  })
  areaId?: string | null;

  @ApiPropertyOptional()
  isActive?: boolean;
}
