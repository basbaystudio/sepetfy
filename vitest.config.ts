import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" yalnızca Next.js içinde anlamlı; testte boş modül
      "server-only": fileURLToPath(new URL("./tests/yardimci/bos.ts", import.meta.url)),
    },
  },
  test: { fileParallelism: false },
});
