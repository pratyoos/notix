import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class PaginationQueryDto {
  /** Page number, starting at 1. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page?: number = 1;

  /** Entries per page, up to 100. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class PageDto {
  /** Entries matching the filters, across all pages. */
  total: number;
  page: number;
  limit: number;
}

export function pageOptions({ page = 1, limit = 20 }: PaginationQueryDto) {
  return { page, limit, skip: (page - 1) * limit };
}
