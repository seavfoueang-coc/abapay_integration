// Copy/edit this file with your own values. Never publish the completed file.
export const localConfig = Object.freeze({
  host: '127.0.0.1',
  port: 3000,
  dataFile: './data/store.json',
  // Generate a long random value and use the same value in your bot client.
  apiKey: 'CHANGE_THIS_TO_A_LONG_RANDOM_SECRET',
  // Paste the static USD KHQR payload exported from your ABA merchant account.
  abaStaticQr: 'PASTE_YOUR_STATIC_ABA_KHQR_PAYLOAD',
  // Telegram chat/group ID containing ABA payment notifications.
  abaTelegramGroupId: 'PASTE_TELEGRAM_GROUP_ID',
  // Create at https://my.telegram.org/apps
  telegramApiId: 0,
  telegramApiHash: 'PASTE_TELEGRAM_API_HASH',
  // Generate with: npm run telegram:login
  telegramSession: 'PASTE_GENERATED_STRING_SESSION',
});
