import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import { ApiKeyDto, CreatedApiKeyDto } from './api-key.dto';
import { ApiKey } from './api-key.entity';

const MAX_KEYS = 10;
// Keys are long random strings, so a fast hash is safe here. Passwords use bcrypt.
const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

const toDto = ({ id, name, prefix, createdAt, lastUsedAt }: ApiKey) => ({
  id,
  name,
  prefix,
  createdAt,
  lastUsedAt,
});

@Injectable()
export class ApiKeysService {
  constructor(
    @InjectRepository(ApiKey) private readonly keys: Repository<ApiKey>,
  ) {}

  async create(ownerId: number, name: string): Promise<CreatedApiKeyDto> {
    if ((await this.keys.countBy({ ownerId })) >= MAX_KEYS)
      throw new ConflictException(
        `You can have up to ${MAX_KEYS} keys. Delete one first.`,
      );
    const key = 'ntx_' + randomBytes(24).toString('base64url');
    const saved = await this.keys.save(
      this.keys.create({
        id: randomUUID(),
        ownerId,
        name,
        prefix: key.slice(0, 12),
        hash: hashKey(key),
        lastUsedAt: null,
      }),
    );
    return { ...toDto(saved), key };
  }

  async list(ownerId: number): Promise<ApiKeyDto[]> {
    const keys = await this.keys.find({
      where: { ownerId },
      order: { createdAt: 'DESC' },
    });
    return keys.map(toDto);
  }

  async remove(ownerId: number, id: string): Promise<void> {
    const { affected } = await this.keys.delete({ ownerId, id });
    if (!affected) throw new NotFoundException('API key not found');
  }

  /** Returns the account that owns the key, or null if the key is not valid. */
  async findOwner(key: string): Promise<number | null> {
    const found = await this.keys.findOneBy({ hash: hashKey(key) });
    if (!found) return null;
    // Once a minute is precise enough and avoids a write on every request.
    if (!found.lastUsedAt || Date.now() - found.lastUsedAt.getTime() > 60000)
      await this.keys.update({ id: found.id }, { lastUsedAt: new Date() });
    return found.ownerId;
  }
}
