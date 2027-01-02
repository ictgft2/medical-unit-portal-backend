import { ApiProperty } from '@nestjs/swagger';

export class UpdateLaboratoryResultDto {
  @ApiProperty({
    maxLength: 4000,
    example: 'No significant abnormality detected.',
    description:
      'Editable free-text result; submitting it completes the request.',
  })
  resultText: string;
}
