import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({
    description: 'Account email address',
    example: 'user@example.com',
  })
  email: string;

  @ApiProperty({
    description: 'Account password',
    example: 'StrongPassword123!',
  })
  password: string;
}

export class SignupDto extends LoginDto {
  @ApiPropertyOptional({
    description: 'Name to associate with the account',
    example: 'Jane Doe',
  })
  name?: string;
}

export class ForgotPasswordDto {
  @ApiProperty({
    description: 'Email address for the account',
    example: 'user@example.com',
  })
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({
    description: 'Reset token received from the forgot-password flow',
    example: 'generated-reset-token',
  })
  resetToken: string;

  @ApiProperty({
    description: 'New password to set for the account',
    example: 'NewStrongPassword123!',
  })
  password: string;
}
