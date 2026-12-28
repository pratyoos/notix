import { IsInt, Max, Min } from 'class-validator';
import { NotificationContent } from '../../notification/dto/send-notification.dto';

export class AdminSendDto extends NotificationContent {
  /**
   * Account ID to send to.
   * @example 1
   */
  @IsInt()
  @Min(1)
  @Max(2147483647)
  recipientId: number;
}
