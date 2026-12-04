"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { hydrateWorkspace, backupFunctions } = require("./helpers/workspace-source-roundtrip.cjs");

const app = fs.readFileSync(path.join(__dirname, "..", "assets", "app.js"), "utf8");
function extract(startToken, endToken, label) {
  const start = app.indexOf(startToken);
  const end = app.indexOf(endToken, start + startToken.length);
  assert.ok(start >= 0 && end > start, "Missing production " + label);
  return app.slice(start, end);
}

const dateHelpers = extract("  function internalObservationDate(", "  function dailyEvidenceDate(", "source observation date helpers");
const dailyEvidence = extract("  function dailyEvidenceDate(", "  function dailySourceCoverage(", "daily evidence selector");
const comparison = extract("  function comparableManagerSnapshot(", "  async function importManagerSource(", "report comparison");
const byteCheck = extract("  function sameByteContent(", "\n  function stopXlsxWorker(", "source byte comparison");
const importer = extract("  async function importManagerSource(", "  async function classifyImportFile(", "manager source import");
const homeRenderer = extract("  function latestFamily(", "  function renderAll()", "Home source summary renderer");


function fixture(snapshot, { sourceModifiedAt, rows, replaceSourceDuringPrepare = false }) {
  const managerGrid = { children: [], replaceChildren(...items) { this.children = items; }, append(item) { this.children.push(item); } };
  const model = { operationalMetrics: {}, settings: {}, state: { records: [] } };
  let durable = {};
  const history = [];
  const context = vm.createContext({
    text: value => String(value ?? ""),
    performanceFormat: (value, style) => style === "money" ? "$" + Number(value).toFixed(0) : String(value ?? ""),
    ui: { managerSourceGrid: managerGrid },
    document: { createElement: () => ({ className: "", textContent: "", children: [], append(...items) { this.children.push(...items); } }) },
    model,
    structuredClone,
    OPERATIONAL_METRICS_PATH: ["data", "operational-metrics.json"],
    localDateKey: value => value && typeof value.toISOString === "function" ? value.toISOString().slice(0, 10) : "2026-10-24",
    now: () => "2026-10-24T18:00:00.000Z",
    workbookGrid: () => ({ rows }),
    sourceBytes: new Uint8Array([1]),
    prepareXlsxWorkbook: async () => {
      if (replaceSourceDuringPrepare) context.sourceBytes = new Uint8Array([2]);
    },
    sourceFileHandle: async () => ({
      getFile: async () => ({ lastModified: Date.parse(sourceModifiedAt), arrayBuffer: async () => new Uint8Array(context.sourceBytes).buffer })
    }),
    parseSorWorkbook: () => structuredClone(snapshot),
    parseAppointmentActivityWorkbook: () => { throw new Error("Unexpected appointment-activity parse."); },
    parseEfficiencyWorkbook: () => { throw new Error("Unexpected Efficiency parse."); },
    parseMediaAsrAdvisorWorkbook: () => { throw new Error("Unexpected Media ASR parse."); },
    parseMediaAsrTechWorkbook: () => { throw new Error("Unexpected Media ASR technician parse."); },
    parseOpenRoSummaryWorkbook: () => { throw new Error("Unexpected Open RO summary parse."); },
    pruneDatedSnapshots: value => value,
    writeJson: async (_path, value) => { context.writeCount = (context.writeCount || 0) + 1; durable = structuredClone(value); },
    readJson: async () => structuredClone(durable),
    addHistory: async (type, message, details) => { history.push({ type, message, details }); },
    removeSourceEntry: async () => { context.deleteCount = (context.deleteCount || 0) + 1; },
    sourceFreshness: () => ({ status: "historical-valid", loaded: true,
      reportPeriodVerified: true, periodStart: "2026-10-01", periodEnd: "2026-10-31",
      importTimestamp: "2026-10-24T18:00:00.000Z" }),
    sourceLineageLabel: () => "Historical · valid for stated period · Report period: 2026-10-01 through 2026-10-31 · Last imported: 2026-10-24 18:00 UTC"
  });
  vm.runInContext(
    byteCheck + "\n" + dateHelpers + "\n" + dailyEvidence + "\n" + comparison + "\n" + importer + "\n" + homeRenderer +
      "\nthis.api = { importManagerSource, dailyEvidenceDate }; this.renderManagerIntelligence = renderManagerIntelligence;",
    context
  );
  return { context, model, durable: () => durable, history, managerGrid };
}

