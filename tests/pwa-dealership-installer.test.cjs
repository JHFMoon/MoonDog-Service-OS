'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const f=require('./helpers/pwa_install_fixture.cjs');
const source=fs.readFileSync(path.join(__dirname,'../distribution/site/web-preview/setup.mjs'),'utf8');
const app=fs.readFileSync(path.join(__dirname,'../assets/app.js'),'utf8');
const PROFILE={name:'Example Motors (SYNTHETIC TEST ONLY)',code:'0001',brand:'',timeZone:'America/Los_Angeles'};
const VERSION='0.10.18-beta.456',COMMIT='a'.repeat(40),SITE='https://jhfmoon.github.io/MoonDog-Service-OS/';
const mergeStart=app.indexOf('  function defaultManagementFor('),mergeEnd=app.indexOf('  async function importCdkRepairOrdersDocx(',mergeStart);
const ownershipStart=app.indexOf('  function verifyBackupStoreOwnership('),ownershipEnd=app.indexOf('  async function restoreSelectedBackup()',ownershipStart);
assert.ok(mergeStart>=0&&mergeEnd>mergeStart&&ownershipStart>=0&&ownershipEnd>ownershipStart);
function productionMerge(state){
 const context={model:{state},CLOSED_RO_RETENTION_DAYS:730,
  canonicalCdkStatus:value=>value==='Review'?'Ready for Review':value==='Working'?'Being Repaired':''};
 return vm.runInNewContext(app.slice(mergeStart,mergeEnd)+'\n({mergeCompleteOpenRoRecords})',context).mergeCompleteOpenRoRecords;
}
const backupOwnerCheck=vm.runInNewContext(app.slice(ownershipStart,ownershipEnd)+'\nverifyBackupStoreOwnership',{});
async function stablePlan(){
 const plan=await f.plan();
 for(const name of ['jszip.min.js','pdf.min.js','pdf.worker.min.js'])plan.files.push({path:'System Files/vendor/'+name,bytes:f.bytes('SYNTHETIC vendor '+name)});
 const manifest=plan.files.find(x=>x.path==='INSTALLATION-MANIFEST.json'),value=JSON.parse(new TextDecoder().decode(manifest.bytes));
 value.files=[];for(const file of plan.files)if(file!==manifest)value.files.push({path:file.path,size:file.bytes.length,sha256:await f.hash(file.bytes)});
 manifest.bytes=f.bytes(JSON.stringify(value));return plan;
}
async function transport(wrongHash=false){
 const names=['index.html','assets/app.js','assets/styles.css','assets/freshness.js','vendor/xlsx.full.min.js'],files=[];
 for(const name of names){const bytes=f.bytes('SYNTHETIC verified Beta '+name);files.push({path:name,action:'put',sha256:await f.hash(bytes),contentBase64:Buffer.from(bytes).toString('base64')});}
 const pkg=f.bytes(JSON.stringify({formatVersion:1,version:VERSION,approvedFiles:names,files})),prefix='https://raw.githubusercontent.com/JHFMoon/MoonDog-Service-OS/'+COMMIT+'/';
 const manifest=f.bytes(JSON.stringify({stable:{version:'0.10.17'},beta:{version:VERSION,sha256:wrongHash?'0'.repeat(64):await f.hash(pkg),migrationRequired:false,minimumCompatibleVersion:'0.10.9',packageUrl:'https://raw.githubusercontent.com/JHFMoon/MoonDog-Service-OS/main/updates/packages/moondog-'+VERSION+'.json'}}));
 const responses=new Map([[SITE+'site-version.json',f.bytes(JSON.stringify({mainSha:COMMIT}))],[prefix+'updates/manifest.json',manifest],[prefix+'updates/packages/moondog-'+VERSION+'.json',pkg]]),calls=[];
 return {calls,async fetch(url,options){
  assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');calls.push(url);
  const bytes=responses.get(url);if(!bytes)throw Error('Unexpected synthetic transport request');
  return {ok:true,url,type:'cors',redirected:false,headers:{get:()=>String(bytes.length)},body:{getReader(){let sent=false;return {async read(){if(sent)return {done:true};sent=true;return {done:false,value:bytes};},async cancel(){}};}}};
 }};
}
async function harness({profile=PROFILE,consent=true,quota=10**9,wrongHash=false,storage=f.storage(),saved=new Map()}={}){
 const plan=await stablePlan(),network=await transport(wrongHash),nodes=new Map(),messages=[];
 storage.estimate=async()=>({quota,usage:0});storage.persist=async()=>false;
 const $=id=>{if(!nodes.has(id))nodes.set(id,{value:'',checked:false,handlers:{},addEventListener(type,fn){this.handlers[type]=fn;}});return nodes.get(id);};
 $('workspaceMode').value='operational';$('consent').checked=consent;
 for(const[key,id]of Object.entries({name:'enrollmentName',code:'enrollmentCode',brand:'enrollmentBrand',timeZone:'enrollmentTimeZone'}))$(id).value=profile[key];
 const context=vm.createContext({$,busy:false,activePreview:null,verifiedBetaOffer:null,open:$('openApp'),offlineShellError:null,websiteAvailable:true,
  navigator:{storage,locks:f.locks,serviceWorker:{}},crypto:f.webcrypto,release:{version:'0.10.17',sha256:await f.hash(f.zip)},
  MoonDogFreshInstall:{inspectVerifiedZip:async()=>plan},localStorage:{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)},PREVIOUS:'pointer',
  shellReady:Promise.resolve(),fetch:network.fetch,sha:f.hash,status:message=>messages.push(message),enterApplication(){},
  ...await import('../src/pwa/browser_workspace_enrollment.mjs'),...await import('../src/pwa/opfs-store.mjs'),
  ...await import('../src/pwa/install_verified_browser_store.mjs'),...await import('../src/pwa/initialize_fresh_browser_workspace.mjs'),
  ...await import('../src/pwa/verified_beta_transport.mjs'),...await import('../src/pwa/browser_software_candidates.mjs'),...await import('../src/pwa/browser_software_selection.mjs')});
 vm.runInContext(source.slice(source.indexOf('function selectedWorkspaceMode('),source.indexOf('async function registerPreviewWorker(')),context);
 vm.runInContext(source.slice(source.indexOf('async function requireBrowserCapacity('),source.indexOf('async function readSiteBytes('))+';globalThis.runInstall=installPreview;',context);
 return {$,context,storage,network,saved,messages,plan,async install(recovery){await context.runInstall(async()=>f.zip,recovery);},pointer(){return JSON.parse(saved.get('pointer')||'null');}};
}
test('explicit dealership confirmation installs verified Beta, retains original authority and seeds no invented reports',async()=>{
 const h=await harness();await h.install();const pointer=h.pointer();assert.ok(pointer,h.messages.at(-1));assert.equal(pointer.version,'0.10.17');assert.equal(pointer.mode,'operational');
 assert.match(h.$('openApp').href,/0\.10\.18-beta\.456/);
 const {openExistingStore}=await import('../src/pwa/opfs-store.mjs'),{identity,store}=await openExistingStore({storage:h.storage,storeId:pointer.storeId});
 assert.deepEqual(identity.enrollment.store,PROFILE);
 const data=await(await store.getDirectoryHandle('System Files')).getDirectoryHandle('Workspace').then(x=>x.getDirectoryHandle('data'));
 assert.deepEqual([...data.map.keys()],['settings.json']);assert.equal(JSON.parse(await(await(await data.getFileHandle('settings.json')).getFile()).text()).store.code,'0001');
 const selection=await(await import('../src/pwa/browser_software_selection.mjs')).inspectActiveBrowserSoftware({storage:h.storage,crypto:f.webcrypto,storeId:pointer.storeId});assert.equal(selection.version,VERSION);
});
test('missing confirmation, incomplete store configuration and failed Beta hash never create a saved pointer',async()=>{
 for(const options of [{consent:false},{profile:{...PROFILE,code:''}},{wrongHash:true}]){
  const h=await harness(options);await h.install();assert.equal(h.pointer(),null);assert.equal(h.storage.root.map.size,0);
  if(!options.wrongHash)assert.equal(h.network.calls.length,0);
  else assert.match(h.messages.at(-1),/SHA-256 mismatch/);
 }
});
test('changing Workspace type clears prior synthetic consent',async()=>{
 const h=await harness();h.$('workspaceMode').handlers.change();assert.equal(h.$('consent').checked,false);await h.install();assert.equal(h.network.calls.length,0);assert.equal(h.pointer(),null);
});
test('enrolled external recovery confirms the matching profile and restores into a fresh verified Beta Workspace',async()=>{
 const a=await harness();await a.install();const original=a.pointer(),api=await import('../src/pwa/synthetic_external_backup.mjs');
 const backup=await api.createBrowserExternalBackup({storage:a.storage,crypto:f.webcrypto,locks:f.locks,storeId:original.storeId,version:original.version,expectedManifestHash:original.manifestHash});
 const recovery={api,backup,sourceStoreId:backup.storeId,checksum:backup.sha256},b=await harness();await b.install(recovery);const restored=b.pointer();assert.ok(restored,b.messages.at(-1));
 assert.notEqual(restored.storeId,original.storeId);assert.equal(restored.workspaceId,original.workspaceId);assert.match(b.$('openApp').href,/0\.10\.18-beta\.456/);
 const wrong=await harness({profile:{...PROFILE,code:'0002'}});await wrong.install(recovery);assert.equal(wrong.pointer(),null);assert.equal(wrong.storage.root.map.size,0);assert.equal(wrong.network.calls.length,0);assert.match(wrong.messages.at(-1),/different dealership/);
});

