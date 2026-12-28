import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import { contains } from '../common/like';
import { pageOptions } from '../common/pagination.dto';
import { ListUsersQueryDto, UserDto, UserPageDto } from './dto/user.dto';
import { User } from './user.entity';

const UNIQUE_VIOLATION = '23505';

const publicFields = { id: true, email: true, role: true, dailyLimit: true };

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({ email });
  }

  /** Never selects the password hash. */
  async getById(id: number): Promise<UserDto> {
    const user = await this.users.findOne({
      select: publicFields,
      where: { id },
    });
    if (!user) throw new NotFoundException('Account not found');
    return user;
  }

  async setDailyLimit(id: number, dailyLimit: number): Promise<UserDto> {
    // First, so IDs outside the column's range are also reported as missing.
    if (id < 1 || id > 2147483647)
      throw new NotFoundException('Account not found');
    await this.users.update({ id }, { dailyLimit });
    return this.getById(id);
  }

  async list(query: ListUsersQueryDto): Promise<UserPageDto> {
    const { page, limit, skip } = pageOptions(query);
    const [items, total] = await this.users.findAndCount({
      select: publicFields,
      where: {
        role: query.role,
        email: query.search ? ILike(contains(query.search)) : undefined,
      },
      order: { id: 'ASC' },
      skip,
      take: limit,
    });
    return { items, total, page, limit };
  }

  async create(email: string, password: string): Promise<User> {
    try {
      return await this.users.save(
        this.users.create({ email, password, role: 'user' }),
      );
    } catch (error) {
      // Rely on the database constraint: a lookup first would race.
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === UNIQUE_VIOLATION
      )
        throw new ConflictException('Email is already registered');
      throw error;
    }
  }
}
