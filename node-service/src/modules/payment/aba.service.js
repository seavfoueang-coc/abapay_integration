import { config } from '../../config/index.js';

export function crc16(value) {
  let crc = 0xffff;
  for (let i = 0; i < value.length; i += 1) {
    crc ^= value.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tag(id, value) {
  if (value.length > 99) throw new Error(`KHQR tag ${id} is too long`);
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

function assertAmount(amount) {
  const number = Number(amount);
  if (!Number.isFinite(number) || number <= 0 || number >= 1_000_000) {
    throw new Error('amount must be a positive number below 1000000');
  }
  return number;
}

export function generateAbaQR(amount, ttlMinutes = 10, options = {}) {
  const staticQr = (options.staticQr ?? config.aba.staticQr).trim();
  if (!staticQr) throw new Error('ABA_STATIC_QR not configured');
  if (!/^000201/.test(staticQr) || !/6304[0-9A-Fa-f]{4}$/.test(staticQr)) {
    throw new Error('ABA_STATIC_QR is not a valid-looking EMV/KHQR payload');
  }
  if (!Number.isFinite(ttlMinutes) || ttlMinutes <= 0) {
    throw new Error('ttlMinutes must be positive');
  }

  const value = assertAmount(amount);
  const nowMs = options.nowMs ?? Date.now();
  let qr = staticQr.slice(0, -8);
  if (qr.includes('010211')) qr = qr.replace('010211', '010212');
  else if (!qr.includes('010212')) throw new Error('KHQR point-of-initiation tag 01 is missing');

  // Reject pre-existing dynamic fields instead of producing duplicate tags.
  if (/540[1-9]/.test(qr)) throw new Error('ABA_STATIC_QR already contains an amount tag');
  if (!qr.includes('5303840')) throw new Error('ABA_STATIC_QR must use USD currency tag 5303840');

  qr = qr.replace('5303840', `5303840${tag('54', value.toFixed(2))}`);
  const timestamp = tag('00', String(nowMs))
    + tag('01', String(nowMs + ttlMinutes * 60_000));
  qr += tag('99', timestamp);
  const prefix = `${qr}6304`;
  return prefix + crc16(prefix);
}

export function parseAbaNotification(text) {
  if (typeof text !== 'string') return null;
  const match = text.trim().match(
    /^\$?([\d,]+(?:\.\d{1,2})?)\s+paid by[\s\S]+?\(\*(\d{3})\)[\s\S]+?Trx\.\s*ID:\s*(\d+)/i,
  );
  if (!match) return null;
  const amount = Number(match[1].replaceAll(',', ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, phoneSuffix: match[2], trxId: match[3] };
}
