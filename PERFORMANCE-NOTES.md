# Performance notes

## Included optimisations

- `js/lib/image-optimizer.js` – shared browser-side image optimiser (`prepareImageForUpload`).
- `js/lib/data-cache.js` – de-duplicates identical in-flight Supabase requests.
- `js/services/site-content-service.js` – shared, explicit-column fetchers for settings, experience, skills and tools.
- Public and admin Supabase queries use explicit columns, with related gallery assets fetched in batches.
- Search uses debouncing, request cancellation and per-term result caching.
- Admin image uploads use the shared optimiser; theme logo uploads preserve SVG files.
- Admin overview recounts are throttled to reduce repeated requests.

## Not changed

No SQL, tables, RLS policies, buckets, auth or existing stored files were touched. No setup steps required.

## Suggested verification

- Public pages: Home, About, Library (listing/resources), entry pages and case studies.
- Work: open a category and folder-style project; confirm cached repeat views do not issue duplicate requests.
- Search: type quickly, continue typing during a request, and repeat a term.
- Admin: sign in and test existing content editing, uploads, theme editing and project/gallery management.
- Uploads: confirm large raster images are resized before upload; SVG and animated GIF remain unchanged; PDF/ZIP uploads remain unaffected.
- Network tab: confirm settings, skills and tools requests are de-duplicated.
- Layouts: test mobile and desktop in both light and dark themes.
