# PC Flip

PC Flip is a French-language workspace for tracking second-hand listings, negotiating purchases, assembling PCs and calculating resale profit.

## Local setup

Requires Node.js 22+ and PostgreSQL 17+ (Docker Compose is optional). For Supabase, use a session pooler URL with TLS and an application-specific database role.

```sh
npm ci
cp .env.example .env.local
docker compose up -d db
npm run db:migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000), create an account, and import a listing. The initial workspace is empty.

| Environment variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Required PostgreSQL connection URL. Use TLS configuration appropriate to your database in production. |
| `ALLOW_SIGNUP` | Set to `true` for account creation. Defaults to closed registration. |
| `GROQ_API_KEY` | Optional Groq server credential. |
| `GROQ_MODEL` | Optional Groq model with local tool calling. Defaults to openai/gpt-oss-20b. |
| `MIGRATION_DATABASE_URL` | Optional owner connection for applying migrations to a database with a limited runtime role. |

## Validation

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Run browser tests against a dedicated test database with migrations applied. The test persists uniquely named records. Start with `PCFLIP_RUNNING=true` only when an existing server on port 3000 has registration enabled.

## Deployment

Provision PostgreSQL and a Node.js host with HTTPS. Configure the environment, run `npm ci`, apply migrations through one release process, run `npm run build` and serve with `npm run start`. Use a separate migration role if your hosting setup supports it. Manage backups, connection limits and rate limits at the hosting layer. Enable registration during enrollment only for a private workspace. Production sessions require HTTPS. The insecure cookie switch exists for localhost browser tests only.

Read [architecture and integration decisions](docs/architecture.md).

Set a private six-digit PCFLIP_ACCESS_CODE for single-workspace access. When configured, the login page accepts only that code and users share one workspace. Attempts are rate-limited in PostgreSQL.

## Deal watch

Set the production EBAY_CLIENT_ID and EBAY_CLIENT_SECRET for an app authorized for the eBay Browse API. Set a random CRON_SECRET in Vercel production. The watch runs daily at 06:00 UTC and only recommends used fixed-price listings with known delivery costs below a saved budget. Offers are ranked by total asking price, with no claim about resale value. Groq can import directly from pasted listing or alert text with explicit links and prices.

See [Marketplace operations](docs/marketplace-operations.md) for authorized feeds, official email alerts, capture and negotiation behavior.

## Purchase radar

Bons plans ships with six buy targets and reads the public Dealabs Informatique RSS feed once per daily production run. It stores eligible, recent merchant promotions in the existing workspace, with their Dealabs links and source labels. Promotions are excluded from used-market comparables. The existing Groq key enables a short recommendation based on the configured targets, inventory categories and observed prices. CRON_SECRET protects the daily task. Each run prepares a private opportunities CSV, available via Bons plans. Marketplace-specific feeds still require their own authorized access.
