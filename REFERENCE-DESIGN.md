# Trumptech reference implementation

The public frontend now uses the captured Trumptech page structure, original CSS, fonts, banners, photographs and logos. It contains 167 captured language-specific pages, represented by 84 bilingual CMS page records. The earlier ivory/teal mockup remains available in the legacy components but is no longer the published design.

Next.js, Payload CMS and PostgreSQL remain the application stack. Replacing the framework was unnecessary to reproduce the visible design. Navigation, responsive menus, carousels, category tabs, galleries, timeline selection and enquiry dialogs run through a local interaction adapter. Forms submit to this project's `/api/contact`; the source site's analytics and HubSpot scripts are excluded. Links to separate services such as Plan4Teach, LEGO learning portals and WhatsApp retain their original destinations.

## Review locally

Use the existing setup in `README.md`: start the local database, then run `pnpm dev`. Open `http://127.0.0.1:3000/zh-Hant` or `/en`. The CMS remains at `/admin` and the local customization dashboard at `/customize`.

## Edit the design

- **Published page content:** CMS → Pages → select a page and language → **Visible page content**. Expand Text, Images or Links, then the entry you want to edit. Text preserves the surrounding HTML formatting; image entries expose the URL, alternative text and title; links expose the destination. Desktop/mobile copies may have separate entries. Preview the draft before publishing. **Page name / browser title** controls metadata, not visible headings.
- **Shared header/footer/widgets:** CMS → Site settings → **Header, footer and contact links**. Brand, logo and copyright use their dedicated fields. **Form and interface text** is limited to the active local form and preview controls; the original reference markup is hidden from the normal editing form.
- **CSS adjustments:** `public/reference/integration.css`. Original stylesheets and assets are under `public/reference/assets/`; names map to their source URLs in the capture cache at `artifacts/reference/assets.json`.
- **Interactions:** `public/reference/runtime.js`.
- **Rendering/forms:** `src/components/ReferenceSite.tsx`; the local contact form and API remain in `src/components/Site.tsx` and `src/app/(frontend)/api/contact/route.ts`.
- **Portable sample snapshot:** `src/content/reference/pages.json`, converted into the CMS model by `template.ts`. Local imported routes normalize case, spaces and encoded URL segments.

The CMS is the source of published content when `TEMPLATE_MODE=false`; editing the snapshot alone does not overwrite published CMS entries.

There is one Site settings record. Pages reserve a unique, normalized URL at creation; existing URLs are read-only to protect links and draft reservations. The Legacy templates collections belong to the earlier mockup. Editing those records does not change the imported pages.

For developer-only structural changes, imported HTML remains in `pages.sections[].body` with the `trumptech-reference` marker and stylesheet entries. Shared HTML remains under `site-settings.ui.referenceHeader`, `referenceFooter` and `referenceWidgets`. The CMS hooks bind safe text/image/link entries to tokens, and `src/content/reference/render.ts` resolves those entries with HTML escaping. Do not remove binding tokens or change entry keys independently. Structural changes need a reviewed content migration or an intentional reference reimport.

## Refresh the reference intentionally

`node scripts/capture-reference.mjs` refreshes the local snapshot and asset manifest. Cached HTML in `artifacts/reference/` is reused. Then `node --env-file=.env.local --import tsx scripts/apply-reference.ts --apply` replaces the corresponding local CMS pages and shared settings. This import refuses production and non-loopback databases and backs up settings/pages before writing. Do not run it after content customization unless you intend to replace that content.

The first backup, before this design import, is `.local/backups/before-reference-1794238633099.json`. Later backups preserve intermediate reference versions. Users, enquiries and notification records are not overwritten by this import.

## Verification

Run `pnpm typecheck`, `pnpm test`, `pnpm lint`, and `pnpm build`. Against the local database, `pnpm exec tsx scripts/verify-dashboard.ts` verifies bilingual edits, publishing, version restore and database integrity with temporary records. The reference tests check source and decoded event routes, local image/CSS files, enquiry dialog capture, HTML sanitization, safe bindings and rendered edits. Visual review screenshots are in `artifacts/reference-review/` (Git ignored). Desktop and mobile homepage comparisons use the live reference at matching viewport sizes. This is a local reproduction of captured public pages; no access to Trumptech's private backend is assumed.
