# Restaurant App - Assignment 2

## Server Setup & Running Instructions
1. Navigate to the server directory:
   ```bash
   cd server
   npm install
   ```

Configure `PAYONEER_PAYMENT_URL` in `server/.env` with the public Payoneer payment link. The API creates unpaid orders and exposes an authenticated endpoint to retrieve the link. A manager must verify payments in Payoneer and confirm them through the API before an order can move to preparation; this shared link does not automatically verify or match payments to orders. Payoneer processing fees may apply.

## Demo login output
Start the server with `npm start`, then run `node auth.js` from the `server` directory in another terminal. Set `AUTH_DEMO_EMAIL` and `AUTH_DEMO_PASSWORD` in the server's private `.env` to a manager account before running it. The demo retrieves orders and prints each customer's real user ID, name, and email. If there are no orders, it reports that explicitly. For a non-default port, set `AUTH_DEMO_API_URL` to the full login URL.

## OWASP-aligned API security baseline
Set `JWT_SECRET` to a unique random value of at least 32 bytes; the API refuses to start with a missing or placeholder secret. Set `CORS_ORIGINS` to a comma-separated allowlist of browser origins when needed. Requests without an `Origin` header (including native mobile clients) are supported. Authentication endpoints are rate-limited, request bodies are capped, and production does not fall back to an in-memory database.

The API uses OWASP API Security/ASVS-aligned controls for authentication, request limits, response headers, origin policy, and error handling. This is a practical baseline, not a formal security assessment or certification. The built-in sample accounts are only initialized in a development-only in-memory database.