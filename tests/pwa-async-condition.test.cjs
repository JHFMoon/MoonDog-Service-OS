"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const script = fs.readFileSync(path.join(__dirname, "..", "scripts", "smoke_pwa_restart.mjs"), "utf8");
const start = script.indexOf("async function waitForAsyncCondition(");
const end = script.indexOf("\nconst snapshot=", start);
assert.ok(start >= 0 && end > start, "production browser proof async poller exists");

function loadPoller() {
  const context = vm.createContext({});
  vm.runInContext(`${script.slice(start, end)}\nthis.waitForAsyncCondition = waitForAsyncCondition;`, context);
  return context.waitForAsyncCondition;
}

test("browser proof retries a transient OPFS NotReadableError while polling a durable marker", async () => {
  const poll = loadPoller();
  let reads = 0;
  const page = {
    async evaluate() {
      reads += 1;
      if (reads === 1) throw new Error("page.evaluate: NotReadableError: synthetic file read was temporarily unavailable");
      return true;
    },
    async waitForTimeout() {}
  };

  await poll(page, () => true, null, { timeout: 100, polling: 0 });
  assert.equal(reads, 2, "the marker must be read successfully after the transient failure");
});

test("browser proof still fails on non-readable predicate errors", async () => {
  const poll = loadPoller();
  const page = {
    async evaluate() { throw new Error("Synthetic predicate failure"); },
    async waitForTimeout() {}
  };

  await assert.rejects(poll(page, () => true, null, { timeout: 100, polling: 0 }), /Synthetic predicate failure/);
});

test("browser proof fails closed when OPFS stays unreadable through the deadline", async () => {
  const poll = loadPoller();
  const page = {
    async evaluate() { throw new Error("NotReadableError: synthetic read remains unavailable"); },
    async waitForTimeout() {}
  };

  await assert.rejects(poll(page, () => true, null, { timeout: 0, polling: 0 }), /Async browser condition timed out/);
});
