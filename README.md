# Kohinoor PMS

A standalone staff workspace for Hotel Kohinoor, Bhabhua.

## Local development

Use Node.js 24 and npm.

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

The reservations screen is a setup state. Staff authentication, persistent reservations, room inventory, and the website booking connection still need implementation before hotel use.
