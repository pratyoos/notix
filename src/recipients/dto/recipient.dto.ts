import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  NotContains,
} from 'class-validator';
import { PageDto, PaginationQueryDto } from '../../common/pagination.dto';

export const recipientIdPattern = /^[\w.@:-]{1,128}$/;

export class RecipientParamDto {
  /**
   * Your own ID for this person. Letters, numbers and _ . @ : - up to 128 characters.
   * @example customer-42
   */
  @Matches(recipientIdPattern, {
    message: 'id can use letters, numbers and _ . @ : - up to 128 characters',
  })
  id: string;
}

export class SaveRecipientDto {
  /** @example sam@example.com */
  @IsOptional()
  @IsEmail()
  email?: string;

  /**
   * International format, starting with +.
   * @example +12025550100
   */
  @IsOptional()
  @Matches(/^\+[1-9]\d{6,14}$/, {
    message: 'phone must be in international format, such as +12025550100',
  })
  phone?: string;
}

export class ListRecipientsQueryDto extends PaginationQueryDto {
  /** Text to find in the ID or email address. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @NotContains('\0')
  search?: string;
}

export class RecipientDto {
  id: string;
  email: string | null;
  phone: string | null;
  /** The ntfy topic this person subscribes to for push messages. Notix creates it. */
  pushTopic: string;
  createdAt: Date;
}

export class RecipientPageDto extends PageDto {
  items: RecipientDto[];
}
