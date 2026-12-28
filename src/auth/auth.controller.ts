import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimiterGuard } from '../rate-limiter/rate-limiter.guard';
import { AuthService } from './auth.service';
import { UserDto } from '../user/dto/user.dto';
import { UserService } from '../user/user.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { LoginResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@ApiTags('Auth')
@UseGuards(RateLimiterGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly users: UserService,
  ) {}

  @ApiOperation({ summary: 'Create an account' })
  @Post('register')
  register(@Body() body: RegisterDto): Promise<UserDto> {
    return this.authService.register(body);
  }

  @ApiOperation({ summary: 'Get an access token' })
  @Post('login')
  login(@Body() body: LoginDto): Promise<LoginResponseDto> {
    return this.authService.login(body);
  }

  @ApiOperation({ summary: 'Get your own account' })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() request: { user: { userId: number } }): Promise<UserDto> {
    return this.users.getById(request.user.userId);
  }
}
