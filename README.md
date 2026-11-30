# Noble Igwe — Personal Creative Platform

A responsive, editorial-style personal website built on the existing HTML, CSS and vanilla JavaScript architecture with Supabase for content, authentication and storage. The existing visual identity, portfolio records, categories, admin authentication and clean URL approach are retained.

## Project contents

- `index.html`, `about.html`, `projects.html`: public portfolio pages.
- `listing.html`, `entry.html`, `project.html`: reusable clean-URL templates for dynamic content and project details.
- `admin.html`: central content and website management dashboard.
- `admin/full-platform.sql`: consolidated additive migration for selected projects, case studies, content library, inquiries, moderation, analytics, private admin settings and storage policies.
- `supabase/functions/`: inquiry email notification and dynamic sitemap functions.
- `PLATFORM-SETUP.md`: complete deployment, database, storage and function setup instructions.

## Setup and deployment

1. Preserve a backup of your current site and database.
2. Confirm `supabase-config.js` contains the correct Supabase project URL and publishable/anon key. Never put a service-role key in browser code.
3. In Supabase SQL Editor, run the existing `admin/supabase-schema.sql` if the original schema has not already been installed.
4. Run `admin/portfolio-upgrades.sql` if the existing skills/tools, website, product and tutorial upgrades have not already been installed.
5. Run the consolidated `admin/full-platform.sql` migration.
6. Deploy the two Supabase Edge Functions and configure Resend secrets as described in `PLATFORM-SETUP.md`.
7. Deploy the entire project folder to the existing Vercel project.

No React/Next.js migration or frontend build step is required. Dynamic pages use clean URLs configured in `vercel.json`.

## Local preview

Use a local development server (for example, VS Code Live Server) rather than opening HTML files directly. Supabase modules require an HTTP origin.

## Before going live

Verify the administrator UUID in `public.is_admin()`, confirm the existing `portfolio-images` bucket, run the SQL migration, deploy Edge Functions, configure the private notification recipient and Resend, then test admin CRUD, forms, routes and storage on mobile and desktop. See `PLATFORM-SETUP.md` for the full checklist and known external configuration requirements.
