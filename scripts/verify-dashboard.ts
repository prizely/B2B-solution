import { config as loadEnv } from "dotenv";
import assert from "node:assert/strict";
import sharp from "sharp";
import type { Page } from "../src/payload-types";
import type { ContentPage, Locale } from "../src/content/model";
import type { ReferenceEditorValue } from "../src/content/reference/editing";
import { selectedMediaURL } from "../src/cms/media-url";
import { defaults } from "../src/content/fixtures";
import { normalize } from "../src/content/normalize";
import { renderReferenceMarkup } from "../src/content/reference/render";
import { SITE_SETTINGS_KEY, contentIntegrityMessages, preventSiteSettingsDeletion } from "../src/cms/content-integrity";
import { closePayload } from "./close-payload";

loadEnv({ path: ".env.local", quiet: true });
const localDatabase = (() => {
  try {
    const url = new URL(process.env.DATABASE_URL || "");
    return ["postgres:", "postgresql:"].includes(url.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  } catch { return false; }
})();
if (process.env.NODE_ENV === "production" || !localDatabase) {
  throw new Error("Dashboard verification requires the isolated local development database.");
}
// Verification must never apply schema changes or contact a configured SMTP host.
process.env.PAYLOAD_DB_PUSH = "false";
// Keep empty values present so payload.config's dotenv pass cannot restore a
// real SMTP destination from the user's environment file.
process.env.SMTP_HOST = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";
process.env.TEMPLATE_MODE = "false";
const { getPayload, ValidationError } = await import("payload");
const { default: config } = await import("../src/payload.config");
const payload = await getPayload({ config });
const tag = crypto.randomUUID(), slug = `dashboard-${tag}`;
let pageId: number | undefined;
let mediaId: number | undefined;
const settingsBefore = await payload.find({ collection: "site-settings", locale: "all", draft: true, limit: 10, overrideAccess: true });
assert.equal(settingsBefore.totalDocs, 1, "Seed the single existing settings record before verification.");
const settingsSnapshot = JSON.stringify(settingsBefore.docs);
const pageCountBefore = (await payload.count({ collection: "pages", overrideAccess: true })).totalDocs;

function clean(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
    .filter(([key]) => key !== "id").map(([key, item]) => [key, clean(item)]));
  return value;
}
const fixture = (locale: Locale) => {
  const page = defaults[locale].pages.find(item => item.slug === "home");
  assert.ok(page);
  return clean({ ...page, slug, title: `Dashboard verification ${locale}` }) as Record<string, unknown>;
};
const read = (locale: Locale, draft = true, overrideAccess = true) => {
  assert.ok(pageId);
  return payload.findByID({ collection: "pages", id: pageId, locale, draft, overrideAccess, fallbackLocale: false });
};
function editor(page: Page): ReferenceEditorValue {
  const value = page.referenceContent as ReferenceEditorValue | null;
  assert.equal(value?.version, 1);
  assert.ok(value.entries.length);
  return structuredClone(value);
}
const render = (page: Page, locale: Locale) => renderReferenceMarkup(
  normalize(page) as ContentPage, defaults[locale].settings, locale,
);
const fieldFailure = (field: string, message?: string) => (error: unknown) => {
  assert.ok(error instanceof ValidationError, "Expected native Payload field feedback.");
  assert.ok(error.data.errors.some(item => item.path === field && (!message || item.message === message)),
    `Expected a ${field} validation error.`);
  return true;
};

async function verifyTemplateAuthoring() {
  const draft = {collection: "pages", draft: true, fallbackLocale: false, overrideAccess: true} as const;
  for (const pageTemplate of ["illustrated", "article"] as const) {
    const created = await payload.create({...draft, locale: "zh-Hant", data: {
      pageTemplate, title: "企業合作", _status: "draft",
    }});
    try {
      assert.match(created.slug, /^page-[a-f0-9]{8}$/);
      for (const locale of ["zh-Hant", "en"] as const) {
        const translation = await payload.findByID({...draft, id: created.id, locale});
        assert.equal(translation._status, "draft");
        const content = editor(translation);
        assert.equal(content.entries.some(entry => entry.kind === "image"), pageTemplate === "illustrated");
        assert.equal(content.entries[0].value, locale === "en" ? "" : "企業合作");
      }
      await assert.rejects(payload.update({...draft, draft: false, locale: "zh-Hant", id: created.id,
        data: {_status: "published"}}), fieldFailure("title"));
      await assert.rejects(payload.create({...draft, locale: "en", data: {
        pageTemplate, title: "Another page", slug: created.slug, _status: "draft",
      }}), fieldFailure("slug", contentIntegrityMessages.slugExists));
    } finally {
      await payload.delete({collection: "pages", id: created.id, overrideAccess: true});
    }
  }
  console.log("PASS: both page layouts create private editable translations with unique addresses");
}

