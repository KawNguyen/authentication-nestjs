import { IsString, Length } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @Length(8, 32)
  currentPassword: string;

  @IsString()
  @Length(8, 32)
  newPassword: string;
}
