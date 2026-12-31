import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class CreatePrescriptionDto {
  @ApiProperty({ example: 'Medication name' })
  medicationName: string;

  @ApiPropertyOptional({ example: '250 mg' })
  strength?: string;

  @ApiProperty({ example: '1 tablet' })
  dose: string;

  @ApiProperty({ example: 'oral' })
  route: string;

  @ApiProperty({ example: 'twice daily' })
  frequency: string;

  @ApiProperty({ example: '5 days' })
  duration: string;

  @ApiPropertyOptional({ example: 10, minimum: 1 })
  quantity?: number;

  @ApiPropertyOptional({ example: 'Take with food' })
  instructions?: string;
}

export class UpdatePrescriptionDto {
  @ApiPropertyOptional({ enum: ['discontinued'] })
  status?: 'discontinued';

  @ApiPropertyOptional({ maxLength: 2000 })
  instructions?: string;
}
