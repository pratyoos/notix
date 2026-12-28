import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { execFileSync, spawn, ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parse } from 'dotenv';
import request from 'supertest';
import { WebSocket } from 'ws';
import { once } from 'node:events';
import { connect } from 'amqplib';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

jest.setTimeout(45000);
const api = request('http://127.0.0.1:23177');
const children: ChildProcess[] = [];
const env = {
  ...parse(readFileSync('.env.example')),
  DB_PASSWORD: 'notix_dev',
  DB_NAME: 'test_' + randomUUID().replaceAll('-', ''),
  PORT: '23177',
  JWT_SECRET: randomUUID(),
  RABBITMQ_QUEUE: 'test-' + randomUUID(),
  RATE_LIMIT_MAX: '100',
};
const db = new DataSource({
  type: 'postgres',
  username: 'postgres',
  password: env.DB_PASSWORD,
  database: 'postgres',
  host: '127.0.0.1',
  port: 25433,
});
let created = false;
let attempts = 0;
const push = createServer((req, res) => {
  let data = '';
  req.setEncoding('utf8');
  req.on('data', (chunk: string) => {
    data += chunk;
  });
  req.on('end', () =>
    res
      .writeHead(
        data.includes('rejected-content')
          ? 400
          : data.includes('permanent-outage') || ++attempts === 1
            ? 503
            : 200,
      )
      .end(),
  );
});
async function eventually(check: () => Promise<boolean>) {
  for (let i = 0; i < 100; i++) {
    try {
      if (await check()) return;
    } catch {
      /* Server may still be starting. */
    }
    await sleep(200);
  }
  throw new Error('Condition failed to converge');
}
function start(mode: string, extra: Record<string, string> = {}) {
  const child = spawn(process.execPath, ['dist/main.js'], {
    env: {
      PATH: process.env.PATH,
      ...env,
      NOTIX_MODE: mode,
      ...extra,
      DOTENV_CONFIG_PATH: '/dev/null',
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  children.push(child);
}
let socket: WebSocket;
beforeAll(async () => {
  await db.initialize();
  await db.query('CREATE DATABASE ' + env.DB_NAME);
  created = true;
  execFileSync(process.execPath, ['dist/migrate.js'], {
    env: { ...env, DOTENV_CONFIG_PATH: '/dev/null' },
  });

  push.listen(0, '127.0.0.1');
  await once(push, 'listening');
  const routes = JSON.stringify(
    Object.fromEntries(
      Array.from({ length: 5 }, (_, i) => [
        i + 1,
        { email: 'demo@notix.test', push: 'test' },
      ]),
    ),
  );
  const settings = {
    NOTIX_DESTINATIONS: routes,
    NTFY_TOKEN: 'local',
    NTFY_URL: 'http://127.0.0.1:' + (push.address() as AddressInfo).port,
  };
  start('api', settings);
  await eventually(async () => (await api.get('/health')).status === 200);
  start('worker', settings);
  await eventually(async () => (await api.get('/health/ready')).status === 200);
});
afterAll(async () => {
  socket?.terminate();
  push.close();
  await Promise.all(
    children.map(async (child) => {
      if (child.exitCode === null && !child.signalCode) {
        child.kill();
        await once(child, 'exit');
      }
    }),
  );
  if (created) await db.query('DROP DATABASE ' + env.DB_NAME);
  if (db.isInitialized) await db.destroy();
  const connection = await connect('amqp://127.0.0.1:25673');
  try {
    const channel = await connection.createChannel();
    for (const suffix of [
      '',
      '.failed',
      '.retry.5000',
      '.retry.30000',
      '.retry.180000',
    ])
      await channel.deleteQueue(env.RABBITMQ_QUEUE + suffix);
  } finally {
    await connection.close();
  }
});
async function account() {
  const body = {
    email: randomUUID() + '@example.test',
    password: randomUUID(),
  };
  await api.post('/auth/register').send(body).expect(201);
  const result = await api.post('/auth/login').send(body).expect(201);
  return (result.body as { access_token: string }).access_token;
}
it('protects registration and inbox access', async () => {
  await api
    .post('/auth/register')
    .send({ email: 'admin@test.dev', password: randomUUID(), role: 'admin' })
    .expect(400);
  await api.get('/notifications').expect(401);
});
it('serves the homepage, guide and API reference', async () => {
  for (const path of ['/', '/docs/', '/reference'])
    await api.get(path).expect(200).expect('Content-Type', /html/);
  const response = await api.get('/openapi.json').expect(200);
  const { paths } = response.body as { paths: object };
  expect(Object.keys(paths).sort()).toEqual([
    '/admin/notifications/send',
    '/admin/users',
    '/admin/users/{id}',
    '/api-keys',
    '/api-keys/{id}',
    '/auth/login',
    '/auth/me',
    '/auth/register',
    '/health',
    '/health/ready',
    '/notifications',
    '/notifications/read-all',
    '/notifications/send',
    '/notifications/unread-count',
    '/notifications/{id}',
    '/notifications/{id}/read',
    '/notifications/{id}/unread',
    '/v1/messages',
    '/v1/messages/{id}',
    '/v1/messages/{id}/read',
    '/v1/recipients',
    '/v1/recipients/{id}',
    '/v1/usage',
  ]);
});
it('rejects duplicate accounts and malformed requests', async () => {
  const body = { email: randomUUID() + '@example.test', password: 'long-pass' };
  await api.post('/auth/register').send(body).expect(201);
  await api.post('/auth/register').send(body).expect(409);
  await api.post('/auth/login').expect(400);
  await api
    .post('/auth/login')
    .send({ ...body, password: 'wrong' })
    .expect(401);
});
it('streams committed inbox events, isolates recipients, caches counts and marks read', async () => {
  const token = await account();
  const auth = 'Bearer ' + token;
  socket = new WebSocket('ws://127.0.0.1:23177/notifications/live');
  await once(socket, 'open');
  const ready = once(socket, 'message');
  socket.send(token);
  expect(String((await ready)[0])).toContain('ready');
  const count = () =>
    api.get('/notifications/unread-count').set('Authorization', auth);
  await count().expect({ count: 0 });
  const event = once(socket, 'message');
  const response = await api
    .post('/notifications/send')
    .set('Authorization', auth)
    .send({ message: 'welcome' })
    .expect(202);
  const { id } = (response.body as { data: { id: string } }).data;
  expect(String((await event)[0])).toContain(id);
  await count().expect({ count: 1 });
  const url = '/notifications/' + id + '/read';
  await api
    .patch(url)
    .set('Authorization', 'Bearer ' + (await account()))
    .expect(404);
  await api.patch(url).set('Authorization', auth).expect(200);
  await count().expect({ count: 0 });
  socket.close();
});
it('sends local mail and retries a transient push failure', async () => {
  const auth = 'Bearer ' + (await account());
  const title = randomUUID();
  for (const type of ['email', 'push'])
    await api
      .post('/notifications/send')
      .set('Authorization', auth)
      .send({ type, title, message: 'integration' })
      .expect(202);
  await eventually(async () =>
    (
      await (await fetch('http://127.0.0.1:28025/api/v1/messages')).text()
    ).includes(title),
  );
  await eventually(
    async () =>
      (
        (await api.get('/notifications').set('Authorization', auth)).body as {
          total: number;
        }
      ).total === 2,
  );
  expect(attempts).toBe(2);
});
it('quarantines malformed messages and exhausted retries', async () => {
  const broker = await connect('amqp://127.0.0.1:25673');
  try {
    const channel = await broker.createChannel();
    channel.sendToQueue(env.RABBITMQ_QUEUE, Buffer.from('{'));
    channel.sendToQueue(
      env.RABBITMQ_QUEUE,
      Buffer.from(
        JSON.stringify({
          id: randomUUID(),
          type: 'push',
          message: 'permanent-outage',
          recipientId: 1,
          sentAt: new Date().toISOString(),
        }),
      ),
      { headers: { 'x-notix-attempt': 3 } },
    );
    await eventually(
      async () =>
        (await channel.checkQueue(env.RABBITMQ_QUEUE + '.failed'))
          .messageCount === 2,
    );
  } finally {
    await broker.close();
  }
});

describe('inbox filters and admin access', () => {
  type Row = { id: string; message: string; readAt: string | null };
  type Page = { items: Row[]; total: number };
  let auth: string;
  let userId: number;
  const get = (path: string) => api.get(path).set('Authorization', auth);
  const list = async (query = '') =>
    (await get('/notifications' + query).expect(200)).body as Page;
  const messages = async (query: string) =>
    (await list(query)).items.map((row) => row.message);

  beforeAll(async () => {
    auth = 'Bearer ' + (await account());
    const me = await get('/auth/me').expect(200);
    expect(Object.keys(me.body as object).sort()).toEqual([
      'dailyLimit',
      'email',
      'id',
      'role',
    ]);
    userId = (me.body as { id: number }).id;
    for (const message of ['first', 'save 50%', 'third']) {
      await api
        .post('/notifications/send')
        .set('Authorization', auth)
        .send({ message })
        .expect(202);
    }
    await eventually(async () => (await list()).total === 3);
  });

  it('filters, searches, sorts and pages the inbox', async () => {
    expect(await messages('?order=asc')).toEqual([
      'first',
      'save 50%',
      'third',
    ]);
    expect(await messages('?order=asc&limit=2&page=2')).toEqual(['third']);
    expect(await messages('?search=50%25')).toEqual(['save 50%']);
    expect(await messages('?search=THIRD')).toEqual(['third']);
    expect((await list('?type=in-app')).total).toBe(3);
    expect((await list('?type=email')).total).toBe(0);
    expect((await list('?from=2020-01-01')).total).toBe(3);
    expect((await list('?to=2020-01-01')).total).toBe(0);
    expect((await list('?from=2020-01-01&to=2021-01-01')).total).toBe(0);
    await get('/notifications?type=fax').expect(400);
  });

  it('changes entries only for their owner', async () => {
    const { id } = (await list('?search=first')).items[0];
    const patch = (path: string) =>
      api.patch('/notifications/' + path).set('Authorization', auth);
    await patch(id + '/read').expect(200);
    expect((await list('?status=read')).total).toBe(1);
    expect((await list('?status=unread&search=first')).total).toBe(0);
    await patch(id + '/unread').expect(200);
    await patch('read-all').expect(200).expect({ updated: 3 });
    await get('/notifications/unread-count').expect({ count: 0 });

    const other = 'Bearer ' + (await account());
    const path = '/notifications/' + id;
    await api.get(path).set('Authorization', other).expect(404);
    await api.delete(path).set('Authorization', other).expect(404);
    await get(path).expect(200);
    await api.delete(path).set('Authorization', auth).expect(204);
    await get(path).expect(404);
  });

  it('lets only admins list accounts and notify others', async () => {
    await get('/admin/users').expect(403);
    await api
      .post('/admin/notifications/send')
      .set('Authorization', auth)
      .send({ recipientId: 1, message: 'no' })
      .expect(403);

    const admin =
      'Bearer ' +
      new JwtService({ secret: env.JWT_SECRET }).sign(
        { sub: userId, role: 'admin' },
        { expiresIn: 60 },
      );
    const users = await api
      .get('/admin/users?role=user&limit=2')
      .set('Authorization', admin)
      .expect(200);
    const page = users.body as { items: object[]; total: number };
    expect(page.items).toHaveLength(2);
    expect(page.total).toBeGreaterThan(2);
    expect(JSON.stringify(page)).not.toContain('password');

    const send = (recipientId: number) =>
      api
        .post('/admin/notifications/send')
        .set('Authorization', admin)
        .send({ recipientId, message: 'from admin' });
    await send(2147483647).expect(404);
    await send(userId).expect(202);
    await eventually(
      async () => (await list('?search=from%20admin')).total === 1,
    );
  });
});

describe('API for other developers', () => {
  type Sent = { id: string; status: string; error: string | null };
  const customer = async () => {
    const auth = 'Bearer ' + (await account());
    const me = await api.get('/auth/me').set('Authorization', auth);
    const created = await api
      .post('/api-keys')
      .set('Authorization', auth)
      .send({ name: 'test' })
      .expect(201);
    const { id: keyId, key } = created.body as { id: string; key: string };
    return { auth, keyId, key, id: (me.body as { id: number }).id };
  };
  const call = (
    method: 'get' | 'put' | 'post' | 'patch' | 'delete',
    path: string,
    key: string,
  ) => api[method](path).set('X-API-Key', key);
  const setLimit = (id: number, dailyLimit: number) =>
    api
      .patch('/admin/users/' + id)
      .set(
        'Authorization',
        'Bearer ' +
          new JwtService({ secret: env.JWT_SECRET }).sign(
            { sub: 1, role: 'admin' },
            { expiresIn: 60 },
          ),
      )
      .send({ dailyLimit });
  const settled = async (key: string, id: string) => {
    let result = {} as Sent;
    await eventually(async () => {
      result = (await call('get', '/v1/messages/' + id, key)).body as Sent;
      return result.status !== 'queued';
    });
    return result;
  };
  const send = (key: string, body: object) =>
    call('post', '/v1/messages', key).send({
      recipient: 'customer-42',
      message: 'hello',
      ...body,
    });
  let alice: Awaited<ReturnType<typeof customer>>;
  let bob: typeof alice;

  beforeAll(async () => {
    alice = await customer();
    bob = await customer();
    await call('put', '/v1/recipients/customer-42', alice.key)
      .send({ email: 'sam@example.test' })
      .expect(200);
  });

  it('delivers in-app messages and reports their status', async () => {
    const { id } = (await send(alice.key, {}).expect(202)).body as Sent;
    expect((await settled(alice.key, id)).status).toBe('delivered');
    await call('patch', `/v1/messages/${id}/read`, alice.key).expect(200);
    const page = await call(
      'get',
      '/v1/messages?recipient=customer-42&status=delivered&read=true&from=2020-01-01',
      alice.key,
    ).expect(200);
    expect(page.body).toMatchObject({
      total: 1,
      items: [{ id, recipient: 'customer-42' }],
    });
  });

  it('keeps customers apart', async () => {
    const { id } = (await send(alice.key, {}).expect(202)).body as Sent;
    await call('get', '/v1/messages/' + id, bob.key).expect(404);
    await call('patch', `/v1/messages/${id}/read`, bob.key).expect(404);
    await call('get', '/v1/recipients/customer-42', bob.key).expect(404);
    await call('delete', '/v1/recipients/customer-42', bob.key).expect(404);
    await send(bob.key, {}).expect(404);
    await call('get', '/v1/messages', bob.key).expect(/"total":0/);
    await call('get', '/v1/recipients', bob.key).expect(/"total":0/);
    await api
      .delete('/api-keys/' + alice.keyId)
      .set('Authorization', bob.auth)
      .expect(404);
  });

  it('keeps contact details and push topics when saving again', async () => {
    const path = '/v1/recipients/again';
    const first = await call('put', path, alice.key).send({
      phone: '+12025550100',
    });
    const second = await call('put', path, alice.key).send({
      email: 'new@example.test',
    });
    expect(second.body).toEqual({
      ...(first.body as object),
      email: 'new@example.test',
      phone: null,
    });
    await call('put', path, alice.key).send({ phone: '123' }).expect(400);
  });

  it('blocks outside channels until approved, then enforces the limit', async () => {
    const title = randomUUID();
    await send(alice.key, { type: 'email', title }).expect(403);
    await api
      .patch('/admin/users/' + alice.id)
      .set('Authorization', alice.auth)
      .send({ dailyLimit: 5 })
      .expect(403);
    await setLimit(alice.id, 3).expect(200);
    await send(alice.key, { type: 'sms' }).expect(400);

    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        send(alice.key, { type: 'email', title }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([
      202, 202, 202, 429, 429, 429,
    ]);
    await call('get', '/v1/usage', alice.key).expect(/"sent":3,"dailyLimit":3/);
    const accepted = results.find((r) => r.status === 202)!.body as Sent;
    expect((await settled(alice.key, accepted.id)).status).toBe('delivered');
    const mail = await fetch('http://127.0.0.1:28025/api/v1/messages');
    expect(await mail.text()).toContain(title);
  });

  it('reports messages the provider rejects', async () => {
    await setLimit(alice.id, 10).expect(200);
    const sent = await send(alice.key, {
      type: 'push',
      message: 'rejected-content',
    }).expect(202);
    expect(await settled(alice.key, (sent.body as Sent).id)).toMatchObject({
      status: 'failed',
      error: 'Provider rejected delivery',
    });
  });

  it('hides keys after creation and stops deleted keys', async () => {
    const list = await api
      .get('/api-keys')
      .set('Authorization', bob.auth)
      .expect(200);
    expect(list.text).not.toContain(bob.key);
    expect(list.text).not.toContain('hash');
    await api.get('/v1/usage').expect(401);
    await api.get('/v1/usage').set('Authorization', bob.auth).expect(401);
    await api
      .delete('/api-keys/' + bob.keyId)
      .set('Authorization', bob.auth)
      .expect(204);
    await call('get', '/v1/usage', bob.key).expect(401);
  });
});
