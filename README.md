# Noble Igwe — Creative Portfolio

The official portfolio website of **Noble Igwe**, a graphic designer and visual storyteller based in Port Harcourt, Nigeria. The platform presents selected creative work, professional experience, resources and information about the designer through a responsive, editorial-inspired interface.

The website is built with **HTML, CSS and vanilla JavaScript**, with **Supabase** providing backend services for content management, authentication and file storage. It is designed to extend the existing site architecture rather than introduce an unnecessary frontend framework.

## Overview

The platform brings together:

- **Portfolio and project showcases** — selected creative work, project categories and detailed case studies.
- **About and experience** — professional background, milestones and capabilities.
- **Content library** — a central place for publications, resources, tutorials and other shareable content.
- **Administration** — a Supabase-backed dashboard for managing supported website content.
- **Responsive presentation** — layouts and interactions designed for desktop and mobile use.
- **Theme support** — a persistent light and dark appearance preference.

## Technology

| Layer                  | Technology                      |
| ---------------------- | ------------------------------- |
| Frontend               | HTML5, CSS3, vanilla JavaScript |
| Backend services       | Supabase                        |
| Database               | Supabase PostgreSQL             |
| Authentication         | Supabase Auth                   |
| File storage           | Supabase Storage                |
| Hosting and deployment | Vercel                          |

No React, Next.js or frontend build pipeline is required for the core website.

## Repository structure

Key files and directories include:

- `index.html` — portfolio homepage.
- `about.html` — profile and professional background.
- `case-study.html` — project case-study page.
- `listing.html`, `entry.html` and `resources.html` — content and resource page templates.
- `admin.html` — administration dashboard.
- `css/` — website stylesheets.
- `js/` — frontend interactions, content integration and theme behaviour.
- `admin/` — database setup and upgrade SQL scripts.
- `supabase/functions/` — Supabase Edge Functions.
- `vercel.json` — hosting and route configuration.
- `PLATFORM-SETUP.md` — additional platform setup and deployment guidance.

## Getting started

### Requirements

- A Supabase project.
- A Vercel project or another static hosting environment.
- A local development server, such as Visual Studio Code Live Server, for local preview.

### Configuration

1. Clone or download this repository.
2. Review the existing Supabase configuration and confirm that the project URL and public anon/publishable key point to the correct Supabase project.
3. In Supabase, review the database schema, Row Level Security policies and storage buckets before applying any SQL changes.
4. Follow the instructions in `PLATFORM-SETUP.md` for the applicable database upgrades, storage configuration and Edge Function deployment.
5. Deploy the project through the connected Vercel repository.

**Security:** Never expose a Supabase service-role key or other private credentials in frontend JavaScript, public environment variables or committed files. Keep privileged operations on trusted server-side infrastructure.

### Local preview

Run the project through a local HTTP development server. Opening HTML files directly with a `file://` URL may prevent browser modules and Supabase integrations from working correctly.

## Deployment and maintenance

The site can be deployed as a static frontend. When connected to Vercel, changes pushed to the configured production branch can trigger a deployment according to the project's Vercel settings.

Before releasing database or storage changes:

- Review the relevant SQL migration and its effect on the existing schema.
- Confirm that Row Level Security policies preserve the intended public and administrator access.
- Verify that storage permissions match the intended public or private use of each bucket.
- Test administrative workflows, content rendering, forms and responsive layouts.
- Confirm that no private keys or credentials are included in the deployed frontend.

For detailed configuration steps and platform-specific requirements, refer to **[PLATFORM-SETUP.md](./PLATFORM-SETUP.md)**.

## Project principles

The implementation prioritises a distinctive visual identity, maintainable front-end code, accessibility, responsive behaviour and continuity with the existing website. New functionality should integrate with the current HTML, CSS, JavaScript and Supabase setup wherever practical.

---

**Website:** [nobleigwe.vercel.app](https://nobleigwe.vercel.app)  
**Repository:** [alinaguy1/noble-igwe-portfolio](https://github.com/alinaguy1/noble-igwe-portfolio)
