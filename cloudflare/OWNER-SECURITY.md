# Owner verification setup

Recipients are fixed server-side to the owner's approved email and mobile. They cannot be changed in a verification request.

## Production configuration

Configure Cloudflare Worker secrets `RESEND_API_KEY` and `SECURITY_EMAIL_FROM`. The sender must be authorized by the email provider. Never put these values in source control, client JavaScript, chat, or database backups. The email adapter uses Resend POST /emails, with an idempotency key per challenge.

BulkSMSBD must also be enabled and funded through the existing SMS settings.

Until the email service is configured, clear-sample fails closed. Existing admin login continues until the owner explicitly completes the activation challenge in Settings. Click “ইমেইল ও SMS যাচাই করে লগইনের নিরাপত্তা চালু করুন” and finish both challenges. Subsequent logins require PIN/password, email code, then SMS code. Existing sessions are retained.

The email code lasts ten minutes, the SMS code five; each challenge step allows five attempts. A login challenge is bound to the browser that started it (HttpOnly cookie), not to its IP address, which changes on mobile networks. If the SMS cannot be sent, the same email code may be retried. Starts are limited to one per minute, five per hour. Delete grants expire in one minute, are purpose/session-bound, and are consumed before any destructive work. Challenge hashes and rate limits persist in owner-security.json outside the application DB backup. Restarting does not disable enforcement.

Do not validate the production delete flow by deleting real data. Use tests/owner-security.test.mjs. No production verification messages were sent during implementation.
