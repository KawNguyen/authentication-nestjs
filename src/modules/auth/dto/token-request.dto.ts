import { IsOptional, IsString } from 'class-validator';
import { SignInDto } from './sign-in.dto.js';

export class TokenRequestDto extends SignInDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  recoveryCode?: string;
}
