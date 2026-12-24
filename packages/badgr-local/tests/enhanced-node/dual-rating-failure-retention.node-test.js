// SPDX-License-Identifier: Apache-2.0
// Entirely synthetic archived scheduler evidence; no model, child, or deletion.
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
import assert from 'node:assert/strict';
import {envelope,stableHash} from '../../src/enhanced/store.js';
import {syntheticDualSelection} from './fixtures/dual-selection.mjs';
import {createDualOpen,nextDualHeads,inspectDualObligations,createDualEvent} from '../../src/enhanced/dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers,resolveDualCleanup,resolveDualTerminal,resolveDualReservation,assertDualPostLoadIdentity} from '../../src/enhanced/dual-rating-evidence.js';
import {createDualReservationPayload} from '../../src/enhanced/dual-rating-selection.js';
import {createDualFailureWitness,createDualEmptyCutoffPayload} from '../../src/enhanced/dual-rating-failure.js';
import {freshDualMutationVeto,freshUnionRetentionVeto,withManagedDownloadVeto} from '../../src/enhanced/dual-rating-retention.js';
import {finalizeGeneralBatch,recoverGeneralCohort} from '../../src/enhanced/general-archive.js';
import {balancedGeneralPlan,runGeneralBatch} from '../../src/enhanced/general-runtime.js';
import {buildAgenticCases} from '../../src/enhanced/agentic-rating.js';
const ref=r=>({id:r.id,digest:stableHash(r)}),verify=dualArchiveEvidenceVerifiers,H='b'.repeat(64);
function fixture(){
 const x=syntheticDualSelection();let heads={},n=0;const {eligible,...facts}=x.facts,spec={...facts,selection:ref(x.selection),expiresAt:1000};
 const append=p=>{const row=envelope('plan',p,{id:'event-'+(++n),at:new Date(1700000000000+n).toISOString()});heads=nextDualHeads({store:x.store,heads,verify,row});x.store.map.set(row.id,row);return row;};
 const open=append(createDualOpen(spec,1)),obligation=open.payload.obligation,snapshot=()=>inspectDualObligations({store:x.store,heads,verify});
 const reserve=(lane,at=2,opts={})=>{const dispatchId=stableHash({lane,at}),batchCaseIds=opts.batchCaseIds??(lane==='general'?balancedGeneralPlan('placeholder'):buildAgenticCases()).slice(0,9).map(c=>c.id),p=createDualReservationPayload({store:x.store,selection:x.selection,dispatchId,lane,batchOrdinal:opts.batchOrdinal??1,batchCaseIds,expectedCohortId:opts.expectedCohortId??null,retryContext:opts.retry?{heads,obligation,now:at}:null});x.store.add(p);append(createDualEvent(snapshot(),obligation,'reserve',{lane,dispatchId,planDigest:stableHash(p.plan)},at));return {dispatchId,lane,p};};
 const settle=(r,proof,at=3)=>append(createDualEvent(snapshot(),obligation,'settle',{lane:r.lane,dispatchId:r.dispatchId,proof:ref(proof)},at));
 const close=(lane,proof,disposition='cutoff-incomplete',at=1001)=>append(createDualEvent(snapshot(),obligation,'close',{lane,disposition,cohortId:null,measuredCases:0,proof:ref(proof)},at));
 const witness=r=>createDualFailureWitness({store:x.store,dispatchId:r.dispatchId,sourceProof:x.source,hardwareRow:x.decisionInput.hardwareRow,profile:profile(r)});
 const state=()=>({schema:1,attempts:{},owned:{},dualRatingHeads:heads});
 return {...x,append,obligation,snapshot,reserve,settle,close,witness,state,heads:()=>heads};
}
const profile=r=>({id:'dual-'+r.dispatchId,suiteVersion:r.lane==='general'?'badgr.general-intelligence.closed-book.v1':'badgr.synthetic.v1',settings:{},sandboxImage:null});
const baseSchedule=r=>({schema:1,dryRun:false,permanentScheduleInstalled:false,interrupted:0,decisions:[{id:r.p.plan.catalogReference.variantId,key:stableHash([r.p.plan.catalogReference.variantId,profile(r)]),action:'benchmark-local'}],results:[],executed:0,stopped:'safety guard denied or unavailable'});
function life(f,r,stage,memorySafety=null){
 return f.store.add({kind:'scheduled-result',scheduled:true,benchmarkMode:r.lane==='general'?'general-intelligence':'agent',automationIdentity:r.dispatchId,scheduleRunId:'schedule-'+r.lane,artifactId:'sha256:'+f.artifactSha,completed:false,stage,failure:'untrusted free-form diagnostic',reportIds:[],engineEvidence:null,memorySafety,hardware:f.hardware});
}
const scheduleWithLife=(r,row)=>({...baseSchedule(r),executed:1,results:[{...baseSchedule(r).decisions[0],profileId:profile(r).id,resultId:row.id,status:'failed'}],stopped:null});
function noExecutor(f,r){
 const w=f.witness(r);w.guardEntered();w.guardRefused('preflight-fit-denied');return f.store.add(w.finish({schedulerResult:baseSchedule(r)}));
}
test('actual typed preflight no-executor receipt settles only that lane, cutoff and untouched other lane release exact hold without rating',()=>{
 const f=fixture(),r=f.reserve('general'),proof=noExecutor(f,r);assert.equal(resolveDualCleanup(proof,null,f.store).cleanup,'confirmed');
 f.settle(r,proof);assert(f.snapshot().protectedShas.has(f.artifactSha));
 assert.throws(()=>f.close('general',proof,'cutoff-incomplete',999),/Cutoff/);
 assert.throws(()=>f.close('general',proof,'quarantined',4),/guard failure/);
 f.close('general',proof);assert(f.snapshot().protectedShas.has(f.artifactSha));
 const payload=createDualEmptyCutoffPayload({store:f.store,heads:f.heads(),verify,obligation:f.obligation,lane:'agentic',now:1002}),empty=f.store.add(payload);
 f.close('agentic',empty,'cutoff-incomplete',1003);assert.equal(f.snapshot().unknown,false);assert.equal(f.snapshot().protectedShas.size,0);
 assert.deepEqual(freshDualMutationVeto({store:f.store,state:f.state(),artifactSha:f.artifactSha,operation:'ordinary-retention'}),{veto:false,reason:'no-additional-hold-veto',mutationAuthorized:false});
});
test('absence of lifecycle alone, generic failure text, stale scope, untyped cancellation cannot settle',()=>{
 const f=fixture(),r=f.reserve('agentic'),w=f.witness(r);
 assert.throws(()=>w.finish({schedulerResult:baseSchedule(r)}),/Incomplete/);
 w.guardEntered();assert.throws(()=>w.guardRefused('safety guard denied or unavailable'),/typed/);
 assert.throws(()=>w.cancelledBeforeExecutor(new AbortController().signal),/cancellation/);
 w.guardRefused('preflight-artifact-denied');
 assert.throws(()=>w.finish({schedulerResult:{...baseSchedule(r),interrupted:1}}),/exclusive/);
 const proof=f.store.add(w.finish({schedulerResult:baseSchedule(r)}));
 assert.throws(()=>resolveDualCleanup({...proof,payload:{...proof.payload,sourceProof:{...f.source,commit:'c'.repeat(40)}}},null,f.store),/scope|changed|ambiguous/);
 f.store.add(proof.payload);assert.throws(()=>resolveDualCleanup(proof,null,f.store),/ambiguous/);
});
test('executor prelaunch no-child requires actual stage, job lifecycle and no model reports',()=>{
 const f=fixture(),r=f.reserve('general'),w=f.witness(r);
 w.guardEntered();w.guardPassed();w.executorEntered();w.prelaunchRefused('stabilization-denied');
 const row=life(f,r,'memory-stabilization');const proof=f.store.add(w.finish({schedulerResult:scheduleWithLife(r,row),lifecycle:row}));
 assert.equal(resolveDualCleanup(proof,null,f.store).cleanup,'confirmed');f.settle(r,proof);
 const q=fixture(),rr=q.reserve('agentic'),ww=q.witness(rr);ww.guardEntered();ww.guardPassed();ww.executorEntered();ww.prelaunchRefused('stabilization-denied');const wrong=life(q,rr,'load');
 assert.throws(()=>ww.finish({schedulerResult:scheduleWithLife(rr,wrong),lifecycle:wrong}),/No-child executor/);
});
function failedChild(f,r,{cleanup=true,raw=false}={}){
 const w=f.witness(r);w.guardEntered();w.guardPassed();w.executorEntered();const backend={child:null,unload(){}};w.launchEntered(backend);
 const child={pid:1234,exitCode:null,signalCode:null};backend.child=child;w.childSpawned(child);
 assert.throws(()=>w.childCleaned(),/exit/);child.signalCode='SIGTERM';backend.child=null;w.childCleaned();
 const row=life(f,r,'load',{...f.guard,breach:{code:'host_swap_pressure',phase:'loading'},cleanup:{attempted:true,confirmed:cleanup}});
 if(raw)f.store.add({kind:'general-attempt',automationIdentity:r.dispatchId,scheduleRunId:row.payload.scheduleRunId,trial:{status:'ok'}});
 return {w,row};
}
test('typed real-child guard failure with confirmed cleanup can quarantine zero-measurement lane, raw or unknown cleanup denies',()=>{
 const f=fixture(),r=f.reserve('general'),{w,row}=failedChild(f,r),proof=f.store.add(w.finish({schedulerResult:scheduleWithLife(r,row),lifecycle:row}));
 f.settle(r,proof);f.close('general',proof,'quarantined',4);assert(f.snapshot().protectedShas.has(f.artifactSha));
 for(const opts of [{cleanup:false},{raw:true}]){const q=fixture(),rr=q.reserve('general'),{w,row}=failedChild(q,rr,opts);assert.throws(()=>w.finish({schedulerResult:scheduleWithLife(rr,row),lifecycle:row}),/cleanup|observation/);}
});
test('empty cutoff cannot be forged for pending or already started lane; late orphan reservations veto every mutation',()=>{
 const f=fixture(),r=f.reserve('agentic');
 assert.throws(()=>createDualEmptyCutoffPayload({store:f.store,heads:f.heads(),verify,obligation:f.obligation,lane:'general',now:1001}),/pending/);
 const d=freshDualMutationVeto({store:f.store,state:f.state(),artifactSha:f.artifactSha,operation:'owner-weight-release'});assert.equal(d.veto,true);
 const q=fixture(),p=createDualReservationPayload({store:q.store,selection:q.selection,dispatchId:H,lane:'general',batchOrdinal:1,batchCaseIds:balancedGeneralPlan('placeholder').slice(0,9).map(c=>c.id)});q.store.add(p);
 for(const op of ['ordinary-retention','terminal-research-retention','cache-eviction','historical-reacquisition-transfer','historical-reacquisition-retention','owner-weight-release','failed-cohort-retirement','domain-quarantine-retirement','ordinary-acquisition'])assert.equal(freshDualMutationVeto({store:q.store,state:q.state(),artifactSha:H,operation:op}).reason,'orphan-or-changed-dual-reservation');
});
test('fresh union veto is target-aware, existing active/uncertain state blocks, never grants unlink authority',()=>{
 const f=fixture(),args={store:f.store,state:f.state(),artifactSha:H,operation:'cache-eviction'};
 assert.equal(freshUnionRetentionVeto(args).veto,false);assert.equal(freshUnionRetentionVeto(args).mutationAuthorized,false);
 assert.equal(freshUnionRetentionVeto({...args,state:{...args.state,attempts:{a:{status:'running'}}}}).veto,true);
 assert.equal(freshUnionRetentionVeto({...args,state:{...args.state,stagedStudy:{schema:1,active:{sha256:H},history:[]}}}).veto,true);
 assert.equal(freshUnionRetentionVeto({...args,state:{...args.state,owned:{[H]:{cacheEviction:{phase:'uncertain'}}}}}).veto,true);
 assert.equal(freshDualMutationVeto({...args,state:{...args.state,dualRatingHeads:{}}}).veto,true);
});

