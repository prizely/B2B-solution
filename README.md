# Education / STEM website

A blank Traditional Chinese and English website template built with Next.js 16, Payload 3 and PostgreSQL 18. Brand, introductory text, body content and images start empty. Navigation, page names and form labels provide the controls needed to use the site. Add your content in the dashboard.

See the [changelog](CHANGELOG.md) for project updates by date.

## Windows quick start

Open PowerShell in the project folder and run the commands below. The installer checks for Node, pnpm and PostgreSQL 18, then installs the locked packages shared by the website and dashboard. The same launcher works from a new terminal when it uses project-local tools.

```powershell
.\install-dependencies.bat install
.\install-dependencies.bat run db:local
.\install-dependencies.bat run migrate
.\install-dependencies.bat run seed
.\install-dependencies.bat run dev
```

Open [the website](http://127.0.0.1:3000/en) or [the dashboard](http://127.0.0.1:3000/admin). After the first setup, run `.\install-dependencies.bat run dev` or `pnpm dev`. On Windows this starts the project's existing database on port 55432 if needed and waits for it to accept connections before opening the website. If the database stops while the website is already running, use `pnpm db:local` and refresh the page.

## Manual local development

Requires Node **24.22.1+**, pnpm **12.18.0** (pinned in package.json) and PostgreSQL 18. A compatible project-local Node binary is included as a development dependency; the system Node installation is unchanged.

```powershell
pnpm install --frozen-lockfile
pnpm db:local
pnpm migrate
pnpm seed
pnpm dev
```

`db:local` uses the installed PostgreSQL binaries at `C:\Program Files\PostgreSQL\18\bin`. It starts the isolated cluster in `.local/postgres`, bound only to `127.0.0.1:55432`, and honors the exact database and login names in `DATABASE_URL`. New local setups default to database **`B2B`** and login `b2b_app`. It does not change the existing PostgreSQL service on 5432. For an existing database, copy `.env.example` to `.env.local` and provide your own connection instead. When registering this project in pgAdmin, use host `127.0.0.1`, port `55432`, maintenance database `B2B`, username `b2b_app`, and the password from `.env.local`. A database displayed under a server on port 5432 belongs to a separate PostgreSQL instance.

Dependency build approvals are recorded in `pnpm-workspace.yaml` using `allowBuilds` for esbuild, node and sharp. If a previous install stopped with `ERR_PNPM_IGNORED_BUILDS`, run `pnpm install --frozen-lockfile` again, followed by `pnpm rebuild esbuild node sharp` if those packages were already linked without their install steps. The optional agent skills shipped by dotenv are not required to run the website and are explicitly disabled.

The local helper writes random credentials to **`.env.local`**, which is ignored by Git. The initial CMS login is `ADMIN_EMAIL` / `ADMIN_PASSWORD` in that file. Do not use the development credentials or local database owner password on the VPS.

- Website: http://127.0.0.1:3000/zh-Hant and `/en`
- CMS: http://127.0.0.1:3000/admin
- Local template editor: http://127.0.0.1:3000/customize
- Database health: `/api/health`

On a new database, the seed creates the administrator, bilingual starter pages and shared settings. The seed publishes those starter records by default. Pages saved with **Save Draft** in the dashboard stay private until published. Set `TEMPLATE_MODE=false` to see published dashboard edits on the website.

For an existing local installation with the original examples, run `.\install-dependencies.bat run template:convert` to see which records still match the samples. Add `--apply` to back up the database into `.local/backups` and convert the matching records. This command checks both published and draft content. Use it once when upgrading an older local site.

## Edit and publish

Sign in to [the dashboard](http://127.0.0.1:3000/admin) with your existing account. The **English / 繁體中文** switch at the top changes both the dashboard menus and the website translation you are viewing.

Use **Appearance / 外觀** in the header to choose a light or dark dashboard, or follow your device. The website preview keeps the visitor’s colors. In **Pages / 頁面**, search by page name or website address. The open page is marked **Editing / 編輯中**.

1. The dashboard opens the homepage. Choose **Pages / 頁面** to switch pages. To create one, choose **New page / 新增頁面**, select a layout, enter a name and select **Save Draft**.
2. Click a headline or paragraph on the page and type. You can also select a field in **Edit / 編輯**. For the homepage headline, choose **No effect**, **Typing**, **Fade in** or **Rise in** under **Headline effect / 主標題特效**. The effect plays on the canvas and when you open **Preview / 預覽**. Select **Replay effect / 重播特效** to watch it again. If the headline is empty, a sample lets you try the effect privately. Each language has its own choice. **Page name / 頁面名稱** controls the name in the page list and browser tab.
3. Click a photo or an empty photo area, choose **Choose from media library / 從媒體庫選擇圖片**, select a photo and enter its image description. To upload a file, open the media library. It accepts JPEG, PNG and WebP files up to 10 MB.
4. A changes bar appears when you edit. Choose **Save draft / 儲存草稿** to save right away or **Undo / 復原** to reverse your last edit. Existing pages also save automatically. You can still undo an autosaved edit while you have that page and language open. Select **Preview / 預覽** to check the visitor layout, including the mobile size. The **Editing** link opens the other translation while keeping the menu language you selected.
5. Select **Publish / 發佈** when both versions are ready. Open the page in a signed-out window to see the published text and images. Earlier revisions are available under **Versions**.

Choose **Edit site information / 編輯網站資訊** to edit shared navigation, footer or contact links. In site settings, website events, or a new page, you can undo edits until you explicitly save. Save a draft, preview a page that uses the change and publish when ready. Open the [marketing workspace](http://127.0.0.1:3000/admin/marketing) for inquiries, opportunities, events and uploads.

The [standalone HTML demo](prototypes/website-editor/index.html) lets you try editing a headline, choosing a photo and switching to a phone preview. Its changes stay in the browser.

### Practice on the local site

Ask the person who will maintain the website to complete this exercise using the dashboard. Start with **New page** and choose **Heading, introduction, photo and button**. Give it a distinctive practice name in both languages. Add a headline and photo description in each language and select a photo. Have the editor save the draft, find the headline and photo in mobile preview, and open the same page address in a signed-out window. The new page should become visible there only after publication. Have them publish, reload the signed-out page in both languages and report what they see. Remove the practice page when finished. Record any step that required coaching.

### Other dashboard tasks

Under **合作商機 / Opportunities**, signed-in staff can create, read, update and delete partnership records, assign an owner, and schedule a follow-up. Enter both a next action and a due date to schedule one, or clear both to complete it. The dashboard lists dated follow-ups in due order and shows new website inquiries from the database.

To create an event, select **New Event** on the dashboard. Choose the event date and upload or select a cover photo. Enter the title, introduction, details and photo description in one language, then **Save Draft** before switching to the other language. Save that translation and select **Live Preview → Mobile** to review the event in either language. **Publish changes** adds the event to both public Events listings. Later draft edits stay private until you publish them.

See the [template layout guide](REFERENCE-DESIGN.md) for the editable layouts.

The preview endpoint requires a CMS session and enables draft mode. Public content reads enforce the same published-only access rules as REST. Pages render dynamically, so publishing or unpublishing appears on the next page load without a stale content cache. Click **Exit preview / 結束預覽** to return to the public version. Draft preview metadata uses the same authenticated content as the page.

`/customize` is a separate, development-only browser editor. Choose a language and section, edit fields, add/remove/reorder items and click **儲存並預覽**. Its saved content is visible only in the editor preview (`?template=1`), and only in that browser. Reset asks for confirmation inside the page, then restores the sample fixture. Missing or failed media stays blank; broken logos fall back to the brand name. Malformed saved data loads defaults without overwriting the original until you save/reset. Production always returns 404 for this editor. Browser edits are intentionally not automatically imported into CMS.

Set `TEMPLATE_MODE=true` to use static sample fixtures without a database. Forms in that mode, and forms in the customizer preview, clearly show a demo confirmation and never save a lead.

## Inquiries and email

`POST /api/contact` validates input, origin, consent and honeypot; checks per-email rate limits; and uses a unique submission ID for idempotency. Inquiry creation and notification enqueueing share a PostgreSQL transaction. Inquiries and internal notes cannot be read anonymously. The VPS Nginx config adds IP rate limiting.

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `NOTIFICATION_EMAIL` and `SERVER_URL` in the environment, then run a worker:

```powershell
pnpm worker
```

SMTP credentials are not required for browsing or storing inquiries. The dashboard warns when email delivery is unconfigured; password-reset emails also require SMTP. Without a running worker, notifications remain pending. A worker with missing SMTP settings records a delivery failure; no real delivery is claimed. The CMS shows **pending**, **retrying**, **sent** or **failed**, plus the most recent safe error message. A failed job retries up to three times after its initial attempt. After all four attempts fail, check **Retry failed email** and save to queue one new attempt cycle. Concurrent retry saves cannot enqueue duplicate cycles, and a sent inquiry cannot be resent through that checkbox. Emails contain a short organisation summary and a CMS link rather than the private message body. SMTP delivery is at-least-once: an interruption immediately after SMTP acceptance can produce a duplicate notification.

## Validation

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm exec tsx scripts/verify-integration.ts
pnpm exec tsx scripts/verify-dashboard.ts
pnpm exec tsx scripts/verify-website-events.ts
pnpm exec tsx scripts/verify-http.ts
pnpm build
```

The integration and dashboard verifiers refuse production or non-loopback databases and remove their own fixtures. Integration uses an isolated notification queue and local-only SMTP receiver to verify publishing, access, idempotency, retry status, concurrent retries, transaction rollback and media upload. The dashboard verifier checks structured bilingual edits, publishing/version restore, immutable and unique URLs, and singleton settings protections without changing the real settings. The website events verifier uses the running local server to check bilingual drafting, photo upload, preview, publication and unpublishing, then removes its sample event and photo. The HTTP verifier requires the prepared local sample content and a running server; it checks both languages, main/detail routes, metadata, CMS login, robots, sitemap, health and private API access. CLI tools terminate after awaited work because the installed Postgres adapter retains a monitoring connection.

## Main code

The [template layout guide](REFERENCE-DESIGN.md) describes the starter pages, shared navigation and empty image slots.

- `src/components/Site.tsx`: public layouts and interactions; `src/app/(frontend)/styles.css`: visual system and responsive layout.
- `src/content/model.ts`, `fixtures.ts`, `server.ts`: shared view model, bilingual sample content and CMS adapter.
- `src/components/Customizer.tsx`: local editor; `src/cms/schema.ts` and `src/payload.config.ts`: CMS collections and access rules.
- `src/app/(frontend)/api/contact/route.ts`: contact endpoint; `src/cms/notifications.ts`: queued SMTP task.
- `src/migrations/`: generated initial schema. Use `pnpm migrate:create <name>` for future schema changes, review the generated migration, then `pnpm migrate`.

## Linux VPS deployment

Deployment configuration is prepared but **has not been run on the company VPS**. Docker is not available in this development environment, so the container build and restore procedure still require validation there.

1. Provide a Linux VPS with Docker Compose, a domain and valid TLS certificates. Put certificates at `deploy/certs/fullchain.pem` and `privkey.pem` (do not commit private keys).
2. Create `.env.production` from `.env.example`. Set a unique `PAYLOAD_SECRET` of at least 32 characters, `SERVER_URL=https://your-domain`, the administrator initialization credentials and SMTP settings. Set `TEMPLATE_MODE=false`, `ENABLE_CUSTOMIZER=false`, `PAYLOAD_DB_PUSH=false`, `MEDIA_DIR=/data/media`. The legacy `NEXT_PUBLIC_SERVER_URL` is accepted as a fallback; prefer `SERVER_URL` for deployment. The server URL is read at runtime, so changing it does not require rebuilding.
3. In the shell or a Git-ignored root `.env`, set `DB_PASSWORD` to a new long hexadecimal password. Compose uses that value internally; the DB port is not published. Select `APP_VERSION` as a release tag.
4. Run `docker compose build app`, `docker compose up -d db`, `docker compose run --rm app node node_modules/payload/bin.js migrate`, then `docker compose run --rm app node --import tsx scripts/seed.ts`. This creates the administrator and starter pages. Use the seed’s `--draft` option when an editor must approve all starter content before publication. Keep Nginx stopped. Temporarily set `SERVER_URL=http://localhost:3000` in `.env.production`, then run `docker compose -f compose.yaml -f compose.bootstrap.yaml up -d app`; this publishes only `127.0.0.1:3000` on the VPS. Connect using an SSH tunnel (`ssh -L 3000:127.0.0.1:3000 user@vps`). Sign in at `http://localhost:3000/admin` and publish reviewed bilingual settings/pages. The private HTTP bootstrap uses non-Secure cookies; normal production HTTPS automatically enables Secure cookies.
5. Restore `SERVER_URL=https://your-domain`, then run `docker compose -f compose.yaml up -d --force-recreate app worker nginx` to remove the bootstrap port and start public HTTPS. Verify `/api/health`, public pages, CMS login, a test inquiry, a media upload and SMTP delivery; restart services and verify persistence. TLS private keys are excluded from both Git and the Docker build context and are mounted read-only at runtime.
6. For migration from this local review instance, freeze content editing and export content with `pg_dump -Fc`; use matching PostgreSQL 18 `pg_restore` in the target. Copy the contents of local `media/` to the `media_data` volume. Exclude local/test inquiries and their jobs; use a new production administrator and secret. Review sample drafts before publication.
7. Set `BACKUP_DIR` to an absolute directory outside the app and `BACKUP_REMOTE` to a company SSH destination. Schedule `deploy/backup.sh` daily. It pauses writes briefly, backs up DB and media, sends a second copy off-host, and retains 14 days locally. Configure matching remote retention with the company backup service.

For restore, stop app/worker, restore `database.dump` into a clean database with `pg_restore --no-owner --no-acl -U b2b_app -d B2B`, extract `media.tar.gz` into `/data`, then restart and check content, login and media. Perform this first in a disposable restore environment. Keep the previous release image and pre-migration backup; do not assume every schema change can be rolled back without restoring data.

TLS renewal, the remote backup destination, production SMTP and VPS access are company-provided deployment inputs. No remote site, paid service or cloud database was created.
