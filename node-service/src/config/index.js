import path from 'node:path';
import { localConfig } from './local-config.js';

export const config = Object.freeze({
  host: localConfig.host || '127.0.0.1',
  port: Number(localConfig.port || 3000),
  dataFile: path.resolve(process.env.DATA_FILE || localConfig.dataFile || './data/store.json'),
  apiKey: String(localConfig.apiKey || '').trim(),
  aba: {
    staticQr: String(process.env.ABA_STATIC_QR || localConfig.abaStaticQr || '').trim(),
    telegramGroupId: String(localConfig.abaTelegramGroupId || '').trim(),
  },
  telegram: {
    apiId: Number(localConfig.telegramApiId || 0),
    apiHash: String(localConfig.telegramApiHash || '').trim(),
    session: String(localConfig.telegramSession || '').trim(),
  },
});

export function validateConfig() {
  const missing = [];
  if (!config.apiKey || config.apiKey.startsWith('CHANGE_')) missing.push('apiKey');
  if (!config.aba.staticQr || config.aba.staticQr.startsWith('PASTE_')) missing.push('abaStaticQr');
  if (!config.aba.telegramGroupId || config.aba.telegramGroupId.startsWith('PASTE_')) missing.push('abaTelegramGroupId');
  if (!config.telegram.apiId) missing.push('telegramApiId');
  if (!config.telegram.apiHash || config.telegram.apiHash.startsWith('PASTE_')) missing.push('telegramApiHash');
  if (!config.telegram.session || config.telegram.session.startsWith('PASTE_')) missing.push('telegramSession');
  if (missing.length) throw new Error(`Missing configuration: ${missing.join(', ')}`);
}
