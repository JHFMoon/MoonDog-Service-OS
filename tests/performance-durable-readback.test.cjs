"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(__dirname, "..", "assets", "app.js"), "utf8");
const start = app.indexOf("  async function importPerformanceFile(");
const end = app.indexOf("  function performanceFormat(", start);
assert.ok(start >= 0 && end > start, "Real production performance importer is testable");
const importer = app.slice(start, end);

function fixture(mode = "verified", { existingSnapshot = null, incomingSnapshot = null, replaceSourceDuringPreparation = false, pickedSource = true } = {}) {
  const name = "synthetic-performance.xlsx";
  const previous = {snapshots: {
    "2026-10-20": {date: "2026-10-20", total: 15, advisors: {"101": {gross: 15}}}
  }, updatedAt: "previous"};
  if (existingSnapshot) previous.snapshots[existingSnapshot.date] = structuredClone(existingSnapshot);
  const snapshot = incomingSnapshot ? structuredClone(incomingSnapshot) : {date: "2026-10-21", periodEnd: "2026-10-21", total: 20,
    advisors: {"101": {gross: 20}}, validation: {source: "synthetic"},
    sourceStoreConfidence: "configured-destination-only"};
  const model = {performance: structuredClone(previous)};
  const events = [];
  const history = [];
  let disk = structuredClone(previous);
  let sourceBytes = new Uint8Array([1, 2]);
  const context = {
    model, structuredClone, sourceLocations: new Map(),
    ui: {performanceSourceSelect: {value: name}},
    PERFORMANCE_PATH: ["data", "performance.json"],
    stamp: () => "synthetic-stamp",
    sourceFileHandle: async () => ({getFile: async () => ({arrayBuffer: async () => new Uint8Array(sourceBytes).buffer})}),
    prepareXlsxWorkbook: async () => { if (replaceSourceDuringPreparation) sourceBytes = new Uint8Array([1, 3]); },
    sameByteContent: (left, right) => Buffer.from(left).equals(Buffer.from(right)),
    parsePerformanceWorkbook: () => structuredClone(snapshot),
    prunePerformanceSnapshots: value => value,
    now: () => "2026-10-21T12:00:00Z",
    status: (message, level) => events.push("status:" + level),
    writeJson: async (target, value) => {
      if (target.at(-1) === "synthetic-stamp-performance-before-replacement.json") {
        events.push("backup");
        if (mode === "replacement-backup-denied") throw new Error("synthetic backup denied");
        return;
      }
      events.push("write");
      if (mode === "write-denied") throw new Error("synthetic write denied");
      disk = structuredClone(value);
    },
    readJson: async () => {
      events.push("readback");
      if (mode === "read-denied") throw new Error("synthetic read denied");
      if (mode === "stale") return structuredClone(previous);
      if (mode === "snapshot-mismatch") {
        const altered = structuredClone(disk);
        altered.snapshots[snapshot.date].advisors["101"].gross = 999;
        return altered;
      }
      if (mode === "metadata-mismatch") {
        const altered = structuredClone(disk);
        altered.updatedAt = "old metadata";
        return altered;
      }
      if (mode === "lost-prior-day") {
        const altered = structuredClone(disk);
        delete altered.snapshots["2026-10-20"];
        return altered;
      }
      return structuredClone(disk);
    },
    addHistory: async (type, summary, details) => {events.push("history:" + type); history.push({type, summary, details});},
    renderPerformance: () => events.push("render"),
    dailyPickedSources: new Set(pickedSource ? [name] : []),
    window: {confirm: () => {
      events.push("review-confirm");
      const count = events.filter(event => event === "review-confirm").length;
      return count === 1 ? mode !== "review-denied" : mode === "replacement-approved" || mode === "replacement-backup-denied";
    }},
    removeSourceEntry: async () => events.push("delete-source"),
    scanFiles: async () => events.push("scan-files"),
    scanAppointmentFiles: async () => events.push("scan-appointments"),
    scanPerformanceFiles: async () => events.push("scan-performance")
  };
  vm.runInNewContext(importer + "\nthis.productionImporter = importPerformanceFile;", context);
  return {
    run: deleteSource => context.productionImporter(name, deleteSource),
    model, previous, snapshot, events, history,
    disk: () => disk
  };
}

test("production SAPR import verifies the full durable payload before reporting success", async () => {
  const f = fixture();
  await f.run(false);
  assert.deepEqual(f.disk().snapshots[f.snapshot.date], f.snapshot);
  assert.equal(f.model.performance.updatedAt, "2026-10-21T12:00:00Z");
  assert.deepEqual(f.events, ["status:working", "review-confirm", "write", "readback", "history:performance-import", "render", "status:success"]);
});

test("source removal is allowed only after a successful verified readback", async () => {
  const f = fixture();
  await f.run(true);
  assert.deepEqual(f.events, ["status:working", "review-confirm", "write", "readback", "history:performance-import", "render",
    "delete-source", "history:source-deleted", "scan-files", "scan-appointments", "scan-performance", "status:success"]);
});

