import { ApiProperty } from '@nestjs/swagger';

export class CreateQueueEntryDto {
  @ApiProperty({ example: '665f1a4bb8f4e2c6d334a123' })
  worshipperId: string;
}

export class UpdateQueuePriorityDto {
  @ApiProperty({
    enum: ['nursing_mother', 'emergency'],
    isArray: true,
    example: ['emergency'],
    description:
      'Staff-marked reasons. Elderly priority is derived from the queue setting.',
  })
  priorityReasons: ('nursing_mother' | 'emergency')[];
}
