import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ApiKeyGuard, type ApiRequest } from '../api-keys/api-key.guard';
import { RateLimiterGuard } from '../rate-limiter/rate-limiter.guard';
import {
  ListMessagesQueryDto,
  MessageDto,
  MessagePageDto,
  SendMessageDto,
  UsageDto,
} from './dto/message.dto';
import { MessagesService } from './messages.service';
import { UsageService } from './usage.service';

@ApiTags('Messages')
@ApiSecurity('api-key')
@UseGuards(ApiKeyGuard, RateLimiterGuard)
@Controller('v1')
export class MessagesController {
  constructor(
    private readonly messages: MessagesService,
    private readonly usage: UsageService,
  ) {}

  @ApiOperation({ summary: 'Send a message to a recipient' })
  @Post('messages')
  @HttpCode(202)
  send(
    @Req() req: ApiRequest,
    @Body() body: SendMessageDto,
  ): Promise<MessageDto> {
    return this.messages.send(req.apiOwnerId, body);
  }

  @ApiOperation({ summary: 'List and filter sent messages' })
  @Get('messages')
  list(
    @Req() req: ApiRequest,
    @Query() query: ListMessagesQueryDto,
  ): Promise<MessagePageDto> {
    return this.messages.list(req.apiOwnerId, query);
  }

  @ApiOperation({ summary: 'Get a message and its delivery status' })
  @Get('messages/:id')
  get(
    @Req() req: ApiRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MessageDto> {
    return this.messages.get(req.apiOwnerId, id);
  }

  @ApiOperation({ summary: 'Mark a message read' })
  @Patch('messages/:id/read')
  markRead(
    @Req() req: ApiRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MessageDto> {
    return this.messages.markRead(req.apiOwnerId, id);
  }

  @ApiOperation({ summary: "Get today's usage and your daily limit" })
  @Get('usage')
  getUsage(@Req() req: ApiRequest): Promise<UsageDto> {
    return this.usage.get(req.apiOwnerId);
  }
}