function renderedText(node) {
  return [node.textContent, ...(node.children || []).map(renderedText)].filter(Boolean).join(" ");
}

test("SOR report observation date survives production import, durable readback, and daily coverage selection", async () => {
  const snapshot = {
    period: "2026-10",
    periodStart: "2026-10-01",
    periodEnd: "2026-10-31",
    sourceFile: "synthetic-sor.xlsx",
    financialMonth: "2026-10",
    store: { totalGross: 1200, totalRO: 5 },
    advisors: { SYN01: { totalGross: 1200, totalRO: 5 } },
    metrics: { "CP Labor Gross": { currentActual: 1200 }, "CP ELR": { currentActual: 150 } },
    validation: { totalsVerified: true }
  };
  const f = fixture(snapshot, {
    sourceModifiedAt: "2026-10-24T18:00:00.000Z",
    rows: [["Report Date", "2026-10-20"], ["Financial Month", "2026-10"]]
  });

  await f.context.api.importManagerSource("synthetic-sor.xlsx", "sor", new Uint8Array([1]), false);

  const saved = f.durable().sor.snapshots["2026-10"];
  assert.ok(saved, "The production importer must durably retain the SOR snapshot.");
  assert.equal(saved.coverageDate, "2026-10-20", "the explicit report date, not file modification time, is the observation");
  assert.equal(saved.sourceModifiedAt, "2026-10-24T18:00:00.000Z", "file time remains separate source metadata");
  assert.equal(f.durable().sor.dailySnapshots["2026-10-20"].coverageDate, "2026-10-20");
  assert.equal(f.context.api.dailyEvidenceDate("sor", saved), "2026-10-20");
  assert.deepEqual(f.history.map(item => item.type), ["sor-import"]);
  f.context.renderManagerIntelligence();
  assert.equal(f.managerGrid.children.length, 5, "Home renders its source summaries from durable operational metrics");
  assert.match(renderedText(f.managerGrid.children[0]), /2026-10/,
    "Home reports the imported financial period from the retained source snapshot");
  assert.match(renderedText(f.managerGrid.children[0]), /1200 CP labor gross/,
    "Home derives SOR financial output from the same imported source values");
});

test("manager-source replacement during async workbook preparation cannot publish stale parsed bytes", async () => {
  const snapshot = {
    period: "2026-10",
    periodStart: "2026-10-01",
    periodEnd: "2026-10-31",
    sourceFile: "synthetic-sor.xlsx",
    financialMonth: "2026-10",
    store: { totalGross: 1200, totalRO: 5 },
    advisors: { SYN01: { totalGross: 1200, totalRO: 5 } },
    metrics: { "CP Labor Gross": { currentActual: 1200 }, "CP ELR": { currentActual: 150 } },
    validation: { totalsVerified: true }
  };
  const f = fixture(snapshot, {
    sourceModifiedAt: "2026-10-24T18:00:00.000Z",
    rows: [["Report Date", "2026-10-20"], ["Financial Month", "2026-10"]],
    replaceSourceDuringPrepare: true
  });

  await assert.rejects(
    f.context.api.importManagerSource("synthetic-sor.xlsx", "sor", new Uint8Array([1]), true),
    /report source changed during parsing/i
  );

  assert.deepEqual(f.model.operationalMetrics, {}, "stale parsed bytes cannot replace current operational metrics");
  assert.deepEqual(f.durable(), {}, "no durable snapshot is written for a replaced source");
  assert.deepEqual(f.history, [], "no import history is written for an unverified source");
  assert.equal(f.context.writeCount || 0, 0);
  assert.equal(f.context.deleteCount || 0, 0, "the replacement source remains for review");
});

