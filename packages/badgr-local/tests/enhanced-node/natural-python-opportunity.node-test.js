// SPDX-License-Identifier: Apache-2.0
// Actual SQLite/locks/automatic scheduler, synthetic candidate and native
// receipts. No native process, judge container, model inference or hardware.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {configureAutomation,readAutomationSettings,scopeFor,runAutomation} from '../../src/enhanced/automation.js';
import {acquireLock,openStore,atomicPrivateJson,envelope,stableHash} from '../../src/enhanced/store.js';
import {metadataIdentity} from '../../src/enhanced/file-identity.js';
import {syntheticDualSelection} from './fixtures/dual-selection.mjs';
import {PYTHON_COMPLETE_BUDGET_MS,pythonNaturalDeadline,openNaturalPythonOpportunity,advanceNaturalPythonOpportunity,inspectNaturalPythonOpportunities,NATURAL_PYTHON_OPEN,NATURAL_PYTHON_DISPATCH,NATURAL_PYTHON_CLOSE,closedNaturalPythonOrdinaryEvidence} from '../../src/enhanced/natural-python-opportunity.js';
import {createDualAutomaticDecision,resolveDualAutomaticDecision,createDualSelectionPayload} from '../../src/enhanced/dual-rating-selection.js';
import {createPythonScheduledTicket} from '../../src/enhanced/python-scheduled-admission.js';
import {openNaturalDualRating} from '../../src/enhanced/dual-rating-automation.js';
import {PYTHON_PROTOCOL_DIGEST,PYTHON_CONFIG_DIGEST} from '../../src/enhanced/python-coding.js';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
import {freshManagedMutationVeto} from '../../src/enhanced/dual-rating-retention.js';
const ref=r=>({id:r.id,digest:stableHash(r)}),linux=process.platform==='linux'&&process.arch==='x64';
async function fixture(fn,{both=false}={}){
 const home=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'modelscout-natural-python-'))),managed=path.join(home,'managed-models'),binary=path.join(home,'native-never-executed'),file=path.join(managed,'synthetic.gguf');
 await fs.mkdir(managed,{mode:0o700});await fs.writeFile(binary,'not executable',{mode:0o600});const body=Buffer.alloc(4096);await fs.writeFile(file,body,{mode:0o600});
 const sha=createHash('sha256').update(body).digest('hex'),meta=metadataIdentity(await fs.lstat(file)),x=syntheticDualSelection({artifactSha:sha,weightBytes:body.length,fileIdentityDigest:stableHash(meta)}),store=await openStore(home);let release;
 try{
  configureAutomation({home,updates:{enabled:true,pythonCodingAuto:true,pythonCodingCutoffAt:Date.now()+7200000,...(both?{dualRatings:true,dualRatingCutoffAt:Date.now()+7200000}:{}),runtime:'llama.cpp-cuda',binary,sandboxImage:x.sandbox.imageId,contextTokens:2048,maxRunMinutes:60,maxJobMinutes:60,retention:'delete-after-test'}});
  const settings=readAutomationSettings(home),preview={...x.decisionInput.preview,settings};preview.scope=scopeFor(preview.hardware,preview.runtime,settings,null);
  const choice={scope:preview.scope,key:stableHash({scope:preview.scope,sha})};for(const r of x.store.map.values())store.add(r);
  const report=envelope('agent',{kind:'run',level:'quick',artifactId:'sha256:'+sha,automationIdentity:choice.key,scheduleRunId:'ordinary-natural-python-fixture',summary:{measured:4,attempted:4,strictSuccessRate:0,correctTasksPerMinute:0}});store.add(report);
  const life=envelope('plan',{kind:'scheduled-result',completed:true,artifactId:'sha256:'+sha,automationIdentity:choice.key,scheduleRunId:'ordinary-natural-python-fixture',reportIds:[report.id],memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}}});store.add(life);
  const state={schema:1,attempts:{[choice.key]:{status:'completed',scope:choice.scope,sha256:sha,archiveIds:[life.id,report.id]}},owned:{[sha]:{file,sha256:sha,...meta,sourceVariant:x.candidate.variant}},failures:0};atomicPrivateJson(path.join(home,'automation-state.json'),state);release=acquireLock(home);
  const args={home,state,store,settings,preview,ordered:[x.candidate],candidate:x.candidate,choice,ordinaryLifecycleId:life.id,verifySource:async()=>x.source};
  await fn({args,x,sha,state,store,home,settings,choice,life,file,release:()=>{release?.();release=null;}});
 }finally{release?.();store.close();await fs.rm(home,{recursive:true,force:true});}
}
test('durable natural opt-in and exact cutoff, full conservative one-shot budget boundary',async()=>{
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'modelscout-natural-python-settings-'));try{
 assert.equal(readAutomationSettings(home).pythonCodingAuto,false);assert.throws(()=>configureAutomation({home,updates:{pythonCodingAuto:true}}),/cutoff/);
 const now=Date.now(),settings=configureAutomation({home,updates:{pythonCodingAuto:true,pythonCodingCutoffAt:now+3600000,maxRunMinutes:60,maxJobMinutes:60}});
 assert.equal(PYTHON_COMPLETE_BUDGET_MS,2580000);
 assert.equal(pythonNaturalDeadline({settings,expiresAt:now+3600000,now,remainingMs:2584999}),null);
 assert.equal(pythonNaturalDeadline({settings,expiresAt:now+3600000,now,remainingMs:2585000}),now+2585000);
 assert.equal(pythonNaturalDeadline({settings:{...settings,maxJobMinutes:42},expiresAt:now+3600000,now,remainingMs:3600000}),null);
 assert.equal(readAutomationSettings(home).pythonCodingAuto,true);
 }finally{await fs.rm(home,{recursive:true,force:true});}
});
test('exact ordinary completion opens one opportunity and vetoes only target retention, malformed and stale proofs refuse',()=>fixture(async f=>{
 const {args,sha,state,store}=f;
 assert.equal((await openNaturalPythonOpportunity({...args,settings:{...args.settings,pythonCodingAuto:false}})).action,'skipped');
 assert.equal((await openNaturalPythonOpportunity({...args,preview:{...args.preview,hardware:{...args.preview.hardware,platform:'darwin'}}})).action,'skipped');
 assert.equal((await openNaturalPythonOpportunity({...args,ordinaryLifecycleId:'missing'})).action,'deferred');
 const r=await openNaturalPythonOpportunity(args);assert.equal(r.action,'opened',JSON.stringify(r));
 assert.equal((await openNaturalPythonOpportunity(args)).action,'skipped');assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_OPEN}).length,1);
 const snap=inspectNaturalPythonOpportunities(store);assert(!snap.unknown);assert.equal(snap.pending.length,1);
 assert.equal(freshManagedMutationVeto({store,state,artifactSha:sha,operation:'ordinary-retention'}).reason,'natural-python-exact-pending-weight');
 assert.equal(freshManagedMutationVeto({store,state,artifactSha:'f'.repeat(64),operation:'ordinary-retention'}).veto,false);
 assert.equal(freshManagedMutationVeto({store,state,artifactSha:sha,operation:'ordinary-acquisition'}).veto,false);
 const small=await advanceNaturalPythonOpportunity({...args,hardware:f.x.hardware,remainingMs:()=>2584999,selectSandbox:()=>assert.fail('no probe before complete budget'),collectNative:()=>assert.fail('must not collect')});assert.equal(small.reason,'natural-python-complete-budget-unavailable');
 const optout=await advanceNaturalPythonOpportunity({...args,allowDispatch:false,hardware:f.x.hardware,remainingMs:()=>3600000,selectSandbox:()=>assert.fail('must not probe')});assert.equal(optout.reason,'natural-python-disabled-or-dual-precedence');
 const drift=await advanceNaturalPythonOpportunity({...args,hardware:f.x.hardware,remainingMs:()=>3600000,verifySource:async()=>({...f.x.source,commit:'c'.repeat(40)}),selectSandbox:()=>assert.fail('no probe on changed source')});assert.equal(drift.action,'deferred');assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_DISPATCH}).length,0);
 assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_CLOSE}).length,0);assert.equal(closedNaturalPythonOrdinaryEvidence({store,state,artifactSha:sha,scope:f.choice.scope}),null);
 store.add(envelope('plan',{kind:NATURAL_PYTHON_CLOSE,opportunity:{id:'missing'}}));assert(inspectNaturalPythonOpportunities(store).unknown);
 assert.equal(freshManagedMutationVeto({store,state,artifactSha:sha,operation:'ordinary-retention'}).veto,true);
}));
test('actual code-owned ticket handoff with fresh synthetic selection refuses real source drift before intent, closes no-session without model replay',{skip:!linux},()=>fixture(async f=>{
 const {args,store,state,sha,x}=f;assert.equal((await openNaturalPythonOpportunity(args)).action,'opened');
 const collectNative=async({hardwareRow,sourceProof,alias})=>({...x.native.payload,hardware:ref(hardwareRow),sourceProof,alias}),collectLocal=async({decision})=>({...x.local.payload,decision:ref(decision),fileIdentityDigest:stableHash(metadataIdentity(state.owned[sha])),ownedIdentityDigest:stableHash(metadataIdentity(state.owned[sha]))});
 const a=await advanceNaturalPythonOpportunity({...args,hardware:x.hardware,remainingMs:()=>3600000,selectSandbox:async()=>x.sandbox.imageId,collectNative,collectLocal});
 assert.equal(a.action,'settled',JSON.stringify(a));assert.equal(a.reason,'no-session-intent');assert.equal(a.attempted,true);assert.equal(a.measured,false);
 const snap=inspectNaturalPythonOpportunities(store);assert.equal(snap.pending.length,0);assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_DISPATCH}).length,1);assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_CLOSE}).length,1);assert.equal(store.list({kind:'plan',payloadKind:'python-coding-scheduled-intent-v1'}).length,0);
 assert.equal(freshManagedMutationVeto({store,state,artifactSha:sha,operation:'ordinary-retention'}).veto,false);assert(closedNaturalPythonOrdinaryEvidence({store,state,artifactSha:sha,scope:f.choice.scope}));
 const again=await advanceNaturalPythonOpportunity({...args,hardware:x.hardware,remainingMs:()=>3600000,selectSandbox:()=>assert.fail('no repeated opportunity')});assert.equal(again.action,'idle');
 assert.equal((await openNaturalPythonOpportunity(args)).action,'skipped');assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_DISPATCH}).length,1);
}));

