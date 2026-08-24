import assert from 'node:assert/strict';
import test from 'node:test';
import { crc16, generateAbaQR, parseAbaNotification } from '../src/modules/payment/aba.service.js';

const baseWithoutCrc = '00020101021153038405802KH5912TEST MERCHANT6005PHNOM';
const staticQr = `${baseWithoutCrc}6304${crc16(`${baseWithoutCrc}6304`)}`;

test('generates a dynamic QR with amount, timestamps, and valid CRC', () => {
  const qr = generateAbaQR(5, 10, { staticQr, nowMs: 1_750_650_123_456 });
  assert.match(qr, /010212/);
  assert.match(qr, /530384054045\.00/);
  assert.match(qr, /99340013175065012345601131750650723456/);
  assert.equal(qr.slice(-4), crc16(qr.slice(0, -4)));
});

test('parses an ABA notification', () => {
  const result = parseAbaNotification('$5.00 paid by TEP SOMNANG (*476) on Jun 23 via ABA PAY. Trx. ID: 178220228091798, APV: 400834.');
  assert.deepEqual(result, { amount: 5, phoneSuffix: '476', trxId: '178220228091798' });
});

test('ignores unrelated messages', () => assert.equal(parseAbaNotification('hello'), null));
