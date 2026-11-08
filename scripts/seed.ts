import { getPayload, type Where } from "payload";
import config from "../src/payload.config";
import { defaults } from "../src/content/fixtures";
import { collections } from "../src/content/model";
import { closePayload } from "./close-payload";
const payload = await getPayload({ config });
function clean(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "id")
        .map(([key, v]) => [key, clean(v)]),
    );
  return value;
}
const admin = await payload.count({
  collection: "users",
  overrideAccess: true,
});
if (!admin.totalDocs) {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD)
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env.local");
  await payload.create({
    collection: "users",
    data: {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    },
    overrideAccess: true,
  });
  console.log(
    "Initial administrator created. Credentials are in your untracked environment file.",
  );
}
const published =
  process.argv.includes("--publish-demo") &&
  process.env.NODE_ENV !== "production";
for (const collection of ["site-settings", "pages", ...collections] as const) {
  const zh =
    collection === "site-settings"
      ? [defaults["zh-Hant"].settings]
      : collection === "pages"
        ? defaults["zh-Hant"].pages
        : defaults["zh-Hant"][collection];
  const en =
    collection === "site-settings"
      ? [defaults.en.settings]
      : collection === "pages"
        ? defaults.en.pages
        : defaults.en[collection];
  for (let index = 0; index < zh.length; index++) {
    const raw = zh[index];
    const where: Where =
      collection === "site-settings"
        ? {}
        : { slug: { equals: (raw as { slug: string }).slug } };
    const exists = await payload.find({
      collection,
      where,
      limit: 1,
      overrideAccess: true,
      draft: true,
    });
    if (exists.docs.length) {
      if (published) {
        const latest = await payload.findByID({
          collection,
          id: exists.docs[0].id,
          locale: "en",
          draft: true,
          overrideAccess: true,
        });
        await payload.update({
          collection,
          id: latest.id,
          locale: "en",
          data: { ...latest, _status: "published" } as never,
          overrideAccess: true,
        });
      }
      continue;
    }
    const data = clean(raw) as Record<string, unknown>;
    const doc = await payload.create({
      collection,
      locale: "zh-Hant",
      data: { ...data, _status: "draft" } as never,
      draft: true,
      overrideAccess: true,
    });
    await payload.update({
      collection,
      id: doc.id,
      locale: "en",
      data: { ...(clean(en[index]) as object), _status: "draft" } as never,
      draft: true,
      overrideAccess: true,
    });
    if (published) {
      const latest = await payload.findByID({
        collection,
        id: doc.id,
        locale: "en",
        draft: true,
        overrideAccess: true,
      });
      await payload.update({
        collection,
        id: doc.id,
        locale: "en",
        data: { ...latest, _status: "published" } as never,
        overrideAccess: true,
      });
    }
  }
}
for (const slug of [
  "schools",
  "independent",
  "workshop",
  "competition",
  "updates",
  "stories",
]) {
  const existing = (
    await payload.find({
      collection: "categories",
      where: { slug: { equals: slug } },
      limit: 1,
      locale: "all",
    })
  ).docs[0];
  if (existing) {
    for (const locale of ["zh-Hant", "en"] as const)
      if (
        (existing.title as unknown as Record<string, string>)[locale] === slug
      )
        await payload.update({
          collection: "categories",
          id: existing.id,
          locale,
          data: {
            title:
              defaults[locale].categories.find((c) => c.slug === slug)?.title ||
              slug,
          },
        });
    continue;
  }
  const doc = await payload.create({
    collection: "categories",
    data: {
      slug,
      title:
        defaults["zh-Hant"].categories.find((c) => c.slug === slug)?.title ||
        slug,
    },
    locale: "zh-Hant",
  });
  await payload.update({
    collection: "categories",
    id: doc.id,
    data: {
      title: defaults.en.categories.find((c) => c.slug === slug)?.title || slug,
    },
    locale: "en",
  });
}
console.log(
  "Bilingual sample content seeded as " +
    (published
      ? "published local demo content."
      : "drafts. No live content was overwritten."),
);
await closePayload(payload);
process.exit(0);
