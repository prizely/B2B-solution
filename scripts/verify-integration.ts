import { config as loadEnv } from "dotenv";
import assert from "node:assert/strict";
import net from "node:net";
import sharp from "sharp";
import { closePayload } from "./close-payload";
loadEnv({ path: ".env.local", quiet: true });
if (
  process.env.NODE_ENV === "production" ||
  !/^postgres(?:ql)?:\/\/[^/]+@(127\.0\.0\.1|localhost):/.test(
    process.env.DATABASE_URL || "",
  )
)
  throw new Error(
    "Integration verification requires the isolated local development database.",
  );
const received: string[] = [];
const smtp = net.createServer((socket) => {
  socket.write("220 localhost test SMTP\r\n");
  let pending = "",
    inData = false,
    message = "";
  socket.on("data", (chunk) => {
    pending += chunk.toString();
    let end;
    while ((end = pending.indexOf("\r\n")) >= 0) {
      const line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (inData) {
        if (line === ".") {
          received.push(message);
          message = "";
          inData = false;
          socket.write("250 accepted\r\n");
        } else message += line + "\n";
      } else if (/^EHLO|^HELO/i.test(line)) socket.write("250 localhost\r\n");
      else if (/^DATA/i.test(line)) {
        inData = true;
        socket.write("354 send data\r\n");
      } else if (/^QUIT/i.test(line)) {
        socket.end("221 bye\r\n");
      } else socket.write("250 OK\r\n");
    }
  });
});
await new Promise<void>((resolve) => smtp.listen(0, "127.0.0.1", resolve));
process.env.SMTP_HOST = "127.0.0.1";
process.env.SMTP_PORT = String((smtp.address() as net.AddressInfo).port);
process.env.SMTP_FROM = "website@local.invalid";
process.env.NOTIFICATION_EMAIL = "admin@local.invalid";
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
process.env.TEMPLATE_MODE = "false";
const { getPayload } = await import("payload"),
  { default: config } = await import("../src/payload.config"),
  { POST } = await import("../src/app/(frontend)/api/contact/route");
const payload = await getPayload({ config }),
  tag = crypto.randomUUID(),
  base =
    process.env.SERVER_URL ||
    process.env.NEXT_PUBLIC_SERVER_URL ||
    "http://localhost:3000",
  email = `integration-${tag}@example.invalid`;
// Isolate this verifier from notification jobs created by another local session.
const queueName = `integration-${tag}`;
const originalQueue = payload.jobs.queue.bind(payload.jobs);
payload.jobs.queue = ((options) =>
  originalQueue({ ...options, queue: queueName })) as typeof payload.jobs.queue;
let draftId: number | undefined, mediaId: number | undefined;
const submit = (extra: Record<string, unknown> = {}, origin = base) =>
  POST(
    new Request(`${base}/api/contact`, {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        submissionId: tag,
        name: "Integration Test",
        organisation: "Example School",
        email,
        message: "Private inquiry test body",
        source: "/en/contact",
        locale: "en",
        consent: true,
        ...extra,
      }),
    }),
  );
