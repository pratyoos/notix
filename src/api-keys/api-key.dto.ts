import { IsString, Matches, MaxLength } from 'class-validator';

export class CreateApiKeyDto {
  /**
   * A label to recognise the key by.
   * @example production
   */
  @IsString()
  @Matches(/\S/, { message: 'name must not be blank' })
  @MaxLength(100)
  name: string;
}

export class ApiKeyDto {
  id: string;
  name: string;
  /** @example ntx_Ab12Cd34 */
  prefix: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

export class CreatedApiKeyDto extends ApiKeyDto {
  /** The full key. It is only shown once. */
  key: string;
}
