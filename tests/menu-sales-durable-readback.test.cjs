"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const app = fs.readFileSync(path.join(__dirname, "..", "assets", "app.js"), "utf8");
const comparisonStart = app.indexOf("  function comparableManagerSnapshot(");
const comparisonEnd = app.indexOf("  function managerConflictObservationDate(", comparisonStart);
assert.ok(comparisonStart >= 0 && comparisonEnd > comparisonStart, "Shared report comparator exists");
const comparator = app.slice(comparisonStart, comparisonEnd);
const start = app.indexOf("  async function importMenuSalesFile(");
const end = app.indexOf("  const CSI_ADVISOR_CODES =", start);
assert.ok(start >= 0 && end > start, "Actual Menu Sales importer section changed; review test");
const importer = app.slice(start, end);

function fixture(mode = "verified") {
  const snapshot = {
    releaseWeek: "2026-10-19", ranDate:"2026-10-19",periodStart: "2026-10-01", periodEnd: "2026-10-18",
    store: { roCount: 10 }, advisors: { "9001": { roCount: 10 } },
    validation: { parser: "synthetic-only", storeIdentityMethod: "configured-store-name" }, importedAt: "synthetic-current-import"
  };
  const priorSnapshot = { ...structuredClone(snapshot), importedAt: "synthetic-prior-import" };
  const old = { menu: { snapshots: { "2026-10-19": priorSnapshot } }, updatedAt: "prior-time" };
  const model = { root: {}, operationalMetrics: structuredClone(old) };
  const events = [];
  const history = [];
  const sourceModifiedAt="2026-10-21T11:15:00.000Z";
  let persisted = null;
  const ctx = {
    model, structuredClone,
    OPERATIONAL_METRICS_PATH: ["data", "operational-metrics.json"],
    sourceFileHandle: async () => ({ getFile: async () => ({ lastModified:Date.parse(sourceModifiedAt),arrayBuffer: async () => { if (mode === 'stale-root') model.root = {}; return new ArrayBuffer(2); } }) }),
    parseMenuSalesWorkbook: () => structuredClone(snapshot),
    pruneDatedSnapshots: value => value,
    now: () => "2026-10-21T12:00:00Z",
    writeJson: async (file, value) => {
      events.push("write");
      if (mode === "publication-order") assert.deepEqual(model.operationalMetrics, old);
      if (mode === "write-denied") throw new Error("synthetic write denied");
      persisted = structuredClone(value);
    },
    readJson: async () => {
      events.push("readback");
      if (mode === "read-denied") throw new Error("synthetic read denied");
      if (mode === "stale") return structuredClone(old);
      if (mode === "mismatched") {
        const incorrect = structuredClone(persisted);
        incorrect.menu.snapshots["2026-10-19"].store.roCount = 999;
        return incorrect;
      }
      return structuredClone(persisted);
    },
    addHistory: async (type, summary, details) => {
      events.push("history");
      history.push({ type, summary, details });
    },
    removeSourceEntry: async () => { events.push("delete-source"); },
    renderOverviewIntelligence: () => { events.push("render"); }
  };
  vm.runInNewContext(comparator + "\n" + importer, ctx);
  return { run: () => ctx.importMenuSalesFile("synthetic-menu-sales.xlsx", true), model, old, snapshot, sourceModifiedAt,
    expectedSnapshot:()=>({...snapshot,sourceModifiedAt}),events,history,saved:()=>persisted };
}

test("Menu parser upgrades do not make an identical previously saved report conflict",async()=>{
  const f=fixture();
  f.model.operationalMetrics.menu.snapshots["2026-10-19"].validation.parser="menu-sales-v2-store-identity";
  f.snapshot.validation.parser="menu-sales-v3-local-layout-store-identity";
  await f.run();
  assert.equal(f.saved().menu.snapshots["2026-10-19"].validation.parser,"menu-sales-v3-local-layout-store-identity");
  assert.deepEqual(f.model.operationalMetrics.menu.snapshots["2026-10-19"],f.expectedSnapshot());
  assert.deepEqual(f.events,["write","readback","history","delete-source","history","render"]);
});
test("actual Menu Sales importer deletes source only after exact durable read-back", async () => {
  const f = fixture();
  await f.run();
  const expectedSnapshot=f.expectedSnapshot();
  assert.deepEqual(f.saved().menu.snapshots["2026-10-19"], expectedSnapshot);
  assert.deepEqual(f.model.operationalMetrics.menu.snapshots["2026-10-19"], expectedSnapshot);
  assert.equal(f.history[0].type, "menu-sales-import");
  assert.equal(f.history[0].details.releaseWeek, f.snapshot.releaseWeek,
    "audit history records the same release-week key as the durable snapshot");
  assert.equal(f.history[0].details.importedAt, f.snapshot.importedAt,
    "audit history records when the verified Menu Sales snapshot was imported");
  assert.equal(f.history[0].details.storeIdentityMethod, f.snapshot.validation.storeIdentityMethod,
    "audit history retains how the workbook's source store identity was verified");
  assert.equal(f.history[0].details.ranDate,f.snapshot.ranDate,
    "history retains the parser-verified report run date separately from the release-week key");
  assert.equal(f.history[0].details.sourceModifiedAt,f.sourceModifiedAt,
    "history retains source-file modification time separately from import time");
  assert.deepEqual(f.events, ["write", "readback", "history", "delete-source", "history", "render"]);
});

test("classified Menu Sales import forwards source-file modification time to the durable history path",()=>{
  const start=app.indexOf("  async function processClassifiedCandidate("),end=app.indexOf("\n  async function ",start+1);
  assert.ok(start>=0&&end>start,"production classified-source dispatcher exists");
  assert.match(app.slice(start,end),/else if \(kind === "menu-sales"\) await importMenuSalesFile\(candidate\.name, deleteAfterSuccess, bytes, layoutOverride, candidate\.file\?\.lastModified\);/);
});

for (const [mode, message] of [
  ["stale", /snapshot could not be verified/],
  ["mismatched", /snapshot could not be verified/],
  ["write-denied", /synthetic write denied/],
  ["read-denied", /synthetic read denied/]
]) {
  test("actual Menu Sales importer fails closed for " + mode + " persistence", async () => {
    const f = fixture(mode);
    await assert.rejects(f.run(), message);
    assert.deepEqual(f.model.operationalMetrics, f.old, "In-memory state must be restored after failure");
    assert.ok(!f.events.includes("history"), "No false success audit");
    assert.ok(!f.events.includes("delete-source"), "Unverified source retained");
    assert.ok(!f.events.includes("render"), "No unverified display refresh");
  });
}

test("Menu Sales does not expose unverified values during the durable write", async () => {
  const f = fixture("publication-order");
  await f.run();
  assert.deepEqual(f.model.operationalMetrics.menu.snapshots["2026-10-19"], f.expectedSnapshot());
});

test("Menu Sales refuses a changed root before writing or deleting the original", async () => {
  const f = fixture("stale-root");
  await assert.rejects(f.run(), /changed during Menu Sales preparation/);
  assert.deepEqual(f.model.operationalMetrics, f.old);
  assert.deepEqual(f.events, []);
});

test("Menu Sales persistence safety change stays localized and syntax-valid", () => {
  new vm.Script(app);
  const verified = importer.indexOf("JSON.stringify(check) !== JSON.stringify(candidate)");
  const published = importer.indexOf("model.operationalMetrics = candidate");
  assert.ok(verified >= 0 && published > verified);
});
