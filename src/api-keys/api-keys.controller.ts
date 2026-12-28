import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RateLimiterGuard } from '../rate-limiter/rate-limiter.guard';
import { ApiKeyDto, CreateApiKeyDto, CreatedApiKeyDto } from './api-key.dto';
import { ApiKeysService } from './api-keys.service';

type SignedRequest = { user: { userId: number } };

@ApiTags('API keys')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RateLimiterGuard)
@Controller('api-keys')
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService) {}

  @ApiOperation({ summary: 'Create a key. It is only shown once.' })
  @Post()
  create(
    @Req() req: SignedRequest,
    @Body() body: CreateApiKeyDto,
  ): Promise<CreatedApiKeyDto> {
    return this.keys.create(req.user.userId, body.name);
  }

  @ApiOperation({ summary: 'List your keys' })
  @Get()
  list(@Req() req: SignedRequest): Promise<ApiKeyDto[]> {
    return this.keys.list(req.user.userId);
  }

  @ApiOperation({ summary: 'Delete a key. It stops working immediately.' })
  @Delete(':id')
  @HttpCode(204)
  remove(
    @Req() req: SignedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.keys.remove(req.user.userId, id);
  }
}
