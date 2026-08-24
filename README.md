# ABA Pay Telegram Alert Integration

An unofficial, self-hosted integration for accepting ABA merchant KHQR wallet top-ups in a Telegram bot. It generates amount-specific KHQR payloads from your own static ABA merchant QR, watches your own Telegram ABA notification group through a Telegram user session, and marks matching local payments paid.

This is **not an official ABA SDK or API** and is not affiliated with ABA Bank. Use it only with accounts, chats, and merchant data you own or are authorized to access. Verify ABA's current terms and your local legal/compliance obligations before production use.

## Architecture

```text
Your Telegram bot
  │
  │ HTTP on 127.0.0.1:3000 + x-api-key
  ▼
Node payment service
  ├─ creates a dynamic amount KHQR from your static USD ABA merchant QR
  ├─ stores pending payments and an idempotent transaction ledger
  └─ connects as your Telegram user and watches only your ABA alert group
       │
       └─ exact amount + ABA transaction ID → payment marked paid
```

The Python client and Node service normally run on the same machine. The Node server binds to `127.0.0.1` by default and should not be exposed publicly.

## Included files

```text
ABA_PAY_PUBLIC_INTEGRATION/
├── node-service/
│   ├── src/config/                 safe example and runtime validation
│   ├── src/modules/payment/        QR generation, parsing, matching
│   ├── src/modules/wallet/         unique-amount top-ups and ledger
│   ├── src/modules/store/          atomic JSON persistence
│   ├── scripts/telegram-login.js   Telegram StringSession generator
│   ├── test/                       QR, parser, idempotency and wallet tests
│   └── package.json
├── python-client/
│   ├── aba_client.py               reusable async client
│   └── example.py
├── INTEGRATION_GUIDE.md
├── SECURITY.md
└── LICENSE
```

No real API IDs, hashes, sessions, group IDs, merchant QR payloads, transactions, or customer data are included.

## Requirements

- Node.js 20 or newer and npm
- A Telegram account that receives ABA merchant payment notifications in a dedicated group/chat
- Telegram API ID/hash from `https://my.telegram.org/apps`
- A static **USD** ABA merchant KHQR payload without an amount
- Python 3.10+ and `httpx` for the supplied Python client

## Before you begin: everything you need

Prepare all of the following before installation:

| Item | Why it is needed | Where to obtain it |
| --- | --- | --- |
| ABA merchant account | Receives customer payments | ABA merchant onboarding/support |
| Static USD merchant KHQR payload | Base used to generate amount-specific QRs | ABA merchant portal, merchant QR card, or ABA support |
| ABA Telegram alert chat | Supplies reliable payment notifications | Ask ABA merchant support to connect its notification bot |
| Telegram account | Watches the ABA alert chat | Prefer a dedicated account that is a member of that chat |
| Telegram API ID/hash | Allows GramJS to connect as that user | `https://my.telegram.org/apps` |
| Telegram chat/group ID | Prevents matching notifications from other chats | Obtain from the alert chat; normally looks like `-100...` |
| Local service API key | Authenticates your bot to this service | Generate it yourself; example below |
| Node.js 20+ and npm | Runs the payment/listener service | Node.js packages for your operating system |
| Python 3.10+ and httpx | Uses the included Python client | Optional if your bot uses another language |
| Always-on host | Keeps the listener connected | VPS recommended; Termux works with reliability caveats |

This project cannot create an ABA merchant account, enroll you in ABA's Telegram notification service, or obtain merchant credentials for you.

## Get each configuration value

### 1. Static ABA merchant KHQR

Use a QR decoding application to read the **raw text** from your static ABA merchant QR. Do not paste a screenshot or image filename. A KHQR payload is a long string beginning with `000201`; a static QR normally contains `010211` and ends with `6304` plus a four-character CRC.

Requirements for this implementation:

- it belongs to your own authorized ABA merchant account;
- it uses USD (`5303840` in the payload);
- it has no existing amount tag;
- it is the complete unmodified payload.

