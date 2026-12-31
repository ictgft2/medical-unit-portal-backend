import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Area, AreaSchema } from '../infrastructure/models/area.schema.js';
import { Zone, ZoneSchema } from '../infrastructure/models/zone.schema.js';
import { ZonesService } from './zones.service.js';
import { ZonesController } from './zones.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Zone.name, schema: ZoneSchema },
      { name: Area.name, schema: AreaSchema },
    ]),
  ],
  providers: [ZonesService],
  controllers: [ZonesController],
})
export class ZonesModule {}