test('dual obligation remains prior, Python hold is independently exact',()=>fixture(async f=>{
 const {args,state,store,x,sha}=f;assert.equal((await openNaturalPythonOpportunity(args)).action,'opened');
 const dual=await openNaturalDualRating({...args,sandboxImage:x.sandbox.imageId,remainingMs:()=>3600000,collectNative:async({hardwareRow})=>({...x.native.payload,hardware:ref(hardwareRow)}),collectLocal:async({decision})=>({...x.local.payload,decision:ref(decision),fileIdentityDigest:stableHash(metadataIdentity(state.owned[sha])),ownedIdentityDigest:stableHash(metadataIdentity(state.owned[sha]))})});
 assert.equal(dual.action,'opened',JSON.stringify(dual));
 const result=await advanceNaturalPythonOpportunity({...args,hardware:x.hardware,remainingMs:()=>3600000,selectSandbox:()=>assert.fail('dual takes precedence')});assert.equal(result.reason,'natural-python-disabled-or-dual-precedence');assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_DISPATCH}).length,0);
},{both:true}));
test('historical fact of cutoff closes only never-dispatched exact opportunity, no model starts or scores',()=>fixture(async f=>{
 const {args,state,store,sha,x}=f,old=Date.now()-7200000,stamp=n=>new Date(old+n).toISOString(),settings={...args.settings,pythonCodingCutoffAt:old+3600000},preview={...args.preview,settings};
 const h=envelope('hardware',preview.hardware,{at:stamp(0)});store.add(h);
 const decision=envelope('plan',createDualAutomaticDecision({store,preview,ordered:args.ordered,candidate:args.candidate,choice:args.choice,hardwareRow:h}),{at:stamp(1)});store.add(decision);
 const report=envelope('agent',{kind:'run',level:'quick',artifactId:'sha256:'+sha,automationIdentity:args.choice.key,scheduleRunId:'historical-ordinary-python-fixture',summary:{measured:4,attempted:4,strictSuccessRate:0,correctTasksPerMinute:0}},{at:stamp(2)});store.add(report);
 const life=envelope('plan',{kind:'scheduled-result',completed:true,artifactId:'sha256:'+sha,automationIdentity:args.choice.key,scheduleRunId:'historical-ordinary-python-fixture',reportIds:[report.id],memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}}},{at:stamp(3)});store.add(life);
 state.attempts[args.choice.key].archiveIds=[life.id,report.id];atomicPrivateJson(path.join(f.home,'automation-state.json'),state);
 const facts=resolveDualAutomaticDecision(decision,store),opportunityId=stableHash({kind:NATURAL_PYTHON_OPEN,artifactSha:sha,revision:facts.revision,scope:decision.payload.choiceScope,hardwareDigest:facts.hardwareDigest,sourceDigest:stableHash(x.source),protocolDigest:PYTHON_PROTOCOL_DIGEST,configDigest:PYTHON_CONFIG_DIGEST});
 const op=envelope('plan',{kind:NATURAL_PYTHON_OPEN,schema:1,opportunityId,artifactSha:sha,decision:ref(decision),ordinaryLifecycle:ref(life),sourceProof:x.source,ownedIdentityDigest:stableHash(metadataIdentity(state.owned[sha])),expiresAt:old+3600000},{id:'natural-python-op-'+opportunityId,at:stamp(4)});store.add(op);
 assert(!inspectNaturalPythonOpportunities(store).unknown);assert.equal(freshManagedMutationVeto({store,state,artifactSha:sha,operation:'ordinary-retention'}).veto,true);
 const result=await advanceNaturalPythonOpportunity({...args,allowDispatch:false,hardware:x.hardware,remainingMs:()=>3600000,selectSandbox:()=>assert.fail('cutoff must not probe')});assert.equal(result.action,'idle');
 const snap=inspectNaturalPythonOpportunities(store);assert.equal(snap.pending.length,0);assert.equal(snap.opportunities.get(opportunityId).closed.payload.disposition,'cutoff-unstarted');
 assert.equal(closedNaturalPythonOrdinaryEvidence({store,state,artifactSha:sha,scope:args.choice.scope}).reportId,report.id);
 assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_DISPATCH}).length,0);
}));
test('real natural automation opens exact Python opportunity before delete-after-test; no ordinary retest or model download for pending Python work', {skip:!linux},async()=>{
 const home=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'modelscout-python-natural-hook-')));let store;
 try{
  const binary=path.join(home,'native-not-executable');await fs.writeFile(binary,'not executed',{mode:0o600});
  const body=Buffer.alloc(4096);body.write('GGUF');body.writeUInt32LE(3,4);body.writeBigUInt64LE(0n,8);body.writeBigUInt64LE(1n,16);const k='general.file_type';body.writeBigUInt64LE(BigInt(k.length),24);body.write(k,32);body.writeUInt32LE(4,32+k.length);body.writeUInt32LE(15,36+k.length);
  const x=syntheticDualSelection({artifactSha:createHash('sha256').update(body).digest('hex'),weightBytes:body.length}),start=Date.now();store=await openStore(home);
  configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',maxCandidates:1,pythonCodingAuto:true,pythonCodingCutoffAt:start+7200000,binary,contextTokens:2048,intervalHours:.25,maxRunMinutes:60,maxJobMinutes:60}});
  let output,ordinary=0,transfers=0;
  const deps={detect:async()=>x.hardware,discover:async()=>({variants:[x.candidate.variant],errors:[],incomplete:false}),sandboxChoice:async()=>x.sandbox.imageId,verifySandbox:async()=>x.sandbox,verifyRunnerSource:async()=>x.source,
   download:async opts=>{transfers++;const d=await downloadHfGguf({...opts,fetchImpl:async()=>new Response(body,{headers:{'content-length':String(body.length)}})});output=d.output;return d;},
   execute:async ({config})=>{assert.equal(config.benchmarkMode,'agent');ordinary++;const c=config.candidates[0],common={artifactId:'sha256:'+c.sha256,automationIdentity:config.automationIdentity,scheduleRunId:'ordinary-natural-python-hook'},report=envelope('agent',{...common,kind:'run',level:'quick',summary:{attempted:4,measured:4,strictSuccessRate:0,correctTasksPerMinute:0}});store.add(report);const life=envelope('plan',{...common,kind:'scheduled-result',completed:true,reportIds:[report.id],memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}}});store.add(life);return {executed:1,results:[{status:'completed',resultId:life.id}]};},
   deleteOwned:async()=>assert.fail('must preserve active Python-owned pending weight')};
  let clock=start;const first=await runAutomation({home,store,deps,now:()=>clock});assert.equal(ordinary,1);assert.equal(transfers,1);assert.equal(first.naturalPython?.action,'opened',JSON.stringify({reason:first.reason,naturalPython:first.naturalPython}));assert.equal(inspectNaturalPythonOpportunities(store).pending.length,1);assert((await fs.stat(output)).isFile());
  // Advance a later ordinary cycle into a changed current source; pending
  // proof survives, no old queue replays and no fake Python trial.
  clock+=16*60000;deps.verifyRunnerSource=async()=>({...x.source,commit:'c'.repeat(40)}); const second=await runAutomation({home,store,deps,now:()=>clock});
  assert.equal(ordinary,1);assert.equal(transfers,1);assert.equal(second.naturalPython?.action,'deferred',JSON.stringify(second.naturalPython));assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_DISPATCH}).length,0);assert.equal(inspectNaturalPythonOpportunities(store).pending.length,1);assert((await fs.stat(output)).isFile());
 }finally{store?.close();await fs.rm(home,{recursive:true,force:true});}
});

