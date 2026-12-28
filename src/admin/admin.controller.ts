import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { QueuedNotificationDto } from '../notification/dto/notification-event.dto';
import { NotificationService } from '../notification/notification.service';
import { RateLimiterGuard } from '../rate-limiter/rate-limiter.guard';
import { ListUsersQueryDto, UserDto, UserPageDto } from '../user/dto/user.dto';
import { UserService } from '../user/user.service';
import { AdminSendDto } from './dto/admin-send.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: UserService,
    private readonly notifications: NotificationService,
  ) {}

  @ApiOperation({ summary: 'List and filter accounts' })
  @Get('users')
  listUsers(@Query() query: ListUsersQueryDto): Promise<UserPageDto> {
    return this.users.list(query);
  }

  @ApiOperation({ summary: "Set an account's daily limit" })
  @Patch('users/:id')
  updateUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateUserDto,
  ): Promise<UserDto> {
    return this.users.setDailyLimit(id, body.dailyLimit);
  }

  @ApiOperation({ summary: 'Queue a notification for any account' })
  @UseGuards(RateLimiterGuard)
  @Post('notifications/send')
  @HttpCode(202)
  async send(@Body() body: AdminSendDto): Promise<QueuedNotificationDto> {
    await this.users.getById(body.recipientId);
    return this.notifications.enqueue(body, body.recipientId);
  }
}
