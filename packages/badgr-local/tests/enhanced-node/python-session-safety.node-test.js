// SPDX-License-Identifier: Apache-2.0
// Only synthetic archive/terminal scheduler evidence and actual temp SQLite.
// No model, native child, Podman, or retention action is executed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {openStore,envelope,stableHash,acquireLock,atomicPrivateJson} from '../../src/enhanced/store.js';
import {runAutomation,configureAutomation} from '../../src/enhanced/automation.js';
import {runScheduledWorkflow} from '../../src/enhanced/scheduled-workflow.js';
import {freshManagedMutationVeto,withManagedDownloadVeto} from '../../src/enhanced/dual-rating-retention.js';
import {runScheduled} from '../../src/enhanced/schedule-runner.js';
import {PYTHON_PROTOCOL,PYTHON_PROTOCOL_DIGEST,PYTHON_CONFIG_DIGEST} from '../../src/enhanced/python-coding.js';
import {PYTHON_SESSION_INTENT,PYTHON_SESSION_SETTLEMENT,inspectPythonSessionSafety,createPythonSessionWitness,pythonCrossWorkStatus} from '../../src/enhanced/python-session-safety.js';
const H='a'.repeat(64),sha='b'.repeat(64),src='c'.repeat(64),profile={id:'python-'+H},candidateId='synthetic-selected',jobKey=stableHash([candidateId,profile]),common={automationIdentity:H,artifactId:'sha256:'+sha},scope={...common,scheduled:true,benchmarkMode:'python-coding',scheduleRunId:'synthetic-run'},plan={schema:1,source:'planned-not-executed',decisions:[{id:candidateId,decision:'benchmark-local'}]},ref=r=>({id:r.id,digest:stableHash(r)});
async function fixture(){const home=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'badgr-python-session-'))),store=await openStore(home),selection=envelope('plan',{kind:'dual-rating-selection-proof-v1'},{id:'synthetic-selection'});store.add(selection);const intent=(deadline=Date.now()+600000)=>{const r=envelope('plan',{kind:PYTHON_SESSION_INTENT,schema:1,...common,protocol:PYTHON_PROTOCOL,protocolDigest:PYTHON_PROTOCOL_DIGEST,configDigest:PYTHON_CONFIG_DIGEST,selection:ref(selection),deadline,profileId:profile.id,candidateId,jobKey,sourceDigest:src,hardwareDigest:H},{id:'python-intent-'+H,at:new Date(Date.now()-1200000).toISOString()});assert.equal(store.add(r),true);return r;};return {home,store,intent,close:async()=>{store.close();await fs.rm(home,{recursive:true,force:true});}};}
async function terminal(f,{mode='preflight',clean=true,expired=false,raw=false}={}){const witness=createPythonSessionWitness();let intent,lifecycle=null,settlement=null;const schedule=path.join(f.home,'schedule');const result=await runScheduled({home:schedule,profile,plan,dryRun:false,enabled:true,guard:()=>({allowed:mode!=='preflight'}),executor:()=>{witness.executorEntered();if(mode==='child'){witness.launchEntered();const child={pid:123,exitCode:null,signalCode:null};witness.childSpawned(child);if(clean){child.signalCode='SIGTERM';witness.childCleaned(child);}}if(raw)f.store.add(envelope('plan',{...scope,kind:'python-coding-attempt',caseRecord:'synthetic partial only'},{id:'synthetic-raw'}));lifecycle=envelope('plan',{...scope,kind:'scheduled-result',completed:false,stage:mode==='child'?'python-direct-closed-book':'python-artifact-proof',failure:'synthetic',reportIds:[],memorySafety:mode==='child'?{cleanup:{attempted:true,confirmed:clean,pythonOwnedChildExited:clean,pythonOwnedPidAbsent:clean}}:null},{id:'synthetic-life'});f.store.add(lifecycle);return {completed:false,recordId:lifecycle.id};},onLocked(){intent=f.intent(expired?Date.now()-60000:undefined);assert.equal(inspectPythonSessionSafety(f.store).blocked,true);},afterLocked:async outcome=>{const state=JSON.parse(await fs.readFile(path.join(schedule,'schedule-state.json'),'utf8')),job=state.jobs[jobKey];try{settlement=witness.finish({store:f.store,intent,job,outcome,sourceDigest:src});}catch(e){if(clean)throw e;}}});return {result,intent,lifecycle,settlement,witness};}
test('actual guarded scheduler no-executor terminal preflight settles exact synthetic no-child evidence even after cutoff, never releases by time alone',async()=>{const f=await fixture();try{const x=await terminal(f,{expired:true});assert.equal(x.result.executed,0);assert.equal(x.settlement.payload.disposition,'no-child-preflight');assert.equal(inspectPythonSessionSafety(f.store).blocked,false);assert.throws(()=>x.witness.finish({store:f.store,intent:x.intent,job:{},outcome:{},sourceDigest:src}),/already settled/);}finally{await f.close();}});
test('actual controlled executor-before-factory lifecycle positive no-child witness settles, not inferred from missing child',async()=>{const f=await fixture();try{const x=await terminal(f,{mode:'executor'});assert.equal(x.result.executed,1);assert.equal(x.settlement.payload.disposition,'no-child-executor');assert.equal(inspectPythonSessionSafety(f.store).blocked,false);assert.equal(x.settlement.payload.lifecycle.id,x.lifecycle.id);}finally{await f.close();}});
test('cleaned synthetic native child and partial archive safely settle categorically; no score and no retry, late row blocks',async()=>{const f=await fixture();try{const x=await terminal(f,{mode:'child',raw:true});assert.equal(x.settlement.payload.disposition,'owned-child-cleaned');assert.equal(x.settlement.payload.historyCount,2);assert.equal(inspectPythonSessionSafety(f.store).blocked,false);assert.ok(f.store.get('synthetic-raw'));assert.equal(f.store.list({payloadKind:'python-coding-finalization'}).length,0);f.store.add(envelope('plan',{...scope,kind:'python-coding-attempt'},{id:'synthetic-late'}));assert.deepEqual(inspectPythonSessionSafety(f.store),{unknown:true,pending:[],blocked:true,reason:'python-session-evidence-unverified'});}finally{await f.close();}});
test('unknown synthetic child cleanup remains held regardless of expiry; archive has no fabricated settlement',async()=>{const f=await fixture();try{const x=await terminal(f,{mode:'child',clean:false,expired:true});assert.equal(x.settlement,null);assert.equal(inspectPythonSessionSafety(f.store).blocked,true);assert.deepEqual(inspectPythonSessionSafety(f.store).pending,[H]);assert.equal(f.store.get('python-settlement-'+H),null);}finally{await f.close();}});
test('intent-only crash is unresolved; opt-out/expiry cannot clear, malformed orphan or legacy intent fails closed',async()=>{const f=await fixture();try{f.intent(Date.now()-60000);assert.deepEqual(inspectPythonSessionSafety(f.store).pending,[H]);f.store.add(envelope('plan',{...scope,automationIdentity:'d'.repeat(64),kind:'python-coding-group'},{id:'synthetic-orphan'}));assert.equal(inspectPythonSessionSafety(f.store).unknown,true);}finally{await f.close();}const g=await fixture();try{g.store.add(envelope('plan',{...common,kind:PYTHON_SESSION_INTENT,schema:1},{id:'python-intent-'+H}));assert.equal(inspectPythonSessionSafety(g.store).unknown,true);}finally{await g.close();}});
test('bounded projection detects overflow before filtering and unrecognized Python evidence category',async()=>{assert.equal(inspectPythonSessionSafety({list:()=>Array.from({length:10000},(_,i)=>({id:String(i),payload:{kind:'other'}}))}).unknown,true);const f=await fixture();try{f.store.add(envelope('plan',{...common,kind:'python-coding-unknown'},{id:'unknown-row'}));assert.equal(inspectPythonSessionSafety(f.store).unknown,true);}finally{await f.close();}});

