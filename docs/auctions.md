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
No catalogue, images, scraping, mailbox access, bidding or remote purchase.
For optional assistance today, configure a sender-specific local mail rule
to file alerts in a dedicated folder and paste selected links. A future
opt-in mail client action could pass only user-selected links to this preview
after authorization review. Keep human approval and revocation available.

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
The existing mailbox integration remains restricted to its original sender
policy. No verified sender or authenticated sample is available for this source.
