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

test("synthetic SAPR browser proof confirms the enrolled store before waiting for durable readback", () => {
  const handler = runner.indexOf("const saprReview=async dialog=>");
  const listener = runner.indexOf("page.on('dialog',saprReview);", handler);
  const upload = runner.indexOf("setInputFiles({name:'synthetic-sapr.xlsx'", listener);
  const awaitedReview = runner.indexOf("const reviewMatched=await Promise.race([saprReviewObserved", upload);
  const matched = runner.indexOf("assert.equal(reviewMatched,true", awaitedReview);
  const accepted = runner.indexOf("assert.equal(saprReviewCount,1", matched);
  const failClosed = runner.indexOf("assert.equal(saprReviewUnexpected,false", accepted);
  const readback = runner.indexOf("await page.waitForFunction(reportEndDate=>", failClosed);
  const cleanup = runner.indexOf("page.off('dialog',saprReview);", readback);
  assert.ok(handler >= 0 && listener > handler && upload > listener && awaitedReview > upload && matched > awaitedReview && accepted > matched && failClosed > accepted && readback > failClosed && cleanup > readback,
    "the runner must await the exact synthetic SAPR confirmation and reject unexpected prompts before readback");
  const flow = runner.slice(handler, cleanup);
  assert.match(flow, /dialog\.type\(\)==='confirm'/);
  assert.match(flow, /Review SAPR import: synthetic-sapr\.xlsx/);
  assert.match(flow, /message\.includes\(STORE_NAME\)/);
  assert.match(flow, /message\.includes\('\('\+STORE_CODE\+'\)'\)/);
  assert.match(flow, /await dialog\.accept\(\)/);
  assert.match(flow, /saprReviewUnexpected=true;await dialog\.dismiss\(\)/);
  assert.match(flow, /resolveSaprReview\(true\)/);
  assert.match(flow, /resolveSaprReview\(false\)/);
  assert.match(flow, /setTimeout\(\(\)=>resolve\(false\),10000\)/);
  assert.match(flow, /assert\.equal\(saprReviewUnexpected,false/);
});
