import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const viteConfig = readFileSync(
  resolve(__dirname, "../../vite.config.ts"),
  "utf-8",
);

describe("vite proxy config", () => {
  it("proxies /ws to http:// not ws:// target", () => {
    expect(viteConfig).toContain('"http://localhost:3001"');
    expect(viteConfig).not.toContain('"ws://localhost:3001"');
  });
});
