import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { NursingServiceType } from '../../infrastructure/models/nursing-service-record.schema.js';

export class CompleteNursingRequestDto {
  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  resultDetails?: Record<string, unknown>;

  @ApiPropertyOptional({ maxLength: 4000 })
  resultNotes?: string;
}

export class CreateNursingServiceRecordDto {
  @ApiProperty({
    enum: [
      'vital_signs',
      'wound_dressing',
      'nursing_observation',
      'basic_emergency_care',
      'other',
    ],
  })
  type: NursingServiceType;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'Vital sign readings for vital_signs; otherwise include a required description and relevant service details.',
  })
  details: Record<string, unknown>;

  @ApiPropertyOptional({ maxLength: 4000 })
  notes?: string;
}
