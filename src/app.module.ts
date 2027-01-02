import { Module } from '@nestjs/common';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { RolesModule } from './roles/roles.module.js';
import { AreasModule } from './areas/areas.module.js';
import { ZonesModule } from './zones/zones.module.js';
import { WorshippersModule } from './worshippers/worshippers.module.js';
import { QueuesModule } from './queues/queues.module.js';
import { ConsultationsModule } from './consultations/consultations.module.js';
import { LaboratoryModule } from './laboratory/laboratory.module.js';
import { NursingModule } from './nursing/nursing.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGO_URI'),
      }),
    }),
    AuthModule,
    UsersModule,
    RolesModule,
    AuthorizationModule.forRoot({ globalGuard: false }),
    AreasModule,
    ZonesModule,
    WorshippersModule,
    QueuesModule,
    ConsultationsModule,
    LaboratoryModule,
    NursingModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
