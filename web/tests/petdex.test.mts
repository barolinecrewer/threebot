import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOnce, entryChunk } from "./support.mts";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const bundle = await buildOnce({
  configFile: false,
  logLevel: "silent",
  plugins: [{
    name: "petdex-test-entry",
    resolveId: id => id.endsWith("virtual:petdex-test") ? "\0petdex-test" : undefined,
    load: id => id === "\0petdex-test" ? `export * from ${JSON.stringify(`${src}lib/petdex.ts`)};` : undefined,
  }],
  ssr: { noExternal: true },
  build: { ssr: "virtual:petdex-test", write: false },
});
const entry = entryChunk(bundle);
assert.ok(entry, "test bundle has an entry point");
const { petdexRows, petdexStateRow } = await import(`data:text/javascript;base64,${Buffer.from(entry.code).toString("base64")}`);

test("Petdex atlas rows map bot activity onto the documented states", () => {
  assert.equal(petdexRows(1), 9);
  assert.equal(petdexRows(2), 11);
  assert.equal(petdexStateRow("idle"), 0);
  assert.equal(petdexStateRow("working"), 7);
  assert.equal(petdexStateRow("waiting"), 6);
  assert.equal(petdexStateRow("happy"), 3);
  assert.equal(petdexStateRow("failed"), 5);
  assert.equal(petdexStateRow("thinking"), 8);
});
