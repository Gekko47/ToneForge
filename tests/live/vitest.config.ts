/** Used only by `scripts/measure-live.mjs`. It has no test setup, so `fetch` is real. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export default defineConfig({
  root,
  test: { environment: "node", include: ["tests/live/measure.live.ts"], testTimeout: 60_000 },
  resolve: {
    alias: { "@": path.join(root, "src"), "@tests": path.join(root, "tests") },
  },
});