Put it in `abaStaticQr` in `node-service/src/config/local-config.js`. The service validates the basic payload structure before creating an invoice. Never publish a real merchant payload in a public repository.

### 2. ABA Telegram notification chat

ABA's own notification bot must post successful incoming-payment messages into a Telegram group/chat for your merchant account. If you do not already have that arrangement, contact ABA merchant support; this source code cannot create it.

Find the numeric chat ID. Supergroup/channel IDs often appear as `-100...`. You may forward an alert to a trusted Telegram ID-information bot, inspect it with your own diagnostic client, or temporarily use GramJS to print only the chat ID. Confirm the ID against a real alert and then store it as `abaTelegramGroupId`.

The listening Telegram user must be a member of that exact chat. The service normalizes common marked/unmarked ID forms but ignores messages from every other chat.

### 3. Telegram API ID and hash

1. Log in at `https://my.telegram.org` with the listening Telegram account.
2. Open **API development tools**.
3. Create an application; a descriptive title and Desktop platform are sufficient.
4. Copy the numeric API ID into `telegramApiId`.
5. Copy the API hash into `telegramApiHash`.

These values identify the Telegram application. The generated StringSession is even more sensitive because it authorizes the logged-in user account.

### 4. Local service API key

Generate a random value rather than inventing a short password:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Put the same value in Node's `apiKey` and your bot client's `api_key`. Do not reuse your Telegram bot token, Telegram API hash, or banking credential.

## Node service setup

```bash
cd node-service
chmod +x scripts/setup.sh
./scripts/setup.sh
```

The first run creates private `src/config/local-config.js` from the safe example. Edit it and supply:

- a long random local API key;
- your static ABA merchant KHQR payload;
- the Telegram ABA alert group/chat ID;
- Telegram API ID and API hash.

Run the setup script again to install dependencies. Optional native WebSocket accelerators are deliberately omitted, which avoids `bufferutil`/`node-gyp` failures on Termux and minimal servers.

Generate the Telegram user session:

```bash
npm run telegram:login
```

Paste the returned session into `local-config.js`, then:

```bash
npm test
npm start
curl http://127.0.0.1:3000/health
```

Never publish the completed `local-config.js` or `data/store.json`.

The complete private configuration looks like this structurally:

```javascript
export const localConfig = Object.freeze({
  host: '127.0.0.1',
  port: 3000,
  dataFile: './data/store.json',
  apiKey: 'GENERATED_LOCAL_API_KEY',
  abaStaticQr: 'RAW_STATIC_USD_KHQR_PAYLOAD',
  abaTelegramGroupId: '-1001234567890',
  telegramApiId: 12345678,
  telegramApiHash: 'YOUR_API_HASH',
  telegramSession: 'GENERATED_STRING_SESSION',
});
```

The values above are placeholders. Never use them literally.

## Generate and verify the Telegram session

After entering `telegramApiId` and `telegramApiHash`:

```bash
cd node-service
npm run telegram:login
```

Enter the phone number in international format, the Telegram login code, and the account's 2FA password if enabled. Paste the returned long StringSession into `telegramSession`. Run the service:

```bash
npm start
```

A successful startup reports that the ABA Telegram listener started and the HTTP server bound to `127.0.0.1:3000`. If authentication fails, generate a new session instead of repeatedly editing the long string.

Verify without making a payment:

```bash
curl --fail http://127.0.0.1:3000/health
```

Expected response:

```json
{"ok":true}
```

## Python bot setup

```bash
cd python-client
python -m pip install -r requirements.txt
```

Copy `aba_client.py` into your bot or import it as a module:

```python
from aba_client import AbaPayClient

aba = AbaPayClient(
    base_url="http://127.0.0.1:3000",
    api_key="THE_SAME_KEY_FROM_LOCAL_CONFIG",
)

invoice = await aba.create_invoice("telegram-user-123", 10.00)
# Render invoice.qr_payload as a QR image and show invoice.payable_amount.

status = await aba.payment_status(invoice.payment_id)
if status == "paid":
    # Credit your own bot wallet exactly once.
    ...
```

