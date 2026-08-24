import { config } from '../../config/index.js';
import { logger } from '../../lib/logger.js';
import { parseAbaNotification } from './aba.service.js';
import { confirmByTransaction, findPendingByAmount } from './payment.repository.js';

let client;

export function normalizeChatId(value) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/^-100/, '').replace(/^-/, '');
}

export async function handleAbaMessage({ text, chatId }) {
  if (!text) return null;
  if (config.aba.telegramGroupId
    && normalizeChatId(chatId) !== normalizeChatId(config.aba.telegramGroupId)) return null;
  const parsed = parseAbaNotification(text);
  if (!parsed) return null;
  const payment = await findPendingByAmount(parsed.amount);
  if (!payment) {
    logger.warn({ amount: parsed.amount, trxId: parsed.trxId }, 'No matching pending ABA payment');
    return null;
  }
  const confirmed = await confirmByTransaction(payment.id, parsed.trxId);
  if (confirmed) logger.info({ paymentId: payment.id, amount: parsed.amount, trxId: parsed.trxId }, 'ABA payment confirmed');
  return confirmed;
}

export async function startAbaListener() {
  const { apiId, apiHash, session } = config.telegram;
  if (!apiId || !apiHash || !session) {
    logger.warn({}, 'ABA listener disabled: Telegram credentials are incomplete');
    return false;
  }
  const [{ TelegramClient }, { StringSession }, { NewMessage }] = await Promise.all([
    import('telegram'), import('telegram/sessions/index.js'), import('telegram/events/index.js'),
  ]);
  client = new TelegramClient(new StringSession(session), apiId, apiHash, { connectionRetries: 5 });
  await client.connect();
  client.addEventHandler(async (event) => {
    const text = event?.message?.message;
    const chatId = event?.chatId ?? event?.message?.chatId;
    // Do not log message bodies: the connected Telegram account may receive
    // unrelated private content. Only payment matches are logged below.
    try { await handleAbaMessage({ text, chatId }); }
    catch (error) { logger.error({ error: error.message }, 'Failed to process ABA message'); }
  }, new NewMessage({}));
  logger.info({}, 'ABA Telegram userbot payment listener started');
  return true;
}

export async function stopAbaListener() {
  if (client) await client.disconnect();
  client = undefined;
}
