"use strict";

// #59-01: test the production SAPR workbook parser and importer, not a copy of date rules.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const freshness = require("../assets/freshness.js");

const app = fs.readFileSync(path.join(__dirname, "..", "assets", "app.js"), "utf8");
function extract(begin, end, name) {
  const start = app.indexOf(begin), stop = app.indexOf(end, start + begin.length);
  assert.ok(start >= 0 && stop > start, "Missing production " + name);
  return app.slice(start, stop);
}
const dateAdapter = extract("  function usDateToIso(", "  const CONTROLLABLES =", "SAPR date adapter");
const identityValidator = extract("  function validAdvisorIdentity(", "  function advisorDisplayName(", "advisor identity validation");
const performanceNumber = extract("  function performanceNumber(", "  function performanceRows(", "SAPR numeric parser");
const performanceDetailName = extract("  function performanceDetailName(", "  function validateAdvisorPerformance(", "SAPR source advisor identity");
const controllableVinCounts = extract("  function controllableVinCounts(", "  function normalizeControllableVinCounts(", "controllable VIN denominator");
const controllableParser = extract("  function parseControllableBenchmarks(", "  function additionalVinsNeeded(", "SAPR controllable parser");
const parser = extract("  function parsePerformanceWorkbook(", "  function prunePerformanceSnapshots(", "SAPR workbook parser");
const importer = extract("  async function importPerformanceFile(", "  function performanceFormat(", "SAPR persistence importer");
const productizedParser = extract("  function installProductizedParser(){", "  function installProductizedImport(){", "installed SAPR parser");

function harness(period, includeImporter = false, options = {}) {
  const advisorCode = options.advisorCode || "SYN";
  const advisorName = options.advisorName || "Synthetic Advisor";
  const advisorNames = options.advisorNames || { [advisorCode]: advisorName };
  const store = { rows: [
    ["Service Advisor Performance From " + period],
    ["Synthetic store summary"]
  ] };
  const advisor = { rows: [[advisorName + " [" + advisorCode + "]"]] };
  const controllables = { rows: [[], ["Tires", "Brakes"], [], [], [], ["Synthetic store summary", 25, 30, 40], [advisorName + " [" + advisorCode + "]", 25, 30, 40]] };
  const book = { SheetNames: ["Store", "Advisor", "Controllables"], Sheets: { Store: store, Advisor: advisor, Controllables: controllables } };
  const writes = [], confirmations = [];
  let durable = null;
  const model = { performance: { snapshots: {}, updatedAt: "" }, settings: { store: { name: "SYNTHETIC Alpha Motors", code: "9001" } }, autoImport: { seen: {} } };
  const ctx = vm.createContext({
    freshness,
    norm: value => String(value ?? "").trim().toLowerCase(),
    XLSX: { read: () => book },
    text: value => String(value ?? ""),
    performanceRows: sheet => sheet.rows,
    performanceDays: () => ({ completed: 5, total: 24 }),
    performanceDetailCode: rows => rows === advisor.rows ? advisorCode : null,
    performanceMetrics: () => ({ totalGross: 900, cpRO: 5, cpHours: 10 }),
    validateAdvisorPerformance: () => {},
    storeRowPattern: () => /^Synthetic store summary$/i,
    CONTROLLABLES: [{ key: "tires", label: "Tires", actual: 1, brand: 2, bic: 3 }],
    ADVISOR_NAMES: advisorNames,
    now: () => "2026-11-01T13:00:00.000Z",
    model,
    ui: { performanceSourceSelect: { value: "synthetic-sapr.xlsx" } },
    window: { confirm: message => { confirmations.push(message); return options.confirm !== false; } },
    status: () => {},
    writeJson: async (_path, value) => { writes.push("write"); durable = structuredClone(value); },
    readJson: async () => { writes.push("read"); return structuredClone(durable); },
    addHistory: async () => { writes.push("history"); },
    renderPerformance: () => { writes.push("render"); },
    sourceLocations: new Map(),
    sourceFileHandle: async () => { throw new Error("Unexpected source handle access"); },
    PERFORMANCE_PATH: ["data", "performance.json"],
    structuredClone,
    prunePerformanceSnapshots: snapshots => snapshots,
    dailyPickedSources: new Set(["synthetic-sapr.xlsx"])
  });
  vm.runInContext(dateAdapter + "\n" + identityValidator + "\n" + performanceNumber + "\n" +
    performanceDetailName + "\n" + controllableVinCounts + "\n" + controllableParser + "\n" + parser + "\n" + productizedParser +
    (options.runtimeParser ? "\ninstallProductizedParser();" : "") +
    (includeImporter ? "\n" + importer : "") +
    "\nthis.sapRParser = parsePerformanceWorkbook;" +
    (includeImporter ? "\nthis.sapRImporter = importPerformanceFile;" : ""), ctx);
  return { ctx, model, writes, confirmations, durable: () => durable, parse: () => ctx.sapRParser(new ArrayBuffer(1), "synthetic-sapr.xlsx") };
}

