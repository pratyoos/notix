import { Type } from 'class-transformer';
import { IsDate, IsIn, IsOptional, Matches } from 'class-validator';
import { PageDto, PaginationQueryDto } from '../../common/pagination.dto';
import {
  NotificationContent,
  notificationTypes,
  type NotificationType,
} from '../../notification/dto/send-notification.dto';
import { recipientIdPattern } from '../../recipients/dto/recipient.dto';
import { messageStatuses, type MessageStatus } from '../message.entity';

export class SendMessageDto extends NotificationContent {
  /**
   * Your ID for the recipient. Save the recipient first.
   * @example customer-42
   */
  @Matches(recipientIdPattern, { message: 'recipient must be a recipient ID' })
  recipient: string;
}

export class ListMessagesQueryDto extends PaginationQueryDto {
  /** Only messages to this recipient. */
  @IsOptional()
  @Matches(recipientIdPattern, { message: 'recipient must be a recipient ID' })
  recipient?: string;

  /** Only this channel. */
  @IsOptional()
  @IsIn(notificationTypes)
  type?: NotificationType;

  @IsOptional()
  @IsIn(messageStatuses)
  status?: MessageStatus;

  /** Whether the message was marked read. */
  @IsOptional()
  @IsIn(['true', 'false'])
  read?: 'true' | 'false';

  /** Created at or after this time. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  /** Created before this time. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}

export class MessageDto {
  id: string;
  recipient: string;
  type: NotificationType;
  title: string | null;
  message: string;
  metadata: object | null;
  status: MessageStatus;
  /** Why delivery failed. */
  error: string | null;
  createdAt: Date;
  deliveredAt: Date | null;
  readAt: Date | null;
}

export class MessagePageDto extends PageDto {
  items: MessageDto[];
}

export class UsageDto {
  /** Today's date in UTC. */
  day: string;
  /** Email, SMS and push messages accepted today. */
  sent: number;
  /** The most you can send per day. Zero means those channels are off. */
  dailyLimit: number;
}
