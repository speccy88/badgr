import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scopeFor as nativeScope} from '../../src/enhanced/automation.js';
import {reviewFailedCohortRetirement} from '../../src/enhanced/failed-cohort-retirement.js';
import {failedCohortRetirementBlocks,FAILED_INTENT} from '../../src/enhanced/failed-cohort-retirement-journal.js';
import {domainReacquisitionBlocks} from '../../src/enhanced/domain-reacquisition.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
import {metadataIdentity} from '../../src/enhanced/file-identity.js';
import {atomicPrivateJson,stableHash} from '../../src/enhanced/store.js';
import {configurationScope,researchArtifactKey} from '../../src/enhanced/config-research.js';
import {failedCohortProof} from '../../src/enhanced/failed-cohort-retirement-proof.js';
const DEFAULT_SHA='a'.repeat(64),sha=DEFAULT_SHA,now=Date.parse('2026-12-24T08:00:00Z'),G=2**30;
const hardware={platform:'linux',runtimes:{'llama.cpp-cuda':{version:'fixture'}}},runtime='llama.cpp-cuda',settings={researchMode:'balanced',researchKnobs:'all',ssdMode:'off',benchmarkMode:'agent',maxResearchConfigs:2,maxMemoryGiB:8,binary:'fixture',fitPolicy:'maximum-capacity'};
const scope=nativeScope(hardware,runtime,settings),scopeFor=h=>nativeScope(h,runtime,settings);
function fixture(sha=DEFAULT_SHA,ownedOverride=null,settingsOverride=null){
 const localSettings=settingsOverride??settings;
 const state={attempts:{},owned:{},domainReacquisitions:{},coverageReuse:{},practicalFollowups:{},coverageCompletion:{active:null,used:{}}},rows=[];
 const own={sha256:sha,file:'/fixture/model.gguf',size:100,dev:1,ino:2,cacheEvictionEligible:true,sourceVariant:{source:'huggingface',repo:'fixture/model',revision:'a'.repeat(40),complete:true,format:'gguf',weightBytes:100,files:[{path:'model.gguf',sha256:sha,sizeBytes:100}]}};
 if(ownedOverride)Object.assign(own,ownedOverride);state.schema=1;state.failures=0;state.owned[sha]=own;
 const cfgs=[{id:'baseline',launchConfig:{gpuLayers:10000},eligible:true,fit:{allowed:true}},{id:'kv-q8',launchConfig:{gpuLayers:10000,cacheTypeK:'q8_0'},eligible:true,fit:{allowed:true}}];
 const preview={settings:localSettings,hardware,runtime,scope,candidates:[{sha256:sha,installed:false,acquired:{owned:true,resumeBytes:0},configurationPlanVerified:true,configurations:cfgs}]};
 const create=(cfg,i)=>{
  const s=configurationScope(scope,{binary:localSettings.binary,version:'fixture',fitPolicy:localSettings.fitPolicy,configuration:cfg}),key=researchArtifactKey(s,sha),common={scheduled:true,artifactId:'sha256:'+sha,scheduleRunId:'schedule-'+i,automationIdentity:key,benchmarkMode:'agent',model:'fixture/model',hardware};
  const life={id:'life-'+i,kind:'plan',at:new Date(now-1000).toISOString(),payload:{...common,kind:'scheduled-result',runId:common.scheduleRunId,stage:i?'coverage-resume':'load',completed:false,failure:'guard failure',reportIds:[],memorySafety:{kind:runtime,ceilingBytes:8*G,cleanup:{attempted:true,confirmed:true},processSamples:6,peakSwapBytes:0,baselineSwapouts:50,swapoutDelta:1,killRequested:true,killAccepted:true,residency:i?'gpu-reported-full':null,strictCudaEvidence:{state:'verified'},breach:{code:'host_swap_pressure',phase:i?'inference':'loading'}}}};
  state.attempts[key]={sha256:sha,scope:s,workloadScope:scope,configuration:cfg,status:'failed',attempt:1,archiveIds:[life.id],retryAt:new Date(now-1).toISOString()};
  rows.push(life);return {life,common,key};
 };
 const a=create(cfgs[0],0),b=create(cfgs[1],1);
 const manifest={artifactSha256:sha,protocol:'coverage-resume-v1',fixtureProtocol:'domain-scorecard-v1'},cohortId=stableHash(manifest),trial={id:'coverage-trial',kind:'agent',payload:{...b.common,kind:'coverage-trial',cohortId,fixtureProtocol:manifest.fixtureProtocol,trial:{id:'case-a',status:'completed',score:1}}};
 const batch={id:'coverage-batch',kind:'plan',payload:{...b.common,kind:'coverage-batch',cohortId,manifest,status:'partial',priorMeasured:0,newMeasured:1,coverageReport:{complete:false,expected:27,measured:1},trialRefs:[{caseId:'case-a',caseFingerprint:'c'.repeat(64),trialId:trial.id}]}};
 const unavailable={id:'unavailable',kind:'plan',payload:{...b.common,kind:'coverage-finalization-unavailable',batchId:batch.id,lifecycleId:b.life.id,reason:'source-or-guard-proof-unavailable'}};
 b.life.payload.reportIds.push(batch.id);rows.push(batch,trial,unavailable);
 const store={get:id=>rows.find(r=>r.id===id),list:({kind,payloadKind}={})=>rows.filter(r=>(!kind||r.kind===kind)&&(!payloadKind||r.payload.kind===payloadKind)),listScheduledAutomation:key=>rows.filter(r=>r.payload.kind==='scheduled-result'&&r.payload.automationIdentity===key),findLatestScheduledAutomation:key=>store.listScheduledAutomation(key)[0],findCompletedAutomation:key=>store.listScheduledAutomation(key).find(r=>r.payload.completed),findCoverageLifecycle:id=>{const a=rows.filter(r=>r.payload.kind==='scheduled-result'&&r.payload.scheduleRunId===id);return a.length===1?a[0]:null;},listCoverageFinalizations:id=>rows.filter(r=>r.payload.kind==='coverage-finalization'&&r.payload.cohortId===id),retirementHistoryEvidence:()=>rows.map(r=>({id:r.id,target:r.payload.artifactId==='sha256:'+sha,finalization:r.payload.kind==='coverage-finalization'}))};
 store.add=row=>rows.push(row);
 const verify=()=>failedCohortProof({state,store,preview,sha,scopeFor,now});
 return {state,preview,store,rows,a,b,batch,trial,unavailable,verify,own};
}
test('all failed native configurations with clean guard and exact partial coverage receipt preserve raw record digests',()=>{
 const f=fixture(),before=stableHash({state:f.state,rows:f.rows}),r=f.verify();
 assert.equal(r.guardedMeasurementCount,0);assert.equal(r.partialCoverageTrialCount,1);assert(r.rawRecordsPreserved);assert.equal(r.records.length,5);assert.equal(r.attempts.length,2);assert.equal(stableHash({state:f.state,rows:f.rows}),before);
});
test('failed cohort retirement proof refuses pending retry, unknown cleanup, hold, best, unmatched configuration and independent evidence',()=>{
 for(const mutate of [
  f=>f.state.attempts[f.a.key].retryAt=new Date(now+1000).toISOString(),
  f=>f.state.attempts[f.a.key].resourceDeferred=true,
  f=>f.state.best={sha256:sha},
  f=>f.state.coverageCompletion.active={artifactSha:sha},
  f=>f.a.life.payload.memorySafety.cleanup.confirmed=false,
  f=>f.a.life.payload.completed=true,
  f=>f.preview.candidates[0].configurations[0].launchConfig.gpuLayers=99,
  f=>f.rows.push({id:'independent',kind:'agent',payload:{kind:'trial',artifactId:'sha256:'+sha}}),
  f=>f.rows.push({id:'finalized',kind:'plan',payload:{kind:'coverage-finalization',artifactId:'sha256:'+sha,cohortId:f.batch.payload.cohortId,batchId:f.batch.id}}),
  f=>f.rows.splice(f.rows.indexOf(f.unavailable),1),
  f=>f.trial.payload.trial.id='different',
  f=>f.batch.payload.priorMeasured=1,
  f=>f.store.retirementHistoryEvidence=()=>Array.from({length:9998},(_,i)=>({id:String(i)}))
 ]){const f=fixture();mutate(f);assert.throws(f.verify);}
});