test('full 54 actual accepted case evidence can close after a separately proven scoreless failed reservation without counting it',async()=>{
 const f=fixture(),all=balancedGeneralPlan('placeholder').map(c=>c.id);
 async function success(r,at){
  const common={scheduled:true,benchmarkMode:'general-intelligence',scheduleRunId:'actual-'+r.dispatchId,automationIdentity:r.dispatchId,artifactId:'sha256:'+f.artifactSha,hardware:f.hardware};
  const prior=recoverGeneralCohort({store:f.store,cohort:f.general}).observed,out=await runGeneralBatch({backend:{generateGeneral:async()=>({actualInference:true,isolationVerified:true,toolCalls:0,externalRequests:0,returnedToolCalls:0,responseModel:f.alias,finishReason:'stop',text:'{}',elapsedMs:10})},cohort:f.general,prior,cap:27,remainingMs:()=>1000000});
  const attempts=out.attempts.map(trial=>ref(f.store.add({...common,kind:'general-attempt',cohortId:f.general.identity,trial}))),b=f.store.add({...common,kind:'general-batch',cohort:f.general,modelEvidence:f.modelProof.evidence,sourceBefore:f.source,attempts}),life=f.store.add({...common,kind:'scheduled-result',completed:true,failure:null,memorySafety:f.guard,engineEvidence:{version:f.version},reportIds:[b.id]});
  const final=f.store.add({...common,...finalizeGeneralBatch({store:f.store,batchId:b.id,lifecycleId:life.id,sourceAfter:f.source})});f.settle(r,life,at);return final;
 }
 const a=f.reserve('general',2,{batchCaseIds:all.slice(0,27)});await success(a,3);
 const b=f.reserve('general',4,{batchOrdinal:2,expectedCohortId:f.general.identity,batchCaseIds:all.slice(27)}),failure=noExecutor(f,b);f.settle(b,failure,5);
 const c=f.reserve('general',6,{batchOrdinal:3,expectedCohortId:f.general.identity,batchCaseIds:all.slice(27)}),final=await success(c,7);
 const snap=f.snapshot(),g=snap.groups.get(f.obligation),e=createDualEvent(snap,f.obligation,'close',{lane:'general',disposition:'complete',cohortId:f.general.identity,measuredCases:54,proof:ref(final)},8);
 f.append(e);assert.equal(f.snapshot().groups.get(f.obligation).lanes.general.closed.measuredCases,54);assert(f.snapshot().protectedShas.has(f.artifactSha));
});


