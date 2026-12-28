import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ApiKeyGuard, type ApiRequest } from '../api-keys/api-key.guard';
import { RateLimiterGuard } from '../rate-limiter/rate-limiter.guard';
import {
  ListRecipientsQueryDto,
  RecipientDto,
  RecipientPageDto,
  RecipientParamDto,
  SaveRecipientDto,
} from './dto/recipient.dto';
import { RecipientsService, toRecipientDto } from './recipients.service';

@ApiTags('Recipients')
@ApiSecurity('api-key')
@UseGuards(ApiKeyGuard, RateLimiterGuard)
@Controller('v1/recipients')
export class RecipientsController {
  constructor(private readonly recipients: RecipientsService) {}

  @ApiOperation({ summary: 'Create or replace a recipient' })
  @Put(':id')
  async save(
    @Req() req: ApiRequest,
    @Param() { id }: RecipientParamDto,
    @Body() body: SaveRecipientDto,
  ): Promise<RecipientDto> {
    return toRecipientDto(await this.recipients.save(req.apiOwnerId, id, body));
  }

  @ApiOperation({ summary: 'List and search recipients' })
  @Get()
  list(
    @Req() req: ApiRequest,
    @Query() query: ListRecipientsQueryDto,
  ): Promise<RecipientPageDto> {
    return this.recipients.list(req.apiOwnerId, query);
  }

  @ApiOperation({ summary: 'Get one recipient' })
  @Get(':id')
  async get(
    @Req() req: ApiRequest,
    @Param() { id }: RecipientParamDto,
  ): Promise<RecipientDto> {
    return toRecipientDto(await this.recipients.get(req.apiOwnerId, id));
  }

  @ApiOperation({ summary: 'Delete a recipient and all their messages' })
  @Delete(':id')
  @HttpCode(204)
  remove(
    @Req() req: ApiRequest,
    @Param() { id }: RecipientParamDto,
  ): Promise<void> {
    return this.recipients.remove(req.apiOwnerId, id);
  }
}
