import { snapshot, transaction } from '../store/store.js';

export async function findPendingByAmount(amount) {
  const data = await snapshot();
  const cents = Math.round(Number(amount) * 100);
  return data.payments
    .filter((payment) => payment.status === 'pending'
      && payment.md5Hash?.startsWith('ABA-')
      && new Date(payment.expiresAt) > new Date()
      && Math.round(payment.amount * 100) === cents)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}

export async function confirmByTransaction(paymentId, trxId) {
  return transaction((data) => {
    if (data.processedTransactions.includes(trxId)) return null;
    const payment = data.payments.find((item) => item.id === paymentId);
    if (!payment || payment.status !== 'pending') return null;
    payment.status = 'paid';
    payment.paidAt = new Date().toISOString();
    payment.transactionId = trxId;
    data.processedTransactions.push(trxId);
    if (payment.type === 'wallet_topup') {
      const user = data.users.find((item) => item.id === payment.userId);
      if (!user) throw new Error('Top-up user no longer exists');
      // Credit the amount the user requested. The cent offset is only a matching reference.
      user.balance = Math.round((user.balance + payment.requestedAmount) * 100) / 100;
      data.walletLedger.push({
        id: payment.id,
        userId: user.id,
        type: 'aba_topup',
        amount: payment.requestedAmount,
        paidAmount: payment.amount,
        paymentId: payment.id,
        transactionId: trxId,
        createdAt: payment.paidAt,
      });
    } else {
      const campaign = data.campaigns.find((item) => item.id === payment.campaignId);
      if (campaign) campaign.status = 'active';
    }
    return payment;
  });
}
