import { AuthorizationGuard, Can } from '@nestjs/authorization';
import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { UserDocument } from '../infrastructure/models/user.schema.js';
import { RolesPolicy } from '../roles/roles.policy.js';
import { CreateWorshipperDto } from '../shared/dtos/worshipper.dto.js';
import { WorshippersService } from './worshippers.service.js';

@Controller('worshippers')
@ApiTags('Worshippers')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
export class WorshippersController {
  constructor(private readonly worshippersService: WorshippersService) {}

  @Get('search')
  @Can(RolesPolicy, 'hasPermission', () => ['worshippers:read'])
  @ApiOperation({
    summary: 'Search existing worshippers before registration',
  })
  @ApiQuery({
    name: 'q',
    required: true,
    description: 'Search by worshipper number, name, email, or phone number',
  })
  @ApiOkResponse({ description: 'Matching worshippers returned (up to 20)' })
  search(@Query('q') query: string) {
    return this.worshippersService.search(query);
  }

  @Post()
  @Can(RolesPolicy, 'hasPermission', () => ['worshippers:create'])
  @ApiOperation({ summary: 'Register a worshipper' })
  @ApiCreatedResponse({ description: 'Worshipper registered' })
  create(
    @Body() body: CreateWorshipperDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.worshippersService.create(body, request.user._id);
  }
}
