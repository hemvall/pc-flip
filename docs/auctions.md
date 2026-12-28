# Auction watch on AppHaven

Use the existing authenticated Next.js deployment and server-side DATABASE_URL.
No new services, secrets, migrations, public database access or scheduled jobs.
The optional auctions array lives in the same user-scoped workspace JSON.
Writes use the existing row lock plus a revision check. Preserve existing
database policies and the server-only role.

## Assisted import

Open /encheres, paste a personal direct lot link or plain text from an
[official alert](https://help.interencheres.com/hc/fr/articles/13224836473105-Qu-est-ce-qu-une-alerte-Comment-cr%C3%A9er-une-alerte).
Inspect each candidate path and select only the intended lot. The browser
accepts up to 16,000 characters, drops query strings and fragments and
never sends the message body. Redirect wrappers and MIME files are unsupported.
Copy the final direct link yourself. Verify the destination, enter your own
facts and save. Updated time reflects local edits, never remote freshness.
Nord matches Lille, Nord or a 59xxx postcode. Include postcodes for other cities.
Duplicate detection uses canonical URLs or numeric lot identifiers where recognized.

No authorized public live feed was identified. See [terms, sections 19–20](https://static.interencheres.com/v4/legal/INTERNAUTES/CGU_INTERNAUTES_IE.pdf).
No catalogue requests, copied descriptions, remote images, bidding or remote
purchases. Manual import remains available without OAuth.

## Optional Gmail alerts on AppHaven

1. Keep the existing server-only Gmail OAuth setup described in
   [marketplace operations](marketplace-operations.md). This reuses the existing
   read-only refresh token. No new grant is requested. Its underlying scope
   is mailbox-wide, so the label and query limits are enforced in PC Flip.
   Configure only for an existing trusted owner account with signup closed.
2. Create a separate Gmail label and set GMAIL_AUCTION_LABEL_ID to its API
   ID (Label_ followed by digits), distinct from GMAIL_ALERT_LABEL_ID.
   Deploying this setting alone never opts a new workspace in.
3. Choose one recent official alert, label it, and use Gmail Show original
   to get the exact From address and RFC Message-ID. In /encheres test it,
   with optional comma-separated keyword alternatives, a Lille pickup radius
   in km, total budget and margin target. The sender must be at interencheres.com
   or a subdomain. The subject must match the French alert filter. No real
   sender or template has been verified. The test reads only the selected
   message after checking the label, sender, subject, Message-ID and aligned
   Gmail DMARC pass on metadata. It imports nothing and records the matched
   count and settings. No email bodies or credentials enter the workspace.
4. After reviewing the count and settings, explicitly enable to poll immediately.
   Label subsequent alerts manually or configure your own narrow Gmail rule.
   The existing AppHaven scheduler calls GET /api/watch with the existing
   CRON_SECRET bearer token. No scheduler or new mail rule is installed here.
   Refresh manually on /encheres. At most one poll per minute. Disable to
   clear settings and processing IDs while retaining imported lots. Retest
   to change criteria. Remove the label setting to stop the connector.
5. Gmail searches the latest 14 days by dedicated label, exact sender and
   subject:alerte, excluding trash and spam. Up to 50 results, five unseen
   messages per pass and 150 rolling IDs. Partial or rejected batches surface
   a warning. Remove unsupported messages from the label if they block the
   queue. Each accepted message is limited to 40 MIME parts, 400,000 encoded
   characters and 30 direct lot URLs. Only supported numeric lot paths
   ending in /lot/123, /lot-123 or -lot-123 with optional .html are recognized.
   Wrapped tracking links need manual import. Keywords match near each URL.
   Titles use only a configured keyword and identifier. Receipt time is
   Gmail internalDate, not an assertion of listing currency.

## Radar and valuation

Bons plans and Opportunités rank study lots by projected margin on revenue
displayed to one decimal place. Missing details, uncertain condition, past or
same-day sales, exceeded budget, insufficient margin and missing or excessive
pickup distance keep a lot in review. Enter actual pickup distance from Lille
manually. Location is not inferred from the auction house. The filters flag
rather than erase potentially relevant lots. A margin target applies to newly
imported lots. Budget limits the hammer after all costs. House valuation
never substitutes for a hammer price.

Enter the exact model, condition and quantity, then up to eight distinct,
dated unit-price references per line. Use only authorized comparisons.
Declared sales take precedence over asking prices. Low, median (rounded
down) and high are computed per model and multiplied by quantity. At least
three declared sales per model with all retained sales within 180 days
are required for ranking. Evidence is user-declared, never verified by the
app. Asking prices alone are weak evidence. The existing manual hypothesis
does not yield a price range or score. No liquidity or current bid is inferred.
The minimum resale to break even is modeled all-in cost. The low scenario
drives the margin ceiling. An observed hammer is never an auction floor.
Confirming a paid purchase creates one testing part per unit (40 maximum).

## Cost model

Use conservative resale values and dated references per item. Blank means
unknown. Explicit zero means no charge. Verify [fees](https://help.interencheres.com/hc/fr/articles/43095122402193-Quels-sont-les-frais-de-vente)
against the specific sale, including whether Internet fees apply.
The presets are editable examples. Percentage inputs use basis points.
Round each hammer fee half up to cents. Add transport, repair, flat resale
commission and contingency once per lot. Gross revenue minus total cost
gives projected profit. Divide by revenue for margin or by cost for ROI.
Binary search finds the highest cent meeting the target margin before
auction increments. Zero or negative headroom means skip.

Save a win first. Before confirming payment reconcile all expenses, including
any remaining reserves, to avoid double counting at resale. Confirmation
locks the lot and creates testing parts with equal all-in cost allocation.
The first parts receive any remainder cents. Only mark inventory available
after testing. History tracks saves, status and hammer, not full revisions.

Run npm test, npm run lint and npm run build. For npm run test:e2e use an
isolated migrated PostgreSQL database and Playwright Chromium. The auction
test attaches synthetic desktop and mobile screenshots.

Observation saves each computed ceiling with a server timestamp. Record it
before the sale. Enter the published hammer later or leave it unknown.
An unknown result never means unsold. Sale city and time are separate from
pickup location and collection window. All auction profits are projections.
The Leboncoin sender policy is unchanged. Auction email handling uses a separate opt-in policy.