test("production SAPR parser retains exact valid month-to-date and leap-day scope", () => {
  for (const [period, start, end] of [
    ["10/01/2026 to 10/21/2026", "2026-10-01", "2026-10-21"],
    ["02/01/2028 to 02/29/2028", "2028-02-01", "2028-02-29"],
    ["02/28/2026 to 02/28/2026", "2026-02-28", "2026-02-28"]
  ]) {
    const result = harness(period).parse();
    assert.equal(result.periodStart, start, period);
    assert.equal(result.periodEnd, end, period);
    assert.equal(result.date, end, period);
    assert.equal(result.saprDaysCompleted, 5, period);
  }
});

test("fresh Workspace SAPR can introduce a source-named advisor after store review", () => {
  const result = harness("10/01/2026 to 10/21/2026", false, {
    advisorCode: "101",
    advisorName: "Synthetic Advisor",
    advisorNames: {}
  }).parse();
  assert.equal(result.advisors["101"].name, "Synthetic Advisor");
  assert.equal(result.validation.advisorDetailSheets, 1);
  assert.equal(result.controllables.advisors["101"].tires.actual, 25,
    "the first import's source-named advisor must retain matching controllables instead of dropping their lineage");
});

test("installed SAPR parser keeps first-import advisor controllables without a global profile", () => {
  const result = harness("10/01/2026 to 10/21/2026", false, {
    advisorCode: "101",
    advisorName: "Synthetic Advisor",
    advisorNames: {},
    runtimeParser: true
  }).parse();
  assert.equal(result.advisors["101"].name, "Synthetic Advisor");
  assert.equal(result.controllables.advisors["101"].tires.actual, 25,
    "the installed parser must retain source evidence for a first-import advisor awaiting setup review");
});

test("initial SAPR import records an unknown synthetic advisor only after explicit store review", async () => {
  const h = harness("10/01/2026 to 10/21/2026", true, {
    advisorCode: "101",
    advisorName: "Synthetic Advisor",
    advisorNames: {},
    runtimeParser: true
  });
  await h.ctx.sapRImporter("synthetic-sapr.xlsx", false, new ArrayBuffer(1));
  assert.match(h.confirmations[0], /SYNTHETIC Alpha Motors \(9001\)/);
  assert.match(h.confirmations[0], /reporting period 2026-10-01 through 2026-10-21/);
  assert.match(h.confirmations[0], /add 1 advisor from this report: Synthetic Advisor \(101\)/);
  assert.equal(h.durable().snapshots["2026-10-21"].advisors["101"].name, "Synthetic Advisor");
  assert.equal(h.durable().snapshots["2026-10-21"].controllables.advisors["101"].tires.actual, 25);
  assert.equal(h.durable().snapshots["2026-10-21"].sourceStoreConfidence, "configured-destination-only");
  assert.deepEqual(h.writes, ["write", "read", "history", "render"]);
});

test("declining first-time SAPR identity review preserves the empty Workspace", async () => {
  const h = harness("10/01/2026 to 10/21/2026", true, {
    advisorCode: "101",
    advisorName: "Synthetic Advisor",
    advisorNames: {},
    confirm: false,
    runtimeParser: true
  });
  await assert.rejects(h.ctx.sapRImporter("synthetic-sapr.xlsx", false, new ArrayBuffer(1)),
    /Needs Review: SAPR dealership and report period were not manually confirmed/);
  assert.deepEqual(h.writes, []);
  assert.deepEqual(h.model.performance.snapshots, {});
});

test("production SAPR parser fails closed on impossible, reversed and cross-month report scope", () => {
  for (const period of [
    "02/01/2026 to 02/29/2026",
    "04/01/2026 to 04/31/2026",
    "13/01/2026 to 13/02/2026",
    "10/25/2026 to 10/01/2026",
    "09/30/2026 to 10/01/2026",
    "01/00/2026 to 01/01/2026"
  ]) {
    assert.throws(() => harness(period).parse(), /valid, ordered month-to-date dates/, period);
  }
});

test("invalid production SAPR scope aborts import before any durable write or history mutation", async () => {
  const { ctx, model, writes } = harness("02/01/2026 to 02/30/2026", true);
  await assert.rejects(
    ctx.sapRImporter("synthetic-sapr.xlsx", false, new ArrayBuffer(1)),
    /reporting period must have valid, ordered month-to-date dates/
  );
  assert.deepEqual(writes, [], "invalid source must not reach durable persistence");
  assert.deepEqual(model.performance.snapshots, {}, "invalid source must not enter runtime authority");
  assert.equal(model.performance.updatedAt, "");
});
