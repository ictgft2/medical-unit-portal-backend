import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ConsultationStatus } from '../../infrastructure/models/consultation.schema.js';

export class CreateConsultationDto {
  @ApiProperty({ example: '665f1a4bb8f4e2c6d334a123' })
  queueEntryId: string;
}

export class UpdateConsultationDto {
  @ApiPropertyOptional({ maxLength: 4000 })
  consultationNotes?: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  diagnosis?: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  treatmentPlan?: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  instructions?: string;

  @ApiPropertyOptional({ enum: ['in_progress', 'completed', 'cancelled'] })
  status?: ConsultationStatus;
}
