# Noble Igwe Portfolio — Setup Guide

This package is a static HTML/CSS/vanilla JavaScript website connected to your existing Supabase project and intended for your existing Vercel deployment. It does not create a new Supabase project or replace your admin account.

## 1. Keep your current site safe

1. Download a copy of the current live website and database before replacing anything.
2. Extract this ZIP on your computer.
3. Open the `noble-igwe-portfolio` folder. Keep its folder structure intact.
4. Do not upload the ZIP itself as the website. Deploy the files inside this folder.

## 2. Check Supabase before running SQL

Open your existing Supabase project → **SQL Editor**. Run these inspection queries first:

```sql
select
  to_regclass('public.portfolio_projects') as portfolio_projects,
  to_regclass('public.categories') as categories,
  to_regclass('public.skills') as skills,
  to_regclass('public.tools') as tools,
  to_regclass('public.experience') as experience,
  to_regclass('public.content_items') as content_items,
  to_regclass('public.project_inquiries') as project_inquiries;
```

```sql
select id, email from auth.users order by created_at;
```

```sql
select pg_get_functiondef('public.is_admin()'::regprocedure);
```

Check the results before applying migrations. In particular, verify that `public.is_admin()` refers to your real admin Auth user UUID. Do not guess or replace that UUID.

## 3. Apply only missing database migrations

If the original portfolio schema is not already installed, apply `admin/supabase-schema.sql` first. If the portfolio upgrade columns/tables are missing, apply `admin/portfolio-upgrades.sql` next. Then apply `admin/full-platform.sql` for the new content, inquiry and analytics features.

These scripts are designed to be additive, but they have prerequisites. Do not run the older schema scripts blindly against a live database. If the inspection results are unclear, stop and share the results before running SQL.

The existing project image bucket is `portfolio-images`. Do not delete or recreate it. `full-platform.sql` creates the separate `site-downloads` bucket for downloadable documents. After all optional appearance/library migrations have been applied, run `admin/security-hardening.sql` last among the content-policy migrations. It replaces legacy public-read policies with the approved public settings and published/visible content rules; it does not delete content or change the existing administrator write policies. Then run `admin/edge-function-hardening.sql` once, followed by `admin/security-audit.sql` to inspect the final RLS, Storage, notification and rate-limit configuration. It adds a private rate-limit table, the notification claim lease, and a limit of three inquiries per email address per 15 minutes. These SQL files are committed to the repository but are not applied to your live Supabase project automatically.

## 4. Confirm the browser Supabase credentials

Open `supabase-config.js` and confirm that `SUPABASE_URL` and `SUPABASE_ANON_KEY` match the **Project URL** and **publishable/anon key** shown in Supabase → Project Settings → API. The browser key must be publishable/anon only. Never put the service-role key in any HTML or browser JavaScript file.

## 5. Deploy the Supabase Edge Functions

Install Node.js if it is not already installed. Open PowerShell in the extracted `noble-igwe-portfolio` folder and run:

```powershell
npx supabase --version
npx supabase login
npx supabase link --project-ref otrapjdbivjeiztfpzxr
npx supabase functions deploy notify-inquiry
npx supabase functions deploy sitemap
```

For email alerts, create a Resend account, verify a sending domain, then set the Resend API key and verified sender:

```powershell
npx supabase secrets set RESEND_API_KEY=re_your_real_key
npx supabase secrets set "ALLOWED_ORIGINS=https://nobleigwe.vercel.app,http://localhost:5500,http://127.0.0.1:5500"
npx supabase secrets set RATE_LIMIT_SALT=PASTE_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS
npx supabase secrets set "RESEND_FROM_EMAIL=Noble Igwe Website <notifications@yourdomain.com>"

# Confirm configured secret names only. Do not share secret values.
npx supabase secrets list
```

`RATE_LIMIT_SALT` is required by the hardened notification function. Generate a unique random value in a password manager; do not commit it or paste it into ChatGPT. The notification function limits calls to 10 per source IP per 10 minutes. The inquiry RPC separately limits each normalized email address to 3 submissions per 15 minutes. This is baseline anti-abuse protection, not a substitute for Cloudflare Turnstile; the public inquiry RPC can still be called directly with different email addresses.

Email alerts are optional. Project enquiries can still be saved in Supabase and visitors can send the prefilled enquiry to WhatsApp. The WhatsApp destination in this package is **+234 903 643 1940**. The visitor must press Send in WhatsApp; a website cannot silently send a WhatsApp message from their account.

## 6. Deploy the website to your existing Vercel project

If your existing Vercel project is connected to GitHub:

1. Open the repository connected to your current Vercel deployment.
2. Replace the website source files with the contents of this package's `noble-igwe-portfolio` folder. Keep the repository's existing project settings and environment variables unless you have a specific reason to change them.
3. Commit and push the changes to the deployment branch.
4. Open Vercel → Deployments and wait for the new deployment to finish.

For a static HTML project, the usual Vercel settings are Framework Preset **Other**, Root Directory `./`, no Build Command, and Output Directory `./`. If your current project already deploys correctly, keep its existing settings.

If you use Vercel CLI instead, run this from the extracted site folder after logging in and linking the existing project:

```powershell
npx vercel link
npx vercel --prod
```

Do not create a second Vercel project unless you intentionally want a separate site.

## 7. Set up your Featured Work

After deployment, sign in at `/admin.html`:

1. Open **Projects**.
2. Edit each project you want to showcase.
3. Upload or confirm its cover image.
4. Set it to **Published**.
5. Choose **Select project** / enable the Selected option.
6. Save. Repeat for up to six projects.
7. In Site Settings, make sure **Show Featured Work** is enabled.

The homepage Featured Work section reads published selected projects from `portfolio_projects`. If no selected projects exist, it also checks projects marked Featured as a compatibility fallback. Projects without a cover image cannot display as visual cards.

## 8. About page and availability

- Work history/Experience is shown on the About page, not the homepage.
- Edit the Projects completed, Satisfied clients and Years of experience values in Admin → Site Settings. They animate from zero when the About page statistics scroll into view.
- Edit the availability label in Admin → Site Settings. It appears beneath the two hero links on the homepage with a blue glowing status dot.

## 9. Final checks

After the SQL migration, secrets and Edge Functions are deployed, first check the sitemap at `https://nobleigwe.vercel.app/sitemap.xml` (it should return HTTP 200 and XML) and inspect the production response headers with `curl.exe -I https://nobleigwe.vercel.app/`. An unapproved Origin sent to the `notify-inquiry` endpoint should receive HTTP 403. Then test on desktop and mobile:

- Homepage logo, Featured Work cards and project links.
- About page statistics and Experience list.
- Admin login and project editing.
- Search results for projects and published content.
- Project inquiry submission and WhatsApp handoff.
- Image uploads and document downloads.
- Browser console for failed Supabase requests.

Use Supabase → Edge Functions → Logs to inspect function failures. In Supabase → Project Settings → Edge Functions → Secrets, verify the required secret names are present; never share their values. Set `SITEMAP_SITE_URL` only if the canonical host differs from `https://nobleigwe.vercel.app`.

The repository checks do not deploy to Vercel, apply SQL, or prove live email delivery. Complete the checks above in your connected accounts before treating the site as production-ready.
