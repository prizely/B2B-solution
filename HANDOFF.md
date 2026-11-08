# Project progress — 2026-11-08

The user resumed construction after the earlier save/stop. The local website is implemented for review. No Git commit, remote deployment, paid service, live company SMTP or cloud database was created.

## Run and review

- Website: http://127.0.0.1:3000/zh-Hant (English: /en).
- CMS: /admin; browser-only template editor: /customize.
- Development server session: 50409, started for review. PostgreSQL is running in .local/postgres on 127.0.0.1:55432. Existing PostgreSQL on 5432 was not modified.
- Restart if needed: pnpm db:local, then pnpm dev. See README for fresh-database migrations/seeding.
- Credentials are in ignored .env.local; do not print or commit them. The local admin is admin@local.test, with a generated password in that file.
- Local samples are published for review; TEMPLATE_MODE=false and ENABLE_CUSTOMIZER=true. New seed content remains draft unless explicitly published locally.

## Completed continuation work

- Connected system/error labels to editable bilingual content; updated the Next 16 error retry API.
- Added malformed browser-storage recovery, validated saves, complete new-item defaults, stable page selection and inline reset confirmation.
- Verified add/remove/reorder/visibility, media replacement/loading, clearing optional values, persistence, reset and newly created detail routes through the browser.
- Fixed long brand names and broken logo fallback; template preview updates page title/description.
- Verified CMS login, bilingual draft editing, authenticated live preview and publishing through the browser. Temporary records/media were removed.
- Fixed draft-preview metadata and added Exit preview. Public reads enforce draft and inquiry privacy.
- Removed the 1000-record truncation; normalized nullable CMS fields and calendar dates.
- Added production secret validation, HTTPS Secure cookies, Docker certificate exclusions and private VPS bootstrap configuration/documentation.
- Fixed CLI shutdown for the adapter's retained monitoring connection; verification uses a separate notification queue.
- Runtime URL handling prefers SERVER_URL with legacy NEXT_PUBLIC_SERVER_URL fallback; domain changes do not intentionally require rebuilding.

## Validation

- Final typecheck, lint, all 13 unit tests and the production build passed, including the runtime URL helper and inline reset.
- All 26 bilingual main/detail routes, login, health, robots/sitemap, private API denial and 404 passed HTTP checks.
- Integration checks passed and exited code 0: bilingual publishing, anonymous draft isolation, private inquiries, idempotency, local SMTP delivery/failure, atomic rollback and media upload. Own fixtures are cleaned.
- No horizontal overflow at 375/768/1280/1440px on the homepage and English solution listing; mobile contact passed. Mobile navigation/carousel were also checked.
- Screenshots are in ignored artifacts/. home-mobile.jpg is an actual mobile screenshot. Initial full-page screenshots may include unrevealed scroll sections; prefer the later viewport capture.
- An old editor tab became unresponsive with its former native confirm dialog. The implementation now uses a tested in-page confirmation; a fresh editor successfully reset browser fixtures. No test brand or media remains in published CMS content.

## External inputs still required

Company Linux VPS, domain/TLS, production SMTP and off-host backup destination are still needed. Docker execution and backup restore drills remain unverified here because Docker is unavailable. Compose/Nginx/backup files are prepared, not deployed.

Replace/review placeholder brand, content, dates, numbers, images, contact details and privacy policy before public launch. Customer accounts, orders, payments and formal registration remain outside the agreed first version.

## Working constraints

Network/loopback checks and server/database startup require approved elevated execution here. Keep helper windows hidden. Read root AGENTS.md and relevant Next docs in node_modules/next/dist/docs before further Next changes.
