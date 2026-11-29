# Noble Igwe Portfolio

A responsive editorial-minimalist portfolio built with HTML, CSS and vanilla JavaScript.

## Run locally
1. Extract the ZIP file.
2. Open `index.html` in a browser. For best results, use a local development server such as VS Code Live Server.

## Before publishing — important personalisation checklist
- The four category cards show sample artwork until you upload real work through `/admin.html` (see ADMIN-SETUP.md).
- Add your photo as `assets/images/noble-igwe.jpg` and your logo as `assets/images/logo.svg`.
- Confirm your professional experience titles, dates and descriptions.
- Replace `hello@nobleigwe.com` with your preferred public email if needed.
- Replace the LinkedIn, Instagram and WhatsApp placeholder links with your actual profile/contact URLs.
- Add your CV PDF to `assets/documents/` and add a visible download link in the navigation or contact section.
- Add a real form service (such as Formspree or Netlify Forms) if you want an on-page contact form. The current contact CTA opens the visitor's email app.
- Update the page title, meta description and Open Graph details if your positioning changes.

## Free hosting
You can deploy this static site on GitHub Pages or Netlify:
- GitHub Pages: create a repository, upload the project files, then enable Pages in repository settings.
- Netlify: drag the extracted project folder into Netlify Drop, or connect a Git repository.

No build step or package installation is required.


## Portfolio upgrades
See `ADMIN-SETUP.md` and run `admin/portfolio-upgrades.sql` in your existing Supabase project before deploying the upgraded files. This adds the skills/tools marquees, website showcase, shop products and tutorial links without replacing the existing dashboard or Supabase client.
