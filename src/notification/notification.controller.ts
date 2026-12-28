import {
  Body,
  Delete,
  Patch,
  Param,
  ParseUUIDPipe,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimiterGuard } from '../rate-limiter/rate-limiter.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { NotificationService } from './notification.service';
import { QueuedNotificationDto } from './dto/notification-event.dto';
import { Notification } from './notification.entity';
import {
  ListNotificationsQueryDto,
  NotificationPageDto,
  UpdatedCountDto,
} from './dto/list-notifications.dto';
import { UnreadCountDto } from './dto/unread-count.dto';
import { SendNotificationDto } from './dto/send-notification.dto';

type SignedRequest = { user: { userId: number } };

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationController {
  constructor(private readonly service: NotificationService) {}

  @ApiOperation({ summary: 'Queue a notification for yourself' })
  @UseGuards(RateLimiterGuard)
  @Post('send')
  @HttpCode(202)
  sendNotification(
    @Body() body: SendNotificationDto,
    @Req() request: SignedRequest,
  ): Promise<QueuedNotificationDto> {
    return this.service.sendNotification(body, request.user.userId);
  }

  @ApiOperation({ summary: 'Count unread entries' })
  @Get('unread-count')
  async unread(@Req() req: SignedRequest): Promise<UnreadCountDto> {
    return { count: await this.service.unread(req.user.userId) };
  }

  @ApiOperation({ summary: 'Mark an entry read' })
  @Patch(':id/read')
  read(
    @Req() req: SignedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Notification> {
    return this.service.read(req.user.userId, id);
  }

  @ApiOperation({ summary: 'Mark an entry unread' })
  @Patch(':id/unread')
  markUnread(
    @Req() req: SignedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Notification> {
    return this.service.markUnread(req.user.userId, id);
  }

  @ApiOperation({ summary: 'Mark every entry read' })
  @Patch('read-all')
  readAll(@Req() req: SignedRequest): Promise<UpdatedCountDto> {
    return this.service.readAll(req.user.userId);
  }

  @ApiOperation({ summary: 'List and filter your inbox' })
  @Get()
  list(
    @Req() req: SignedRequest,
    @Query() query: ListNotificationsQueryDto,
  ): Promise<NotificationPageDto> {
    return this.service.list(req.user.userId, query);
  }

  @ApiOperation({ summary: 'Get one entry' })
  @Get(':id')
  get(
    @Req() req: SignedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Notification> {
    return this.service.get(req.user.userId, id);
  }

  @ApiOperation({ summary: 'Delete an entry' })
  @Delete(':id')
  @HttpCode(204)
  remove(
    @Req() req: SignedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.remove(req.user.userId, id);
  }
}
