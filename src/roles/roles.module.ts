import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Role, RoleSchema } from '../infrastructure/models/role.schema.js';
import { User, UserSchema } from '../infrastructure/models/user.schema.js';
import { RolesController, UserRolesController } from './roles.controller.js';
import { RolesPolicy } from './roles.policy.js';
import { RolesService } from './roles.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Role.name, schema: RoleSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [RolesController, UserRolesController],
  providers: [RolesService, RolesPolicy],
  exports: [RolesService, RolesPolicy],
})
export class RolesModule {}