try {
  const draft = await payload.create({
    collection: "solutions",
    locale: "zh-Hant",
    data: { slug: `integration-${tag}`, title: "整合測試", _status: "draft" },
    draft: true,
    overrideAccess: true,
  });
  draftId = draft.id;
  assert.equal(
    (
      await payload.find({
        collection: "solutions",
        where: { id: { equals: draft.id } },
        overrideAccess: false,
      })
    ).totalDocs,
    0,
  );
  await assert.rejects(
    payload.update({
      collection: "solutions",
      id: draft.id,
      locale: "zh-Hant",
      data: { title: "整合測試", _status: "published" },
      overrideAccess: true,
    }),
    /both Traditional Chinese and English/,
  );
  await payload.update({
    collection: "solutions",
    id: draft.id,
    locale: "en",
    data: { title: "Integration test", _status: "draft" },
    draft: true,
    overrideAccess: true,
  });
  await payload.update({
    collection: "solutions",
    id: draft.id,
    locale: "en",
    data: { title: "Integration test", _status: "published" },
    overrideAccess: true,
  });
  assert.equal(
    (
      await payload.findByID({
        collection: "solutions",
        id: draft.id,
        locale: "en",
        overrideAccess: false,
      })
    ).title,
    "Integration test",
  );
  assert.equal(
    (
      await payload.findByID({
        collection: "solutions",
        id: draft.id,
        locale: "zh-Hant",
        overrideAccess: false,
      })
    ).title,
    "整合測試",
  );
  console.log(
    "PASS: bilingual validation, publication and anonymous draft isolation",
  );
  assert.equal((await submit({}, "https://untrusted.invalid")).status, 403);
  assert.equal((await submit({ consent: false })).status, 400);
  assert.equal((await submit()).status, 201);
  assert.equal((await submit()).status, 200);
  assert.equal((await submit({ message: "Changed message" })).status, 409);
  await assert.rejects(
    payload.find({ collection: "inquiries", overrideAccess: false }),
  );
  const inquiry = (
    await payload.find({
      collection: "inquiries",
      where: { submissionId: { equals: tag } },
      overrideAccess: true,
    })
  ).docs[0];
  assert.ok(inquiry);
  await payload.jobs.run({ limit: 10, queue: queueName });
  assert.equal(received.length, 1);
  assert.ok(!received[0].includes("Private inquiry test body"));
  assert.equal(
    (
      await payload.findByID({
        collection: "inquiries",
        id: inquiry.id,
        overrideAccess: true,
      })
    ).notificationStatus,
    "sent",
  );
  console.log(
    "PASS: inquiry storage, private access, idempotency, queue and local SMTP delivery",
  );
  await new Promise<void>((resolve) => smtp.close(() => resolve()));
  const second = crypto.randomUUID();
  assert.equal((await submit({ submissionId: second })).status, 201);
  await payload.jobs.run({ limit: 10, queue: queueName });
  const failed = (
    await payload.find({
      collection: "inquiries",
      where: { submissionId: { equals: second } },
      overrideAccess: true,
    })
  ).docs[0];
  assert.equal(failed.notificationStatus, "failed");
  assert.ok(failed.message);
  console.log(
    "PASS: SMTP failure keeps inquiry and records notification failure",
  );
  const hooks = payload.collections.inquiries.config.hooks.afterChange;
  hooks.push(async ({ doc }) => {
    if (doc.name === "ROLLBACK-TEST")
      throw new Error("Intentional transactional failure");
    return doc;
  });
  const rollback = crypto.randomUUID();
  assert.equal(
    (await submit({ submissionId: rollback, name: "ROLLBACK-TEST" })).status,
    503,
  );
  hooks.pop();
  assert.equal(
    (
      await payload.count({
        collection: "inquiries",
        where: { submissionId: { equals: rollback } },
        overrideAccess: true,
      })
    ).totalDocs,
    0,
  );
  console.log("PASS: inquiry and queued notification roll back together");
  const data = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#e7e7e1" },
  })
    .png()
    .toBuffer();
  const image = await payload.create({
    collection: "media",
    data: { alt: "Integration image" },
    file: {
      data,
      mimetype: "image/png",
      name: `integration-${tag}.png`,
      size: data.length,
    },
    overrideAccess: true,
  });
  mediaId = image.id;
  assert.ok(image.url);
  assert.ok(image.width === 8);
  console.log("PASS: image upload and persisted media metadata");
} finally {
  if (smtp.listening)
    await new Promise<void>((resolve) => smtp.close(() => resolve()));
  const inquiries = await payload.find({
    collection: "inquiries",
    where: { email: { equals: email } },
    limit: 100,
    overrideAccess: true,
  });
  const ids = inquiries.docs.map((d) => String(d.id));
  const jobs = await payload.find({
    collection: "payload-jobs",
    limit: 1000,
    overrideAccess: true,
  });
  for (const job of jobs.docs)
    if (ids.includes(String((job.input as { inquiryId?: string })?.inquiryId)))
      await payload.delete({
        collection: "payload-jobs",
        id: job.id,
        overrideAccess: true,
      });
  for (const doc of inquiries.docs)
    await payload.delete({
      collection: "inquiries",
      id: doc.id,
      overrideAccess: true,
    });
  if (draftId)
    await payload.delete({
      collection: "solutions",
      id: draftId,
      overrideAccess: true,
    });
  if (mediaId)
    await payload.delete({
      collection: "media",
      id: mediaId,
      overrideAccess: true,
    });
  await closePayload(payload);
}
// This is intentionally outside finally: failed assertions must exit nonzero.
process.exit(0);
