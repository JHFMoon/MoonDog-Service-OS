"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

// Exercise the production month-end correction apply function with a synthetic
// verified candidate and fault-injected durable writes/readbacks.
const app=fs.readFileSync(path.join(__dirname,"..","assets","app.js"),"utf8");
const start=app.indexOf("  async function applyMonthEndCorrection(");
const end=app.indexOf("  function syncArrivalDate(",start);
assert.ok(start>=0&&end>start,"production month-end correction apply function must exist");

function fixture({failBackup=false,failWrite=false,mismatchReadback=false,failHistory=false,changeDurableDuringConfirm=false}={}){
  const month="2026-09",original={schemaVersion:2,status:"locked",lockedAt:"original-lock",basis:{saprPeriodEnd:"2026-09-30"},advisors:{}},candidate={schemaVersion:2,status:"locked",lockedAt:"new-lock",basis:{saprPeriodEnd:"2026-09-30"},advisors:{"123":{name:"Synthetic Advisor",metrics:{syntheticValue:0.75}}}};
  const model={operationalMetrics:{updatedAt:"prior-update",monthlySummaries:{[month]:original}}};
  const events=[];
  let durable=structuredClone(model.operationalMetrics);
  const context={
    model,window:{confirm:()=>{if(changeDurableDuringConfirm)durable={...structuredClone(durable),competingWriterRevision:"newer"};return true;}},OPERATIONAL_METRICS_PATH:["data","operational-metrics.json"],
    monthEndCorrectionCandidate:()=>structuredClone(candidate),stamp:()=>"2026-10-21T12-00-00-000Z",now:()=>"2026-10-21T12:00:00Z",
    writeJson:async(parts,value)=>{const key=parts.join("/");events.push(["write",key]);if(key.startsWith("backups/")&&failBackup)throw Error("synthetic backup failure");if(key==="data/operational-metrics.json"&&failWrite)throw Error("synthetic operational-metrics write failure");if(key==="data/operational-metrics.json")durable=structuredClone(value);},
    readJson:async()=>mismatchReadback&&events.some(([type,key])=>type==="write"&&key==="data/operational-metrics.json")?{monthlySummaries:{[month]:{status:"locked",lockedAt:"other"}}}:structuredClone(durable),
    addHistory:async(type)=>{events.push(["history",type]);if(failHistory)throw Error("synthetic history write failure");},renderAll:()=>events.push(["render"])
  };
  const apply=vm.runInNewContext(app.slice(start,end)+"\nglobalThis.apply=applyMonthEndCorrection;",context);
  return{run:()=>context.apply(month),model,events,original,durable:()=>structuredClone(durable)};
}

test("verified correction persists before history and render",async()=>{
  const f=fixture();await f.run();
  assert.equal(f.model.operationalMetrics.monthlySummaries["2026-09"].correctedAt,"2026-10-21T12:00:00Z");
  assert.equal(f.model.operationalMetrics.monthlySummaries["2026-09"].correctionOf,"original-lock");
  assert.deepEqual(f.events.map(([type])=>type),["write","write","history","render"]);
});

test("verified late correction remains visible when its history append is denied",async()=>{
  const f=fixture({failHistory:true});
  await assert.rejects(f.run(),error=>error.name==="HistoryWriteError"&&/saved and verified.*history entry could not be confirmed/i.test(error.message));
  const saved=f.model.operationalMetrics.monthlySummaries["2026-09"];
  assert.equal(saved.correctedAt,"2026-10-21T12:00:00Z");
  assert.equal(saved.correctionOf,"original-lock");
  assert.ok(f.events.some(([type])=>type==="render"),"verified durable state must render before the failure is reported");
  assert.deepEqual(f.events.map(([type])=>type),["write","write","history","render"]);
});

test("backup failure leaves the original in-memory summary untouched",async()=>{
  const f=fixture({failBackup:true});await assert.rejects(f.run(),/synthetic backup failure/);
  assert.strictEqual(f.model.operationalMetrics.monthlySummaries["2026-09"],f.original);
  assert.deepEqual(f.events.map(([type])=>type),["write"]);
});

test("operational write failure rolls back in-memory summary and update timestamp",async()=>{
  const f=fixture({failWrite:true});await assert.rejects(f.run(),/synthetic operational-metrics write failure/);
  assert.strictEqual(f.model.operationalMetrics.monthlySummaries["2026-09"],f.original);
  assert.equal(f.model.operationalMetrics.updatedAt,"prior-update");
  assert.equal(f.events.some(([type])=>type==="history"),false);
});

test("mismatched readback rolls back in-memory correction and records no success",async()=>{
  const f=fixture({mismatchReadback:true});await assert.rejects(f.run(),/could not be verified after saving/);
  assert.strictEqual(f.model.operationalMetrics.monthlySummaries["2026-09"],f.original);
  assert.equal(f.model.operationalMetrics.updatedAt,"prior-update");
  assert.equal(f.events.some(([type])=>type==="history"),false);
});

test("late correction refuses to overwrite a newer durable source detected during confirmation",async()=>{
  const f=fixture({changeDurableDuringConfirm:true});
  await assert.rejects(f.run(),/Workspace changed while confirming correction/);
  assert.deepEqual(f.events,[],"a stale correction must stop before backup or write");
  assert.strictEqual(f.model.operationalMetrics.monthlySummaries["2026-09"],f.original);
  assert.equal(f.durable().competingWriterRevision,"newer");
});


test("late store-only source corrections are detected against the locked month",()=>{
  const start=app.indexOf("  function monthEndCorrectionCandidate(");
  const end=app.indexOf("  async function applyMonthEndCorrection(",start);
  assert.ok(start>=0&&end>start,"production month-end correction candidate function must exist");
  const month="2026-09";
  const existing={schemaVersion:2,status:"locked",lockedAt:"prior-lock",basis:{saprPeriodEnd:"2026-09-30",virPeriodEnd:"2026-09-30",menuPeriodEnd:"2026-09-30",mediaPeriodEnd:"2026-09-30",csiResponses:1},store:{totalGross:1000},advisors:{"123":{metrics:{totalGross:700}}}};
  const candidate={...structuredClone(existing),lockedAt:"new-lock",store:{totalGross:1100}};
  const ctx={model:{operationalMetrics:{monthlySummaries:{[month]:existing}}},buildMonthEndSummary:()=>structuredClone(candidate)};
  vm.runInNewContext(app.slice(start,end)+"\nglobalThis.findCandidate=monthEndCorrectionCandidate;",ctx);
  const found=ctx.findCandidate(month);
  assert.ok(found,"a changed verified store metric must create a late-correction candidate");
  assert.equal(JSON.parse(JSON.stringify(found.store)).totalGross,1100);
});

test("unchanged locked month does not produce a late-correction candidate",()=>{
  const start=app.indexOf("  function monthEndCorrectionCandidate(");
  const end=app.indexOf("  async function applyMonthEndCorrection(",start);
  const month="2026-09";
  const existing={schemaVersion:2,status:"locked",lockedAt:"prior-lock",basis:{saprPeriodEnd:"2026-09-30"},store:{totalGross:1000},advisors:{"123":{metrics:{totalGross:700}}}};
  const candidate={...structuredClone(existing),lockedAt:"new-lock"};
  const ctx={model:{operationalMetrics:{monthlySummaries:{[month]:existing}}},buildMonthEndSummary:()=>structuredClone(candidate)};
  vm.runInNewContext(app.slice(start,end)+"\nglobalThis.findCandidate=monthEndCorrectionCandidate;",ctx);
  assert.equal(ctx.findCandidate(month),null);
});
