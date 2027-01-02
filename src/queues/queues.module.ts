import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  QueueCounter,
  QueueCounterSchema,
} from '../infrastructure/models/queue-counter.schema.js';
import {
  QueueConfiguration,
  QueueConfigurationSchema,
} from '../infrastructure/models/queue-configuration.schema.js';
import {
  QueueEntry,
  QueueEntrySchema,
} from '../infrastructure/models/queue-entry.schema.js';
import {
  Worshipper,
  WorshipperSchema,
} from '../infrastructure/models/worshipper.schema.js';
import { QueuesController } from './queues.controller.js';
import { QueuesService } from './queues.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: QueueEntry.name, schema: QueueEntrySchema },
      { name: QueueCounter.name, schema: QueueCounterSchema },
      { name: QueueConfiguration.name, schema: QueueConfigurationSchema },
      { name: Worshipper.name, schema: WorshipperSchema },
    ]),
  ],
  controllers: [QueuesController],
  providers: [QueuesService],
})
export class QueuesModule {}
