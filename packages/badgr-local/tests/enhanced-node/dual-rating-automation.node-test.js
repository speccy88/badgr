// SPDX-License-Identifier: Apache-2.0
// Synthetic archive + private temp state only, no native runtime or model.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createHash} from 'node:crypto';
import {runScheduledWorkflow} from '../../src/enhanced/scheduled-workflow.js';
import {syntheticDualSelection} from './fixtures/dual-selection.mjs';
import {openNaturalDualRating,advanceNaturalDualRating,dualWorkflowConfig,closedDualOrdinaryEvidence} from '../../src/enhanced/dual-rating-automation.js';
import {acquireLock,atomicPrivateJson,envelope,stableHash} from '../../src/enhanced/store.js';
import {inspectDualObligations} from '../../src/enhanced/dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers} from '../../src/enhanced/dual-rating-evidence.js';
import {planDualRatingNext} from '../../src/enhanced/dual-rating-plan.js';
import {metadataIdentity} from '../../src/enhanced/file-identity.js';
import {readAutomationSettings,configureAutomation} from '../../src/enhanced/automation.js';
const ref=r=>({id:r.id,digest:stableHash(r)});
async function fixture(fn){const home=fs.mkdtempSync(path.join(os.tmpdir(),'badgr-dual-auto-')),managed=path.join(home,'managed-models');fs.mkdirSync(managed);const binary=path.join(home,'synthetic-binary');fs.writeFileSync(binary,'not executed');
 const body=Buffer.alloc(4096);body.write('GGUF');body.writeUInt32LE(3,4);body.writeBigUInt64LE(0n,8);body.writeBigUInt64LE(1n,16);const k='general.file_type';body.writeBigUInt64LE(BigInt(k.length),24);body.write(k,32);body.writeUInt32LE(4,32+k.length);body.writeUInt32LE(15,36+k.length);
 const file=path.join(managed,'dummy.gguf');fs.writeFileSync(file,body,{mode:0o600});const metadata=metadataIdentity(fs.lstatSync(file)),x=syntheticDualSelection({artifactSha:createHash('sha256').update(body).digest('hex'),weightBytes:body.length,fileIdentityDigest:stableHash(metadata)});
 const store={...x.store,add:r=>{x.store.map.set(r.id,r);return r;}};
 const candidate=x.candidate,settings={...x.decisionInput.preview.settings,binary,dualRatings:true,dualRatingHours:48,dualRatingCutoffAt:1000+48*3600000,maxJobMinutes:0,stabilizationSeconds:10,stabilizationWaitSeconds:60},choice=x.decisionInput.choice,preview={...x.decisionInput.preview,settings};
 const state={schema:1,attempts:{},owned:{[x.artifactSha]:{file,sha256:x.artifactSha,...metadata,sourceVariant:candidate.variant}},failures:0};
 const report=envelope('agent',{kind:'run',level:'quick',artifactId:'sha256:'+x.artifactSha,automationIdentity:choice.key,scheduleRunId:'ordinary-fixture',summary:{measured:4,attempted:4,strictSuccessRate:0,correctTasksPerMinute:0}});store.add(report);
 const lifecycle=envelope('plan',{kind:'scheduled-result',completed:true,artifactId:'sha256:'+x.artifactSha,automationIdentity:choice.key,scheduleRunId:'ordinary-fixture',reportIds:[report.id],memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}}});store.add(lifecycle);state.attempts[choice.key]={status:'completed',sha256:x.artifactSha,scope:choice.scope,archiveIds:[lifecycle.id,report.id]};
 atomicPrivateJson(path.join(home,'automation-state.json'),state);atomicPrivateJson(path.join(home,'automation-settings.json'),settings);const release=acquireLock(home);let at=1000;
 const collectNative=async({hardwareRow})=>({...x.native.payload,hardware:ref(hardwareRow)}),collectLocal=async({decision})=>({...x.local.payload,decision:ref(decision),fileIdentityDigest:stableHash(metadataIdentity(state.owned[x.artifactSha])),ownedIdentityDigest:stableHash(metadataIdentity(state.owned[x.artifactSha]))}),verifySource=async()=>x.source,now=()=>at,remainingMs=()=>3600000;
 try{await fn({x,home,store,settings,state,preview,candidate,choice,ordered:[candidate],ordinaryLifecycleId:lifecycle.id,sandboxImage:x.sandbox.imageId,now,remainingMs,collectNative,collectLocal,verifySource,advance:ms=>at+=ms});}finally{release();fs.rmSync(home,{recursive:true,force:true});}
}
test('rating automation is default off and horizon explicitly bounded',async()=>{const home=fs.mkdtempSync(path.join(os.tmpdir(),'badgr-dual-settings-'));try{assert.equal(readAutomationSettings(home).dualRatings,false);assert.throws(()=>configureAutomation({home,updates:{dualRatingHours:49}}),/dualRatingHours/);assert.equal(configureAutomation({home,updates:{dualRatings:true,dualRatingCutoffAt:Date.now()+3600000}}).dualRatings,true);}finally{fs.rmSync(home,{recursive:true,force:true});}});
test('natural guarded completion opens exactly one owned obligation despite zero ordinary quality; no manual fabricated scope',()=>fixture(async f=>{
 assert.equal((await openNaturalDualRating({...f,settings:{...f.settings,dualRatings:false}})).action,'skipped');
 assert.equal((await openNaturalDualRating({...f,ordinaryLifecycleId:'missing'})).action,'deferred');
 const a=await openNaturalDualRating(f);assert.equal(a.action,'opened',a.reason);assert.equal(a.artifactSha,f.x.artifactSha);
 assert.equal(inspectDualObligations({store:f.store,heads:f.state.dualRatingHeads,verify:dualArchiveEvidenceVerifiers}).protectedShas.size,1);
 assert.equal((await openNaturalDualRating(f)).action,'skipped');
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.home,'automation-state.json'))),f.state);assert(!fs.existsSync(path.join(f.home,'schedule','run.lock')));
 const group=inspectDualObligations({store:f.store,heads:f.state.dualRatingHeads,verify:dualArchiveEvidenceVerifiers}).groups.get(a.obligation),p=planDualRatingNext({store:f.store,heads:f.state.dualRatingHeads,now:f.now(),remainingMs:1800000});
 const config=dualWorkflowConfig({...f,proposal:p,group,now:f.now(),remainingMs:3600000});
 assert.equal(config.dualRating.dispatchId,p.dispatchId);assert.equal(config.candidates[0].sha256,f.x.artifactSha);assert.equal(config.fitPolicy,'safe-fit');assert.equal(config.benchmark.contextTokens,4096);assert.equal(config.benchmarkMode,'agent');assert.equal(config.sandboxImage,f.x.sandbox.imageId);
 assert.throws(()=>dualWorkflowConfig({...f,settings:f.settings,proposal:p,group,now:f.now(),remainingMs:10000}),/budget/);
}));
test('opt-out never dispatches; expired untouched lanes close by exact archive proof with zero measured cases, not zero rating',()=>fixture(async f=>{
 const a=await openNaturalDualRating(f);assert.equal(a.action,'opened',a.reason);
 const args={...f,settings:{...f.settings,dualRatings:false},hardware:f.x.hardware,execute:async()=>assert.fail('must not execute')};
 const held=await advanceNaturalDualRating(args);assert.equal(held.action,'held');assert.equal(held.attempted,false);
 f.advance(49*3600000);
 const closed=await advanceNaturalDualRating(args);assert.equal(closed.action,'idle',closed.reason);assert.equal(closed.details.filter(x=>x.action==='close').length,2);
 const g=inspectDualObligations({store:f.store,heads:f.state.dualRatingHeads,verify:dualArchiveEvidenceVerifiers}).groups.get(a.obligation);assert(g.closed);const ordinary=closedDualOrdinaryEvidence({store:f.store,state:f.state,artifactSha:f.x.artifactSha,scope:f.choice.scope});assert(ordinary?.reportId);assert.equal(closedDualOrdinaryEvidence({store:f.store,state:{...f.state,attempts:{}},artifactSha:f.x.artifactSha,scope:f.choice.scope}),null);assert(g.lanes.general.closed.disposition==='cutoff-incomplete'&&g.lanes.general.closed.measuredCases===0);
}));

