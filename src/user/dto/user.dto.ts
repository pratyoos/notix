import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  NotContains,
} from 'class-validator';
import { PageDto, PaginationQueryDto } from '../../common/pagination.dto';

export const userRoles = ['user', 'admin'] as const;
export type UserRole = (typeof userRoles)[number];

export class UserDto {
  id: number;
  email: string;
  role: string;
  /** Email, SMS and push messages this account can send per day through the API. */
  dailyLimit: number;
}

export class ListUsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(userRoles)
  role?: UserRole;

  /** Text to find in the email address. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @NotContains('\0')
  search?: string;
}

export class UserPageDto extends PageDto {
  items: UserDto[];
}
