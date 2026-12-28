import { Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  NotContains,
} from 'class-validator';
import { PageDto, PaginationQueryDto } from '../../common/pagination.dto';
import { Notification } from '../notification.entity';
import {
  notificationTypes,
  type NotificationType,
} from './send-notification.dto';

const statuses = ['read', 'unread'] as const;
const orders = ['asc', 'desc'] as const;

export class ListNotificationsQueryDto extends PaginationQueryDto {
  /** Only this channel. */
  @IsOptional()
  @IsIn(notificationTypes)
  type?: NotificationType;

  @IsOptional()
  @IsIn(statuses)
  status?: (typeof statuses)[number];

  /** Text to find in the title or message, ignoring case. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @NotContains('\0')
  search?: string;

  /** Sent at or after this time. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  /** Sent before this time. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  /** Sort by time sent. Newest first by default. */
  @IsOptional()
  @IsIn(orders)
  order?: (typeof orders)[number] = 'desc';
}

export class NotificationPageDto extends PageDto {
  items: Notification[];
}

export class UpdatedCountDto {
  updated: number;
}
