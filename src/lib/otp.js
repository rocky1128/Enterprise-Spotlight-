import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

const OTP_LENGTH = 6;
const OTP_MIN = 10 ** (OTP_LENGTH - 1); // 100000
const OTP_MAX = 10 ** OTP_LENGTH;       // 1000000

export function generateOtp() {
  return randomInt(OTP_MIN, OTP_MAX).toString();
}

export function hashOtp(code) {
  return createHash('sha256').update(String(code).trim()).digest('hex');
}

export function verifyOtp(code, storedHash) {
  const inputHash = hashOtp(code);

  try {
    const a = Buffer.from(inputHash, 'hex');
    const b = Buffer.from(storedHash, 'hex');

    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
