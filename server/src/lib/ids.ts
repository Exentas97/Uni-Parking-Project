import { randomBytes, randomInt } from 'node:crypto';

// Crockford-style alphabet without ambiguous characters (0/O, 1/I/L).
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function randomCode(length: number) {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

export const bookingReference = () => `SP-${randomCode(6)}`;
export const paymentReference = () => `PAY-${randomCode(10)}`;
export const ticketCode = () => `TK-${randomCode(4)}-${randomCode(4)}`;
/** 256-bit opaque token encoded in the ticket QR code. */
export const qrToken = () => randomBytes(32).toString('base64url');
export const holdPublicId = () => randomBytes(18).toString('base64url').slice(0, 24);
export const sessionToken = () => randomBytes(32).toString('base64url');
