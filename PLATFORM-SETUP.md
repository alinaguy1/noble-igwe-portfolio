# Noble Igwe — Complete platform deployment

This package keeps the existing static HTML/CSS/vanilla-JavaScript site, Supabase project, authentication model, portfolio tables and image bucket. It adds a unified content manager and visitor-facing content pages without migrating frameworks.

## Included features

- Existing homepage, About page, portfolio categories and project manager retained.
- Selected Projects page and clean individual `/work/:slug` case-study routes.
- Multi-image project galleries (the first image is the cover; additional selected images are stored as gallery images).
- Skills and expertise with a five-item initial view and See More / See Less control.
- Dynamic Journal, Resources, Collections and Creative Services listings and detail pages.
- Admin-managed testimonials, milestones and Currently Exploring items.
- Public project inquiry form and moderated public feedback.
- Admin inquiry and feedback moderation queues.
- Website-wide search across published projects and content.
- Related projects on project details.
- Privacy-conscious analytics: page views, project/journal views where wired, downloads, external clicks, inquiry/feedback submissions, device category, referring host, and unique browser-tab sessions. No IP address is collected.
- Dynamic sitemap Edge Function for published projects and content.
- Email notification Edge Function for new project inquiries.

## Deployment order

1. Keep a copy of the current live website and database before deployment.
2. Inspect the existing Supabase tables, administrator function and Auth user before applying SQL. Use the read-only checks in `admin/security-audit.sql`.
3. Apply only missing schema migrations, in this order: `admin/supabase-schema.sql`, `admin/portfolio-upgrades.sql`, then `admin/full-platform.sql`. Do not rerun the initial schema blindly against a live database; check its prerequisites and existing records first.
4. Apply any optional appearance, logo and Work appearance migrations that your site uses. The new Work category/project controls require `admin/work-appearance-upgrade.sql` (run it once in Supabase SQL Editor).
5. Run `admin/security-hardening.sql` after all other site-settings and platform migrations. It removes standalone permissive SELECT policies on `site_settings`, `skills`, `tools`, `websites`, `tech_stack`, `products` and `tutorials`, then recreates the intended public-visible and admin-read policies. It retains existing `FOR ALL` administrator policies and does not delete rows.
6. Run `admin/edge-function-hardening.sql` after `admin/full-platform.sql` and `admin/security-hardening.sql`. It adds a recoverable notification claim column, a private service-role-only IP rate-limit store, a 10-attempt/10-minute notification limit, and a three-submissions-per-email/15-minute limit in the inquiry RPC. It does not delete existing inquiries.
7. Confirm that `public.is_admin()` points to the intended Auth user UUID. The UUID is an account identifier, not a credential; do not replace it with a guessed value. The current function deliberately preserves the existing single-admin access model.
8. Confirm the existing `portfolio-images` bucket is available. Do not delete or recreate it. `full-platform.sql` creates a separate public-read `site-downloads` bucket (20 MB limit); writes remain admin-only.
9. Deploy the Edge Functions from the project root:
   - `supabase functions deploy notify-inquiry`
   - `supabase functions deploy sitemap`

   Both endpoints have JWT verification disabled because they serve public visitor flows. The notification endpoint checks the request origin, accepts only a small JSON body containing an inquiry UUID, verifies that inquiry exists, applies a per-IP rate limit, and sends only to the private configured recipient. Notification claims expire after ten minutes if an invocation crashes; Resend idempotency keys reduce duplicate delivery if a send succeeds but the database acknowledgement fails. An Origin allowlist is a browser CORS control, not authentication, and does not stop scripted clients from forging an Origin header.
10. Configure function secrets in Supabase:
   - `RESEND_API_KEY` — required for email alerts.
   - `RESEND_FROM_EMAIL` — optional verified sender.
   - `ALLOWED_ORIGINS` — comma-separated browser origins allowed to call `notify-inquiry`; default is `https://nobleigwe.vercel.app,http://localhost:5500,http://127.0.0.1:5500`. Add the production origin if it differs.
   - `RATE_LIMIT_SALT` — required, randomly generated secret of at least 32 characters used to HMAC-hash caller IPs before rate-limit storage. Generate it in a password manager; never commit it or paste it into chat.
   - `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_URL` are normally injected by Supabase Edge Functions. If unavailable, configure them as function secrets only. Never put the service-role key in browser code, SQL committed to Git, or Vercel client-side variables.
   - `SITEMAP_SITE_URL` is optional; set it only if the canonical website URL differs from `https://nobleigwe.vercel.app`.
   - `INQUIRY_NOTIFICATION_EMAIL` is an optional fallback. Prefer the private Admin → Site content setting stored in the admin-only `admin_settings` table.
