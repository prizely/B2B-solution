import { config as env } from "dotenv";
env({ path: ".env.local", quiet: true });
env({ quiet: true });
import { getPayload } from "payload";
import config from "../src/payload.config";
import { closePayload } from "./close-payload";
const payload = await getPayload({ config });
let running = true;
process.on("SIGTERM", () => {
  running = false;
});
process.on("SIGINT", () => {
  running = false;
});
while (running) {
  try {
    await payload.jobs.run({ limit: 10 });
  } catch {
    console.error("Notification worker failed; retrying on next cycle");
  }
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
await closePayload(payload);
process.exit(0);
