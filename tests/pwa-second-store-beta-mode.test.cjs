"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const runner = fs.readFileSync(path.join(__dirname, "..", "scripts", "smoke_pwa_restart.mjs"), "utf8");
const launch = runner.slice(runner.indexOf("const child=spawn"));
const environment = launch.match(/env:(\{[\s\S]*?\}),stdio:/)?.[1];

test("second-store run inherits the published update-and-rollback mode", () => {
  assert.ok(environment, "the production second-store child launch must expose its environment");
  const expression = environment.replace("...process.env", "...parentEnv");
  const childFor = PWA_BETA => vm.runInNewContext(`(${expression})`, {
    parentEnv: { PWA_BETA, PWA_RECOVERY: "1", PWA_SAPR: "1", PROOF_MODE: "exact-main" }
  });
  const child = childFor("1");

  assert.equal(child.PWA_SECOND_STORE, "1");
  assert.equal(child.PWA_RECOVERY, "0", "recovery remains a separate first-store proof");
  assert.equal(child.PWA_BETA, "1", "the independent store must execute the published update and rollback proof");
  assert.equal(child.PWA_SAPR, "1");
  assert.equal(child.PROOF_MODE, "exact-main");
  assert.equal(childFor("0").PWA_BETA, "0", "pull-request baseline runs remain bounded without a Beta update");
});
