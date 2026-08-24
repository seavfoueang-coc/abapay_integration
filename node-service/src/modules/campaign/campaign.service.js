import { generateAbaQR } from '../payment/aba.service.js';
import { id, transaction } from '../store/store.js';

const money = (value) => Math.round(Number(value) * 100) / 100;

export async function createCampaign(budgetAmount) {
  const amount = money(budgetAmount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('budgetAmount must be positive');
  return transaction((data) => {
    const campaign = { id: id(), budgetAmount: amount, status: 'draft', createdAt: new Date().toISOString() };
    data.campaigns.push(campaign);
    return campaign;
  });
}

export async function createPayment(campaignId, method = 'aba') {
  if (method !== 'aba') throw new Error('Only the aba payment method is supported');
  return transaction((data) => {
    const campaign = data.campaigns.find((item) => item.id === campaignId);
    if (!campaign) throw Object.assign(new Error('Campaign not found'), { statusCode: 404 });
    const now = Date.now();
    const payment = {
      id: id(), type: 'campaign', campaignId, amount: campaign.budgetAmount, method: 'aba', status: 'pending',
      md5Hash: `ABA-${id()}`, qrCode: generateAbaQR(campaign.budgetAmount), deepLink: null,
      createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 10 * 60_000).toISOString(), paidAt: null,
    };
    data.payments.push(payment);
    return payment;
  });
}

export async function checkPaymentStatus(paymentId) {
  return transaction((data) => {
    const payment = data.payments.find((item) => item.id === paymentId);
    if (!payment) throw Object.assign(new Error('Payment not found'), { statusCode: 404 });
    if (payment.status === 'pending' && new Date(payment.expiresAt).getTime() <= Date.now()) {
      payment.status = 'expired';
    }
    if (payment.status === 'expired') {
      return {
        status: 'expired',
        message: 'This payment request has expired. Please create a new top-up request.',
        supportMessage: 'If you already paid, contact support and provide your ABA transaction ID.',
      };
    }
    return { status: payment.status, paidAt: payment.paidAt };
  });
}