11. Deploy the static site to the existing Vercel project and confirm the deployment completes. The existing `vercel.json` contains security headers, route rewrites and the sitemap proxy.
12. Run the live security checks in `admin/security-audit.sql`, then test public reads, hidden records, admin CRUD, storage uploads/updates/deletes, inquiry submission and notification delivery. Do not treat the SQL migration as applied until it has been run successfully in the intended Supabase project.


## Admin content types

The Content library uses one reusable editor for Journal, Resource, Collection, Creative service, Testimonial, Milestone and Currently exploring. Every entry supports title, slug, category, excerpt, full text, image, tags, draft/published status, featured status, order, external URL, download URL, price and date. The same table avoids a separate near-identical table for each editorial content type.

Project records remain in the existing `portfolio_projects` table. Existing categories, experience, skills, tools, websites, products and tutorials managers are retained.

## Email notifications

The inquiry form stores a validated inquiry first. It then invokes `notify-inquiry`, which looks up the private recipient setting and sends a notification through Resend. Email delivery requires a Resend account, a verified sender/domain and the configured secret. The form still stores the inquiry if email delivery is unavailable; check Admin → Inquiries.

## Analytics interpretation

Analytics are first-party and event-based. “Unique sessions” are distinct browser-tab session identifiers, not verified unique people. Events begin after deployment and are not backfilled. Analytics summaries therefore reflect only actual recorded events.

## Important security notes

- Public visitors can insert inquiries and pending feedback, but cannot read inquiry records or change moderation status.
- Public visitors can read approved feedback only.
- Public visitors can read published content and explicitly visible platform records only.
- Public visitors can read only the approved public `site_settings` keys after `admin/security-hardening.sql` is applied; private admin settings remain restricted.
- Admin-only writes use the existing `public.is_admin()` function.
- The notification recipient is stored in `admin_settings`, which has no public read policy.
- Browser code uses only the Supabase publishable/anon key. Never expose a service-role key.
- Inquiry submissions are limited to three per normalized email address per 15 minutes, and notification attempts are limited to ten per source IP per ten minutes. These are baseline controls, not a replacement for Cloudflare Turnstile or a dedicated anti-abuse service. The inquiry RPC remains public so the form can submit without login; a determined attacker can rotate email addresses. Add Turnstile before a high-volume public launch.
- The IP limiter stores only an HMAC hash, not the raw IP. Keep `RATE_LIMIT_SALT` private and stable; rotating it resets active rate-limit buckets.
- `admin/security-hardening.sql` is a migration file in the repository; it does not change the live database until an administrator runs it in the correct Supabase project.
- `admin/security-audit.sql` is read-only. Use its results to confirm RLS is enabled and inspect every table/storage policy after migrations.

## Known deployment checks

- The sitemap reads `SITEMAP_SITE_URL` when set, otherwise it uses `https://nobleigwe.vercel.app`. It paginates published records, omits empty slugs, escapes XML, includes valid `lastmod` values, deduplicates URLs, and returns an error status rather than a partial sitemap when Supabase queries fail.
- If the Supabase Edge Function deployment platform does not automatically inject `SUPABASE_SERVICE_ROLE_KEY`, add it as a function secret.
- Email alerts are not active until Resend is configured.
- Search and dynamic pages require the Supabase migration to be applied first.
- Confirm your Supabase `is_admin()` UUID before expecting dashboard write operations to work.
- The Vercel Content Security Policy permits HTTPS frames because the portfolio includes external website previews. Review any new third-party embeds before adding more CSP sources.
- Run a live browser pass on mobile and desktop after deployment. Repository checks cannot prove live credentials, email delivery, database policies or Vercel deployment state; these must be verified in the connected accounts.
