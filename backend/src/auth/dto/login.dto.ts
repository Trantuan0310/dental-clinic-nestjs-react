import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { NormalizeEmail } from '../../common/email.util';

export class LoginDto {
  @ApiProperty({ example: 'admin@clinic.com' })
  @NormalizeEmail()
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @IsNotEmpty()
  email!: string;

  @ApiProperty({ example: 'password123' })
  @IsString()
  @IsNotEmpty()
  // No length rule at sign-in: a password of any length is either the right
  // one or a wrong one, and gets the same answer as any other wrong password
  // (the 8–128 rule is enforced where a password is chosen).
  password!: string;
}
