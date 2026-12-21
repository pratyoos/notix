import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserService } from '../user/user.service';
import * as bcrypt from 'bcrypt';
import { User } from '../user/user.entity';

interface JwtPayload {
  sub: number;
  email: string;
  role: string;
}

interface LoginResponse {
  access_token: string;
}

@Injectable()
export class AuthService {
  constructor(
    private usersService: UserService,
    private jwtService: JwtService,
  ) {}

  async register(
    email: string,
    password: string,
    role: string,
  ): Promise<Omit<User, 'password'>> {
    if (
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof password !== 'string' ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72 ||
      role !== 'user'
    ) {
      throw new BadRequestException(
        'Use email, password of at least 8 characters (max 72 bytes) and user role',
      );
    }
    const hashed = await bcrypt.hash(password, 10);
    const user = await this.usersService.create(email, hashed, role);
    const { id, email: address, role: assigned } = user;
    return { id, email: address, role: assigned };
  }

  async validateUser(email: string, pass: string, role: string): Promise<User> {
    if (
      typeof email !== 'string' ||
      !email ||
      typeof pass !== 'string' ||
      !pass ||
      !role
    ) {
      throw new UnauthorizedException('Email, password, and role are required');
    }

    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const match = await bcrypt.compare(pass, user.password);
    if (!match) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return user;
  }

  login(user: User): LoginResponse {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    return {
      access_token: this.jwtService.sign(payload),
    };
  }
}
