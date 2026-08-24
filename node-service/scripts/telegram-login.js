import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { localConfig } from '../src/config/local-config.js';

const apiId = localConfig.telegramApiId;
const apiHash = localConfig.telegramApiHash;
if (!Number.isInteger(apiId) || !apiHash) {
  console.error('Set telegramApiId and telegramApiHash in src/config/local-config.js first.');
  process.exit(1);
}

const prompt = createInterface({ input: stdin, output: stdout });
const client = new TelegramClient(new StringSession(''), apiId, apiHash, { connectionRetries: 5 });
try {
  await client.start({
    phoneNumber: () => prompt.question('Phone number (international format): '),
    password: () => prompt.question('2FA password (blank if none): '),
    phoneCode: () => prompt.question('Telegram login code: '),
    onError: (error) => console.error(error.message),
  });
  console.log('\nLogin successful. Save this as telegramSession in src/config/local-config.js:\n');
  console.log(client.session.save());
} finally {
  prompt.close();
  await client.disconnect();
}