test("same-size SAPR source replacement during workbook preparation is rejected before persistence", async () => {
  const f = fixture("verified", { replaceSourceDuringPreparation: true, pickedSource: false });

  await assert.rejects(f.run(true), /performance source changed during parsing/i);

  assert.deepEqual(f.model.performance, f.previous, "the stale parsed snapshot cannot become the runtime authority");
  assert.deepEqual(f.disk(), f.previous, "the changed source cannot produce a durable snapshot");
  assert.deepEqual(f.history, [], "no import history is written for the replaced source");
  assert.deepEqual(f.events, ["status:working"], "the source is retained without writing or deleting anything");
});

test("conflicting same-day SAPR data needs a separate replacement decision before any write", async () => {
  const f = fixture("replacement-denied", { existingSnapshot: {
    ...fixture().snapshot, store: { totalGross: 10 }, sourceFile: "synthetic-prior.xlsx"
  }});

  await assert.rejects(f.run(true), /different SAPR snapshot is already saved/);

  assert.deepEqual(f.model.performance, f.previous);
  assert.deepEqual(f.disk(), f.previous);
  assert.deepEqual(f.events, ["status:working", "review-confirm", "review-confirm"]);
  assert.ok(!f.events.includes("write"), "declined replacement cannot mutate the saved period");
  assert.ok(!f.events.includes("delete-source"), "declined replacement retains the source");
});

test("confirmed same-day SAPR replacement preserves the prior snapshot before verified publication", async () => {
  const f = fixture("replacement-approved", { existingSnapshot: {
    ...fixture().snapshot, total: 10, sourceFile: "synthetic-prior.xlsx"
  }});

  await f.run(false);

  assert.deepEqual(f.events, ["status:working", "review-confirm", "review-confirm", "backup", "write", "readback", "history:performance-import", "render", "status:success"]);
  assert.deepEqual(f.model.performance.snapshots[f.snapshot.date], f.snapshot);
  assert.equal(f.history[0].summary, `Replaced performance snapshot for ${f.snapshot.date}`);
});

test("failed pre-replacement backup leaves both prior SAPR authority and source untouched", async () => {
  const f = fixture("replacement-backup-denied", { existingSnapshot: {
    ...fixture().snapshot, total: 10, sourceFile: "synthetic-prior.xlsx"
  }});

  await assert.rejects(f.run(true), /synthetic backup denied/);

  assert.deepEqual(f.model.performance, f.previous);
  assert.deepEqual(f.disk(), f.previous);
  assert.deepEqual(f.events, ["status:working", "review-confirm", "review-confirm", "backup"]);
  assert.ok(!f.events.includes("write"));
  assert.ok(!f.events.includes("delete-source"));
});

test("equivalent same-day SAPR reimport verifies existing durable data without rewriting it", async () => {
  const base = fixture();
  const incoming = structuredClone(base.snapshot);
  incoming.advisors = {"101": {gross: 20}, "102": {gross: 12}};
  const existing = structuredClone(incoming);
  existing.advisors = {"102": {gross: 12}, "101": {gross: 20}};
  existing.sourceFile = "renamed-synthetic-source.xlsx";
  existing.importedAt = "2026-10-21T10:00:00Z";
  existing.validation.parser = "older-synthetic-parser";
  const f = fixture("verified", { existingSnapshot: existing, incomingSnapshot: incoming });

  await f.run(false);

  assert.deepEqual(f.model.performance, f.previous);
  assert.deepEqual(f.disk(), f.previous);
  assert.deepEqual(f.events, ["status:working", "review-confirm", "readback", "history:performance-import", "render", "status:success"]);
  assert.equal(f.history[0].details.duplicate, true);
  assert.equal(f.history[0].summary, `Confirmed equivalent performance snapshot for ${f.snapshot.date}`);
  assert.ok(!f.events.includes("write"), "equivalent report content remains idempotent");
});

for (const [mode, pattern] of [
  ["stale", /snapshots could not be verified/],
  ["snapshot-mismatch", /snapshots could not be verified/],
  ["metadata-mismatch", /snapshots could not be verified/],
  ["lost-prior-day", /snapshots could not be verified/],
  ["write-denied", /synthetic write denied/],
  ["read-denied", /synthetic read denied/]
]) {
  test("performance importer fails closed for " + mode, async () => {
    const f = fixture(mode);
    await assert.rejects(f.run(true), pattern);
    assert.deepEqual(f.model.performance, f.previous, "Previous trusted performance remains in memory");
    assert.ok(!f.events.some(event => event.startsWith("history:")), "No false success history");
    assert.ok(!f.events.includes("delete-source"), "Original SAPR workbook retained");
    assert.ok(!f.events.includes("render"), "Unverified performance does not refresh KPIs");
    assert.ok(!f.events.includes("status:success"), "No false saved indication");
  });
}


test("unsigned SAPR without manager confirmation never writes or promotes a performance metric", async () => {
  const f = fixture("review-denied");
  await assert.rejects(f.run(true), /not manually confirmed/);
  assert.deepEqual(f.model.performance, f.previous);
  assert.deepEqual(f.events, ["status:working", "review-confirm"]);
  assert.deepEqual(f.disk(), f.previous);
});

test("targeted performance importer remains syntax-valid and leaves source authority intact", () => {
  new vm.Script(app);
  assert.match(importer, /JSON\.stringify\(saved\) !== JSON\.stringify\(model\.performance\)/);
  assert.match(importer, /model\.performance = priorPerformance/);
  assert.match(importer, /await readJson\(PERFORMANCE_PATH, null\)/);
});
