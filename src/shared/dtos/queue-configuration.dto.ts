import { ApiProperty } from '@nestjs/swagger';

export class UpdateQueueConfigurationDto {
  @ApiProperty({
    example: 65,
    minimum: 1,
    maximum: 120,
    description:
      'Minimum worshipper age that receives elderly queue priority; applies to new check-ins.',
  })
  elderlyPriorityAge: number;
}