const operations=['ordinary-retention','terminal-research-retention','cache-eviction','historical-reacquisition-transfer','historical-reacquisition-retention','owner-weight-release','failed-cohort-retirement','domain-quarantine-retirement','ordinary-acquisition'];
const otherSha='d'.repeat(64),validState={schema:1,attempts:{},owned:{}};
async function ordinaryConfig(f){
 const root=path.join(f.home,'managed-models');await fs.mkdir(root,{recursive:true,mode:0o700});
 const modelPath=path.join(root,'synthetic.gguf');await fs.writeFile(modelPath,Buffer.from('GGUF synthetic local model fixture'),{mode:0o600});
 return {root,modelPath,config:{enabled:true,benchmarkMode:'inference',modelRoots:[root],candidates:[{id:'ordinary-fixture',modelPath,modelName:'ordinary-fixture',sha256:otherSha,backend:{kind:'llama.cpp-cpu',binary:'fixture-not-executed',config:{gpuLayers:0}}}],limits:{maxCandidates:1,maxRuntimeMs:1000,maxJobMs:1000}}};
}
test('actual SQLite unresolved past-cutoff Python intent blocks ordinary auto/manual force, locked scheduler and actual managed transfer entry; no deletion/score',async()=>{
 const f=await fixture();try{
  const {root,modelPath,config}=await ordinaryConfig(f);
  configureAutomation({home:f.home,updates:{enabled:true,mode:'automatic'}});
  f.intent(Date.now()-60000);let executed=0,preflight=0;
  const held=acquireLock(f.home);try{await assert.rejects(runAutomation({home:f.home,store:f.store,force:true}),/lock exists/);}finally{held();}
  const probe=()=>{executed++;throw Error('must not execute');};
  for(const extra of [{force:true},{force:true,modelId:'ordinary-fixture'}]){
   const r=await runAutomation({home:f.home,store:f.store,...extra,deps:{discover:probe,execute:probe,deleteOwned:probe,download:probe}});
   assert.equal(r.status,'blocked');assert.equal(r.pythonCleanup.reason,'python-session-cleanup-unresolved');assert.equal(r.pythonCleanup.pendingCount,1);assert.equal(r.pythonCleanup.measured,false);assert.equal(r.archiveId,null);
  }
  await assert.rejects(runScheduledWorkflow({home:f.home,store:f.store,config,dryRun:false,preflight:()=>{preflight++;return {allowed:false};},backendFactory:probe}),/Python session cleanup veto/);
  assert.equal(preflight,0);assert.equal(executed,0);
  await assert.rejects(fs.stat(path.join(f.home,'schedule','schedule-state.json')),e=>e.code==='ENOENT');
  assert.equal((await fs.stat(modelPath)).isFile(),true);
  const releaseHome=acquireLock(f.home),releaseSchedule=acquireLock(path.join(f.home,'schedule'));try{
   for(const operation of operations)for(const artifactSha of [sha,otherSha]){const v=freshManagedMutationVeto({store:f.store,state:validState,artifactSha,operation});assert.equal(v.veto,true);assert.equal(v.reason,'python-session-cleanup-unresolved');assert.equal(v.mutationAuthorized,false);}
  }finally{releaseSchedule();releaseHome();}
  await assert.rejects(withManagedDownloadVeto({home:f.home,store:f.store,destinationRoot:root,artifactSha:otherSha,run:probe}),/python-session-cleanup-unresolved/);
  assert.equal(executed,0);assert.equal(f.store.list({payloadKind:'python-coding-finalization'}).length,0);
 }finally{await f.close();}
});
test('empty or exact successfully settled no-child Python history permits existing ordinary guarded work; late orphan blocks again',async()=>{
 const f=await fixture();try{
  const {root,config}=await ordinaryConfig(f);assert.equal(pythonCrossWorkStatus(f.store).blocked,false);
  for(const operation of operations)assert.equal(freshManagedMutationVeto({store:f.store,state:validState,artifactSha:otherSha,operation}).veto,false);
  const done=await terminal(f,{expired:true});assert.ok(done.settlement);
  assert.equal(pythonCrossWorkStatus(f.store).blocked,false);
  let guardCalls=0,spawn=0;
  const result=await runScheduledWorkflow({home:f.home,store:f.store,config,dryRun:false,preflight:async()=>{guardCalls++;const lock=JSON.parse(await fs.readFile(path.join(f.home,'schedule','run.lock'),'utf8'));assert.equal(lock.pid,process.pid);return {allowed:false,reason:'synthetic preflight denial'};},backendFactory:()=>{spawn++;throw Error('must never spawn');}});
  assert.equal(guardCalls,1);assert.equal(spawn,0);assert.equal(result.executed,0);
  const ran=await withManagedDownloadVeto({home:f.home,store:f.store,destinationRoot:root,artifactSha:otherSha,run:async gate=>{gate();return 'synthetic managed callback only';}});assert.equal(ran,'synthetic managed callback only');
  f.store.add(envelope('plan',{...scope,kind:'python-coding-attempt'},{id:'late-cross-work'}));
  assert.equal(pythonCrossWorkStatus(f.store).reason,'python-session-evidence-unverified');
  assert.equal(freshManagedMutationVeto({store:f.store,state:validState,artifactSha:otherSha,operation:'owner-weight-release'}).veto,true);
  await assert.rejects(runScheduledWorkflow({home:f.home,store:f.store,config,dryRun:false,preflight:()=>{guardCalls++;return {allowed:false};}}),/python-session-evidence-unverified/);assert.equal(guardCalls,1);
 }finally{await f.close();}
});