test('archive-first dispatch interrupted before scheduler intent reconciles after reopen with no child; late orphan refuses retention', {skip:!linux},()=>fixture(async f=>{
 const {args,store,state,sha,x}=f;assert.equal((await openNaturalPythonOpportunity(args)).action,'opened');const o=inspectNaturalPythonOpportunities(store).pending[0];
 const hardware=envelope('hardware',x.hardware);store.add(hardware);const native=envelope('plan',{...x.native.payload,hardware:ref(hardware),sourceProof:x.source});store.add(native);
 const local=envelope('plan',{...x.local.payload,decision:ref(o.d),fileIdentityDigest:stableHash(metadataIdentity(state.owned[sha])),ownedIdentityDigest:stableHash(metadataIdentity(state.owned[sha]))});store.add(local);
 const selection=envelope('plan',createDualSelectionPayload({store,decision:o.d,native,local}));store.add(selection);
 const releaseSchedule=acquireLock(path.join(f.home,'schedule'));let ticket;try{ticket=await createPythonScheduledTicket({home:f.home,store,selection,deadline:Date.now()+3600000});const payload={kind:NATURAL_PYTHON_DISPATCH,schema:1,opportunity:ref(o.row),selection:ref(selection),sessionId:ticket.sessionId,deadline:ticket.config.pythonCoding.deadline};store.add(envelope('plan',payload,{id:'natural-python-dispatch-'+o.p.opportunityId}));}finally{releaseSchedule();}
 assert.equal(inspectNaturalPythonOpportunities(store).pending.length,1);assert.equal(freshManagedMutationVeto({store,state,artifactSha:sha,operation:'ordinary-retention'}).veto,true);
 const reopened=await openStore(f.home);try{
  const blocked=await advanceNaturalPythonOpportunity({...args,store:reopened,allowDispatch:false,hardware:x.hardware,remainingMs:()=>3600000,verifySource:async()=>({...x.source,commit:'c'.repeat(40)}),selectSandbox:()=>assert.fail('recovery is archive-only')});assert.equal(blocked.action,'hold');assert.equal(inspectNaturalPythonOpportunities(reopened).pending.length,1);
  const a=await advanceNaturalPythonOpportunity({...args,store:reopened,allowDispatch:false,hardware:x.hardware,remainingMs:()=>3600000,selectSandbox:()=>assert.fail('recovery is archive-only')});assert.equal(a.action,'idle');
  const recovered=inspectNaturalPythonOpportunities(reopened);assert.equal(recovered.pending.length,0);assert.equal(recovered.opportunities.get(o.p.opportunityId).closed.payload.disposition,'no-session-intent');
  const late=envelope('plan',{kind:'python-coding-scheduled-intent-v1',artifactId:'sha256:'+sha,automationIdentity:ticket.sessionId},{id:'python-intent-'+ticket.sessionId});reopened.add(late);
  assert(inspectNaturalPythonOpportunities(reopened).unknown);assert(freshManagedMutationVeto({store:reopened,state,artifactSha:sha,operation:'ordinary-retention'}).veto);
 }finally{reopened.close();}
}));

