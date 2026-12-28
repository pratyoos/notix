import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  /** @example demo@example.com */
  @IsString()
  @IsNotEmpty()
  email: string;

  /** @example local-demo-123 */
  @IsString()
  @IsNotEmpty()
  password: string;
}
