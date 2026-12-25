import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {envelope,openStore,stableHash as hash,acquireLock} from '../../src/enhanced/store.js';
import {engineHardwareFromDetected} from '../../src/enhanced/engine-observation-archive.js';
import {EXECUTION_RESERVATION,EXECUTION_SETTLEMENT,appendExecutionReservation,settleExecutionReservation,inspectEngineExecutionJournal,executionSettlementId} from '../../src/enhanced/engine-execution-ledger.js';
import {runOwnedEngineResearch,validateEngineExecutionTicket,checkpointEngineExecution} from '../../src/enhanced/engine-research-admission.js';
import {runScheduledWorkflow,scheduledInferenceWorkloadDescriptor} from '../../src/enhanced/scheduled-workflow.js';
import {runScheduled} from '../../src/enhanced/schedule-runner.js';
import {detected} from './fixtures/engine-observation.mjs';
const G=2**30,M=2**20,at=Date.parse('2026-12-25T00:00:00Z');
const source={protocol:'verified-git-closure-v1',commit:'a'.repeat(40),files:[{path:'packages/badgr-local/src/enhanced/engine-execution-ledger.js',sha256:hash('source'),gitBlob:'b'.repeat(40)}]};source.closureDigest=hash(source.files);
const reference=row=>({id:row.id,digest:hash(row)});
async function fixture(t){const home=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-execution-')));let store=await openStore(home);t.after(async()=>{store?.close();await fs.rm(home,{recursive:true,force:true})});
 const policy=envelope('plan',{kind:'engine-research-opt-in-v1'}),catalog=envelope('catalog',{automationCatalog:true}),approval=envelope('plan',{kind:'engine-execution-opt-in-v1'});for(const r of [policy,catalog,approval])store.add(r);
 const identity=hash('engine-identity'),profileDigest=hash('profile'),candidateId='engine-'+profileDigest,profile={id:'engine-execution-'+identity},jobKey=hash([candidateId,profile]),configuration={contextTokens:2048,gpuLayers:10000},d=scheduledInferenceWorkloadDescriptor();
 const payload={kind:EXECUTION_RESERVATION,version:1,identity,artifactSha256:hash('artifact'),publisherRevision:'b'.repeat(40),engineId:'llama.cpp',backend:'cuda',executableSha256:hash('exe'),engineProbeDigest:hash('probe'),engineVersion:'b13688',hardwareDigest:engineHardwareFromDetected(detected).identityDigest,sourceDigest:hash(source),workloadDigest:hash('workload'),selectionDigest:hash('selected'),profileDigest,configurationDigest:hash(configuration),requestedCases:3,caseIds:[...d.caseIds],candidateId,jobKey,maxTokens:128,guardPolicy:{maxMemoryBytes:8*G,minHostReserveBytes:2*G,minGpuReserveBytes:768*M,minDiskBytes:2*G},policy:reference(policy),catalog:reference(catalog),approval:reference(approval),cutoffAt:at+600000};
 const scope={scheduled:true,benchmarkMode:'inference',scheduleRunId:'fixture-schedule',automationIdentity:identity,artifactId:'sha256:'+payload.artifactSha256,hardware:detected};
 const fullGuard={kind:'llama.cpp-cuda',breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,peakSwapBytes:0,devicePeakBytes:2*G,peakGpuProcessBytes:2*G,ceilingBytes:8*G,processSamples:10,minHostAvailableBytes:3*G,hostReserveBytes:2*G,minGpuFreeBytes:G,gpuReserveBytes:768*M,sampleIntervalMs:200,sampleTimeoutMs:1400,strictCudaEvidence:{state:'verified'},residency:'gpu-reported-full'};
 const perf=(patch={})=>envelope('performance',{...scope,kind:'run',backend:'llama.cpp-cuda',benchmarkVersion:'automation-inference-v1',qualityEvaluated:false,matchedGenerationLength:128,profileConfig:{launchConfig:configuration},settings:{maxTokens:128,repetitions:1,warmups:1,seed:42},summary:{completed:3,infrastructureFailures:0},trials:d.caseIds.map(caseId=>({caseId,status:'ok',correct:null,usage:{outputTokens:128},metrics:{generationTokensPerSecond:25}})),...patch});
 const native={state:'verified',executableSha256:payload.executableSha256,sourceDigest:payload.sourceDigest,libraries:[{name:'libllama.so',sha256:hash('lib')}]};
 const life=(report,patch={})=>envelope('plan',{...scope,kind:'scheduled-result',completed:true,stage:'inference-only',failure:null,reportIds:report?[report.id]:[],memorySafety:fullGuard,engineEvidence:{version:payload.engineVersion,platformNativeIdentity:native,platformNativeIdentityAfter:native},...patch});
 const scheduler=(row=null,status='completed')=>({schema:1,dryRun:false,executed:row?1:0,decisions:[{id:candidateId,key:jobKey,action:'benchmark-local'}],results:row?[{id:candidateId,key:jobKey,profileId:profile.id,status,resultId:row.id}]:[],stopped:row?null:'safety guard denied or unavailable'});
 return {home,get store(){return store},reopen:async()=>{store.close();store=await openStore(home);return store},payload,perf,life,scheduler,scope,profile};
}
test('append exact before execution; restart never permits duplicate or another typed job while unresolved',async t=>{
 const f=await fixture(t);const r=appendExecutionReservation({store:f.store,payload:f.payload,now:at});assert.ok(r.id);assert.deepEqual(inspectEngineExecutionJournal(f.store).pending,[f.payload.identity]);await f.reopen();
 assert.equal(inspectEngineExecutionJournal(f.store).blocked,true);assert.throws(()=>appendExecutionReservation({store:f.store,payload:f.payload,now:at+1000}),/unresolved/);assert.throws(()=>appendExecutionReservation({store:f.store,payload:{...f.payload,identity:hash('next')},now:at+1000}),/unresolved/);
 assert.throws(()=>settleExecutionReservation({store:f.store,reservation:r,scheduler:f.scheduler(),phase:'executor',sourceAfter:source,now:at+2000}),/Unresolved/);
 assert.equal(f.store.get(executionSettlementId(f.payload.identity)),null);
});
test('actual SQLite exact guarded lifecycle and performance settle as observational-only, quality null, replay idempotent',async t=>{
 const f=await fixture(t),r=appendExecutionReservation({store:f.store,payload:f.payload,now:at}),p=f.perf(),l=f.life(p);f.store.add(p);f.store.add(l);
 const result=settleExecutionReservation({store:f.store,reservation:r,scheduler:f.scheduler(l),phase:'executor',sourceAfter:source,now:at+1000});const settled=f.store.get(result.id).payload;assert.equal(settled.state,'guarded-inference-observed');assert.equal(settled.qualityEvaluated,false);assert.equal(settled.controlled,false);assert.equal(settled.publicEligible,false);assert.deepEqual(settled.performance,reference(p));
 await f.reopen();const journal=inspectEngineExecutionJournal(f.store);assert.equal(journal.valid,true);assert.equal(journal.blocked,false);assert.deepEqual(journal.settled,[f.payload.identity]);assert.equal(journal.settledScopes[0].artifactSha256,f.payload.artifactSha256);assert.deepEqual(settleExecutionReservation({store:f.store,reservation:r,scheduler:f.scheduler(l),phase:'executor',sourceAfter:source,now:at+2000}),result);
 const changed=f.scheduler(l);changed.limits={maxRuntimeMs:12345};assert.throws(()=>settleExecutionReservation({store:f.store,reservation:r,scheduler:changed,phase:'executor',sourceAfter:source,now:at+2000}),/Conflicting engine settlement replay/);assert.deepEqual(f.store.get(result.id).payload,settled);
 assert.throws(()=>appendExecutionReservation({store:f.store,payload:f.payload,now:at+2000}),/duplicate/);
 assert.equal(f.store.list({kind:'plan',payloadKind:'engine-observation-finalization-v1'}).length,0);
});
test('partial report, changed source, unknown cleanup, wrong job and fake objective quality cannot settle',async t=>{
 for(const [i,mutate] of [
  [1,f=>f.perf({trials:[]})],[2,f=>f.perf({qualityEvaluated:true})],[3,f=>f.perf({trials:f.perf().payload.trials.map(x=>({...x,correct:false}))})],
  [4,f=>f.perf({trials:f.perf().payload.trials.map(x=>({...x,caseId:'same'}))})],[5,f=>f.perf({profileConfig:{launchConfig:{}}})]
 ]){
  const f=await fixture(t);const r=appendExecutionReservation({store:f.store,payload:f.payload,now:at}),p=mutate(f),l=f.life(p);f.store.add(p);f.store.add(l);
  assert.throws(()=>settleExecutionReservation({store:f.store,reservation:r,scheduler:f.scheduler(l),phase:'executor',sourceAfter:source,now:at+1000}),/report unavailable/,'fixture '+i);assert.equal(inspectEngineExecutionJournal(f.store).blocked,true);
 }
 const f=await fixture(t),r=appendExecutionReservation({store:f.store,payload:f.payload,now:at}),p=f.perf(),life=f.life(p,{memorySafety:{cleanup:{attempted:true,confirmed:false}}});f.store.add(p);f.store.add(life);
 assert.throws(()=>settleExecutionReservation({store:f.store,reservation:r,scheduler:f.scheduler(life),phase:'executor',sourceAfter:source,now:at+1000}),/cleanup/);
 assert.throws(()=>settleExecutionReservation({store:f.store,reservation:r,scheduler:f.scheduler(life),phase:'executor',sourceAfter:{...source,commit:'d'.repeat(40)},now:at+1000}),/source/);
 const wrong=f.scheduler(life);wrong.decisions[0].key=hash('wrong');assert.throws(()=>settleExecutionReservation({store:f.store,reservation:r,scheduler:wrong,phase:'executor',sourceAfter:source,now:at+1000}),/scheduler/);
});
test('clean failed lifecycle and actual pre-executor refusal settle no score; orphan/malformed rows block',async t=>{
 const f=await fixture(t),r=appendExecutionReservation({store:f.store,payload:f.payload,now:at});const life=f.life(null,{completed:false,failure:'guarded failure'});f.store.add(life);const settled=settleExecutionReservation({store:f.store,reservation:r,scheduler:f.scheduler(life,'failed'),phase:'executor',sourceAfter:source,now:at+1000});assert.equal(f.store.get(settled.id).payload.state,'failed-clean');
 const f2=await fixture(t),r2=appendExecutionReservation({store:f2.store,payload:f2.payload,now:at});const n=settleExecutionReservation({store:f2.store,reservation:r2,scheduler:f2.scheduler(),phase:'pre-executor',sourceAfter:source,now:at+1000});assert.equal(f2.store.get(n.id).payload.state,'no-child');
 const f3=await fixture(t);f3.store.add(envelope('plan',{kind:EXECUTION_SETTLEMENT,version:1,identity:hash('orphan')}));assert.equal(inspectEngineExecutionJournal(f3.store).valid,false);assert.throws(()=>appendExecutionReservation({store:f3.store,payload:f3.payload,now:at}),/unresolved/);
});
test('real scheduler early reservation callbacks run under existing lock before guard, and deny fake/native ticket',async t=>{
 const f=await fixture(t),held=acquireLock(f.home),plan={schema:1,source:'planned-not-executed',decisions:[{id:f.payload.candidateId,decision:'benchmark-local'}]};let reservation,entered=false;
 try{
  const outcome=await runScheduled({home:path.join(f.home,'schedule'),profile:f.profile,plan,enabled:true,dryRun:false,limits:{maxCandidates:1,maxRuntimeMs:10000,maxJobMs:5000},
   onLocked:async({plan,profile,state})=>{assert.equal(plan.decisions[0].id,f.payload.candidateId);assert.deepEqual(profile,f.profile);assert.equal(Object.keys(state.jobs).length,0);await fs.access(path.join(f.home,'schedule','run.lock'));reservation=appendExecutionReservation({store:f.store,payload:f.payload,now:at});},
   guard:async()=>{assert.equal(inspectEngineExecutionJournal(f.store).blocked,true);return {allowed:false}},
   executor:async()=>{entered=true;return {completed:true}},
   afterLocked:async result=>{await fs.access(path.join(f.home,'schedule','run.lock'));settleExecutionReservation({store:f.store,reservation,scheduler:result,phase:'pre-executor',sourceAfter:source,now:at+1000});}
  });assert.equal(outcome.executed,0);assert.equal(entered,false);assert.equal(inspectEngineExecutionJournal(f.store).blocked,false);
  await assert.rejects(runScheduled({home:path.join(f.home,'schedule'),profile:f.profile,plan,enabled:true,dryRun:false,executor:async()=>({completed:true}),guard:async()=>({allowed:true})}),/Reserved native profile/);
 }finally{held();}
 const fake={kind:'engine-research-execution-ticket-v1'};assert.throws(()=>validateEngineExecutionTicket(fake,{home:f.home,store:f.store,config:{}}),/code-owned/);await assert.rejects(checkpointEngineExecution({opened:true,reservation:{}}),/reservation-required/);
 await assert.rejects(runScheduledWorkflow({home:f.home,store:f.store,config:{enabled:true,automationIdentity:f.payload.identity},dryRun:false}),/Reserved engine execution identity/);
 await assert.rejects(runScheduledWorkflow({home:f.home,store:f.store,config:{enabled:true,engineExecution:{version:1,identity:f.payload.identity}},dryRun:false,engineExecutionTicket:fake}),/code-owned/);
});
test('actual public entrypoint defaults to no execution without an explicit private policy; files and lock unchanged',async t=>{
 const f=await fixture(t),before=f.store.countSummary(),result=await runOwnedEngineResearch({home:f.home});assert.equal(result.status,'blocked');assert.equal(result.controlled,false);assert.deepEqual(f.store.countSummary(),before);await assert.rejects(fs.access(path.join(f.home,'run.lock')));await assert.rejects(fs.access(path.join(f.home,'schedule','run.lock')));
});
test('real CLI rejects config, caller selection, missing consent and fake execution; status read-only',async t=>{
 const f=await fixture(t),{execFile}=await import('node:child_process'),{promisify}=await import('node:util'),{fileURLToPath}=await import('node:url');const run=promisify(execFile),cli=fileURLToPath(new URL('../../bin/badgr-local.js',import.meta.url));
 const invoke=(command,flags=[])=>run(process.execPath,[cli,'enhance',command,'--home',f.home,...flags],{timeout:20000,maxBuffer:2*M}).then(r=>({code:0,...r}),e=>({code:e.code,stdout:e.stdout,stderr:e.stderr}));
 const status=await invoke('engine-research-status');assert.equal(status.code,0);assert.equal(JSON.parse(status.stdout).launchAuthorized,false);
 const absent=await invoke('engine-research-run');assert.equal(absent.code,1);assert.match(absent.stderr,/--execute/);
 const fake=await invoke('engine-research-run',['--execute','--config',path.join(f.home,'not-present.json')]);assert.equal(fake.code,1);assert.match(fake.stderr,/Unexpected engine research option/);
 const selected=await invoke('engine-research-run',['--execute','--model','fixture']);assert.equal(selected.code,1);assert.match(selected.stderr,/Unexpected engine research option/);
 const noConsent=await invoke('engine-research-authorize',['--backend','cuda','--sha256','a'.repeat(64),'--cutoff-at','2026-12-26T00:00:00Z']);assert.equal(noConsent.code,1);assert.match(noConsent.stderr,/Explicit --authorize/);
 const blocked=await invoke('engine-research-run',['--execute']);assert.equal(blocked.code,2);assert.equal(JSON.parse(blocked.stdout).status,'blocked');
 await assert.rejects(fs.access(path.join(f.home,'run.lock')));assert.equal(f.store.list({kind:'plan',payloadKind:EXECUTION_RESERVATION}).length,0);
});
test('revocation is explicit append-only and cannot alter previous authorization records',async t=>{
 const f=await fixture(t),{revokeOwnedEngineResearch,ownedEngineResearchStatus}=await import('../../src/enhanced/engine-research-admission.js');
 await assert.rejects(revokeOwnedEngineResearch({home:f.home}),/explicit/);
 if(process.platform!=='linux'){await assert.rejects(revokeOwnedEngineResearch({home:f.home,confirm:true}),/explicit/);return;}
 const prior=f.store.list({kind:'plan',payloadKind:'engine-execution-opt-in-v1'});const v=await revokeOwnedEngineResearch({home:f.home,confirm:true});assert.equal(v.status,'revoked');assert.deepEqual(f.store.list({kind:'plan',payloadKind:'engine-execution-opt-in-v1'}),prior);assert.deepEqual(await revokeOwnedEngineResearch({home:f.home,confirm:true}),v);assert.equal((await ownedEngineResearchStatus({home:f.home})).status,'revoked');
});
test('actual linked legacy Mac inference remains observational, not a mapped-engine or quality score',async t=>{
 const f=await fixture(t),{inspectLegacyMacInferenceEvidence}=await import('../../src/enhanced/engine-execution-ledger.js');
 const h={...detected,platform:'darwin',architecture:'arm64',release:'26.2.0',cpu:{model:'Apple M2',logicalCores:8,physicalCores:8},memory:{totalBytes:16*G,unified:true},gpus:[{vendor:'apple',name:'Apple M2 GPU',totalBytes:null,unified:true,cores:10}],runtimes:{'llama.cpp-metal':{version:'8680'}}};
 const p=f.perf({hardware:h,backend:'llama.cpp-metal',profileConfig:{runtimeKind:'llama.cpp-metal'}}),guard={...f.life(null).payload.memorySafety,kind:'llama.cpp-metal',residency:'gpu-reported-full',peakPhysicalFootprintBytes:2*G,pageoutDelta:0},l=f.life(p,{hardware:h,memorySafety:guard,engineEvidence:{version:'8680'}});f.store.add(p);f.store.add(l);
 const result=inspectLegacyMacInferenceEvidence({store:f.store,lifecycleId:l.id});assert.equal(result.measured,true);assert.equal(result.qualityEvaluated,false);assert.equal(result.controlled,false);assert.equal(result.mappedRuntime,'unverified');assert.equal(result.publicEligibleAsNewEngineObservation,false);assert.deepEqual(result.performance,reference(p));assert.equal(f.store.list({kind:'plan',payloadKind:'engine-observation-finalization-v1'}).length,0);
 const wrong=f.life(p,{hardware:h,memorySafety:{...guard,pageoutDelta:1},engineEvidence:{version:'8680'}});f.store.add(wrong);assert.throws(()=>inspectLegacyMacInferenceEvidence({store:f.store,lifecycleId:wrong.id}),/No exact completed/);
});

test('orphan exact lifecycle prevents future reservation, without interpreting unrelated history as an engine attempt',async t=>{const f=await fixture(t);f.store.add(f.life(null));assert.throws(()=>appendExecutionReservation({store:f.store,payload:f.payload,now:at}),/Prior exact engine lifecycle/);const other={...f.payload,identity:hash('different')};assert.ok(appendExecutionReservation({store:f.store,payload:other,now:at}).id);});
