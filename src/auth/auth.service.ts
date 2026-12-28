import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserService } from '../user/user.service';
import { UserDto } from '../user/dto/user.dto';
import { LoginResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UserService,
    private readonly jwt: JwtService,
  ) {}

  async register({ email, password }: RegisterDto): Promise<UserDto> {
    const hash = await bcrypt.hash(password, 10);
    const user = await this.users.create(email, hash);
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      dailyLimit: user.dailyLimit,
    };
  }

  async login({ email, password }: LoginDto): Promise<LoginResponseDto> {
    const user = await this.users.findByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.password)))
      throw new UnauthorizedException('Invalid credentials');
    return {
      access_token: this.jwt.sign({
        sub: user.id,
        email: user.email,
        role: user.role,
      }),
    };
  }
}
