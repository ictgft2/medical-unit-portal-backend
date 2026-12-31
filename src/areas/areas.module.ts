import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Area, AreaSchema } from '../infrastructure/models/area.schema.js';
import { Zone, ZoneSchema } from '../infrastructure/models/zone.schema.js';
import { AreasController } from './areas.controller.js';
import { AreasService } from './areas.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Area.name, schema: AreaSchema },
      { name: Zone.name, schema: ZoneSchema },
    ]),
  ],
  controllers: [AreasController],
  providers: [AreasService],
})
export class AreasModule {}
