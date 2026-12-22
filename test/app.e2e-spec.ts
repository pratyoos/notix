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
        data.includes('permanent-outage') || ++attempts === 1 ? 503 : 200,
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
        (await api.get('/notifications').set('Authorization', auth))
          .body as unknown[]
      ).length === 2,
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