async function diskFixture(fn){
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'failed-retirement-'));try{
  const managed=path.join(home,'managed-models');await fs.mkdir(managed,{mode:0o700});await fs.mkdir(path.join(home,'schedule'),{mode:0o700});
  const bytes=Buffer.alloc(2*1024*1024,35),sha=createHash('sha256').update(bytes).digest('hex'),descriptor={repo:'fixture/model',revision:'a'.repeat(40),filename:'model.gguf',sha256:sha,sizeBytes:bytes.length};
  const {output}=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:bytes.length,minDiskBytes:0,dryRun:true});
  await fs.mkdir(path.dirname(output),{mode:0o700,recursive:true});await fs.writeFile(output,bytes,{mode:0o600});
  const own={sha256:sha,file:output,...metadataIdentity(await fs.lstat(output)),cacheEvictionEligible:true,sourceVariant:{source:'huggingface',repo:descriptor.repo,revision:descriptor.revision,complete:true,format:'gguf',weightBytes:bytes.length,files:[{path:descriptor.filename,sha256:sha,sizeBytes:bytes.length}]}};
  const binary=path.join(home,'fixture-engine');await fs.writeFile(binary,'fixture native executable',{mode:0o700});const localSettings={...settings,binary};
  const f=fixture(sha,own,localSettings),stateFile=path.join(home,'automation-state.json');atomicPrivateJson(path.join(home,'automation-settings.json'),localSettings);
  for(const a of Object.values(f.state.attempts))a.retryAt=new Date(0).toISOString();
  atomicPrivateJson(stateFile,f.state);
  const files=[{path:'packages/badgr-local/src/enhanced/failed-cohort-retirement.js',sha256:'e'.repeat(64),gitBlob:'f'.repeat(40)}],source={protocol:'verified-git-closure-v1',commit:'f'.repeat(40),files,closureDigest:stableHash(files)};
  const args={home,store:f.store,sha,authorizationReceipt:'d'.repeat(64),previewImpl:async()=>f.preview,verifySource:async()=>source,fetchImpl:async()=>new Response(JSON.stringify({id:descriptor.repo,sha:descriptor.revision,private:false,gated:false,siblings:[{rfilename:descriptor.filename,size:bytes.length,lfs:{sha256:sha,size:bytes.length}}]}),{status:200})};
  const other=path.join(home,'not-owned.txt');await fs.writeFile(other,'user file');
  await fn({f,args,output,bytes,stateFile,other,sha});
 }finally{await fs.rm(home,{recursive:true,force:true})}
}
test('reviewed exact single failed cohort retirement preserves raw archived observations and permanent SHA tombstone',{skip:process.platform!=='linux'},()=>diskFixture(async({f,args,output,bytes,stateFile,other,sha})=>{
 const before=await fs.readFile(stateFile),originalRows=structuredClone(f.rows);
 const denied=await reviewFailedCohortRetirement({...args,authorizationReceipt:null});assert.equal(denied.status,'authorization-required');assert.equal(denied.digest,null);
 const r=await reviewFailedCohortRetirement(args);assert.equal(r.status,'reviewable-failed-cohort-retirement');assert.equal(r.review.partialCoverageTrialCount,1);assert.equal(r.review.rawRecordsPreserved,true);
 assert.deepEqual(await fs.readFile(stateFile),before);assert.deepEqual(await fs.readFile(output),bytes);
 await assert.rejects(reviewFailedCohortRetirement({...args,confirmDigest:'9'.repeat(64)}),/confirmation digest changed/);
 const done=await reviewFailedCohortRetirement({...args,confirmDigest:r.digest});assert.equal(done.status,'failed-cohort-retired');
 await assert.rejects(fs.lstat(output),{code:'ENOENT'});assert.equal(await fs.readFile(other,'utf8'),'user file');assert.deepEqual(f.rows.slice(0,originalRows.length),originalRows);
 const s=JSON.parse(await fs.readFile(stateFile)),b=failedCohortRetirementBlocks(s,f.store);assert(b.blocked.has(sha));assert.equal(b.unsettled,false);
 assert.deepEqual(s.attempts,f.state.attempts);
 assert(domainReacquisitionBlocks(s,f.store).blocked.has(sha));
 await assert.rejects(reviewFailedCohortRetirement({...args,confirmDigest:r.digest}));
 f.rows.pop();assert(failedCohortRetirementBlocks(s,f.store).unsettled);
}));
test('late independent advanced evidence after publication causes unresolved intent and no unlink',{skip:process.platform!=='linux'},()=>diskFixture(async({f,args,output,bytes,stateFile,sha})=>{
 const r=await reviewFailedCohortRetirement(args),add=f.store.add;f.store.add=x=>{add(x);if(x.payload.kind===FAILED_INTENT)add({id:'late',kind:'agent',payload:{kind:'run',level:'domain-scorecard-v1',artifactId:'sha256:'+sha}});};
 await assert.rejects(reviewFailedCohortRetirement({...args,confirmDigest:r.digest}),/intent unresolved/);
 assert.deepEqual(await fs.readFile(output),bytes);
 const s=JSON.parse(await fs.readFile(stateFile));assert(failedCohortRetirementBlocks(s,f.store).unsettled);assert(domainReacquisitionBlocks(s,f.store).retirementUnsettled);
}));

