import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { parseEvent } from './notification-event.dto';

describe('parseEvent', () => {
  const valid = {
    id: randomUUID(),
    recipientId: 1,
    message: 'hello',
    sentAt: new Date().toISOString(),
  };

  it('accepts a published event', () => {
    const metadata = { order: { id: 7 } };
    expect(parseEvent({ ...valid, metadata })).toEqual({ ...valid, metadata });
  });

  it.each([
    ['null', null],
    ['an array', [valid]],
    ['a blank message', { ...valid, message: ' ' }],
    ['a long message', { ...valid, message: 'a'.repeat(4001) }],
    ['a multi-line title', { ...valid, title: 'a\r\nBcc: b' }],
    ['an unknown type', { ...valid, type: 'fax' }],
    ['array metadata', { ...valid, metadata: [] }],
    ['a bad ID', { ...valid, id: '1' }],
    ['a bad recipient', { ...valid, recipientId: 0 }],
    ['a bad date', { ...valid, sentAt: 'yesterday' }],
  ])('rejects %s', (_, payload) => {
    expect(() => parseEvent(payload)).toThrow(BadRequestException);
  });
});