test('initial null-cohort retry is bounded to one exact settled no-child failure and the same roster',()=>{
 const f=fixture(),r=f.reserve('general'),failure=noExecutor(f,r);
 assert.throws(()=>f.reserve('general',3,{batchOrdinal:2,retry:true}),/retry journal/);
 f.settle(r,failure,3);
 assert.throws(()=>f.reserve('general',4,{batchOrdinal:2}),/bounded/);
 assert.throws(()=>f.reserve('general',4,{batchOrdinal:2,retry:true,batchCaseIds:r.p.plan.batchCaseIds.slice(1)}),/identical unmeasured roster/);
 const retry=f.reserve('general',4,{batchOrdinal:2,retry:true});
 assert.equal(resolveDualReservation(f.store,retry.dispatchId).plan.retryEvidence.failure.id,failure.id);
 assert.equal(assertDualPostLoadIdentity({store:f.store,dispatchId:retry.dispatchId,cohort:f.general,sourceProof:f.source}).measuredBefore,0);
 const fail2=noExecutor(f,retry);f.settle(retry,fail2,5);
 assert.throws(()=>f.reserve('general',6,{batchOrdinal:3,retry:true}),/bounded/);
 assert.throws(()=>f.reserve('general',6,{batchOrdinal:2,retry:true}),/retry journal/);
 f.close('general',fail2);assert.equal(f.snapshot().unknown,false);
});
test('malformed pending failure or cutoff receipt globally vetoes unrelated artifact mutation',()=>{
 const f=fixture(),r=f.reserve('general');f.store.add({kind:'dual-rating-dispatch-failure-proof-v1',dispatchId:r.dispatchId});
 assert.equal(freshDualMutationVeto({store:f.store,state:f.state(),artifactSha:H,operation:'cache-eviction'}).reason,'pending-dual-failure-receipt');
 const q=fixture();q.store.add({kind:'dual-rating-empty-cutoff-proof-v1',obligation:q.obligation,lane:'general'});
 assert.equal(freshDualMutationVeto({store:q.store,state:q.state(),artifactSha:H,operation:'cache-eviction'}).reason,'pending-dual-cutoff-receipt');
});
test('same-shaped unrelated scheduler result cannot establish no-child proof',()=>{
 const f=fixture(),r=f.reserve('agentic'),w=f.witness(r);w.guardEntered();w.guardRefused('preflight-fit-denied');
 assert.throws(()=>w.finish({schedulerResult:{...baseSchedule(r),decisions:[{...baseSchedule(r).decisions[0],id:'unrelated'}]}}),/decision\/profile/);
 assert.throws(()=>w.finish({schedulerResult:{...baseSchedule(r),decisions:[{...baseSchedule(r).decisions[0],key:H}]}}),/decision\/profile/);
});