test("month-only SOR with an out-of-period file timestamp does not fabricate daily coverage", async () => {
  const snapshot = {
    period: "2026-10",
    periodStart: "2026-10-01",
    periodEnd: "2026-10-31",
    sourceFile: "synthetic-sor-month-only.xlsx",
    financialMonth: "2026-10",
    importedAt: "2026-10-24T18:00:00.000Z",
    store: { totalGross: 1200, totalRO: 5 },
    advisors: { SYN01: { totalGross: 1200, totalRO: 5 } },
    validation: { totalsVerified: true }
  };
  const f = fixture(snapshot, {
    sourceModifiedAt: "2026-11-02T18:00:00.000Z",
    rows: [["Financial Month", "2026-10"]]
  });

  await f.context.api.importManagerSource("synthetic-sor-month-only.xlsx", "sor", new Uint8Array([1]), false);

  const saved = f.durable().sor.snapshots["2026-10"];
  assert.ok(saved, "The monthly SOR snapshot remains available for period reporting.");
  assert.equal(saved.coverageDate, "", "a financial-month label and importedAt cannot replace an in-period observation date");
  assert.deepEqual(Object.keys(f.durable().sor.dailySnapshots || {}), []);
  assert.equal(f.context.api.dailyEvidenceDate("sor", saved), "");
  assert.equal(f.history.length, 1);
});

test("actual SOR parser rejects a foreign store and preserves known zero through backup and hydration", async () => {
  const labels = ["CP Labor Rev", "CP Labor Gross", "CP GM %", "CP RO Count", "CP ELR", "CP Hours p/RO"];
  const rows = [
    ["After-Sales SOR - October 2026 / 9001 - Synthetic Dodge"],
    ["Report Date", "2026-10-23"],
    ["Metric", "", "Actual", "Prior Year", "", "Actual"],
    ...labels.map((label, index) => [label, "", 100, 99, "", index === 3 ? 0 : 20, 10]),
  ];
  const run = code => {
    const f = fixture(null, { rows, sourceModifiedAt: "2026-10-24T18:00:00Z" });
    Object.assign(f.context, {
      norm: value => String(value ?? "").trim().toLowerCase(),
      performanceNumber: value => typeof value === "number" ? value : null,
      reportStoreCode: () => code,
    });
    f.context.parseSorWorkbook = vm.runInContext(
      extract("  function parseSorWorkbook(", "  function parseAppointmentActivityWorkbook(", "SOR parser") +
      "\nparseSorWorkbook", f.context);
    return f;
  };
  const local = run("9001");
  const foreign = run("1002");
  await assert.rejects(foreign.context.api.importManagerSource("synthetic-sor.xlsx", "sor", new Uint8Array([1]), false),
    /not the configured store/);
  assert.deepEqual(foreign.durable(), {});
  await local.context.api.importManagerSource("synthetic-sor.xlsx", "sor", new Uint8Array([1]), false);

  const model = {
    state: { records: [{ id: "shared-ro" }], closedRecords: [] },
    settings: { schemaVersion: 4, store: { code: "9001", name: "Synthetic Dodge" } },
    appointments: { days: {} }, performance: { snapshots: {} }, assignNext: { days: {} },
    autoImport: { seen: {} }, operationalMetrics: { csi: {}, ...local.durable() }, meetingCycle: { metrics: {} },
  };
  const archive = backupFunctions(app, model, "2026-10-24");
  const { bytes } = await archive.createBackupBytes("Synthetic SOR");
  const { values } = await archive.validateBackupBytes(bytes);
  const files = new Map(Object.entries(values).map(([name, value]) => [name, JSON.stringify(value)]));
  const restored = await hydrateWorkspace(app, files, {});
  const retained = restored.operationalMetrics.sor.dailySnapshots["2026-10-23"];
  assert.equal(retained.storeCode, "9001");
  assert.equal(retained.period, "2026-10");
  assert.equal(retained.coverageDate, "2026-10-23");
  assert.equal(retained.metrics["CP RO Count"].currentActual, 0);
  assert.equal(retained.metrics["CP RO Count"].priorMonthActual, null);
});
