import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  ConsultationRequest,
  ConsultationRequestSchema,
} from '../infrastructure/models/consultation-request.schema.js';
import {
  Consultation,
  ConsultationSchema,
} from '../infrastructure/models/consultation.schema.js';
import {
  MedicalHistoryEntry,
  MedicalHistoryEntrySchema,
} from '../infrastructure/models/medical-history-entry.schema.js';
import {
  NursingServiceRecord,
  NursingServiceRecordSchema,
} from '../infrastructure/models/nursing-service-record.schema.js';
import {
  Prescription,
  PrescriptionSchema,
} from '../infrastructure/models/prescription.schema.js';
import {
  QueueEntry,
  QueueEntrySchema,
} from '../infrastructure/models/queue-entry.schema.js';
import {
  Worshipper,
  WorshipperSchema,
} from '../infrastructure/models/worshipper.schema.js';
import { ConsultationsService } from './consultations.service.js';
import {
  ConsultationsController,
  WorshipperMedicalHistoryController,
} from './consultations.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Consultation.name, schema: ConsultationSchema },
      { name: ConsultationRequest.name, schema: ConsultationRequestSchema },
      { name: Prescription.name, schema: PrescriptionSchema },
      { name: MedicalHistoryEntry.name, schema: MedicalHistoryEntrySchema },
      { name: NursingServiceRecord.name, schema: NursingServiceRecordSchema },
      { name: QueueEntry.name, schema: QueueEntrySchema },
      { name: Worshipper.name, schema: WorshipperSchema },
    ]),
  ],
  providers: [ConsultationsService],
  controllers: [ConsultationsController, WorshipperMedicalHistoryController],
})
export class ConsultationsModule {}