test('cleaned child is not a retryable no-child failure; stale retry evidence fails',()=>{
 const f=fixture(),r=f.reserve('general'),{w,row}=failedChild(f,r),failure=f.store.add(w.finish({schedulerResult:scheduleWithLife(r,row),lifecycle:row}));f.settle(r,failure);
 assert.throws(()=>f.reserve('general',4,{batchOrdinal:2,retry:true}),/prior no-child failure/);
 const q=fixture(),a=q.reserve('general'),p=noExecutor(q,a);q.settle(a,p,3);
 const retry=q.reserve('general',4,{batchOrdinal:2,retry:true}),reservation=[...q.store.map.values()].find(x=>x.payload.dispatchId===retry.dispatchId&&x.payload.kind==='dual-rating-reservation-proof-v1');
 assert(reservation);q.store.map.set(reservation.id,{...reservation,payload:{...reservation.payload,plan:{...reservation.payload.plan,retryEvidence:{...reservation.payload.plan.retryEvidence,at:1001}}}});
 assert.throws(()=>resolveDualReservation(q.store,retry.dispatchId),/scope or expiry/);
});

test('canonical managed CLI acquisition holds both locks, denies exact active artifact and late orphan, leaves unrelated imports and dry preview alone',async()=>{
 const f=fixture(),home=fs.mkdtempSync(path.join(os.tmpdir(),'badgr-dual-cli-'));try{
  const managed=path.join(home,'managed-models'),outside=path.join(home,'imports');fs.mkdirSync(managed);fs.mkdirSync(outside);fs.writeFileSync(path.join(home,'automation-state.json'),JSON.stringify(f.state()));
  const args={home,store:f.store,destinationRoot:managed,artifactSha:f.artifactSha,run:async()=>assert.fail('protected exact artifact cannot acquire')};
  await assert.rejects(withManagedDownloadVeto(args),/exact-active-dual-obligation/);
  assert(!fs.existsSync(path.join(home,'run.lock'))&&!fs.existsSync(path.join(home,'schedule','run.lock')));
  assert.equal(await withManagedDownloadVeto({...args,destinationRoot:outside,run:async gate=>gate??'outside'}),'outside');
  assert.equal(await withManagedDownloadVeto({...args,dryRun:true,run:async gate=>gate??'preview'}),'preview');
  await assert.rejects(withManagedDownloadVeto({...args,artifactSha:H,run:async gate=>{
   assert(fs.existsSync(path.join(home,'run.lock'))&&fs.existsSync(path.join(home,'schedule','run.lock')));gate();f.store.add({kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)});gate();
  }}),/orphan/);
  assert(!fs.existsSync(path.join(home,'run.lock'))&&!fs.existsSync(path.join(home,'schedule','run.lock')));
 }finally{fs.rmSync(home,{recursive:true,force:true});}
});
test('late orphan after local fixture stream refuses publisher file publication, not an existing user artifact',async()=>{
 const f=fixture(),home=fs.mkdtempSync(path.join(os.tmpdir(),'badgr-dual-publication-'));try{
  const managed=path.join(home,'managed-models');fs.mkdirSync(managed);fs.writeFileSync(path.join(home,'automation-state.json'),JSON.stringify(f.state()));
  const body=Buffer.from('GGUF synthetic fixture'),sha=createHash('sha256').update(body).digest('hex'),opts={repo:'fixture/test',revision:'a'.repeat(40),filename:'fixture.gguf',sizeBytes:body.length,sha256:sha,destinationRoot:managed,maxDownloadBytes:body.length,minDiskBytes:0,enabled:true,dryRun:false};
  const plan=await downloadHfGguf({...opts,dryRun:true});
  await assert.rejects(withManagedDownloadVeto({home,store:f.store,destinationRoot:managed,artifactSha:sha,run:gate=>downloadHfGguf({...opts,assertManagedMutation:gate,fetchImpl:async()=>{f.store.add({kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)});return new Response(body,{headers:{'content-length':String(body.length)}});}})}),/Dual rating retention veto/);
  assert(!fs.existsSync(plan.output));assert(!fs.existsSync(path.join(home,'run.lock'))&&!fs.existsSync(path.join(home,'schedule','run.lock')));
 }finally{fs.rmSync(home,{recursive:true,force:true});}
});
test('explicit malformed dual heads are not treated as absent legacy state',()=>{
 const f=fixture();assert.equal(freshDualMutationVeto({store:f.store,state:{schema:1,dualRatingHeads:null},artifactSha:H,operation:'cache-eviction'}).veto,true);
});
