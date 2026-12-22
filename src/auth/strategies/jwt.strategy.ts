import { jwtSecret } from '../../config/auth.config';
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: jwtSecret,
    });
  }

  validate(payload: { sub: number; email: string; role: string }) {
    if (!Number.isSafeInteger(payload.sub) || payload.sub < 1) return null;
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
    };
  }
}
