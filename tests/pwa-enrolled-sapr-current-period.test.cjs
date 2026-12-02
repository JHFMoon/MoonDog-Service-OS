"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const proof = fs.readFileSync(
  path.join(__dirname, "helpers", "pwa_enrolled_public_proof.mjs"),
  "utf8"
);

test("enrolled public SAPR fixture follows the published app's current coverage period", () => {
  assert.ok(/requiredSaprPeriod\(/.test(proof),
    "the enrolled proof must use the shared validated current-period adapter");
  assert.ok(/__moondogTrendCoverage\?\.currentMonthWindow\?\.\(\)/.test(proof),
    "the fixture period must come from the production app's current SAPR window");
  assert.ok(/snapshots\?\.\[reportEndDate\]/.test(proof) && /reportEndDate:saprPeriod\?\.endDate/.test(proof),
    "durable readback must use the same dynamically selected report date");
  assert.ok(!/2026-11-19|11\/01\/2026|11\/19\/2026/.test(proof),
    "an old fixed report date cannot make a current-month operational source stale");
});
