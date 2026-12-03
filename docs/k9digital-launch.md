# Launch k9digital.shop on the existing Worker

Keep Z.com as the registrar and Cloudflare Workers/D1 as the host. Do not change production DNS, the database, or Telegram before an isolated preview is approved. The redesign branch intentionally keeps preview URLs off and does not set a production custom route.

## Preview and release gates

- Use a separate staging Worker and separate D1 database, with test-only credentials and no production bot webhook. Apply migrations through `0007_ready_made_products.sql` to the staging DB. Verify `/api/health` returns HTTP 200 with `ready: true`.
- On a phone, try both homepage choices: a service request and a ready-made product. Verify the website and Owner Page Telegram entry points. Use a disposable product and synthetic receipt; only its buyer should see delivery content after approval. The seeded Master Prompt is unpublished and has no delivery content.
- Confirm the Z.com registrant email is verified, separately from confirming payment or checking public registration. Confirm Cloudflare and Z.com dashboard access and establish who can make changes.

## Production cutover

1. Inventory existing DNS records (including MX/TXT and any DNSSEC configuration); add the domain to the Cloudflare account that owns the Worker and reconcile imported records. In Z.com, use the exact nameserver pair assigned to this zone by Cloudflare. Validate the zone is Active; preserve existing mail and verification records.
2. Record the current Worker deployment, Telegram webhook target and D1 recovery point. Review production migration status, take a backup or record a restore bookmark, then apply pending migrations through 0007. Deploy the reviewed build to the existing Worker; keep the workers.dev fallback.
3. Add `k9digital.shop` as a Worker Custom Domain. Verify HTTPS, home, `/api/health` and `/api/products` from outside the dashboard before changing Telegram.
4. Set the canonical origin to `https://k9digital.shop`. The runtime prefers the configured `SITE_URL` over `K9_PUBLIC_ORIGIN`, so update the effective setting and make sure future deployments preserve it. Reconnect the bot through the authenticated Owner Page after HTTPS works; verify BotFather's domain/Mini App settings if used. Test launch, sign-in, and one real Telegram command without changing any live order.
5. If verification fails, restore the old bot target/origin and prior Worker deployment where compatible with the schema. Avoid automatic D1 restoration after new live orders have been created; reconcile any new writes before considering a restore.

References: [Workers Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Registrar email verification](https://help.onamae.com/answer/14766).
