# Kohinoor PMS

A standalone staff workspace for Hotel Kohinoor, Bhabhua.

## Local development

Use Node.js 24 and npm. Set the following in the PMS project’s ignored `.env.local` file.

- `DATABASE_URL` uses the website PostgreSQL database.
- `DATABASE_CA_FILE` is the CA file path when the database uses its own trust root. For deployment, use the CA supplied by your database provider.
- `BETTER_AUTH_URL=http://127.0.0.1:3100` is the local PMS URL.
- `BETTER_AUTH_SECRET` is a randomly generated secret specific to the PMS.

Apply `scripts/pms-better-auth.sql` once to the shared PostgreSQL database before starting the PMS. Sign in with an existing website account that has the `ADMIN` role. Better Auth stores PMS sessions in dedicated `pms_auth_*` tables. The shared website account remains the source for the password and admin role.

```powershell
npm ci
npm run dev
```

Open http://127.0.0.1:3100. The starter includes Front Desk and Reservations pages. It binds to the loopback interface for local development.

## Checks

```powershell
npm run lint
npm run typecheck
npm run build
```

The reservations screen is a setup state. Persistent reservations, room inventory, and the website booking connection still need implementation before hotel use.

## Password recovery

Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM in the PMS environment to enable reset emails. The reset link uses BETTER_AUTH_URL, so set it to the address staff can open. Links expire after 15 minutes and become invalid after a password change. Resetting the password updates the shared website admin account and invalidates its active PMS sessions.

## Room outages

Apply scripts/room-outages.sql to the shared PostgreSQL database before using individual room outages. Whole-category closures continue to use blocked_dates. Individual outages use room_outages. Deploy the matching hotel website changes so public availability, holds and final room assignments respect individual outages.

Apply scripts/room-operational-status.sql after the room-outages migration. Inventory > Rooms stores ongoing Inactive and Maintenance states as open-ended outages. Returning a room to Active clears its ongoing status and keeps its scheduled outages.

Apply `scripts/pms-housekeeping.sql` before deploying checkout auto-clean. Rooms marked Dirty by a successful checkout are treated as Clean after 30 minutes. Staff can select **Keep dirty** to cancel that timer. Manual status changes clear any pending timer.
## Production security configuration

- Apply `scripts/pms-auth-attempts.sql` and `scripts/pms-guest-kyc-pan.sql` to the PMS database before deploying. Staff sign-in and reset email limits are shared across instances.
- Set a production-only `BETTER_AUTH_SECRET` and the canonical HTTPS `BETTER_AUTH_URL`. Keep recovery links on that origin.
- Set `CRON_SECRET` as a sensitive Vercel environment variable. Without it the summary endpoint returns HTTP 401.
- Set `KYC_ENCRYPTION_KEY` to 32 random bytes encoded in base64 on every instance of the same deployment. Back it up securely. Preserve it when rotating the login secret.
- After the hardened PMS is deployed with that key, run `node scripts/encrypt-legacy-kyc.mjs` with the same production database and KYC key. This encrypts existing ID values. The screen shows only the last four characters. Database backups created before migration may still contain the original values.
- Use a dedicated PostgreSQL runtime login with the grants in `scripts/pms-runtime-grants.sql` and keep the owner connection for migrations. Switch the runtime connection only after validating its permissions on the actual database.

## Front Desk notifications

Apply `scripts/pms-notifications.sql` as the database owner on the shared booking database before deploying the PMS code. It creates the booking-event trigger and per-staff read tracking. The staff bell shows the latest 40 entries and refreshes every 30 seconds while the tab is visible. Existing pending UPI payments and confirmed website bookings from the last seven days are included when the migration is applied.