async function verifyOpportunity() {
  const [user] = (await payload.find({ collection: "users", limit: 1, depth: 0, overrideAccess: true })).docs;
  assert.ok(user, "Seed a local CMS user before verifying dashboard access.");
  const access = { collection: "opportunities", depth: 0, overrideAccess: false } as const;
  const staff = { ...access, user };
  const existing = await payload.create({ ...staff, data: {
    company: `Dashboard verification ${tag}`, segment: "business", solution: "licensing", stage: "discussion", owner: user.id,
  } });
  const { id } = existing;
  let removed = false;
  try {
    const denied = (error: unknown) => (error as {status?: number}).status === 403;
    await assert.rejects(payload.find({ ...access, where: { id: { equals: id } } }), denied);
    await assert.rejects(payload.findByID({ ...access, id }), denied);
    await assert.rejects(payload.update({ ...access, id, data: { stage: "won" } }), denied);
    await assert.rejects(payload.delete({ ...access, id }), denied);
    const read = () => payload.findByID({ ...staff, id });
    assert.equal((await read()).stage, "discussion");
    await assert.rejects(payload.update({ ...staff, id, data: { followup: "Send proposal" } }), fieldFailure("due"));
    await assert.rejects(payload.update({ ...staff, id, data: { due: "2030-03-01T00:00:00.000Z" } }), fieldFailure("followup"));
    await payload.update({ ...staff, id, data: { stage: "proposed", followup: "Send proposal", due: "2030-03-01T00:00:00.000Z" } });
    const proposed = await read();
    assert.equal(proposed.stage, "proposed");
    assert.equal(proposed.followup, "Send proposal");
    assert.equal(proposed.due, "2030-03-01T00:00:00.000Z");
    await payload.update({ ...staff, id, data: { followup: null, due: null } });
    assert.equal((await read()).due, null);
    await payload.delete({ ...staff, id });
    removed = true;
    assert.equal((await payload.count({ ...staff, where: { id: { equals: id } } })).totalDocs, 0);
    console.log("PASS: private opportunity CRUD, anonymous access denial and paired follow-up fields");
  } finally {
    if (!removed) await payload.delete({ collection: "opportunities", id, overrideAccess: true });
  }
}

