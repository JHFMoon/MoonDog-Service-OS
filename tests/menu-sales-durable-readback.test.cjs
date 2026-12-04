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

function fixture(mode = "verified", sourceModifiedAt = 0) {
  const snapshot = {
    releaseWeek: "2026-10-19", periodStart: "2026-10-01", periodEnd: "2026-10-18",
    store: { roCount: 10 }, advisors: { "9001": { roCount: 10 } },
    validation: { parser: "synthetic-only" }, importedAt: "synthetic-current-import"
  };
  const priorSnapshot = { ...structuredClone(snapshot), importedAt: "synthetic-prior-import" };
  const old = { menu: { snapshots: { "2026-10-19": priorSnapshot } }, updatedAt: "prior-time" };
  const model = { root: {}, operationalMetrics: structuredClone(old) };
  const events = [];
  const history = [];
  let persisted = null;
  let sourceBytes = new Uint8Array([1,2]).buffer;
  const currentSourceBytes = async () => {
    if (mode === 'stale-root') model.root = {};
    return sourceBytes;
  };
  const sourceFileHandle = async () => ({getFile:async()=>({lastModified:sourceModifiedAt,arrayBuffer:currentSourceBytes})});
  const ctx = {
    model, structuredClone,
    OPERATIONAL_METRICS_PATH: ["data", "operational-metrics.json"],
    sourceFileHandle,
    sameByteContent:(left,right)=>Buffer.from(left).equals(Buffer.from(right)),
    prepareXlsxWorkbook:async()=>{if(mode==="replace-source")sourceBytes=new Uint8Array([1,3]).buffer;},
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
    addHistory: async (type, summary, details = {}) => { events.push("history"); history.push({ type, summary, details }); },
    removeSourceEntry: async () => { events.push("delete-source"); },
    removeSourceEntryWithByteGuard: async (_name, expected) => {
      if (!Buffer.from(await currentSourceBytes()).equals(Buffer.from(expected))) throw Error("synthetic source changed during cleanup");
      events.push("delete-source");
    },
    renderOverviewIntelligence: () => { events.push("render"); }
  };
  vm.runInNewContext(comparator + "\n" + importer, ctx);
  return { run: () => ctx.importMenuSalesFile("synthetic-menu-sales.xlsx", true), model, old, snapshot, events, history, saved: () => persisted };
}

test("Menu parser upgrades do not make an identical previously saved report conflict",async()=>{
  const f=fixture();
  f.model.operationalMetrics.menu.snapshots["2026-10-19"].validation.parser="menu-sales-v2-store-identity";
  f.snapshot.validation.parser="menu-sales-v3-local-layout-store-identity";
  await f.run();
  assert.equal(f.saved().menu.snapshots["2026-10-19"].validation.parser,"menu-sales-v3-local-layout-store-identity");
  assert.deepEqual(f.model.operationalMetrics.menu.snapshots["2026-10-19"],f.snapshot);
  assert.deepEqual(f.events,["write","readback","history","delete-source","history","render"]);
});
test("actual Menu Sales importer deletes source only after exact durable read-back", async () => {
  const f = fixture();
  await f.run();
  assert.deepEqual(f.saved().menu.snapshots["2026-10-19"], f.snapshot);
  assert.deepEqual(f.model.operationalMetrics.menu.snapshots["2026-10-19"], f.snapshot);
  assert.deepEqual(f.events, ["write", "readback", "history", "delete-source", "history", "render"]);
});

test("Menu Sales retains the source file timestamp in the durable snapshot and import history", async () => {
  const sourceModifiedAt = new Date("2026-10-20T15:30:00.000Z").getTime();
  const f = fixture("verified", sourceModifiedAt);
  await f.run();

  const expected = "2026-10-20T15:30:00.000Z";
  assert.equal(f.saved().menu.snapshots["2026-10-19"].sourceModifiedAt, expected,
    "the durable release-week snapshot records the selected source file timestamp");
  assert.equal(f.model.operationalMetrics.menu.snapshots["2026-10-19"].sourceModifiedAt, expected,
    "the published in-memory snapshot matches the verified durable value");
  const audit = f.history.find(event => event.type === "menu-sales-import");
  assert.equal(audit.details.sourceModifiedAt, expected,
    "the import audit records the same source timestamp as the saved snapshot");
  const deletion = f.history.find(event => event.type === "source-deleted");
  assert.equal(deletion.details.sourceModifiedAt, expected,
    "source cleanup history retains the timestamp after byte-verified deletion");
});

test("Menu Sales does not invent source modification time when the source timestamp is unknown", async () => {
  const f = fixture();
  await f.run(undefined);
  const saved = f.saved().menu.snapshots["2026-10-19"];
  const audit = f.history.find(event => event.type === "menu-sales-import");

  assert.equal(Object.hasOwn(saved, "sourceModifiedAt"), false,
    "unknown source time remains unknown instead of copying the import clock");
  assert.equal(Object.hasOwn(audit.details, "sourceModifiedAt"), false);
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
  assert.deepEqual(f.model.operationalMetrics.menu.snapshots["2026-10-19"], f.snapshot);
});

test("Menu Sales refuses a changed root before writing or deleting the original", async () => {
  const f = fixture("stale-root");
  await assert.rejects(f.run(), /changed during Menu Sales preparation/);
  assert.deepEqual(f.model.operationalMetrics, f.old);
  assert.deepEqual(f.events, []);
});

test("Menu Sales rejects a same-size source replacement during workbook preparation", async () => {
  const f = fixture("replace-source");
  await assert.rejects(f.run(), /Menu Sales source changed during import/i);
  assert.deepEqual(f.model.operationalMetrics, f.old);
  assert.equal(f.saved(), null);
  assert.deepEqual(f.events, []);
});

test("Menu Sales persistence safety change stays localized and syntax-valid", () => {
  new vm.Script(app);
  const verified = importer.indexOf("JSON.stringify(check) !== JSON.stringify(candidate)");
  const published = importer.indexOf("model.operationalMetrics = candidate");
  assert.ok(verified >= 0 && published > verified);
});
