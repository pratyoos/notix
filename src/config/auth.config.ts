import { randomBytes } from 'node:crypto';
const secret = process.env.JWT_SECRET;
if (process.env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
  throw new Error('Set JWT_SECRET to at least 32 random characters');
}
export const jwtSecret = secret || randomBytes(32).toString('hex');
