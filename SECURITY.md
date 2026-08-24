# Security Policy and Deployment Notes

## Secrets

Treat all of these as passwords:

- Telegram API hash
- Telegram StringSession
- local service API key
- ABA merchant static KHQR payload and merchant identifiers
- payment store and transaction ledger

The repository ignores `node-service/src/config/local-config.js` and `node-service/data/store.json`. Verify they are not staged before publishing. Rotate the Telegram session and API key immediately if exposed.

## Network

The server binds to localhost and authenticates non-health requests with `x-api-key`. Do not change the host to `0.0.0.0` without adding TLS, firewall restrictions, rate limits, and stronger service authentication.

## Telegram account

A `StringSession` can grant access to the connected Telegram account. Prefer a dedicated account and dedicated ABA alert chat. The listener filters by configured chat ID and deliberately does not log message bodies.

## Payment integrity

- Never credit from user-supplied data.
- Preserve processed transaction IDs.
- Make the consuming application's credit operation idempotent.
- Keep server time synchronized.
- Manually reconcile late payments.
- Audit changes to the ABA notification parser.

## Reporting

Do not open public issues containing real QR payloads, transaction IDs, phone numbers, API credentials, sessions, group IDs, or store files. Redact logs before sharing.
