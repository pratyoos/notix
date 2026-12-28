import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiKeysService } from './api-keys.service';

/** A request authenticated with an API key instead of a login token. */
export interface ApiRequest extends Request {
  apiOwnerId: number;
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly keys: ApiKeysService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ApiRequest>();
    const key = request.header('x-api-key');
    const ownerId = key ? await this.keys.findOwner(key) : null;
    if (ownerId === null)
      throw new UnauthorizedException(
        'Send a valid API key in the X-API-Key header',
      );
    request.apiOwnerId = ownerId;
    return true;
  }
}
