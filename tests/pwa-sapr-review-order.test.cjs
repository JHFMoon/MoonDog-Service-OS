"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("../scripts/smoke_pwa_restart.mjs"), "utf8");

function reviewHandler() {
  const start = source.indexOf("const review=async dialog=>{");
  const registered = source.indexOf("page.on('dialog',review);", start);
  const end = source.lastIndexOf("};", registered) + 2;
  assert.ok(start >= 0 && registered > start && end > start, "synthetic browser dialog handler exists");
  const context = vm.createContext({
    STORE_NAME: "SYNTHETIC Alpha Motors",
    STORE_CODE: "9001"
  });
  vm.runInContext("let reviewedSaprImports = 0;\n" + source.slice(start, end) +
    "\nthis.review = review; this.reviewedSaprImports = () => reviewedSaprImports;", context);
  return context;
}

function dialog(message, calls) {
  return {
    type: () => "confirm",
    message: () => message,
    accept: async () => calls.push("accept"),
    dismiss: async () => calls.push("dismiss")
  };
}

test("PWA smoke registers the synthetic source-review handler before initial SAPR selection", () => {
  const registration = source.indexOf("page.on('dialog',review);");
  const importSelection = source.indexOf("setInputFiles({name:'synthetic-sapr.xlsx'");
  assert.ok(registration >= 0 && importSelection > registration,
    "the explicit synthetic store review must be handled before the workbook import begins");
});

test("PWA smoke waits for accepted review and durable SAPR snapshot before rendered-period checks", () => {
  const importSelection = source.indexOf("setInputFiles({name:'synthetic-sapr.xlsx'");
  const acceptedReview = source.indexOf("await waitForNodeCondition(()=>reviewedSaprImports===1", importSelection);
  const durableSnapshot = source.indexOf("await waitForAsyncCondition(page,async({endDate,gross})=>", acceptedReview);
  const persistedPerformance = source.indexOf("getFileHandle('advisor-performance.json')", durableSnapshot);
  const renderedPeriod = source.indexOf("waitForFunction(reportEndDate=>document.querySelector('#performancePeriod')", persistedPerformance);
  const reviewAssertion = source.indexOf("assert.equal(reviewedSaprImports,1", renderedPeriod);
  assert.ok(importSelection >= 0 && acceptedReview > importSelection,
    "the browser proof waits for the explicit source-store dialog to be accepted");
  assert.ok(durableSnapshot > acceptedReview && persistedPerformance > durableSnapshot,
    "the browser proof verifies the matching SAPR snapshot in durable Workspace storage");
  assert.ok(renderedPeriod > persistedPerformance && reviewAssertion > renderedPeriod,
    "rendered-period and exactly-one-review assertions follow committed durable data");
  assert.match(source.slice(durableSnapshot, renderedPeriod),
    /snapshot\?\.store\?\.cpGross===gross&&snapshot\?\.store\?\.cpRO===5&&snapshot\?\.saprDaysCompleted===8&&snapshot\?\.saprTotalDays===22/);
});

test("PWA smoke accepts only the exact synthetic SAPR source and store review", async () => {
  const context = reviewHandler();
  const calls = [];
  const exactPrompt = "Review SAPR import: synthetic-sapr.xlsx\n\nConfirm the original workbook is for SYNTHETIC Alpha Motors (9001), and verify its complete date range and advisor detail before saving. This unsigned report cannot prove source dealership automatically. Continue?";
  await context.review(dialog(exactPrompt, calls));
  assert.deepEqual(calls, ["accept"]);
  assert.equal(context.reviewedSaprImports(), 1);

  const wrongStore = [];
  await assert.rejects(context.review(dialog(exactPrompt.replace("9001", "9002"), wrongStore)),
    /Unexpected synthetic import confirmation/);
  assert.deepEqual(wrongStore, ["dismiss"]);

  const wrongFile = [];
  await assert.rejects(context.review(dialog(exactPrompt.replace("synthetic-sapr.xlsx", "other-report.xlsx"), wrongFile)),
    /Unexpected synthetic import confirmation/);
  assert.deepEqual(wrongFile, ["dismiss"]);
});

test("PWA smoke still accepts only the synthetic Open RO replacement confirmation", async () => {
  const context = reviewHandler();
  const calls = [];
  await context.review(dialog("Review complete RO replacement: synthetic-open-ro-1.xlsx", calls));
  assert.deepEqual(calls, ["accept"]);
});
