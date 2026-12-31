import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Area, AreaSchema } from '../infrastructure/models/area.schema.js';
import {
  Worshipper,
  WorshipperSchema,
} from '../infrastructure/models/worshipper.schema.js';
import { Zone, ZoneSchema } from '../infrastructure/models/zone.schema.js';
import { WorshippersController } from './worshippers.controller.js';
import { WorshippersService } from './worshippers.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Worshipper.name, schema: WorshipperSchema },
      { name: Area.name, schema: AreaSchema },
      { name: Zone.name, schema: ZoneSchema },
    ]),
  ],
  controllers: [WorshippersController],
  providers: [WorshippersService],
})
export class WorshippersModule {}
