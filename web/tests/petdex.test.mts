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
const { petdexRows, petdexStateRow, petdexSheetRow } = await import(`data:text/javascript;base64,${Buffer.from(entry.code).toString("base64")}`);

test("Petdex atlas rows map bot activity onto the documented states", () => {
  assert.equal(petdexRows(1536, 1872), 9);
  assert.equal(petdexRows(1536, 2288), 11, "Boba and Nukey: labelled version 1, drawn with 11 rows");
  for (const [width, height] of [[1536, 2000], [1537, 2288], [768, 2288]]) assert.throws(() => petdexRows(width, height), /Unknown Petdex sheet layout/);
  assert.deepEqual(["idle", "happy", "orbit", "failed", "waiting", "working", "thinking"].map(petdexSheetRow), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(petdexStateRow("idle"), 0);
  assert.equal(petdexStateRow("working"), 7);
  assert.equal(petdexStateRow("waiting"), 6);
  assert.equal(petdexStateRow("happy"), 3);
  assert.equal(petdexStateRow("failed"), 5);
  assert.equal(petdexStateRow("thinking"), 8);
});
