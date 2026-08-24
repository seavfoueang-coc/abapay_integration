import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

process.env.DATA_FILE = `/tmp/aba-wallet-test-${process.pid}.json`;
const baseWithoutCrc = '00020101021153038405802KH5912TEST MERCHANT6005PHNOM';
const crc16 = (value) => {
  let crc = 0xffff;
  for (let i = 0; i < value.length; i += 1) {
    crc ^= value.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};
process.env.ABA_STATIC_QR = `${baseWithoutCrc}6304${crc16(`${baseWithoutCrc}6304`)}`;

const { createUser, getWallet, requestTopUp } = await import('../src/modules/wallet/wallet.service.js');
const { checkPaymentStatus } = await import('../src/modules/campaign/campaign.service.js');
const { confirmByTransaction, findPendingByAmount } = await import('../src/modules/payment/payment.repository.js');
const { transaction } = await import('../src/modules/store/store.js');

test.after(async () => fs.rm(process.env.DATA_FILE, { force: true }));

test('simultaneous equal top-ups receive unique amounts and credit the correct user', async () => {
  const firstUser = await createUser('First');
  const secondUser = await createUser('Second');
  const thirdUser = await createUser('Third');
  const fourthUser = await createUser('Fourth');
  const first = await requestTopUp(firstUser.id, 10);
  const second = await requestTopUp(secondUser.id, 10);
  const third = await requestTopUp(thirdUser.id, 10);

  assert.equal(first.amount, 10.00);
  assert.equal(second.amount, 10.01);
  assert.equal(third.amount, 10.02);
  assert.notEqual(first.amount, second.amount);
  const lifetimeMs = new Date(first.expiresAt).getTime() - new Date(first.createdAt).getTime();
  assert.equal(lifetimeMs, 3 * 60_000);

  const waiting = await requestTopUp(fourthUser.id, 10);
  assert.equal(waiting.status, 'waiting');
  assert.equal(typeof waiting.retryAfterSeconds, 'number');
  assert.equal(waiting.qrCode, undefined);

  const matched = await findPendingByAmount(second.amount);
  assert.equal(matched.userId, secondUser.id);
  await confirmByTransaction(matched.id, 'ABA-TRX-2');

  assert.equal((await getWallet(firstUser.id)).balance, 0);
  const wallet = await getWallet(secondUser.id);
  assert.equal(wallet.balance, 10);
  assert.equal(wallet.ledger[0].paidAmount, 10.01);

  // Replaying the same ABA transaction cannot credit twice.
  assert.equal(await confirmByTransaction(first.id, 'ABA-TRX-2'), null);
  assert.equal((await getWallet(firstUser.id)).balance, 0);

  // Once a slot is paid, the waiting user can request again and receive a QR.
  const fourth = await requestTopUp(fourthUser.id, 10);
  assert.equal(fourth.status, 'pending');
  assert.equal(typeof fourth.qrCode, 'string');
});

test('expired payments return safe retry and support instructions', async () => {
  await transaction((data) => {
    for (const item of data.payments) {
      if (item.status === 'pending') item.expiresAt = new Date(0).toISOString();
    }
  });
  const user = await createUser('Expiry Test');
  const payment = await requestTopUp(user.id, 3);
  await transaction((data) => {
    data.payments.find((item) => item.id === payment.id).expiresAt = new Date(0).toISOString();
  });
  const status = await checkPaymentStatus(payment.id);
  assert.equal(status.status, 'expired');
  assert.match(status.message, /create a new top-up/i);
  assert.match(status.supportMessage, /transaction ID/i);
});
