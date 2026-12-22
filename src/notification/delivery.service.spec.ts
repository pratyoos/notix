import { DeliveryService } from './delivery.service';
import { BadRequestException } from '@nestjs/common';
describe('Twilio adapter', () => {
  const original = process.env;
  const event = {
    type: 'sms' as const,
    id: 'example',
    recipientId: 5,
    sentAt: new Date().toISOString(),
    message: 'hello & welcome',
  };
  beforeEach(() => {
    process.env = {
      ...original,
      TWILIO_FROM: '+12025550111',
      TWILIO_ACCOUNT_SID: 'ACexample',
      TWILIO_AUTH_TOKEN: 'mock',
      NOTIX_DESTINATIONS: '{"5":{"sms":"+12025550100"}}',
    };
  });
  afterEach(() => {
    process.env = original;
    jest.restoreAllMocks();
  });
  it('uses a fixed destination and encodes SMS fields', async () => {
    const send = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 201 }));
    const service = new DeliveryService();
    await service.send(event);
    const [url, options] = send.mock.calls[0];
    expect(url).toBe(
      'https://api.twilio.com/2010-04-01/Accounts/ACexample/Messages.json',
    );
    expect((options?.body as URLSearchParams).toString()).toBe(
      'From=%2B12025550111&To=%2B12025550100&Body=hello+%26+welcome',
    );
    await expect(service.send({ ...event, recipientId: 6 })).rejects.toThrow(
      BadRequestException,
    );
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('distinguishes rejected messages from throttling', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 400 }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    const service = new DeliveryService();
    await expect(service.send(event)).rejects.toThrow(BadRequestException);
    await expect(service.send(event)).rejects.toThrow(
      'temporarily unavailable',
    );
  });
});
