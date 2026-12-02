"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const runner = fs.readFileSync(path.join(__dirname, "..", "scripts", "smoke_pwa_restart.mjs"), "utf8");
const start = runner.indexOf("function secondStoreProofEnvironment(");
const end = runner.indexOf("\nasync function waitForAsyncCondition", start + 1);
assert.ok(start >= 0 && end > start, "the production second-store environment helper must exist");
const helper = runner.slice(start, end);

test("second-store run exercises recovery and inherits published update-and-rollback mode", () => {
  assert.match(runner, /env:secondStoreProofEnvironment\(process\.env\)/,
    "the production second-store child launch must use the tested environment helper");
  const context = vm.createContext({});
  vm.runInContext(helper + "\nthis.buildEnvironment=secondStoreProofEnvironment;", context);
  const childFor = (PWA_BETA, PWA_RECOVERY) => context.buildEnvironment({
    PWA_BETA, PWA_RECOVERY, PWA_SAPR: "1", PWA_ADVANCED_RECOVERY: "0", PROOF_MODE: "exact-main"
  });
  const child = childFor("1", "0");

  assert.equal(child.PWA_SECOND_STORE, "1");
  assert.equal(child.PWA_RECOVERY, "1", "the independent Workspace must run backup and restore proofs");
  assert.equal(child.PWA_BETA, "1", "the independent store must execute the published update and rollback proof");
  assert.equal(child.PWA_SAPR, "1");
  assert.equal(child.PWA_ADVANCED_RECOVERY, "0");
  assert.equal(child.PROOF_MODE, "exact-main");
  const pullRequest = childFor("0", "0");
  assert.equal(pullRequest.PWA_BETA, "0", "pull-request baseline runs remain bounded without a Beta update");
  assert.equal(pullRequest.PWA_RECOVERY, "1", "pull-request runs still verify both independent backups");
});