test('direct domain partial report and raw trial remain archived, never claim no trials',()=>{
 const f=fixture(),r={id:'domain-run',kind:'agent',payload:{...f.b.common,kind:'run',level:'domain-scorecard-v1',runId:'domain-run-id',summary:{measured:4},domainScorecard:{protocol:'domain-scorecard-v1',scope:'dedicated',complete:false}}};
 const t={id:'domain-trial',kind:'agent',payload:{...f.b.common,kind:'trial',level:r.payload.level,runId:r.payload.runId,trial:{id:'case-b',status:'completed'}}};
 f.rows.push(r,t);f.b.life.payload.reportIds.push(r.id);
 const p=f.verify();assert.equal(p.directDomainMeasuredCount,4);assert.equal(p.partialCoverageTrialCount,1);assert(p.records.some(x=>x.id===t.id));
 r.payload.domainScorecard.complete=true;assert.throws(f.verify,/not incomplete/);
});
test('changed settings, executable or owner after review cannot authorize retirement; late cancellation preserves file',{skip:process.platform!=='linux'},()=>diskFixture(async({f,args,output,bytes,stateFile})=>{
 const r=await reviewFailedCohortRetirement(args),settingsFile=path.join(args.home,'automation-settings.json'),settingsOriginal=await fs.readFile(settingsFile);
 await fs.writeFile(settingsFile,Buffer.concat([settingsOriginal,Buffer.from('\n')]));
 await assert.rejects(reviewFailedCohortRetirement({...args,confirmDigest:r.digest}),/confirmation digest changed/);
 assert.deepEqual(await fs.readFile(output),bytes);
 const next=await reviewFailedCohortRetirement(args),cancel=new AbortController(),add=f.store.add;
 f.store.add=x=>{add(x);if(x.payload.kind===FAILED_INTENT)cancel.abort();};
 await assert.rejects(reviewFailedCohortRetirement({...args,confirmDigest:next.digest,signal:cancel.signal}),/intent unresolved/);
 assert.deepEqual(await fs.readFile(output),bytes);assert(failedCohortRetirementBlocks(JSON.parse(await fs.readFile(stateFile)),f.store).unsettled);
}));
