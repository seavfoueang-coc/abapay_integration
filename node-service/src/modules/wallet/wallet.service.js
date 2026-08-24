import { generateAbaQR } from '../payment/aba.service.js';
import { id, snapshot, transaction } from '../store/store.js';

const toCents = (value) => Math.round(Number(value) * 100);
const fromCents = (value) => value / 100;
const TOP_UP_TTL_MINUTES = 3;

function positiveMoney(value, name = 'amount') {
  const cents = toCents(value);
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error(`${name} must be positive`);
  return cents;
}

export async function createUser(name) {
  if (typeof name !== 'string' || !name.trim()) throw new Error('name is required');
  return transaction((data) => {
    const user = { id: id(), name: name.trim(), balance: 0, createdAt: new Date().toISOString() };
    data.users.push(user);
    return user;
  });
}

export async function requestTopUp(userId, requestedAmount) {
  const requestedCents = positiveMoney(requestedAmount, 'requestedAmount');
  return transaction((data) => {
    const user = data.users.find((item) => item.id === userId);
    if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
    const now = Date.now();
    const activePayments = data.payments.filter(
      (payment) => payment.status === 'pending' && new Date(payment.expiresAt).getTime() > now,
    );
    const activeTopUps = activePayments.filter((payment) => payment.type === 'wallet_topup');
    if (activeTopUps.length >= 3) {
      const nextExpiry = Math.min(...activeTopUps.map((payment) => new Date(payment.expiresAt).getTime()));
      return {
        status: 'waiting',
        message: 'Three top-up payments are already pending. Please wait and try again.',
        retryAfterSeconds: Math.max(1, Math.ceil((nextExpiry - now) / 1000)),
      };
    }
    const reserved = new Set(activePayments
      .map((payment) => toCents(payment.amount)));

    let payableCents;
    // The first request pays the exact amount; simultaneous matching amounts
    // then receive +$0.01, +$0.02, and so on.
    for (let offset = 0; offset <= 99; offset += 1) {
      const candidate = requestedCents + offset;
      if (!reserved.has(candidate)) { payableCents = candidate; break; }
    }
    if (!payableCents) {
      throw Object.assign(new Error('No unique payment amount is currently available; try again after pending requests expire'), { statusCode: 409 });
    }

    const paymentId = id();
    const payableAmount = fromCents(payableCents);
    const payment = {
      id: paymentId,
      type: 'wallet_topup',
      userId,
      requestedAmount: fromCents(requestedCents),
      amount: payableAmount,
      adjustmentAmount: fromCents(payableCents - requestedCents),
      method: 'aba',
      status: 'pending',
      md5Hash: `ABA-${id()}`,
      qrCode: generateAbaQR(payableAmount, TOP_UP_TTL_MINUTES),
      deepLink: null,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + TOP_UP_TTL_MINUTES * 60_000).toISOString(),
      paidAt: null,
    };
    data.payments.push(payment);
    return payment;
  });
}

export async function getWallet(userId) {
  const data = await snapshot();
  const user = data.users.find((item) => item.id === userId);
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  return {
    userId: user.id,
    balance: user.balance,
    ledger: data.walletLedger.filter((entry) => entry.userId === userId),
  };
}
