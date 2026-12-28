import { IsInt, Max, Min } from 'class-validator';

export class UpdateUserDto {
  /**
   * Email, SMS and push messages this account can send per day through the API. Zero turns them off.
   * @example 100
   */
  @IsInt()
  @Min(0)
  @Max(1000000)
  dailyLimit: number;
}