test('cap2 protects only admitted weights; stale oldest does not starve independently eligible second',()=>fixture(async f=>{
 const {args,state,store,home,sha,x}=f;assert.equal((await openNaturalPythonOpportunity(args)).action,'opened');
 async function addCandidate(byte){const body=Buffer.alloc(4096,byte),artifactSha=createHash('sha256').update(body).digest('hex'),file=path.join(home,'managed-models','synthetic-'+byte+'.gguf');await fs.writeFile(file,body,{mode:0o600});const meta=metadataIdentity(await fs.lstat(file)),other=syntheticDualSelection({artifactSha,weightBytes:body.length,fileIdentityDigest:stableHash(meta)}),candidate=other.candidate,catalog=envelope('catalog',{automationCatalog:true,variants:[candidate.variant]});store.add(catalog);
  const preview={...args.preview,catalogId:catalog.id,candidates:[candidate]},choice={scope:preview.scope,key:stableHash({scope:preview.scope,sha:artifactSha})},common={artifactId:'sha256:'+artifactSha,automationIdentity:choice.key,scheduleRunId:'ordinary-'+byte},report=envelope('agent',{...common,kind:'run',level:'quick',summary:{attempted:4,measured:4,strictSuccessRate:0,correctTasksPerMinute:0}});store.add(report);const life=envelope('plan',{...common,kind:'scheduled-result',completed:true,reportIds:[report.id],memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}}});store.add(life);
  state.owned[artifactSha]={...meta,file,sha256:artifactSha,sourceVariant:candidate.variant};state.attempts[choice.key]={status:'completed',scope:choice.scope,sha256:artifactSha,archiveIds:[life.id,report.id]};atomicPrivateJson(path.join(home,'automation-state.json'),state);
  const result=await openNaturalPythonOpportunity({...args,preview,ordered:[candidate],candidate,choice,ordinaryLifecycleId:life.id});return {artifactSha,choice,result};}
 const second=await addCandidate(1);assert.equal(second.result.action,'opened');const third=await addCandidate(2);assert.equal(third.result.reason,'natural-python-pending-cap');
 assert.equal(inspectNaturalPythonOpportunities(store).pending.length,2);assert(freshManagedMutationVeto({store,state,artifactSha:sha,operation:'ordinary-retention'}).veto);assert(freshManagedMutationVeto({store,state,artifactSha:second.artifactSha,operation:'ordinary-retention'}).veto);assert.equal(freshManagedMutationVeto({store,state,artifactSha:third.artifactSha,operation:'ordinary-retention'}).veto,false);
 state.owned[sha].sourceVariant={...state.owned[sha].sourceVariant,changed:true};atomicPrivateJson(path.join(home,'automation-state.json'),state);const seen=[];
 const a=await advanceNaturalPythonOpportunity({...args,hardware:x.hardware,remainingMs:()=>3600000,selectSandbox:async()=>x.sandbox.imageId,collectNative:async({hardwareRow,sourceProof,alias})=>({...x.native.payload,hardware:ref(hardwareRow),sourceProof,alias}),collectLocal:async({decision})=>{seen.push(decision.payload.choiceKey);throw Error('synthetic independent local proof refusal before ticket');}});
 assert.equal(a.action,'deferred');assert.deepEqual(seen,[second.choice.key]);assert.equal(store.list({kind:'plan',payloadKind:NATURAL_PYTHON_DISPATCH}).length,0);assert.equal(inspectNaturalPythonOpportunities(store).pending.length,2);
}));