try {
  await verifyOpportunity();
  await verifyTemplateAuthoring();
  const singletonField = payload.collections["site-settings"].config.fields.find(field =>
    "name" in field && field.name === "singletonKey");
  assert.ok(singletonField?.type === "text");
  assert.equal(singletonField.admin?.hidden, true, "The constant key must stay hidden in the dashboard.");
  assert.notEqual(singletonField.hidden, true, "Public settings queries must be able to filter by the constant key.");
  for (const locale of ["zh-Hant", "en"] as const) {
    const publicSettings = await payload.find({ collection: "site-settings", locale, draft: false,
      where: { singletonKey: { equals: SITE_SETTINGS_KEY } }, fallbackLocale: false,
      limit: 1, depth: 2, overrideAccess: false });
    assert.equal(publicSettings.totalDocs, 1);
    assert.equal(publicSettings.docs[0]._status, "published");
    assert.equal(publicSettings.docs[0].singletonKey, SITE_SETTINGS_KEY);
    assert.equal(typeof publicSettings.docs[0].brand, 'string');
  }
  const publicDraftSettings = await payload.find({ collection: "site-settings", draft: false,
    where: { and: [{ singletonKey: { equals: SITE_SETTINGS_KEY } }, { _status: { equals: "draft" } }] },
    limit: 1, overrideAccess: false });
  assert.equal(publicDraftSettings.totalDocs, 0);
  console.log("PASS: anonymous settings queries use the singleton key and retain published-only access");
  for (const draft of [true, false]) {
    await assert.rejects(payload.create({ collection: "site-settings", locale: "en", draft,
      data: { brand: "Must never be created", ui: {}, _status: draft ? "draft" : "published" } as never,
      overrideAccess: true }), fieldFailure("brand", contentIntegrityMessages.settingsExists));
  }
  assert.equal(payload.collections["site-settings"].config.disableDuplicate, true);
  assert.ok(payload.collections["site-settings"].config.hooks.beforeDelete.includes(preventSiteSettingsDeletion));
  // Never target the user's real settings with a delete request. Check denied
  // collection access on a nonexistent ID and run the installed unconditional guard.
  await assert.rejects(payload.delete({ collection: "site-settings", id: -1, overrideAccess: false }));
  assert.throws(() => preventSiteSettingsDeletion({} as never), new RegExp(contentIntegrityMessages.settingsDelete));
  console.log("PASS: singleton create protection and unconditional settings deletion guard");

  const created = await payload.create({ collection: "pages", locale: "zh-Hant", draft: true,
    data: { ...fixture("zh-Hant"), _status: "draft" } as never, overrideAccess: true });
  pageId = created.id;
  await payload.update({ collection: "pages", id: pageId, locale: "en", draft: true,
    data: { ...fixture("en"), _status: "draft" } as never, overrideAccess: true });
  await assert.rejects(payload.create({ collection: "pages", locale: "en", draft: true,
    data: { slug: `  ${slug.toUpperCase()}  `, title: "Duplicate draft" }, overrideAccess: true }),
  fieldFailure("slug", contentIntegrityMessages.slugExists));
  await assert.rejects(payload.update({ collection: "pages", id: pageId, locale: "en", draft: true,
    data: { slug: `${slug}-renamed` }, overrideAccess: true }),
  fieldFailure("slug", contentIntegrityMessages.slugImmutable));
  assert.equal((await payload.find({ collection: "pages", where: { id: { equals: pageId } }, overrideAccess: false })).totalDocs, 0);

  // Exercise database constraints using explicit sentinel IDs inside a transaction.
  // Every statement is rolled back; no real settings/page row is updated/deleted.
  type QueryResult = { rows: Record<string, unknown>[] };
  type Client = { query: (sql: string, values?: unknown[]) => Promise<QueryResult>; release: () => void };
  const pool = (payload.db as unknown as { pool: { connect: () => Promise<Client> } }).pool;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const sentinelID = -2147483000;
    const collision = await client.query("SELECT id FROM pages WHERE id=$1 UNION ALL SELECT id FROM site_settings WHERE id=$1", [sentinelID]);
    assert.equal(collision.rows.length, 0, "Reserved verification sentinel ID is already used.");
    const constraintFailure = async (sql: string, values: unknown[], code: string) => {
      await client.query("SAVEPOINT verification_constraint");
      try { await assert.rejects(client.query(sql, values), error => (error as { code?: string }).code === code); }
      finally { await client.query("ROLLBACK TO SAVEPOINT verification_constraint"); }
    };
    await constraintFailure("INSERT INTO site_settings(id,singleton_key) VALUES($1,$2)", [sentinelID, "site-settings"], "23505");
    await constraintFailure("INSERT INTO site_settings(id,singleton_key) VALUES($1,$2)", [sentinelID, "another-settings"], "23514");
    await constraintFailure("INSERT INTO site_settings(id,singleton_key) VALUES($1,NULL)", [sentinelID], "23502");
    await constraintFailure("INSERT INTO pages(id,slug) VALUES($1,$2)", [sentinelID, slug], "23505");
    await constraintFailure("INSERT INTO pages(id,slug) VALUES($1,$2)", [sentinelID, "Not A Canonical Address"], "23514");
  } finally { await client.query("ROLLBACK"); client.release(); }
  console.log("PASS: draft URL reservation, immutable addresses and PostgreSQL singleton/slug constraints");

  const englishDraft = await read("en"), chineseDraft = await read("zh-Hant");
  const chineseContent = editor(chineseDraft);
  assert.notDeepEqual(editor(englishDraft), chineseContent);
  await payload.update({ collection: "pages", id: pageId, locale: "en",
    data: { ...englishDraft, _status: "published" } as never, overrideAccess: true });
  const published = await read("en", false, false), baselineHTML = render(published, "en");
  assert.ok(!baselineHTML.includes("{{refedit:"));
  const originalSections = structuredClone(published.sections);
  const edited = editor(published), text = edited.entries.find(entry => entry.kind === "text"),
    image = edited.entries.find(entry => entry.kind === "image"), link = edited.entries.find(entry => entry.kind === "link");
  assert.ok(text && image && link, "The imported fixture must include text, image and link controls.");
  text.value = `Visible dashboard edit ${tag} <safe>`;
  const file = await sharp({create: {width: 8, height: 8, channels: 3, background: "#d9e7dd"}}).png().toBuffer();
  const upload = await payload.create({collection: "media", data: {alt: "Fixture media"},
    file: {data: file, name: `dashboard-${tag}.png`, size: file.length, mimetype: "image/png"}});
  mediaId = upload.id;
  image.value = await selectedMediaURL({id: mediaId}, id =>
    payload.findByID({collection: "media", id, depth: 0, overrideAccess: false}));
  assert.equal(image.value, upload.url);
  image.alt = `Dashboard image ${tag}`;
  link.value = `/en/${slug}#verified`;
  await payload.update({ collection: "pages", id: pageId, locale: "en", draft: true,
    data: { referenceContent: edited, _status: "draft" } as never, overrideAccess: true });
  const editedDraft = await read("en");
  assert.deepEqual(editedDraft.sections, originalSections, "Editing content must retain the layout markup.");
  assert.deepEqual(editor(await read("zh-Hant")), chineseContent, "English editing must preserve Chinese content.");
  assert.equal(render(await read("en", false, false), "en"), baselineHTML, "Unpublished edits must remain private.");
  const previewHTML = render(editedDraft, "en");
  assert.ok(previewHTML.includes(`Visible dashboard edit ${tag} &lt;safe&gt;`));
  assert.ok(previewHTML.includes(image.value));
  assert.ok(previewHTML.includes(link.value));
  assert.ok(previewHTML.includes(image.alt));
  const unsafe = structuredClone(edited);
  unsafe.entries.find(entry => entry.key === link.key)!.value = "javascript:alert(1)";
  await assert.rejects(payload.update({ collection: "pages", id: pageId, locale: "en", draft: true,
    data: { referenceContent: unsafe } as never, overrideAccess: true }), fieldFailure("referenceContent"));
  const missing = structuredClone(edited);
  missing.entries.shift();
  await assert.rejects(payload.update({ collection: "pages", id: pageId, locale: "en", draft: true,
    data: { referenceContent: missing } as never, overrideAccess: true }), fieldFailure("referenceContent"));
  await payload.update({ collection: "pages", id: pageId, locale: "en", draft: true,
    data: { description: "Metadata-only save must preserve visible edits" }, overrideAccess: true });
  assert.deepEqual(editor(await read("en")), edited);
  const ready = await read("en");
  // Clients can publish edited fields without resending the stored template sections.
  await payload.update({ collection: "pages", id: pageId, locale: "en", depth: 0,
    data: { title: ready.title, slug: ready.slug, description: ready.description,
      referenceContent: ready.referenceContent, _status: "published" }, overrideAccess: true });
  assert.equal(render(await read("en", false, false), "en"), previewHTML);
  assert.deepEqual(editor(await read("zh-Hant", false, false)), chineseContent);
  await assert.rejects(payload.create({ collection: "pages", locale: "en", draft: true,
    data: { slug, title: "Duplicate published address" }, overrideAccess: true }),
  fieldFailure("slug", contentIntegrityMessages.slugExists));
  await assert.rejects(payload.update({ collection: "pages", id: pageId, locale: "en",
    data: { slug: `${slug}-renamed`, _status: "published" }, overrideAccess: true }),
  fieldFailure("slug", contentIntegrityMessages.slugImmutable));
  const versions = await payload.findVersions({ collection: "pages", where: { parent: { equals: pageId } },
    sort: "-createdAt", limit: 1, overrideAccess: true });
  assert.ok(versions.docs[0]);
  const restorableVersionID = String(versions.docs[0].id);
  const laterEdit = structuredClone(edited);
  laterEdit.entries.find(entry => entry.key === text.key)!.value = `Later draft ${tag}`;
  await payload.update({ collection: "pages", id: pageId, locale: "en", draft: true,
    data: { referenceContent: laterEdit, _status: "draft" } as never, overrideAccess: true });
  assert.notEqual(render(await read("en"), "en"), previewHTML);
  // Payload validates restored localized documents using its default locale,
  // even when the response locale is English. Exercise that actual API path.
  await payload.restoreVersion({ collection: "pages", id: restorableVersionID, locale: "en", overrideAccess: true });
  assert.equal(render(await read("en", false, false), "en"), previewHTML);
  assert.deepEqual(editor(await read("zh-Hant", false, false)), chineseContent);
  assert.equal((await read("en")).slug, slug);
  console.log("PASS: actual reference draft saves, publication, locale isolation, field validation and version restoration");
} finally {
  if (pageId) await payload.delete({ collection: "pages", id: pageId, overrideAccess: true });
  if (mediaId) await payload.delete({ collection: "media", id: mediaId, overrideAccess: true });
  try {
    const settingsAfter = await payload.find({ collection: "site-settings", locale: "all", draft: true, limit: 10, overrideAccess: true });
    assert.equal(JSON.stringify(settingsAfter.docs), settingsSnapshot, "Existing settings must be unchanged.");
    assert.equal((await payload.count({ collection: "pages", overrideAccess: true })).totalDocs, pageCountBefore);
  } finally { await closePayload(payload); }
}
console.log("PASS: temporary fixtures removed; original settings and page count preserved");
process.exit(0);
