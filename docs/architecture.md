# Architecture

Next.js App Router renders authenticated workspaces on the server. Server actions validate form input using Zod, derive the owner from a revocable PostgreSQL-backed session, and use Drizzle for data access. Passwords are salted with scrypt and session tokens are hashed at rest. Mutations lock one user workspace row during the transaction, so concurrent actions serialize and duplicate buys or sales are rejected. The workspace is a JSONB aggregate suited to small personal inventories. It can be split into relational tables if aggregate size or reporting needs increase.

Monetary values are stored as integer euro cents. Inventory value is user-entered and distinct from acquisition cost. Build profit comes from revenue less fees, acquisition and expenses. Category results allocate net PC profit by component acquisition cost. Turnover reports elapsed days from the individual component purchase to its PC sale. Compatibility uses supplied specs, flags missing checks, and does not certify complete hardware compatibility.

## Integrations

- Leboncoin is manual. Its [terms](https://www.leboncoin.fr/dc/cgu) require express authorization for automated extraction or indexing, and no reseller search or private-message capability was supplied.
- Facebook Marketplace is manual. [Meta Content Library](https://developers.facebook.com/documentation/meta-content-library/content-library-api/guides/mcl-endpoints) exposes scoped research endpoints and no authorized account for commercial sourcing was supplied. The [Messenger Send API](https://developers.facebook.com/docs/messenger-platform/send-messages/%23limits/) uses Page credentials and recipient permission. It does not expose a user's personal Marketplace conversations.
- Imported listings are deduplicated and filtered locally. Publication dates, city, and photo URL are entered by the reseller. Optional user-entered coordinates enable radius filtering over saved listings. Live marketplace synchronization is unavailable. Open the source listing to contact a seller and record replies in PC Flip.
- Comparable links and sale classifications are entered by the user. The app computes a median with sale records prioritized and makes no independent verification claim. Without comparables, an optional [Groq structured tool call](https://console.groq.com/docs/tool-use/local-tool-calling) can provide an estimate. A draft can also be generated without AI. AI output is validated server-side, delivery is manual, and no provider session is requested.

The workspace uses dark and light financial surfaces inspired by NWD and a persistent task-focused navigation inspired by agent-orch. No shared source or assets are copied.

## Shared PostgreSQL instance

The application owns the private pc_flip schema and keeps migration metadata in pc_flip_migrations. On a shared Supabase project, use a dedicated database login with USAGE on pc_flip and only the table grants needed for runtime operations. Apply migrations with a separate owner connection. PC Flip uses server-side SQL and does not require adding these schemas to the Supabase Data API.
