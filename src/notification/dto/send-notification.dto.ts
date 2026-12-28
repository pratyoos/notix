import { ApiHideProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export const notificationTypes = ['in-app', 'email', 'sms', 'push'] as const;
export type NotificationType = (typeof notificationTypes)[number];

export class NotificationContent {
  /** @example "Your inbox is ready" */
  @IsString()
  @Matches(/\S/, { message: 'message must not be blank' })
  @MaxLength(4000)
  message: string;

  /**
   * Single line. Used as the email subject.
   * @example Welcome
   */
  @IsOptional()
  @IsString()
  @Matches(/^[^\r\n]*$/, { message: 'title must be a single line' })
  @MaxLength(200)
  title?: string;

  /** Delivery channel. Defaults to in-app. */
  @IsOptional()
  @IsIn(notificationTypes)
  type?: NotificationType;

  /** Any JSON object. Stored with the inbox entry. */
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class SendNotificationDto extends NotificationContent {
  /** Optional. Must match your own account ID when set. */
  @ApiHideProperty()
  @IsOptional()
  recipientId?: string | number;
}
