import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  ConsultationRequestStatus,
  ConsultationRequestType,
} from '../../infrastructure/models/consultation-request.schema.js';

export interface LaboratoryRequestDetails {
  testName: string;
  specimen?: string;
  clinicalIndication?: string;
}

export interface VitalSignsRequestDetails {
  systolicBloodPressureMmHg?: number;
  diastolicBloodPressureMmHg?: number;
  heartRateBpm?: number;
  respiratoryRatePerMinute?: number;
  temperatureCelsius?: number;
  oxygenSaturationPercent?: number;
  weightKg?: number;
  heightCm?: number;
  notes?: string;
}

export interface InjectionRequestDetails {
  medicationName: string;
  dose: string;
  route: string;
  site?: string;
}

export type ConsultationRequestDetails =
  LaboratoryRequestDetails | VitalSignsRequestDetails | InjectionRequestDetails;

export class CreateConsultationRequestDto {
  @ApiProperty({ enum: ['laboratory', 'vital_signs', 'injection'] })
  type: ConsultationRequestType;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'Details depend on type: test/specimen, vital-sign measurements, or injection medication/dose/route.',
  })
  details: ConsultationRequestDetails;
}

export class UpdateConsultationRequestDto {
  @ApiPropertyOptional({
    enum: ['requested', 'in_progress', 'completed', 'cancelled'],
  })
  status?: ConsultationRequestStatus;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  resultDetails?: Record<string, unknown>;

  @ApiPropertyOptional({ maxLength: 4000 })
  resultNotes?: string;
}
