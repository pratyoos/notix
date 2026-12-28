import { IsByteLength, IsEmail, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  /** @example demo@example.com */
  @IsEmail()
  email: string;

  /**
   * At least 8 characters. bcrypt ignores input past 72 bytes, so longer passwords are rejected.
   * @example local-demo-123
   */
  @IsString()
  @MinLength(8)
  @IsByteLength(0, 72)
  password: string;
}
