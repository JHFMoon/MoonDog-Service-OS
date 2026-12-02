"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(__dirname, "..", "assets", "app.js"), "utf8");
function production(startToken, endToken, label) {
  const start = app.indexOf(startToken);
  const end = app.indexOf(endToken, start + startToken.length);
  assert.ok(start >= 0 && end > start, "production " + label + " exists");
  return app.slice(start, end);
}
const levels = production("  function controllableLevel(", "  function controllableNextWin(", "controllable level");
const aggregate = production("  function controllableTeamStatus(", "  function meetingGrossGoal(", "Meeting/TV controllable aggregate");
const additionalVins = production("  function additionalVinsNeeded(", "  function controllableLevel(", "additional controllable sales calculation");
const nextWin = production("  function meetingNextWin(", "  const rawMeetingNextWin", "Meeting advisor next-win calculation");
const meetingMetrics = production("  function meetingCurrentMetrics(", "  // Distinct triggers", "Meeting baseline metrics");
const context = vm.createContext({});
vm.runInContext(levels + "\n" + aggregate + "\nthis.calculate = controllableTeamStatus;", context);
const calculate = metrics => context.calculate(metrics);

const met = { actual: 90, brandAverage: 80, bic: 90 };

test("all known controllables produce the shared complete aggregate", () => {
  const result = calculate({ labor: met, menu: { actual: 60, brandAverage: 40, bic: 60 } });
  assert.equal(result.className, "goal");
  assert.equal(result.progress, 100);
  assert.equal(result.met, 2);
  assert.equal(result.bic, 2);
});

test("missing controllables cannot make the known subset look fully achieved", () => {
  const result = calculate({ labor: met, menu: { actual: null, brandAverage: 40, bic: 60 } });
  assert.equal(result.className, "unknown");
  assert.equal(result.progress, 0);
  assert.equal(result.met, 1, "known met rows remain countable");
  assert.equal(result.bic, 1, "known BIC rows remain countable");
});

test("no measurable controllables remain unknown", () => {
  assert.deepEqual({ ...calculate({ labor: { actual: null, brandAverage: 80 } }) }, {
    className: "unknown", progress: 0, met: 0, bic: 0
  });
});

test("a malformed null metric cannot crash shared Meeting and TV aggregation", () => {
  const result = calculate({ labor: met, menu: null });
  assert.equal(result.className, "unknown");
  assert.equal(result.progress, 0);
  assert.equal(result.met, 1, "valid rows remain countable without promoting the partial aggregate");
  assert.equal(result.bic, 1);
});

test("Meeting baseline and TV scoreboard share incomplete controllable status", () => {
  const snapshot = {
    periodStart: "2026-09-01",
    store: { mediaViewed: 93 },
    controllables: { store: {
      labor: met,
      menu: { actual: null, brandAverage: 40, bic: 60 }
    } }
  };
  const baselineContext = vm.createContext({
    model: { settings: { csiPeriodStart: "2026-09-01" } },
    latestVerifiedMeetingSnapshot: () => snapshot,
    latestOperationalSnapshot: () => null,
    currentCsiSurveys: () => [],
    npsSummary: () => ({}),
    localDateKey: () => "2026-09-30",
    virObservationDate: () => "",
    sourceFreshness: () => ({ safeForCurrent: true, reportPeriodVerified: true }),
    verifiedMeetingCsiNps: () => null
  });
  vm.runInContext(
    levels + "\n" + aggregate + "\n" + meetingMetrics + "\nthis.readBaseline = meetingCurrentMetrics;this.calculate = controllableTeamStatus;",
    baselineContext
  );

  const meeting = baselineContext.readBaseline();
  const tv = baselineContext.calculate(snapshot.controllables.store);
  assert.equal(meeting.controllables.value, null, "incomplete source rows cannot become a durable Meeting baseline value");
  assert.equal(tv.className, "unknown", "the TV path uses the same fail-closed production aggregate");
  assert.match(production("  function renderMeetingV3(", "  function meetingAttentionMatch(", "Meeting TV renderer"),
    /controllableTeamStatus\(latest\?\.controllables\?\.store\)/,
    "the TV renderer must keep using the shared aggregate"
  );
});

test("Meeting advisor next-win does not treat a missing controllable actual as zero", () => {
  const context = vm.createContext({
    CONTROLLABLES: [{ key: "tires" }],
    virMeetingEvidence: () => ({ verified: false }),
    menuMeetingEvidence: () => ({ verified: false }),
    latestOperationalSnapshot: () => null,
    standard: () => null,
  });
  vm.runInContext(
    additionalVins + "\n" + nextWin + "\nthis.makeNextWin = meetingNextWin;",
    context
  );
  const result = context.makeNextWin("SYN-01", {
    controllables: { advisors: { "SYN-01": {
      tires: { actual: null, brandAverage: 50, bic: 60, soldVins: 0, eligibleVins: 2 },
    } } },
    advisors: { "SYN-01": {} },
  });

  assert.notEqual(result.label, "TIRES");
  assert.doesNotMatch(result.text, /NEED \d+ MORE SALE/);
  assert.equal(result.achieved, false);
});
