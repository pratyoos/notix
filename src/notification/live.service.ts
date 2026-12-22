import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { WebSocket, WebSocketServer } from 'ws';
import type { Server } from 'node:http';
import type Redis from 'ioredis';
import { RedisService } from '../redis/redis.service';
import { topic } from './inbox-events.service';

@Injectable()
export class LiveService implements OnModuleDestroy {
  private readonly peers = new Map<WebSocket, number>();
  private server?: WebSocketServer;
  private subscriber?: Redis;
  constructor(
    private readonly redis: RedisService,
    private readonly jwt: JwtService,
  ) {}
  attach(server: Server) {
    this.server = new WebSocketServer({
      server,
      path: '/notifications/live',
      maxPayload: 4096,
    });
    this.server.on('connection', (socket) => {
      let timer = setTimeout(() => socket.terminate(), 5000);
      socket.on('error', () => socket.terminate());
      socket.once('close', () => {
        clearTimeout(timer);
        this.peers.delete(socket);
      });
      socket.once('message', (raw: Buffer) => {
        try {
          const { sub, exp } = this.jwt.verify<{ sub: number; exp: number }>(
            raw.toString(),
          );
          if (!Number.isSafeInteger(sub) || sub < 1 || !Number.isFinite(exp))
            throw new Error();
          clearTimeout(timer);
          timer = setTimeout(
            () => socket.terminate(),
            Math.min(2147483647, exp * 1000 - Date.now()),
          );
          this.peers.set(socket, sub);
          socket.send(JSON.stringify({ event: 'ready' }));
        } catch {
          socket.close(1008, 'Unauthorized');
        }
      });
    });
    const subscriber = this.redis.getClient().duplicate();
    this.subscriber = subscriber;
    subscriber.on('error', () => {});
    subscriber.on('message', (_, raw: string) => {
      try {
        const { userId } = JSON.parse(raw) as { userId: number };
        for (const [socket, id] of this.peers)
          if (userId === id && socket.readyState === WebSocket.OPEN) {
            if (socket.bufferedAmount > 65536) socket.terminate();
            else socket.send(raw);
          }
      } catch {
        return;
      }
    });
    void subscriber.subscribe(topic).catch(() => subscriber.disconnect(true));
  }
  onModuleDestroy() {
    this.subscriber?.disconnect();
    this.server?.clients.forEach((socket) => socket.terminate());
    this.server?.close();
  }
}
