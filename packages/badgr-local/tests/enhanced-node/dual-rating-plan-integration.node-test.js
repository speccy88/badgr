// SPDX-License-Identifier: Apache-2.0
// Actual native protocol finalizers over synthetic archive-only inference.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {envelope,stableHash} from '../../src/enhanced/store.js';
import {createDualFailureWitness} from '../../src/enhanced/dual-rating-failure.js';
import {createDualOpen,nextDualHeads,inspectDualObligations,dualRetentionDecision} from '../../src/enhanced/dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers,resolveRatingCohort,assertDualPostLoadIdentity} from '../../src/enhanced/dual-rating-evidence.js';
import {planDualRatingNext} from '../../src/enhanced/dual-rating-plan.js';
import {runGeneralBatch} from '../../src/enhanced/general-runtime.js';
import {finalizeGeneralBatch,recoverGeneralCohort} from '../../src/enhanced/general-archive.js';
import {runCoverageBatch} from '../../src/enhanced/coverage-resume.js';
import {finalizeCoverageBatch} from '../../src/enhanced/coverage-finalization.js';
import {DEFAULT_BUDGET} from '../../src/enhanced/fixtures/suites.js';
import {syntheticAgenticEvidence} from './fixtures/agentic-evidence.mjs';
import {syntheticDualSelection} from './fixtures/dual-selection.mjs';
const ref=r=>({id:r.id,digest:stableHash(r)}),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function fixture(){
 const f=syntheticDualSelection(),{store,facts,selection}=f;let heads={},i=0,now=1000;const expiresAt=100000000;
 function append(event){const row=envelope('plan',event,{id:'journal-'+(++i),at:new Date(1766577600000+i*1000).toISOString()});heads=nextDualHeads({store,heads,verify:dualArchiveEvidenceVerifiers,row});store.map.set(row.id,row);now=Math.max(now,event.at)+1;return row;}
 const {eligible,...spec}=facts;append(createDualOpen({...spec,selection:ref(selection),expiresAt},now));
 const propose=(remainingMs=1000000,at=now)=>planDualRatingNext({store,heads,now:at,remainingMs});
 const snapshot=()=>inspectDualObligations({store,heads,verify:dualArchiveEvidenceVerifiers});
 function reserve(p){assert.equal(p.action,'reserve',JSON.stringify(p));const r=store.add(p.reservation);append(p.event);return r;}
 async function execute(p,{zero=false,fail=false}={}){
  const lane=p.lane,common={scheduled:true,benchmarkMode:lane==='general'?'general-intelligence':'agent',scheduleRunId:lane+'-'+p.batchOrdinal,automationIdentity:p.dispatchId,artifactId:'sha256:'+f.artifactSha,model:f.alias,hardware:f.hardware};
  let batch;
  if(fail)return {life:store.add({...common,kind:'scheduled-result',completed:false,failure:'synthetic-guard-breach',memorySafety:{...f.guard,breach:{code:'synthetic'}},engineEvidence:{version:f.version},reportIds:[]})};
  const post=assertDualPostLoadIdentity({store,dispatchId:p.dispatchId,cohort:lane==='general'?f.general:f.agentic,sourceProof:f.source});assert.deepEqual(post.batchCaseIds,p.batchCaseIds);assert.equal(post.planDigest,p.event.planDigest);
  if(lane==='general'){
   const prior=recoverGeneralCohort({store,cohort:f.general}).observed,backend={generateGeneral:async()=>{if(zero)throw Object.assign(Error('synthetic timeout'),{code:'timeout'});return {actualInference:true,isolationVerified:true,toolCalls:0,externalRequests:0,returnedToolCalls:0,responseModel:f.alias,finishReason:'stop',text:'{}',elapsedMs:8};}};
   const out=await runGeneralBatch({backend,cohort:f.general,prior,cap:p.batchCaseIds.length,remainingMs:()=>1000000}),attempts=out.attempts.map(trial=>ref(store.add({...common,kind:'general-attempt',cohortId:f.general.identity,trial})));
   batch=store.add({...common,kind:'general-batch',cohort:f.general,sourceBefore:f.source,modelEvidence:f.modelProof.evidence,attempts});
  }else{
   const m=f.agentic.manifest,report=await runCoverageBatch({identity:f.agentic,store,adapter:m.adapter,sandbox:f.sandbox,batchCap:p.batchCaseIds.length,maxStudyMs:p.batchCaseIds.length*30000,record:(kind,q)=>store.add({...common,...q},kind).id,suite:async({cases})=>({results:zero?[]:cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,caseHash:hash(c),fixtureHash:hash(c.fixture),...(c.priorMessages?{priorMessagesHash:hash(c.priorMessages)}:{}),budget:{...DEFAULT_BUDGET,...c.budget,...m.budget},adapter:m.adapter.kind,model:f.alias,framework:'reference',frameworkVersion:null,isolation:f.sandbox,status:'model_failure',strictSuccess:false,functionalSuccess:false,elapsedSeconds:2,stats:{iterations:2,toolCalls:2},...syntheticAgenticEvidence(c,2)}))})});batch=store.add({...common,...report});
  }
  const life=store.add({...common,kind:'scheduled-result',completed:true,failure:null,memorySafety:f.guard,engineEvidence:{version:f.version},reportIds:[batch.id]});
  const payload=lane==='general'?finalizeGeneralBatch({store,batchId:batch.id,lifecycleId:life.id,sourceAfter:f.source}):await finalizeCoverageBatch({store,batchId:batch.id,lifecycleId:life.id,verifySource:async()=>f.source});assert.ok(payload);
  return {life,batch,final:store.add({...common,...payload})};
 }
 function settle(){const s=propose();assert.equal(s.action,'settle',JSON.stringify(s));append(s.event);return s;}
 function failure(p,{guardFailure=false,raw=false,cleanup=true}={}){
  const profile={id:'dual-'+p.dispatchId,suiteVersion:'synthetic-reference-fixture',settings:{}},variantId=f.catalogRef.variantId,key=stableHash([variantId,profile]);
  const w=createDualFailureWitness({store,dispatchId:p.dispatchId,sourceProof:f.source,hardwareRow:f.decisionInput.hardwareRow,profile});
  const scheduler={schema:1,dryRun:false,permanentScheduleInstalled:false,interrupted:0,decisions:[{id:variantId,key,action:'benchmark-local'}],results:[],executed:0,stopped:'safety guard denied or unavailable'};
  w.guardEntered();
  if(!guardFailure){w.guardRefused('preflight-fit-denied');return store.add(w.finish({schedulerResult:scheduler}));}
  w.guardPassed();w.executorEntered();const backend={child:null,unload(){}};w.launchEntered(backend);const child={pid:1234,exitCode:null,signalCode:null};backend.child=child;w.childSpawned(child);child.signalCode='SIGTERM';backend.child=null;w.childCleaned();
  const life=store.add({kind:'scheduled-result',scheduled:true,benchmarkMode:p.lane==='agentic'?'agent':'general-intelligence',automationIdentity:p.dispatchId,scheduleRunId:'failure-'+p.dispatchId,artifactId:'sha256:'+f.artifactSha,completed:false,stage:'load',failure:'synthetic',reportIds:[],engineEvidence:null,memorySafety:{...f.guard,breach:{code:'host_swap_pressure',phase:'loading'},cleanup:{attempted:true,confirmed:cleanup}},hardware:f.hardware});
  if(raw)store.add({kind:'coverage-trial',automationIdentity:p.dispatchId,scheduleRunId:life.payload.scheduleRunId,trial:{status:'ok'}},'agent');
  return store.add(w.finish({schedulerResult:{...scheduler,executed:1,results:[{id:variantId,key,profileId:profile.id,resultId:life.id,status:'failed'}],stopped:null},lifecycle:life}));
 }
 return {...f,expiresAt,propose,snapshot,append,reserve,execute,settle,failure};
}
function held(f){return dualRetentionDecision({snapshot:f.snapshot(),artifactSha:f.artifactSha,terminalProof:true}).allowed===false;}
test('actual code-owned selection receipt -> alternating 9/18/27 native batches -> independently close both full 54-case cohorts; low scores never skip',async()=>{
 const f=fixture(),seen={agentic:[],general:[]};assert.equal(held(f),true);
 for(const cap of [9,18,27])for(const lane of ['agentic','general']){
  const budget=cap*(lane==='agentic'?30000:35000)+5000,p=f.propose(budget);assert.equal(p.lane,lane);assert.equal(p.batchCaseIds.length,cap);assert.deepEqual(f.propose(budget),p);assert.equal(p.expectedCohortId,seen[lane].length?lane==='agentic'?f.agentic.cohortId:f.general.identity:null);
  assert.ok(p.batchCaseIds.every(id=>!seen[lane].includes(id)));seen[lane].push(...p.batchCaseIds);assert.equal(p.reservation.planDigest,undefined);assert.equal(p.event.planDigest,stableHash(p.reservation.plan));
  f.reserve(p);assert.equal(f.propose().reason,'awaiting-exact-lifecycle');await f.execute(p);f.settle();
  if(cap===27){const close=f.propose();assert.equal(close.action,'close',JSON.stringify(close));assert.equal(close.lane,lane);assert.equal(close.event.measuredCases,54);f.append(close.event);}
  if(lane==='agentic'||cap<27)assert.equal(held(f),true);
 }
 assert.equal(f.propose().action,'idle');assert.equal(held(f),false);assert.equal(seen.agentic.filter(id=>seen.general.includes(id)).length,0);
 assert.equal(resolveRatingCohort({store:f.store,lane:'agentic',cohortId:f.agentic.cohortId}).measuredCases,54);assert.equal(resolveRatingCohort({store:f.store,lane:'general',cohortId:f.general.identity}).measuredCases,54);
});
test('orphan receipt, pending child, then confirmed actual partial cutoff retain union until both independently close',async()=>{
 const f=fixture(),p=f.propose(275000);const r=f.store.add(p.reservation);assert.equal(f.propose().action,'hold');assert.match(f.propose().detail,/Orphan/);f.append(p.event);assert.equal(f.propose(1000000,f.expiresAt).reason,'awaiting-exact-lifecycle');await f.execute(p);f.settle();
 const c=f.propose(1000000,f.expiresAt);assert.equal(c.action,'close');assert.equal(c.event.disposition,'cutoff-incomplete');assert.equal(c.event.measuredCases,9);f.append(c.event);const empty=f.propose(1000000,f.expiresAt);assert.equal(empty.action,'record-empty-cutoff');assert.equal(held(f),true);f.store.add(empty.receipt);const close=f.propose(1000000,f.expiresAt);assert.equal(close.action,'close');assert.equal(close.event.measuredCases,0);f.append(close.event);assert.equal(held(f),false);assert.ok(f.store.get(r.id));
});
test('known failed guarded runtime or duplicated lifecycle is not auto-settled or scored, even after cutoff',async()=>{
 const f=fixture(),p=f.propose(275000);f.reserve(p);const x=await f.execute(p,{fail:true});let h=f.propose();assert.equal(h.action,'hold');assert.equal(h.measured,false);assert.equal(h.event,undefined);assert.equal(held(f),true);
 f.store.add(x.life.payload);h=f.propose(1000000,f.expiresAt);assert.equal(h.action,'hold');assert.match(h.detail,/Ambiguous/);assert.equal(held(f),true);
});
test('two finalized zero-progress batches do not repeat forever, other lane continues, cutoff closes exact incomplete cohorts',async()=>{
 const f=fixture();for(let i=0;i<4;i++){const p=f.propose();assert.equal(p.action,'reserve',JSON.stringify(p));f.reserve(p);await f.execute(p,{zero:p.lane==='general'});f.settle();if(p.lane==='agentic'&&i===2){const c=f.propose();assert.equal(c.action,'close');f.append(c.event);}}
 assert.equal(f.propose().reason,'bounded-zero-progress-or-reservation-limit');const c=f.propose(1000000,f.expiresAt);assert.equal(c.action,'close');assert.equal(c.event.measuredCases,0);assert.equal(c.event.disposition,'cutoff-incomplete');f.append(c.event);assert.equal(held(f),false);
});

