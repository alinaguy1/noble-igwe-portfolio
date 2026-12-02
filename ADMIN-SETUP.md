# Noble Igwe portfolio — Supabase setup

The site remains a static HTML/CSS/vanilla-JavaScript website. It reuses the existing Supabase client (`js/supabase-client.js`), the existing authentication flow and admin dashboard (`admin.html` + `admin/admin.js`). The public “What I Build With” section has been removed; your Skills & Expertise section remains.

## Upgrade the existing Supabase project

1. Open your Supabase project.
2. Open **SQL Editor → New query**.
3. Paste the complete contents of `admin/portfolio-upgrades.sql` and click **Run**. Run it after the existing `admin/supabase-schema.sql` setup, because it reuses the existing `public.is_admin()` function and `public.skills` table.
4. Wait for the success message. This script is safe to re-run.
5. In **Table Editor**, confirm these tables exist: `tools`, `websites`, `tech_stack`, `products`, and `tutorials`. Confirm `skills` has `sort_order` and `is_visible`.
6. In **Storage → Buckets**, confirm these public buckets exist: `website-images`, `tech-icons`, `product-images`, and `tutorial-thumbnails`. The existing `portfolio-images` bucket remains in use for portfolio work and site assets.
7. Open **Project Settings → API** and confirm `supabase-config.js` contains this project's Project URL and publishable/anon key. The uploaded codebase already has both values configured. Never put a `service_role` key in browser code.
8. Deploy the complete updated site folder, preserving its folder structure. Visit `/admin.html`, sign in with the existing admin user, and use the new tabs.

## New admin sections

- **Skills & tools** — manage skill categories and assign each tool to a matching skill category. Visible skill categories feed the blue ticker; visible tools feed the red ticker and appear beneath their assigned category.
- **Websites** — add/edit/delete, reorder, upload screenshot, feature and show/hide.
- **Products** — manage books/materials, covers, price text and purchase URLs.
- **Tutorials** — manage external video URLs and optional thumbnails. Video files are never uploaded.

All five new managers include reorder controls, visibility toggles, edit/delete, and a confirmation before deletion. Uploads go to the matching public-read buckets; database and storage writes are restricted by the existing `public.is_admin()` check.

## Notes

- - YouTube watch, short and youtu.be URLs, and Vimeo video URLs use an embedded modal. Other tutorial URLs open in a new tab.
- Browsers do not expose reliable cross-origin iframe failure details to JavaScript. The website preview modal therefore includes an open-in-new-tab fallback; some blocked-frame responses may not be detectable automatically.
- The two marquees appear after Tutorials. They read visible skills/tools from Supabase on page load. Changes appear on the next page load/refresh.

## Selected Projects and Case Studies

The Work manager supports a separate **Include in Selected Projects** flag, project role, tools, project URL, display order, cover-image replacement, multiple gallery images and optional case-study sections (overview, challenge, approach, process and outcome). Use the project controls to publish, feature and select projects.

Individual project URLs use `/work/<slug>`. Vercel rewrites these clean URLs to the reusable `project.html` detail template. The `/projects` route resolves to the Selected Projects page. Case-study content is optional; when the case-study switch is off, the page shows the project summary and metadata only.

## Complete platform additions

For the consolidated content platform (Journal, Resources, Collections, Services, testimonials, milestones, visitor feedback, project inquiries, analytics, private notification settings, galleries and clean dynamic routes), follow `PLATFORM-SETUP.md` and run `admin/full-platform.sql` after the existing schema and portfolio-upgrades scripts. The consolidated migration includes the selected-project and case-study columns; no additional project migration is needed.


## Final security migration

After running the base schema, portfolio upgrades, full platform migration and any optional settings migrations, run `admin/security-hardening.sql` in the Supabase SQL Editor. This is the final RLS cleanup: public visitors can read only approved site settings and visible skills/tools/platform records, while the existing administrator retains access to hidden records. No content rows are deleted.
