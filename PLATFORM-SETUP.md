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

1. Keep a copy of the current live website and database before deployment. The ZIP does not contain live database records.
2. In Supabase SQL Editor, run the existing setup scripts if not already applied: `admin/supabase-schema.sql`, then `admin/portfolio-upgrades.sql`.
3. Run `admin/full-platform.sql`. It is additive and re-runnable. It adds `content_items`, `public_feedback`, `project_inquiries`, `analytics_events`, `admin_settings`, `portfolio_projects.gallery_urls`, inquiry RPC, and the `site-downloads` storage bucket with policies. It does not drop existing tables or records.
4. Run `admin/security-hardening.sql` after all schema migrations. It removes legacy broad public SELECT policies on `site_settings`, restores the explicit public-settings allowlist, and restricts public platform listings to visible records. It does not delete content or change administrator write permissions.
5. After all existing schema and optional appearance/library migrations have been applied, run `admin/security-hardening.sql` last. It removes older permissive public-read policies on `site_settings`, limits visitor reads to approved public settings, and ensures hidden skills/tools/platform entries are visible only to the administrator. It does not delete content or change the existing admin account.
6. Confirm your existing `public.is_admin()` function points to the correct Auth user UUID. Do not change it unless you have verified the actual admin UUID.
7. Confirm the existing `portfolio-images` bucket is available for project and cover imagery. The migration creates a separate public-read `site-downloads` bucket (20 MB limit) for PDFs, ZIPs and office documents; writes remain admin-only.
8. From the project root, deploy the two Edge Functions:
   - `supabase functions deploy notify-inquiry`
   - `supabase functions deploy sitemap`
     The included `supabase/config.toml` disables JWT verification for these public endpoints; the notification function still verifies the inquiry UUID against the database and sends only to the private configured recipient.
9. Configure function secrets in Supabase:
   - `RESEND_API_KEY` — required for email alerts.
   - `RESEND_FROM_EMAIL` — optional verified sender, e.g. `Noble Igwe Website <notifications@yourdomain.com>`.
   - `ALLOWED_ORIGINS` — comma-separated browser origins allowed to call `notify-inquiry`; default is `https://nobleigwe.vercel.app,http://localhost:5500,http://127.0.0.1:5500`. Add your verified Vercel domain if it differs. This is an origin restriction, not a substitute for rate limiting.
   - `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_URL` are supplied by the Supabase Edge Functions environment in standard projects; if unavailable, configure them as secrets. Never put the service role key in browser code.
   - `INQUIRY_NOTIFICATION_EMAIL` is an optional fallback. Prefer setting the recipient privately from Admin → Site content → Private project inquiry notification email. This value is stored in the admin-only `admin_settings` table, not public `site_settings`.
10. Deploy the entire folder to the existing Vercel project. The updated `vercel.json` routes `/journal`, `/resources`, `/collections`, `/services` and their detail URLs to shared static templates, and `/sitemap.xml` to the Supabase sitemap function.
11. Test `/admin.html`, sign in, and use the new Overview, Content library, Inquiries, Feedback and Analytics tabs.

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
- Client-side honeypot and database constraints provide baseline spam resistance, not enterprise-grade rate limiting or CAPTCHA. For a high-volume public launch, add Cloudflare Turnstile or equivalent edge rate limiting.

## Known deployment checks

- Update the canonical host in `supabase/functions/sitemap/index.ts` if the production domain differs from `https://nobleigwe.vercel.app`.
- If the Supabase Edge Function deployment platform does not automatically inject `SUPABASE_SERVICE_ROLE_KEY`, add it as a function secret.
- Email alerts are not active until Resend is configured.
- Search and dynamic pages require the Supabase migration to be applied first.
- Confirm your Supabase `is_admin()` UUID before expecting dashboard write operations to work.
- Run a live browser pass on mobile and desktop after deployment. This source package has static and syntax checks, but it has not been authenticated against your live Supabase project or deployed to your Vercel account.
