import { ConflictException } from '@nestjs/common';
import { QueryFailedError, type Repository } from 'typeorm';
import type { User } from './user.entity';
import { UserService } from './user.service';

describe('UserService', () => {
  const save = jest.fn();
  const service = new UserService({
    create: (user: Partial<User>) => user,
    save,
  } as unknown as Repository<User>);
  const failure = (code: string) =>
    new QueryFailedError('INSERT', [], Object.assign(new Error(), { code }));

  it('reports a duplicate email as a conflict', async () => {
    save.mockRejectedValueOnce(failure('23505'));
    await expect(service.create('a@b.test', 'hash')).rejects.toThrow(
      ConflictException,
    );
  });

  it('does not hide other database errors', async () => {
    const error = failure('57P01');
    save.mockRejectedValueOnce(error);
    await expect(service.create('a@b.test', 'hash')).rejects.toBe(error);
  });
});
