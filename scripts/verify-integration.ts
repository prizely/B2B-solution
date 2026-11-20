import { config as loadEnv } from "dotenv";
import assert from "node:assert/strict";
import net from "node:net";
import { createRequire } from "node:module";
import { mock } from "node:test";
import sharp from "sharp";
import { closePayload } from "./close-payload";
loadEnv({ path: ".env.local", quiet: true });
const localDatabase = (() => {
  try {
    const url = new URL(process.env.DATABASE_URL || "");
    return ["postgres:", "postgresql:"].includes(url.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  } catch { return false; }
})();
if (
  process.env.NODE_ENV === "production" ||
  !localDatabase
)
  throw new Error(
    "Integration verification requires the isolated local development database.",
  );
const received: string[] = [];
let rejectDelivery = false, rejectedDeliveries = 0;
const smtp = net.createServer((socket) => {
  socket.on("error", () => {});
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
          if (rejectDelivery) rejectedDeliveries++;
          else received.push(message);
          message = "";
          inData = false;
          socket.write(rejectDelivery ? "550 Intentional verification failure\r\n" : "250 accepted\r\n");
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
process.env.PAYLOAD_DB_PUSH = "false";
// This in-process test has no HTTP cookies. The website-events HTTP verifier
// exercises the real preview cookie and checks that inquiries are simulated.
const nextHeaders = createRequire(import.meta.url)("next/headers");
mock.method(nextHeaders, "draftMode", async () => ({ isEnabled: false }));
const { getPayload, ValidationError } = await import("payload"),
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
const isolatedQueue = ((options) =>
  originalQueue({ ...options, queue: queueName })) as typeof payload.jobs.queue;
payload.jobs.queue = isolatedQueue;
let draftId: number | undefined, mediaId: number | undefined;
const ownJobs = () => payload.find({
  collection: "payload-jobs", where: { queue: { equals: queueName } },
  limit: 100, overrideAccess: true,
});
const inquiryByID = (id: number) => payload.findByID({
  collection: "inquiries", id, overrideAccess: true,
});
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
    (error: unknown) => error instanceof ValidationError &&
      error.data.errors.some(field => field.path === "title" && /English|英文/.test(field.message)),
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
  rejectDelivery = true;
  const second = crypto.randomUUID();
  assert.equal((await submit({ submissionId: second })).status, 201);
  const retryInquiry = (
    await payload.find({
      collection: "inquiries",
      where: { submissionId: { equals: second } },
      overrideAccess: true,
    })
  ).docs[0];
  const failedJob = (await ownJobs()).docs.find(job =>
    String((job.input as { inquiryId?: string })?.inquiryId) === String(retryInquiry.id));
  assert.ok(failedJob);
  // runByID intentionally bypasses the backoff clock only for our isolated job.
  // The task and Payload retry bookkeeping still run normally on every attempt.
  for (let attempt = 1; attempt <= 4; attempt++) {
    await payload.jobs.runByID({ id: failedJob.id, silent: true });
    const current = await inquiryByID(retryInquiry.id);
    assert.equal(current.notificationStatus, attempt === 4 ? "failed" : "retrying");
    assert.equal(current.retryNotification, false);
    assert.ok(current.notificationError?.includes("Email delivery failed"));
    assert.equal(current.message, "Private inquiry test body");
  }
  assert.equal(rejectedDeliveries, 4);
  const exhaustedJob = await payload.findByID({
    collection: "payload-jobs", id: failedJob.id, overrideAccess: true,
  });
  assert.equal(exhaustedJob.totalTried, 4);
  assert.equal(exhaustedJob.hasError, true);
  console.log(
    "PASS: SMTP failures remain retrying until all four attempts are exhausted",
  );
  await payload.update({ collection: "inquiries", id: retryInquiry.id,
    data: { notes: "Saved before retry", status: "in-progress" }, overrideAccess: true });
  const jobsBeforeRetry = (await ownJobs()).totalDocs;
  payload.jobs.queue = (async () => { throw new Error("Intentional retry queue failure"); }) as typeof payload.jobs.queue;
  try {
    await assert.rejects(payload.update({ collection: "inquiries", id: retryInquiry.id,
      data: { retryNotification: true, notes: "Must roll back" }, overrideAccess: true }),
    /Intentional retry queue failure/);
  } finally { payload.jobs.queue = isolatedQueue; }
  const afterRollback = await inquiryByID(retryInquiry.id);
  assert.equal(afterRollback.notificationStatus, "failed");
  assert.equal(afterRollback.notes, "Saved before retry");
  assert.equal(afterRollback.status, "in-progress");
  assert.equal((await ownJobs()).totalDocs, jobsBeforeRetry);
  await Promise.all([1, 2].map(() => payload.update({ collection: "inquiries", id: retryInquiry.id,
    data: { retryNotification: true, notes: "Retried by administrator" }, overrideAccess: true })));
  const pending = await inquiryByID(retryInquiry.id);
  assert.equal(pending.notificationStatus, "pending");
  assert.equal(pending.notificationError, null);
  assert.equal(pending.retryNotification, false);
  assert.equal(pending.notes, "Retried by administrator");
  assert.equal(pending.status, "in-progress");
  assert.equal((await ownJobs()).totalDocs, jobsBeforeRetry + 1);
  await payload.update({ collection: "inquiries", id: retryInquiry.id,
    data: { retryNotification: true, notes: "Notes saved while pending" }, overrideAccess: true });
  assert.equal((await ownJobs()).totalDocs, jobsBeforeRetry + 1);
  assert.equal((await inquiryByID(retryInquiry.id)).retryNotification, false);
  rejectDelivery = false;
  await payload.jobs.run({ limit: 10, queue: queueName, silent: true });
  const delivered = await inquiryByID(retryInquiry.id);
  assert.equal(delivered.notificationStatus, "sent");
  assert.equal(delivered.notificationError, null);
  assert.equal(delivered.notes, "Notes saved while pending");
  assert.equal(received.length, 2);
  const jobsBeforeSentRetry = (await ownJobs()).totalDocs;
  await payload.update({ collection: "inquiries", id: retryInquiry.id,
    data: { retryNotification: true, notes: "Notes saved after delivery" }, overrideAccess: true });
  assert.equal((await ownJobs()).totalDocs, jobsBeforeSentRetry);
  assert.equal((await inquiryByID(retryInquiry.id)).retryNotification, false);
  // A legacy queued job for an already delivered inquiry must also be harmless.
  const staleJob = await payload.jobs.queue({ task: "notify-inquiry", input: { inquiryId: String(retryInquiry.id) } });
  await payload.jobs.runByID({ id: staleJob.id, silent: true });
  assert.equal(received.length, 2);
  assert.equal((await inquiryByID(retryInquiry.id)).notes, "Notes saved after delivery");
  console.log("PASS: failed retry is atomic, queues once, preserves notes, and sent retries never resend");
  const hooks = payload.collections.inquiries.config.hooks.afterChange;
  hooks.push(async ({ doc }) => {
    if (doc.name === "ROLLBACK-TEST")
      throw new Error("Intentional transactional failure");
    return doc;
  });
  const rollback = crypto.randomUUID(), jobsBeforeRollback = (await ownJobs()).totalDocs;
  try {
    assert.equal(
      (await submit({ submissionId: rollback, name: "ROLLBACK-TEST" })).status,
      503,
    );
  } finally { hooks.pop(); }
  assert.equal((await ownJobs()).totalDocs, jobsBeforeRollback);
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
  payload.jobs.queue = originalQueue;
  if (smtp.listening)
    await new Promise<void>((resolve) => smtp.close(() => resolve()));
  const inquiries = await payload.find({
    collection: "inquiries",
    where: { email: { equals: email } },
    limit: 100,
    overrideAccess: true,
  });
  const jobs = await ownJobs();
  for (const job of jobs.docs)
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
