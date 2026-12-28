import { ValidationPipe } from '@nestjs/common';
import { ListNotificationsQueryDto } from './list-notifications.dto';

describe('ListNotificationsQueryDto', () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const parse = (query: object) =>
    pipe.transform(query, {
      type: 'query',
      metatype: ListNotificationsQueryDto,
    }) as Promise<ListNotificationsQueryDto>;

  it('applies defaults and converts query strings', async () => {
    expect(await parse({})).toMatchObject({
      page: 1,
      limit: 20,
      order: 'desc',
    });
    expect(
      await parse({ page: '2', limit: '5', from: '2026-01-01T00:00:00Z' }),
    ).toMatchObject({ page: 2, limit: 5, from: new Date('2026-01-01') });
  });

  it.each([
    { type: 'fax' },
    { type: ['email', 'sms'] },
    { status: 'new' },
    { order: 'up' },
    { page: '0' },
    { limit: '101' },
    { from: 'soon' },
    { search: '\0' },
    { colour: 'red' },
  ])('rejects %j', async (query) => {
    await expect(parse(query)).rejects.toThrow('Bad Request');
  });
});
