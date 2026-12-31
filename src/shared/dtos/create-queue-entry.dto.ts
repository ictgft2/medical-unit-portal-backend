import { ApiProperty } from '@nestjs/swagger';

export class CreateQueueEntryDto {
  @ApiProperty({ example: '665f1a4bb8f4e2c6d334a123' })
  worshipperId: string;
}
