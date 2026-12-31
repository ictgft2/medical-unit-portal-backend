import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { MedicalHistoryType } from '../../infrastructure/models/medical-history-entry.schema.js';

export class CreateMedicalHistoryEntryDto {
  @ApiProperty({
    enum: ['condition', 'allergy', 'surgery', 'current_medication'],
  })
  type: MedicalHistoryType;

  @ApiProperty({ example: 'Seasonal allergy', maxLength: 200 })
  title: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  details?: string;

  @ApiPropertyOptional({ default: true })
  isCurrent?: boolean;
}

export class UpdateMedicalHistoryEntryDto {
  @ApiPropertyOptional({
    enum: ['condition', 'allergy', 'surgery', 'current_medication'],
  })
  type?: MedicalHistoryType;

  @ApiPropertyOptional({ maxLength: 200 })
  title?: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  details?: string;

  @ApiPropertyOptional()
  isCurrent?: boolean;
}
