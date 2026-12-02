"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const source=fs.readFileSync(path.join(__dirname,"..","assets/moondog-write-authority.js"),"utf8");

test("production write authority exposes a monotonic epoch across revoke and revalidation",()=>{
  const context=vm.createContext({
    location:{protocol:"test:"},
    __MOONDOG_TEST_WRITE_AUTHORITY__:true,
    TextEncoder,
    TextDecoder
  });
  vm.runInContext(source,context);
  const authority=context.MoonDogWriteAuthority;
  const initial=authority.authorityEpoch;
  assert.equal(authority.canWrite,false);

  authority.enableForTest();
  const firstGrant=authority.authorityEpoch;
  assert.equal(authority.canWrite,true);
  assert.ok(firstGrant>initial,"grant advances the epoch");

  authority.disable();
  const revoked=authority.authorityEpoch;
  assert.equal(authority.canWrite,false);
  assert.ok(revoked>firstGrant,"revocation advances the epoch");

  authority.enableForTest();
  assert.equal(authority.canWrite,true);
  assert.ok(authority.authorityEpoch>revoked,"a later verified grant cannot restore an older operation's epoch");
});
