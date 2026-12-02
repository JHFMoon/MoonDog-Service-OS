"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const readSource = require("./helpers/read-source.cjs");
const path = require("node:path");
const vm = require("node:vm");

const app = readSource(path.join(__dirname, "..", "assets", "app.js"));
const importStart = app.indexOf("  async function importCdkRepairOrdersDocxUnlocked(");
const importEnd = app.indexOf("\n  function parseTechnicianVideoPlaybook", importStart);
assert.ok(importStart >= 0 && importEnd > importStart, "production CDK DOCX importer exists");
const productionImporter = app.slice(importStart, importEnd);

test("CDK DOCX import history preserves durable import and source file timestamps", async () => {
  const importedAt = "2026-10-26T12:00:00.000Z";
  const sourceModifiedAt = "2026-10-25T18:30:00.000Z";
  const sourceSha256 = "a".repeat(64);
  const events = [];
  const history = [];
  const model = { state: { records: [], closedRecords: [], source: {} } };
  const context = vm.createContext({
    model,
    STATE_PATH: ["data", "current-state.json"],
    docxText: async () => "synthetic CDK Repair Orders DOCX",
    parseCdkRepairOrdersDocx: () => ({
      records: [{ ro: "SYN-601", advisorCode: "SYN-A" }],
      workloadRecords: [],
      format: "docx",
      summary: { all: 1, open: 1, closed: 0 },
      validation: { parser: "synthetic-cdk-docx-fixture" }
    }),
    sourceFileHandle: async () => ({
      getFile: async () => ({ lastModified: Date.parse(sourceModifiedAt) })
    }),
    verifyCompleteRoImport: async () => ({
      sha256: sourceSha256,
      sourceModifiedAt,
      acceptedDigests: [sourceSha256],
      verification: "explicit-local-source-review; unsigned"
    }),
    markSupervisorWorkbookStale: async () => {},
    backupState: async () => {},
    now: () => importedAt,
    mergeCompleteOpenRoRecords: records => ({
      records,
      closedRecords: [],
      closedCount: 0,
      reopenedCount: 0
    }),
    writeJson: async () => { events.push("write-state"); },
    retainDailyReport: async () => {},
    coverageTimestamp: value => value.slice(0, 10),
    saveOpenRoWorkload: async () => {},
    openRoWorkloadSnapshot: () => ({}),
    ensureDailyFocus: async () => {},
    addHistory: async (type, summary, details) => {
      events.push("history");
      history.push({ type, summary, details });
    },
    renderAll: () => {},
    removeSourceEntry: async () => {}
  });
  vm.runInContext(`${productionImporter}\nglobalThis.runImport = importCdkRepairOrdersDocxUnlocked;`, context);

  await context.runImport({ name: "synthetic-cdk-open-ro.docx" }, new Uint8Array([1, 2, 3]));

  assert.equal(model.state.source.importedAt, importedAt);
  assert.equal(model.state.source.sourceModifiedAt, sourceModifiedAt);
  assert.equal(history.length, 1);
  assert.equal(history[0].type, "source-import");
  assert.equal(history[0].details.importedAt, importedAt,
    "source history retains when the import was accepted");
  assert.equal(history[0].details.sourceModifiedAt, sourceModifiedAt,
    "source history retains the file timestamp independently of import time");
  assert.equal(history[0].details.sourceSha256, sourceSha256,
    "source history retains the independently verified source digest");
  assert.equal(history[0].details.verification, "explicit-local-source-review; unsigned",
    "source history retains the review method that authorized the imported source");
  assert.equal(history[0].details.sourceStoreConfidence, "configured-destination-only",
    "source history retains the same destination confidence as the durable Open RO source");
  assert.ok(events.indexOf("write-state") < events.indexOf("history"),
    "lineage is audited only after source state is durable");
});
