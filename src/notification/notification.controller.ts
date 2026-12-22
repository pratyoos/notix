import {
  Body,
  Patch,
  Param,
  ParseUUIDPipe,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RateLimiterGuard } from '../rate-limiter/rate-limiter.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { NotificationService } from './notification.service';
import type { SendNotificationDto } from './dto/send-notification.dto';

type SignedRequest = { user: { userId: number } };

@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationController {
  constructor(private readonly service: NotificationService) {}

  @UseGuards(RateLimiterGuard)
  @Post('send')
  @HttpCode(202)
  sendNotification(
    @Body() body: SendNotificationDto,
    @Req() request: SignedRequest,
  ) {
    return this.service.sendNotification(body, request.user.userId);
  }

  @Get('unread-count') async unread(@Req() req: SignedRequest) {
    return { count: await this.service.unread(req.user.userId) };
  }
  @Patch(':id/read') read(
    @Req() req: SignedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.read(req.user.userId, id);
  }
  @Get()
  list(@Req() request: SignedRequest) {
    return this.service.list(request.user.userId);
  }
}
