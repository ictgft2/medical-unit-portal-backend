import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateWorshipperDto {
  @ApiProperty({ example: 'Jane Doe', maxLength: 120 })
  fullName: string;

  @ApiPropertyOptional({
    example: 34,
    minimum: 0,
    maximum: 120,
    description: 'Required only when dateOfBirth is not supplied.',
  })
  age?: number;

  @ApiPropertyOptional({
    example: '1992-05-14',
    format: 'date',
    description: 'Optional; when supplied, age is calculated from this date.',
  })
  dateOfBirth?: string;

  @ApiProperty({ enum: ['Male', 'Female'], example: 'Female' })
  gender: 'Male' | 'Female';

  @ApiPropertyOptional({ example: '+1 555-555-5555', maxLength: 32 })
  phoneNumber?: string;

  @ApiPropertyOptional({ example: 'jane.doe@example.com', maxLength: 254 })
  email?: string;

  @ApiProperty({ example: '665f1a4bb8f4e2c6d334a123' })
  areaId: string;

  @ApiProperty({ example: '665f1a4bb8f4e2c6d334a456' })
  zoneId: string;
}
