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
  NursingServiceRecord,
  NursingServiceRecordSchema,
} from '../infrastructure/models/nursing-service-record.schema.js';
import {
  QueueEntry,
  QueueEntrySchema,
} from '../infrastructure/models/queue-entry.schema.js';
import {
  Worshipper,
  WorshipperSchema,
} from '../infrastructure/models/worshipper.schema.js';
import { NursingController } from './nursing.controller.js';
import { NursingService } from './nursing.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ConsultationRequest.name, schema: ConsultationRequestSchema },
      { name: Consultation.name, schema: ConsultationSchema },
      { name: NursingServiceRecord.name, schema: NursingServiceRecordSchema },
      { name: QueueEntry.name, schema: QueueEntrySchema },
      { name: Worshipper.name, schema: WorshipperSchema },
    ]),
  ],
  controllers: [NursingController],
  providers: [NursingService],
})
export class NursingModule {}