test('opening expiry never exceeds explicit outer authorization even when horizon is 48 hours',()=>fixture(async f=>{
 const cutoff=f.now()+3600000,settings={...f.settings,dualRatingCutoffAt:cutoff};
 assert.equal((await openNaturalDualRating({...f,settings})).action,'deferred');atomicPrivateJson(path.join(f.home,'automation-settings.json'),settings);
 const a=await openNaturalDualRating({...f,settings});assert.equal(a.action,'opened',a.reason);assert.equal(a.expiresAt,cutoff);
}));

test('actual typed scheduler handoff produces only verified no-child receipts, alternates lanes and never replays dispatch', {skip:process.platform!=='linux'||process.arch!=='x64'},()=>fixture(async f=>{
 const a=await openNaturalDualRating(f);assert.equal(a.action,'opened',a.reason);
 const called=[],execute=async o=>{
  assert(fs.existsSync(path.join(f.home,'run.lock')));assert(!fs.existsSync(path.join(f.home,'schedule','run.lock')));called.push(o.config.dualRating.dispatchId);
  const result=await runScheduledWorkflow({...o,quickSourceProof:f.verifySource,dualHardwareProbe:async()=>f.x.hardware,dualNativeFiles:async()=>({engine:f.x.native.payload.engine,proofs:[]}),dualNativeRecheck:async()=>{},preflight:async()=>({allowed:false,reason:'synthetic typed preflight denial'}),backendFactory:()=>assert.fail('no native process'),suite:()=>assert.fail('no inference'),perf:()=>assert.fail('no perf')});
  assert.equal(result.executed,0);assert(result.dualFailureReceiptId,JSON.stringify(result));return result;
 };
 const args={...f,hardware:f.x.hardware,execute};
 const first=await advanceNaturalDualRating(args);assert(first.attempted,JSON.stringify(first));assert.equal(first.details.find(x=>x.action==='settle')?.lane,'agentic');assert.equal(called.length,1);
 f.advance(1000);const second=await advanceNaturalDualRating(args);assert(second.attempted,JSON.stringify(second));assert.equal(second.details.find(x=>x.action==='settle')?.lane,'general');assert.equal(called.length,2);assert.notEqual(called[0],called[1]);
 f.advance(1000);const smaller=await advanceNaturalDualRating({...args,remainingMs:()=>300000});assert.equal(smaller.attempted,false);assert.equal(smaller.reason,'insufficient-bounded-window');assert.equal(called.length,2); // scoreless initial retry must retain the exact original roster
 const retry=await advanceNaturalDualRating(args);assert(retry.attempted,JSON.stringify(retry));assert.equal(retry.details.find(x=>x.action==='settle')?.lane,'agentic');assert.equal(called.length,3);assert.equal(new Set(called).size,3);
 assert.equal(f.store.list({kind:'plan',payloadKind:'general-attempt'}).length,0);assert.equal(f.store.list({kind:'agent',payloadKind:'coverage-trial'}).length,0);
}));
test('natural coordinator drives actual typed scheduler and independently closes 54+54 synthetic native finalized cases without mixing lanes', {skip:process.platform!=='linux'||process.arch!=='x64'},()=>fixture(async f=>{
 const {syntheticAgenticEvidence}=await import('./fixtures/agentic-evidence.mjs'),{DEFAULT_BUDGET}=await import('../../src/enhanced/fixtures/suites.js'),{finalizeCoverageBatch}=await import('../../src/enhanced/coverage-finalization.js'),{agenticLaunchConfig}=await import('../../src/enhanced/dual-rating-selection.js');
 const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),a=await openNaturalDualRating(f);assert.equal(a.action,'opened',a.reason);
 let launches=0,inferences=0;const seen=[];
 const execute=async o=>{
  seen.push(o.config.dualRating.dispatchId);
  const result=await runScheduledWorkflow({...o,quickSourceProof:f.verifySource,dualHardwareProbe:async()=>f.x.hardware,dualNativeFiles:async()=>({engine:f.x.native.payload.engine,proofs:[]}),dualNativeRecheck:async()=>{},preflight:async()=>({allowed:true,hardware:f.x.hardware,estimatedSafetyBudgetBytes:2**30}),stabilize:async()=>({allowed:true,confirmation:{hardware:f.x.hardware},initialCounters:{}}),thermal:async()=>true,sandboxFactory:()=>({verify:async()=>f.x.sandbox}),memoryWatchdogFactory:({signal})=>({signal,arm:async()=>true,childStarted(){},verifyLoaded:async()=>true,close:async()=>{},reason:()=>null,report:cleanup=>({...f.x.guard,cleanup,breach:null})}),backendFactory:options=>{
   launches++;const b={kind:'llama.cpp-cuda',model:f.x.alias,child:null,async load(){b.child={pid:1234,exitCode:null,signalCode:null};options.onChildSpawn(b.child);return {managed:true,model:f.x.alias,config:agenticLaunchConfig(),residency:'gpu-reported-full',engine:{version:f.x.version,id:'llama.cpp'}};},async unload(){b.child.signalCode='SIGTERM';b.child=null;return {ok:true};},async generateGeneral(){inferences++;return {actualInference:true,isolationVerified:true,toolCalls:0,externalRequests:0,returnedToolCalls:0,responseModel:f.x.alias,finishReason:'stop',text:'{}',elapsedMs:10};},async generate(){throw Error('Unexpected ordinary inference');}};return b;
  },generalCohortCollector:async()=>f.x.general,coverageIdentity:async()=>f.x.agentic,coverageFinalizer:args=>finalizeCoverageBatch({...args,verifySource:f.verifySource}),suite:async({cases})=>{inferences+=cases.length;return {results:cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,caseHash:hash(c),fixtureHash:hash(c.fixture),...(c.priorMessages?{priorMessagesHash:hash(c.priorMessages)}:{}),budget:{...DEFAULT_BUDGET,...c.budget,...f.x.agentic.manifest.budget},adapter:'llama.cpp-cuda',model:f.x.alias,framework:'reference',frameworkVersion:null,isolation:f.x.sandbox,status:'model_failure',strictSuccess:false,functionalSuccess:false,elapsedSeconds:2,stats:{iterations:2,toolCalls:2},...syntheticAgenticEvidence(c,2)}))};},perf:()=>assert.fail('No ordinary performance path')});
  assert.equal(result.results[0].status,'completed',JSON.stringify(result));return result;
 };
 const args={...f,hardware:f.x.hardware,execute};
 // Existing 180s prelaunch and 5s finalization reserve remain mandatory.
 const tooShort=await advanceNaturalDualRating({...args,remainingMs:()=>214999});assert.equal(tooShort.attempted,false);assert.equal(tooShort.reason,'insufficient-bounded-window');assert.equal(launches,0);
 for(const [lane,count,remaining] of [['agentic',1,215000],['general',3,290000],['agentic',27,3600000],['general',27,3600000],['agentic',26,3600000],['general',24,3600000]]){const before=inferences,result=await advanceNaturalDualRating({...args,remainingMs:()=>remaining});assert(result.attempted,JSON.stringify(result));assert.equal(result.details.find(x=>x.action==='settle')?.lane,lane,JSON.stringify(result));assert.equal(inferences-before,count);f.advance(1000);}
 const snap=inspectDualObligations({store:f.store,heads:f.state.dualRatingHeads,verify:dualArchiveEvidenceVerifiers}),g=snap.groups.get(a.obligation);
 assert.equal(snap.unknown,false);assert(g.closed);assert.equal(g.lanes.agentic.closed.measuredCases,54);assert.equal(g.lanes.general.closed.measuredCases,54);assert.notEqual(g.lanes.agentic.closed.cohortId,g.lanes.general.closed.cohortId);assert.equal(launches,6);assert.equal(inferences,108);assert.equal(new Set(seen).size,6);
 assert.equal((await advanceNaturalDualRating(args)).action,'idle');assert.equal(launches,6);assert(closedDualOrdinaryEvidence({store:f.store,state:f.state,artifactSha:f.x.artifactSha,scope:f.choice.scope}));
}));
test('current source drift denies reservation; unknown handoff cannot be replayed',{skip:process.platform!=='linux'||process.arch!=='x64'},()=>fixture(async f=>{
 const a=await openNaturalDualRating(f);assert.equal(a.action,'opened',a.reason);
 let calls=0;const args={...f,hardware:f.x.hardware,execute:async()=>{calls++;throw Error('Synthetic interruption after durable reserve');}};
 const drift=await advanceNaturalDualRating({...args,verifySource:async()=>({...f.x.source,commit:'c'.repeat(40)})});assert.equal(drift.attempted,false);assert.equal(calls,0);
 const before=await advanceNaturalDualRating(args);assert.equal(before.attempted,true);assert.equal(calls,1);assert.equal(before.reason,'awaiting-exact-lifecycle');
 f.advance(1000);const again=await advanceNaturalDualRating(args);assert.equal(again.attempted,false);assert.equal(again.reason,'awaiting-exact-lifecycle');assert.equal(calls,1);
}));
test('actual natural runAutomation hook opens before delete-after-test and persists exact hold; ordinary score zero does not skip',{skip:process.platform!=='linux'||process.arch!=='x64'},async()=>{
 const {openStore}=await import('../../src/enhanced/store.js'),{runAutomation}=await import('../../src/enhanced/automation.js'),{downloadHfGguf}=await import('../../src/enhanced/hf-download.js');
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'badgr-dual-natural-loop-'));let store;
 try{
  const binary=path.join(home,'synthetic-native');fs.writeFileSync(binary,'not executed');
  const body=Buffer.alloc(4096);body.write('GGUF');body.writeUInt32LE(3,4);body.writeBigUInt64LE(0n,8);body.writeBigUInt64LE(1n,16);const k='general.file_type';body.writeBigUInt64LE(BigInt(k.length),24);body.write(k,32);body.writeUInt32LE(4,32+k.length);body.writeUInt32LE(15,36+k.length);
  const x=syntheticDualSelection({artifactSha:createHash('sha256').update(body).digest('hex'),weightBytes:body.length}),now=Date.now();
  store=await openStore(home);configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',maxCandidates:1,dualRatings:true,dualRatingCutoffAt:now+3600000,binary,contextTokens:2048,intervalHours:.25}});
  let output,ordinary=0,transfers=0;
  const deps={detect:async()=>x.hardware,discover:async()=>({variants:[x.candidate.variant],errors:[],incomplete:false}),sandboxChoice:async()=>x.sandbox.imageId,verifySandbox:async()=>x.sandbox,verifyRunnerSource:async()=>x.source,
   dualCollectNative:async({hardwareRow,sourceProof,alias})=>({...x.native.payload,hardware:ref(hardwareRow),sourceProof,alias}),
   download:async opts=>{transfers++;const d=await downloadHfGguf({...opts,fetchImpl:async()=>new Response(body,{headers:{'content-length':String(body.length)}})});output=d.output;return d;},
   execute:async ({config})=>{assert(!config.dualRating);ordinary++;const c=config.candidates[0],common={artifactId:'sha256:'+c.sha256,automationIdentity:config.automationIdentity,scheduleRunId:'ordinary-natural-fixture'},report=envelope('agent',{...common,kind:'run',level:'quick',summary:{attempted:4,measured:4,strictSuccessRate:0,correctTasksPerMinute:0}});store.add(report);const life=envelope('plan',{...common,kind:'scheduled-result',completed:true,reportIds:[report.id],memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}}});store.add(life);return {executed:1,results:[{status:'completed',resultId:life.id}]};},
   deleteOwned:async()=>assert.fail('must preserve active exact owned hold')};
  let clock=now;const result=await runAutomation({home,store,deps,now:()=>clock});assert.equal(ordinary,1,JSON.stringify({status:result.status,reason:result.reason,results:result.results,dualRating:result.dualRating,host:result.hostLoadingDeferrals,admissions:result.admissionDecisions}));assert.equal(transfers,1);assert.equal(result.dualRating?.action,'opened',JSON.stringify(result.dualRating));assert(fs.existsSync(output));const state=JSON.parse(fs.readFileSync(path.join(home,'automation-state.json')));assert(inspectDualObligations({store,heads:state.dualRatingHeads,verify:dualArchiveEvidenceVerifiers}).protectedShas.has(x.artifactSha));
  clock+=16*60000;let dualCalls=0;deps.execute=async o=>{assert(o.config.dualRating);dualCalls++;return runScheduledWorkflow({...o,now:()=>clock,quickSourceProof:async()=>x.source,dualHardwareProbe:async()=>x.hardware,dualNativeFiles:async()=>({engine:x.native.payload.engine,proofs:[]}),dualNativeRecheck:async()=>{},preflight:async()=>({allowed:false,reason:'synthetic preflight denial'}),backendFactory:()=>assert.fail('no actual model')});};
  const second=await runAutomation({home,store,deps,now:()=>clock});assert.equal(dualCalls,1,JSON.stringify(second.dualRating));assert.equal(second.dualRating.details.find(x=>x.action==='settle')?.lane,'agentic',JSON.stringify(second.dualRating));assert.equal(transfers,1);assert(fs.existsSync(output));const s2=JSON.parse(fs.readFileSync(path.join(home,'automation-state.json')));assert(inspectDualObligations({store,heads:s2.dualRatingHeads,verify:dualArchiveEvidenceVerifiers}).protectedShas.has(x.artifactSha));
  clock=now+61*60000;let eligibleRelease=0;deps.deleteOwned=async(entry,root,signal,proof)=>{assert.equal(entry.sha256,x.artifactSha);assert(fs.existsSync(path.join(home,'run.lock'))&&fs.existsSync(path.join(home,'schedule','run.lock')));proof.assertDual();eligibleRelease++;return false;}; // proof-only, no unlink
  const third=await runAutomation({home,store,deps,now:()=>clock});assert.equal(dualCalls,1);assert.equal(third.dualRating.action,'idle',JSON.stringify(third.dualRating));assert.equal(eligibleRelease,1,JSON.stringify({reason:third.reason,retention:third.retentionActions,dual:third.dualRating}));assert(fs.existsSync(output));
 }finally{store?.close();fs.rmSync(home,{recursive:true,force:true});}
});
test('feature-off archive-first orphan in any dual category blocks before staged or legacy dispatch despite absent heads',async()=>{
 const {openStore}=await import('../../src/enhanced/store.js'),{runAutomation}=await import('../../src/enhanced/automation.js');
 for(const kind of ['dual-rating-obligation-event-v1','dual-rating-reservation-proof-v1','dual-rating-dispatch-failure-proof-v1','dual-rating-empty-cutoff-proof-v1']){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'badgr-dual-orphan-off-'));let store;
  try{const x=syntheticDualSelection();store=await openStore(home);
   configureAutomation({home,updates:{enabled:true,allowDownloads:true,researchMode:'balanced',stagedStudy:true,domainStudy:true,domainStudyPolicy:'all-completed',domainResume:true,dualRatings:false}});
   store.add(envelope('plan',{kind,dispatchId:'d'.repeat(64)}));const deps={detect:async()=>x.hardware,discover:async()=>({variants:[x.candidate.variant],errors:[],incomplete:false}),researchHelp:async()=> '--n-gpu-layers N\n--ctx-size N',verifyRunnerSource:async()=>x.source,download:async()=>assert.fail('orphan must block acquisition'),execute:async()=>assert.fail('orphan must block legacy runtime'),sandboxChoice:async()=>assert.fail('orphan must block staged preparation')};
   const r=await runAutomation({home,store,deps});assert.equal(r.dualRating?.action,'hold',JSON.stringify(r));assert.equal(r.dualRating.reason,'unverified-evidence');assert.equal(r.dualRating.attempted,false);
   const state=JSON.parse(fs.readFileSync(path.join(home,'automation-state.json')));assert(!Object.hasOwn(state,'dualRatingHeads'));assert(!Object.hasOwn(state,'stagedStudy'));assert.equal(Object.keys(state.attempts).length,0);
  }finally{store?.close();fs.rmSync(home,{recursive:true,force:true});}
 }
});