test('source drift, tampered reservation or native trial cannot silently reopen missing cases',async()=>{
 const f=fixture(),p=f.propose(275000),r=f.reserve(p);
 assert.throws(()=>assertDualPostLoadIdentity({store:f.store,dispatchId:p.dispatchId,cohort:f.agentic,sourceProof:{...f.source,commit:'c'.repeat(40)}}),/source differs/);
 const original=r.payload.plan.batchCaseIds;r.payload.plan.batchCaseIds=[...original].reverse();assert.equal(f.propose().action,'hold');assert.match(f.propose().detail,/reservation receipt/);r.payload.plan.batchCaseIds=original;
 await f.execute(p);f.settle();const trial=[...f.store.map.values()].find(x=>x.payload.kind==='coverage-trial');trial.payload.trial.strictSuccess=true;const h=f.propose();assert.equal(h.action,'hold');assert.equal(h.measured,false);assert.equal(h.runtimeStarted,false);assert.equal(held(f),true);
});

test('exact no-child first reservation settles without cohort, one archive-bound retry is possible, never third',async()=>{
 const f=fixture(),a=f.propose(275000);assert.equal(a.lane,'agentic');assert.equal(a.batchCaseIds.length,9);f.reserve(a);f.failure(a);assert.equal(f.settle().reason,'verified-scoreless-cleanup');
 const g=f.propose();assert.equal(g.lane,'general');f.reserve(g);await f.execute(g);f.settle();
 const retry=f.propose();assert.equal(retry.lane,'agentic',JSON.stringify(retry));assert.equal(retry.batchOrdinal,2);assert.equal(retry.expectedCohortId,null);assert.deepEqual(retry.batchCaseIds,a.batchCaseIds);assert.ok(retry.reservation.plan.retryEvidence);f.reserve(retry);f.failure(retry);f.settle();
 const g2=f.propose();assert.equal(g2.lane,'general');f.reserve(g2);await f.execute(g2);f.settle();const close=f.propose();assert.equal(close.action,'close');assert.equal(close.event.measuredCases,54);f.append(close.event);
 assert.equal(f.propose().reason,'bounded-zero-progress-or-reservation-limit');const end=f.propose(1000000,f.expiresAt);assert.equal(end.action,'close');assert.equal(end.event.measuredCases,0);assert.equal(end.event.cohortId,null);f.append(end.event);assert.equal(held(f),false);
});
test('prior accepted native cohort survives scoreless no-child and completes only missing IDs',async()=>{
 const f=fixture(),a=f.propose();f.reserve(a);await f.execute(a);f.settle();const g=f.propose();f.reserve(g);await f.execute(g);f.settle();
 const failure=f.propose();assert.equal(failure.lane,'agentic');assert.equal(failure.expectedCohortId,f.agentic.cohortId);f.reserve(failure);f.failure(failure);f.settle();
 const g2=f.propose();f.reserve(g2);await f.execute(g2);f.settle();f.append(f.propose().event);
 const retry=f.propose();assert.equal(retry.lane,'agentic',JSON.stringify(retry));assert.equal(retry.batchOrdinal,3);assert.equal(retry.expectedCohortId,f.agentic.cohortId);assert.deepEqual(retry.batchCaseIds,failure.batchCaseIds);assert.ok(retry.batchCaseIds.every(id=>!a.batchCaseIds.includes(id)));f.reserve(retry);await f.execute(retry);f.settle();const end=f.propose();assert.equal(end.event.measuredCases,54);f.append(end.event);assert.equal(held(f),false);
});
test('exact cleaned native guard breach quarantines current lane and blocks all further starts for this artifact; empty other lane cutoff is explicit',()=>{
 const f=fixture(),p=f.propose();f.reserve(p);f.failure(p,{guardFailure:true});f.settle();const quarantine=f.propose();assert.equal(quarantine.action,'close');assert.equal(quarantine.event.disposition,'quarantined');assert.equal(quarantine.event.measuredCases,0);f.append(quarantine.event);assert.equal(f.propose().reason,'guard-failure-no-further-artifact-starts');assert.equal(held(f),true);
 const empty=f.propose(1000000,f.expiresAt);assert.equal(empty.action,'record-empty-cutoff');f.store.add(empty.receipt);const end=f.propose(1000000,f.expiresAt);assert.equal(end.action,'close');f.append(end.event);assert.equal(held(f),false);
 for(const opts of [{guardFailure:true,raw:true},{guardFailure:true,cleanup:false}]){const q=fixture(),x=q.propose();q.reserve(x);assert.throws(()=>q.failure(x,opts),/observation|cleanup/);assert.equal(q.propose().action,'hold');assert.equal(held(q),true);}
});
test('guard quarantine after genuine prior partial native evidence preserves both measured cohorts and blocks all later starts',async()=>{
 const f=fixture(),a=f.propose();f.reserve(a);await f.execute(a);f.settle();const g=f.propose();f.reserve(g);await f.execute(g);f.settle();
 const bad=f.propose();assert.equal(bad.lane,'agentic');f.reserve(bad);f.failure(bad,{guardFailure:true});f.settle();const close=f.propose();assert.equal(close.action,'close',JSON.stringify(close));assert.equal(close.event.disposition,'quarantined');assert.equal(close.event.measuredCases,27);assert.equal(close.event.cohortId,f.agentic.cohortId);f.append(close.event);assert.equal(f.propose().reason,'guard-failure-no-further-artifact-starts');
 const cutoff=f.propose(1000000,f.expiresAt);assert.equal(cutoff.action,'close');assert.equal(cutoff.event.lane,'general');assert.equal(cutoff.event.measuredCases,27);f.append(cutoff.event);assert.equal(held(f),false);assert.equal(resolveRatingCohort({store:f.store,lane:'agentic',cohortId:f.agentic.cohortId}).measuredCases,27);assert.equal(resolveRatingCohort({store:f.store,lane:'general',cohortId:f.general.identity}).measuredCases,27);
});
