import { IsEmail, IsString, Length } from 'class-validator';

export class EmailDto {
  @IsEmail()
  email: string;
}

/** The token from the reset link, and the new password, under the sign-up rules. */
export class ResetPasswordDto {
  @IsString()
  token: string;

  @IsString()
  @Length(8, 32)
  password: string;
}