The service's internal sample wallet exists to demonstrate accounting. A real bot should keep its own wallet/order database authoritative and treat a `paid` result idempotently.

## Minimal Telegram bot flow

Your bot should implement this lifecycle:

1. Customer selects ABA Pay and enters a requested amount.
2. Bot calls `create_invoice()`.
3. Bot displays `invoice.payable_amount` exactly as returned.
4. Bot renders `invoice.qr_payload` into a QR image.
5. Bot stores the payment ID with its own user/order record.
6. A background task polls `payment_status()` every 5–10 seconds.
7. On `paid`, the bot atomically marks its local payment paid and credits once.
8. On `expired`, the bot removes/invalidates the QR and offers a new top-up.
9. On cancellation, stop the local poller; understand that canceling the UI does not reverse a payment already sent through ABA.

Example QR rendering with Python and Segno:

```python
import io
import segno

buffer = io.BytesIO()
segno.make(invoice.qr_payload, error='m').save(
    buffer,
    kind='png',
    scale=8,
    border=3,
)
qr_png = buffer.getvalue()
```

Always show the exact payable amount beside the QR. For simultaneous equal requests it may be one or two cents higher than the requested wallet credit.

## Direct API quick test

Set shell variables without putting them into command history on shared machines. The following demonstrates the sequence; replace placeholders locally:

```bash
curl -X POST http://127.0.0.1:3000/users \
  -H 'content-type: application/json' \
  -H 'x-api-key: YOUR_LOCAL_API_KEY' \
  -d '{"name":"test-user"}'

curl -X POST http://127.0.0.1:3000/users/RETURNED_USER_ID/topups \
  -H 'content-type: application/json' \
  -H 'x-api-key: YOUR_LOCAL_API_KEY' \
  -d '{"amount":1.00}'

curl http://127.0.0.1:3000/payments/RETURNED_PAYMENT_ID/status \
  -H 'x-api-key: YOUR_LOCAL_API_KEY'
```

The `qrCode` response field is raw KHQR text, not an image URL. Encode that text into a QR without changing it.

## How matching works

ABA alert messages do not carry this service's payment ID. Pending top-ups therefore reserve unique payable amounts:

- first `$10.00` request pays `$10.00`;
- next simultaneous request pays `$10.01`;
- next pays `$10.02`.

The requested amount remains the intended wallet credit. The cent offset is only a matching reference. At most three wallet top-ups are pending by default, and requests expire after three minutes.

When an alert matches, its ABA transaction ID is stored in `processedTransactions`. Replaying the same notification cannot confirm or credit a second payment.

## Important limitations

- Notification parsing depends on ABA's Telegram alert text format. If ABA changes it, update and test `parseAbaNotification()`.
- Exact-amount matching is safe only while every pending amount is unique.
- A payment made after expiration may need manual reconciliation using its transaction ID.
- Campaign payments do not reserve cent offsets; avoid simultaneous campaign payments for the same amount or extend that logic.
- A Telegram user session is powerful. Use a dedicated account where practical and protect the session as a password.
- Phone hosting is possible but less reliable than a VPS because Android may kill background processes.

Read `INTEGRATION_GUIDE.md` for the complete API and implementation checklist and `SECURITY.md` before deploying.

## Install on Termux/Android

Install Termux from a maintained source and do not mix the main app and plugins from different signing sources. Keep this project under Termux home, not `/sdcard` or `/storage`:

```bash
pkg update -y
pkg install -y nodejs-lts npm python
cp -r /sdcard/Download/ABA_PAY_PUBLIC_INTEGRATION "$HOME/"
cd "$HOME/ABA_PAY_PUBLIC_INTEGRATION/node-service"
chmod +x scripts/setup.sh
./scripts/setup.sh
```

