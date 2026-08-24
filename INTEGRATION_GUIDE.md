# Integration Guide

## 1. Components

The Node service owns QR creation, pending-payment matching, Telegram alert parsing, and processed transaction IDs. Your application calls it through localhost. The included Python client is an example adapter; bots in other languages can call the same JSON API.

## 2. API authentication

Every endpoint except `GET /health` requires:

```text
x-api-key: your-long-random-key
```

The service binds to `127.0.0.1`. Keep it local. If containers require networking, use a private network and an authenticated reverse proxy rather than exposing the Node port directly.

## 3. HTTP API

### Health

```http
GET /health
```

### Create a local service user

```http
POST /users
x-api-key: ...
content-type: application/json

{"name":"telegram-123"}
```

Store the returned `id`, or create a mapping between your application user and this service. The basic Python example creates a new service user for each invoice for simplicity; production integrations should persist and reuse the mapping.

### Request a top-up

```http
POST /users/{userId}/topups
x-api-key: ...
content-type: application/json

{"amount":10.00}
```

A successful response includes:

- `id`: payment ID used for status polling;
- `requestedAmount`: desired application wallet credit;
- `amount`: exact amount the customer must pay;
- `qrCode`: raw KHQR text payload to render as a QR;
- `expiresAt`: expiry timestamp;
- `status`: normally `pending`.

HTTP `202` with `status: waiting` means all matching slots are occupied. Show the message and retry later; do not invent a QR.

### Check status

```http
GET /payments/{paymentId}/status
x-api-key: ...
```

Statuses are `pending`, `paid`, or `expired`.

### Demonstration wallet

```http
GET /users/{userId}/wallet
x-api-key: ...
```

This exposes the service's sample balance and immutable ledger. Your real Telegram bot should still use its own transactional database.

### Campaign demonstration

The service also includes `POST /campaigns` and `POST /campaigns/{id}/payments` from the original generic implementation. They are examples and do not have the wallet flow's unique-cent collision protection.

## 4. Telegram notification flow

1. Obtain Telegram API credentials from `my.telegram.org`.
2. Add the user account to the dedicated chat/group that receives ABA alerts.
3. Put that chat ID into `local-config.js`.
4. Generate a `StringSession` with `npm run telegram:login`.
5. The listener ignores messages from every other chat.
6. A strict parser extracts amount, masked phone suffix, and ABA transaction ID.
7. The repository finds one unexpired pending payment with the exact amount.
8. `processedTransactions` prevents replay.

## 5. Bot-side lifecycle

1. Create/reuse a service user.
2. Request the invoice.
3. Render `qrCode` using a standards-compliant QR library.
4. Display `amount`, not `requestedAmount`, as the required payment.
5. Poll status every 5–10 seconds until paid or expired.
6. On paid, atomically mark your local payment paid and credit once.
7. On expired/canceled, delete or invalidate the QR message.
8. Keep a manual reconciliation route for near-expiry payments.

Never credit based only on the customer pressing a “Check payment” button. Trust the service's confirmed status and make your own local credit operation idempotent.

## 6. Termux

Keep the project inside Termux `$HOME`, not shared storage. Install current Python, Node.js, and npm packages. Use:

```bash
npm install --omit=optional --no-audit --no-fund
```

Use `termux-wake-lock` and unrestricted battery mode, but understand Android can still terminate background processes. A supervised Linux server is preferable for payments.

## 7. Production checklist

- Replace every placeholder in `local-config.js`.
- Use a dedicated long random API key.
- Confirm the static KHQR is USD and contains no pre-existing amount.
- Run `npm test`.
- Confirm `/health` locally.
- Confirm Telegram session connects and only the intended group is monitored.
- Test `$1.00`, `$1.01`, and `$1.02` concurrent matching.
- Test duplicate alert replay.
- Test expiry and late-payment support handling.
- Back up the encrypted host/storage containing `data/store.json`.
- Add process supervision such as systemd, Docker restart policy, or Termux boot handling.
- Monitor failures without logging Telegram message bodies or secrets.