test('two independently enrolled synthetic stores keep overlapping Open RO identifiers and manager edits isolated',async()=>{
 const storageA=f.storage(),storageB=f.storage(),savedA=new Map(),savedB=new Map();
 const profileA={...PROFILE,code:'9001',brand:'Dodge'},profileB={...PROFILE,code:'9001',brand:'BMW'};
 const a=await harness({profile:profileA,storage:storageA,saved:savedA});await a.install();const pointerA=a.pointer();
 const b=await harness({profile:profileB,storage:storageB,saved:savedB});await b.install();const pointerB=b.pointer();
 assert.notEqual(pointerA.storeId,pointerB.storeId,'each confirmed Guided Setup must get its own physical OPFS store');
 assert.notEqual(pointerA.workspaceId,pointerB.workspaceId,'independent operational stores must not share a Workspace identity');
 const {openExistingStore}=await import('../src/pwa/opfs-store.mjs');
 const openedA=await openExistingStore({storage:storageA,storeId:pointerA.storeId}),openedB=await openExistingStore({storage:storageB,storeId:pointerB.storeId});
 assert.deepEqual(openedA.identity.enrollment.store,profileA);
 assert.deepEqual(openedB.identity.enrollment.store,profileB);
 const dataFor=async opened=>{
  const system=await opened.store.getDirectoryHandle('System Files');
  return (await system.getDirectoryHandle('Workspace')).getDirectoryHandle('data');
 };
 const dataA=await dataFor(openedA),dataB=await dataFor(openedB);
 const settingsA=JSON.parse(await f.saved(dataA,'settings.json')),settingsB=JSON.parse(await f.saved(dataB,'settings.json'));
 assert.throws(()=>backupOwnerCheck(settingsA,settingsB,true),/Needs Review/,
  'the production restore authority rejects a same-name/code backup from the other brand');
 const previous=brand=>({schemaVersion:1,updatedAt:'2026-11-19T09:00:00.000Z',
  records:[{id:'synthetic-overlap',ro:'SYN-301',sourceStatus:'Working',advisor:'Synthetic Advisor 101',
   sourceFields:{'RO Number':'SYN-301','Source Status':'Working','Advisor':'Synthetic Advisor 101'},
   management:{status:'Being Repaired',owner:`Synthetic ${brand} Manager`,nextAction:`Review ${brand} follow-up`,
    reviewDate:'2026-11-20',updatedAt:'2026-11-19T08:55:00.000Z'}}],closedRecords:[],
  source:{fileName:`synthetic-open-ro-${brand}.csv`,importedAt:'2026-11-19T08:50:00.000Z'}});
 const imported=brand=>({id:'synthetic-overlap',ro:'SYN-301',sourceStatus:'Review',advisor:`Synthetic ${brand} Advisor 101`,
  sourceFields:{'RO Number':'SYN-301','Source Status':'Review','Advisor':`Synthetic ${brand} Advisor 101`},
  management:{owner:'Must not replace manager history'}});
 const reconcile=(brand)=>productionMerge(previous(brand))([imported(brand)],'2026-11-19T10:00:00.000Z',`synthetic-open-ro-${brand}.csv`);
 const resultA=reconcile('Dodge'),resultB=reconcile('BMW');
 const saveState=async(data,value)=>{
  const file=await data.getFileHandle('current-state.json',{create:true}),writer=await file.createWritable({keepExistingData:false});
  await writer.write(JSON.stringify(value));await writer.close();
  return JSON.parse(await f.saved(data,'current-state.json'));
 };
 const readA=await saveState(dataA,resultA),readB=await saveState(dataB,resultB);
 assert.equal(readA.records[0].management.owner,'Synthetic Dodge Manager');
 assert.equal(readB.records[0].management.owner,'Synthetic BMW Manager');
 assert.equal(readA.records[0].sourceFields['Source Status'],'Review');
 assert.equal(readB.records[0].sourceFields['Source Status'],'Review');
 assert.equal(readA.records[0].sourceFields.Advisor,'Synthetic Dodge Advisor 101');
 assert.equal(readB.records[0].sourceFields.Advisor,'Synthetic BMW Advisor 101');
 assert.equal(JSON.parse(await f.saved(dataA,'current-state.json')).records[0].management.owner,'Synthetic Dodge Manager',
  'writing and reading Store B cannot replace Store A manual history');
});
