# Admin dashboard setup (Supabase)

The website now includes an admin dashboard at `/admin.html`. It is designed to let you upload project cover images and publish/unpublish projects. The dashboard requires a Supabase project for secure sign-in, database records and image storage.

## One-time setup
1. Create a project at https://supabase.com.
2. In Authentication > Providers, keep Email enabled. Disable public sign-ups.
3. In Authentication > Users, create your own admin user with an email and password. Confirm the user if your project requires it.
4. Copy that user's UUID.
5. In Storage, create a bucket named `portfolio-images` and set it to Public (public read only; writes remain protected by the policies below).
6. Open SQL Editor and run `admin/supabase-schema.sql`, replacing `YOUR_ADMIN_USER_UUID` (it appears once, near the top) with your admin user’s UUID.
7. Copy `supabase-config.example.js` to `supabase-config.js`. Paste your Project URL and anon/public key from Project Settings > API.
8. Deploy the whole folder to Netlify or another static host. Do not omit `supabase-config.js`.
9. Visit `/admin.html` and sign in.

## Security notes
- The browser uses only the Supabase anon/public key. Never paste a `service_role` key into website code.
- Database row-level security and Storage policies restrict writes to the administrator UUID you entered in the SQL.
- Public visitors can read only published project records and public project images.
- Use a strong, unique admin password and keep your Supabase account secure.

## What the admin does
Open `/admin.html` and sign in. Five tabs:
- **Work** – upload many images at once, edit a piece (title, category, client, year, description), publish/unpublish, feature on the category card, delete.
- **Categories** – add, rename, reorder and delete the homepage category cards. A category can only be deleted when it is empty.
- **Experience** – add, edit, reorder and delete your work history.
- **Skills & tools** – manage the capability rows and the tools list with skill levels.
- **Site content** – name, hero text, About, contact text, email, social links, browser title/description, plus your photo, logo (SVG) and CV (PDF) uploads. Put *asterisks* around words to highlight them.

## Updating from an earlier version
Run `admin/supabase-schema.sql` again in the Supabase SQL Editor. It is safe to re-run: it keeps your existing work, moves old categories to Logos/Flyers/Typography/Branding, creates the new content tables and fills them with your current site text so nothing disappears.
Remember to replace `YOUR_ADMIN_USER_UUID` in the file before running it.