Edit `src/config/local-config.js`, run setup again, generate the session, test, and start:

```bash
./scripts/setup.sh
npm run telegram:login
npm test
termux-wake-lock
npm start
```

Set Android battery usage for Termux to unrestricted. Termux/Android can still terminate background processes, especially on Android 12+, so use a VPS for higher reliability. Optional native npm modules are omitted to avoid Android `node-gyp` failures.

## Keep it running on Linux with systemd

Create a dedicated unprivileged user and adjust paths in this example:

```ini
[Unit]
Description=ABA Pay Telegram Listener
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=aba-pay
WorkingDirectory=/opt/aba-pay/node-service
ExecStart=/usr/bin/node src/server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

Store the completed private config with mode `600`, enable the service, and inspect logs through `journalctl`. Keep the HTTP listener on localhost.

## Backup and upgrades

Back up these private files securely:

```text
node-service/src/config/local-config.js
node-service/data/store.json
your main bot's own payment/order database
```

Before upgrading:

1. stop invoice creation;
2. allow or reconcile pending payments;
3. stop the service;
4. back up config and state;
5. update source and run tests;
6. restart and verify `/health` and Telegram connection.

Never replace a live `store.json` with the empty example from a release archive.

## Troubleshooting

### `Missing configuration: ...`

One or more placeholders remain in `local-config.js`. Fill every reported value. The service intentionally refuses to start with publication placeholders.

### `Cannot find module 'telegram'`

Dependencies are not installed or installation stopped early:

```bash
cd node-service
npm install --omit=optional --no-audit --no-fund
```

Do not manually install `bufferutil`; it is optional.

### Telegram login/session failure

Confirm API ID/hash, account access, 2FA, and network connectivity. Run `npm run telegram:login` again and replace only `telegramSession`. Never post the session in an issue.

### Service runs but never confirms payments

Check all of these:

- the listening user belongs to the ABA alert chat;
- `abaTelegramGroupId` is the correct chat, including `-100` where applicable;
- ABA's notification bot is actually posting new credit alerts;
- the alert text still matches the format tested by `parseAbaNotification()`;
- the paid amount exactly matches an unexpired pending invoice;
- server time is correct.

Do not disable the group filter as a shortcut; that risks parsing unrelated messages.

### QR is rejected by a banking application

Confirm that the base QR is a complete static **USD** ABA merchant KHQR without an existing amount. Re-decode it from the original merchant QR and compare byte-for-byte. Ask ABA merchant support to confirm the QR type.

### `waiting` instead of a QR

All three unique pending top-up slots are occupied. Wait for payment/expiration or reconcile stale entries. Do not bypass uniqueness by assigning the same amount to multiple customers.

### Customer paid after expiry

Do not automatically assign the late alert to a new invoice. Ask for the ABA transaction ID and reconcile it manually against your merchant records and service ledger.

### HTTP `401 Unauthorized`

The Python/bot client API key differs from `local-config.js`, or the `x-api-key` header is missing. Use the same random key on both sides.

### Port 3000 already in use

Identify the owning process before stopping it. Either stop a stale instance or choose another local port in both Node config and the client URL.

## Starter acceptance test

Do not call the integration production-ready until all checks pass:

- [ ] `npm test` passes.
- [ ] `/health` returns `{"ok":true}`.
- [ ] Telegram user session connects without repeated errors.
- [ ] Only the intended ABA alert chat is processed.
- [ ] `$1.00`, `$1.01`, and `$1.02` concurrent invoices are unique.
- [ ] A real minimum-value test alert confirms the correct invoice.
- [ ] Replaying the same transaction does not confirm twice.
- [ ] Expired invoices cannot be reused.
- [ ] Your main bot credits its own wallet exactly once.
- [ ] Secrets and `store.json` are absent from Git/public archives.
- [ ] Restart supervision and backups are configured.
