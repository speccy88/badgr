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
import {coverageManifest,hardwareProfile,summarizeCoverage} from '../../src/enhanced/coverage-resume.js';
import {buildDomainCases,selectDomainCases,summarizeDomainScorecard} from '../../src/enhanced/domain-scorecard.js';
import {DEFAULT_BUDGET,buildCases} from '../../src/enhanced/fixtures/suites.js';
// The OS free-space counter is volume-wide, so parallel test workers can
// consume a tiny fixture's reclaimed blocks. Only the synthetic space counter
// for this exact managed root is controlled; real unlink/identity checks run.
const nativeStatfs=fs.statfs;
function scopedFreeSpace(t,home,target,delta=2**20){
 const managed=path.join(home,'managed-models');
 return t.mock.method(fs,'statfs',async (file,...args)=>{
  if(file!==managed)return nativeStatfs(file,...args);
  let absent=false;try{await fs.lstat(target);}catch(e){if(e.code!=='ENOENT')throw e;absent=true;}
  return {bsize:4096,bavail:(4*2**30+(absent?delta:0))/4096};
 });
}
const rawHash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+'a'.repeat(64),memoryMiB:256,cpus:1,maxPids:64};
const runnerFiles=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:'a'.repeat(64),gitBlob:'b'.repeat(40)}],runnerProof={protocol:'verified-git-closure-v1',commit:'b'.repeat(40),files:runnerFiles,closureDigest:stableHash(runnerFiles)};
const rawTrial=(c,m,status='model_failure')=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,budget:{...DEFAULT_BUDGET,...c.budget,...m.budget},model:m.adapter.model,adapter:m.adapter.kind,framework:'reference',frameworkVersion:null,fixtureHash:rawHash(c.fixture),...(c.priorMessages?{priorMessagesHash:rawHash(c.priorMessages)}:{}),isolation:c.mode==='agent'?m.sandbox:null,status,strictSuccess:status==='completed',elapsedSeconds:2});
const DEFAULT_SHA='a'.repeat(64),sha=DEFAULT_SHA,now=Date.parse('2026-12-24T08:00:00Z'),G=2**30;
const hardware={source:'detected',platform:'linux',release:'fixture',architecture:'x64',cpu:{model:'fixture',logicalCores:2},memory:{totalBytes:8*G,unified:false},gpus:[{name:'fixture GPU',vendor:'nvidia',totalBytes:8*G,driverVersion:'fixture',pcieGeneration:2,pcieWidth:16}],runtimes:{'llama.cpp-cuda':{version:'fixture'}}},runtime='llama.cpp-cuda',settings={researchMode:'balanced',researchKnobs:'all',ssdMode:'off',benchmarkMode:'agent',maxResearchConfigs:2,maxMemoryGiB:8,contextTokens:4096,binary:'fixture',fitPolicy:'maximum-capacity'};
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
  const life={id:'life-'+i,kind:'plan',at:new Date(now-1000).toISOString(),payload:{...common,kind:'scheduled-result',runId:common.scheduleRunId,stage:i?'coverage-resume':'load',completed:false,failure:'guard failure',reportIds:[],engineEvidence:{version:'fixture'},memorySafety:{kind:runtime,ceilingBytes:8*G,cleanup:{attempted:true,confirmed:true},processSamples:6,peakSwapBytes:0,baselineSwapouts:50,swapoutDelta:1,killRequested:true,killAccepted:true,residency:i?'gpu-reported-full':null,strictCudaEvidence:{state:'verified'},breach:{code:'host_swap_pressure',phase:i?'inference':'loading'}}}};
  state.attempts[key]={sha256:sha,scope:s,workloadScope:scope,configuration:cfg,status:'failed',attempt:1,archiveIds:[life.id],retryAt:new Date(now-1).toISOString()};
  rows.push(life);return {life,common,key};
 };
 const a=create(cfgs[0],0),b=create(cfgs[1],1);
 const launchConfig={...cfgs[1].launchConfig,contextTokens:localSettings.contextTokens,microbatchSize:512,cacheTypeV:'f16'};
 const {manifest,cohortId}=coverageManifest({protocol:'domain-scorecard-v1',artifactSha256:sha,revision:own.sourceVariant.revision,instance:'a'.repeat(64),engine:{executable:'a'.repeat(64),version:'fixture',libraries:[]},hardware:hardwareProfile(hardware,runtime),launchConfig,actualConfig:launchConfig,args:['-m','model','--port','123'],sandbox,budget:{context:4096,maxTokens:768},adapter:{kind:runtime,model:'fixture/model'},runnerHashes:Object.fromEntries(['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'].map(k=>[k,'a'.repeat(64)])),residency:'gpu-reported-full',runnerSourceProof:runnerProof});
 const universe=buildDomainCases(),c=universe[0],t=rawTrial(c,manifest);
 const trial={id:'coverage-trial',kind:'agent',payload:{...b.common,kind:'coverage-trial',cohortId,fixtureProtocol:manifest.fixtureProtocol,trial:t}};
 const ref={caseId:c.id,caseFingerprint:stableHash(c),trialId:trial.id};
 const batch={id:'coverage-batch',kind:'plan',payload:{...b.common,kind:'coverage-batch',cohortId,manifest,status:'partial',priorMeasured:0,newMeasured:1,missingBefore:27,plannedCaseIds:[c.id],attemptedCaseIds:[c.id],coverageReport:summarizeCoverage({identity:{manifest,cohortId},cases:universe,known:new Map([[c.id,{...ref,trial:t}]])}),trialRefs:[ref]}};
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
  f=>f.a.life.payload.hardware={...hardware,gpus:[{...hardware.gpus[0],driverVersion:'changed'}]},
  f=>f.a.life.payload.completed=true,
  f=>f.preview.candidates[0].configurations[0].launchConfig.gpuLayers=99,
  f=>f.rows.push({id:'independent',kind:'agent',payload:{kind:'trial',artifactId:'sha256:'+sha}}),
  f=>f.rows.push({id:'finalized',kind:'plan',payload:{kind:'coverage-finalization',artifactId:'sha256:'+sha,cohortId:f.batch.payload.cohortId,batchId:f.batch.id}}),
  f=>f.rows.splice(f.rows.indexOf(f.unavailable),1),
  f=>f.trial.payload.trial.id='different',
  f=>f.batch.payload.priorMeasured=1,
  f=>f.batch.payload.manifest.revision='b'.repeat(40),
  f=>f.batch.payload.trialRefs[0].caseFingerprint='b'.repeat(64),
  f=>f.batch.payload.attemptedCaseIds.push(f.batch.payload.attemptedCaseIds[0]),
  f=>f.trial.payload.trial.status='cancelled',
  f=>f.batch.payload.coverageReport.measured=2,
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
test('reviewed exact single failed cohort retirement preserves raw archived observations and permanent SHA tombstone',{skip:process.platform!=='linux'},t=>diskFixture(async({f,args,output,bytes,stateFile,other,sha})=>{
 const before=await fs.readFile(stateFile),originalRows=structuredClone(f.rows);
 const denied=await reviewFailedCohortRetirement({...args,authorizationReceipt:null});assert.equal(denied.status,'authorization-required');assert.equal(denied.digest,null);
 const r=await reviewFailedCohortRetirement(args);assert.equal(r.status,'reviewable-failed-cohort-retirement');assert.equal(r.review.partialCoverageTrialCount,1);assert.equal(r.review.rawRecordsPreserved,true);
 assert.deepEqual(await fs.readFile(stateFile),before);assert.deepEqual(await fs.readFile(output),bytes);
 await assert.rejects(reviewFailedCohortRetirement({...args,confirmDigest:'9'.repeat(64)}),/confirmation digest changed/);
 const mock=scopedFreeSpace(t,args.home,output);let done;try{done=await reviewFailedCohortRetirement({...args,confirmDigest:r.digest});}finally{mock.mock.restore();}assert.equal(fs.statfs,nativeStatfs);assert.equal(done.status,'failed-cohort-retired');assert.equal(done.observedFreeBytesDelta,2**20);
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
 const f=fixture(),m=f.batch.payload.manifest,cases=selectDomainCases(9),raw=cases.slice(0,5).map((c,i)=>rawTrial(c,m,i===4?'cancelled':'model_failure'));
 const r={id:'domain-run',kind:'agent',payload:{...f.b.common,kind:'run',level:'domain-scorecard-v1',runId:'domain-run-id',summary:{measured:4,attempted:5,strictSuccessRate:0},requestedCases:9,completedCases:5,caseIds:cases.map(c=>c.id),profileConfig:{launchConfig:m.launchConfig,budget:m.budget},domainScorecard:summarizeDomainScorecard({cases,results:raw,budget:m.budget,maxCases:9})}};
 const ts=raw.map((trial,i)=>({id:'domain-trial-'+i,kind:'agent',payload:{...f.b.common,kind:'trial',level:r.payload.level,runId:r.payload.runId,trial}}));
 f.rows.push(r,...ts);f.b.life.payload.reportIds.push(r.id);
 const p=f.verify();assert.equal(p.directDomainMeasuredCount,4);assert.equal(p.partialCoverageTrialCount,1);assert(p.records.some(x=>x.id===ts[0].id));
 r.payload.summary.measured=5;assert.throws(f.verify,/claimed measurement differs/);r.payload.summary.measured=4;
 f.rows.splice(f.rows.indexOf(ts[0]),1);assert.throws(f.verify,/raw trial roster/);f.rows.push(ts[0]);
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

test('failed ordinary performance and Quick raw records are preserved; partial legacy projection is not a complete domain score',()=>{
 const f=fixture(),m=f.batch.payload.manifest,cs=buildCases('quick',42),raw=cs.map(c=>rawTrial(c,m));
 const q={id:'quick-run',kind:'agent',payload:{...f.b.common,kind:'run',level:'quick',runId:'quick-run-id',profileConfig:{seed:42,launchConfig:m.launchConfig,budget:m.budget},requestedCases:4,completedCases:4,caseIds:cs.map(c=>c.id),summary:{measured:4,attempted:4,strictSuccessRate:0},domainScorecard:summarizeDomainScorecard({scope:'legacy-partial',cases:cs,results:raw,budget:m.budget})}};
 f.rows.push(q,...raw.map((trial,i)=>({id:'quick-trial-'+i,kind:'agent',payload:{...f.b.common,kind:'trial',level:'quick',runId:q.payload.runId,trial}})));f.b.life.payload.reportIds.push(q.id);
 const p={id:'perf-run',kind:'performance',payload:{...f.b.common,kind:'run',runId:f.b.common.scheduleRunId,profileConfig:{launchConfig:m.launchConfig},trials:[{caseId:'a',status:'ok'},{caseId:'b',status:'infrastructure_error'}],summary:{completed:1}}};
 f.rows.push(p,...p.payload.trials.map((trial,i)=>({id:'perf-trial-'+i,kind:'performance',payload:{...f.b.common,kind:'trial',runId:p.payload.runId,trial:{...trial}}})));f.b.life.payload.reportIds.push(p.id);
 assert(f.verify().records.some(x=>x.id===q.id));assert(f.verify().records.some(x=>x.id===p.id));
 q.payload.summary.measured=3;assert.throws(f.verify,/Quick summary differs/);q.payload.summary.measured=4;
 p.payload.trials[0].status='changed';assert.throws(f.verify,/Raw performance observation roster/);
});

// Public tracked relative paths + file digests reproduced from the exact
// old clean Git tree; no user archive/manifests/data in this fixture.
const knownLegacyProof=JSON.parse(await fs.readFile(new URL('./fixtures/legacy-runner-source-910345b.json',import.meta.url),'utf8'));
function historicalAdapterFixture({source=knownLegacyProof,adapterKind='llama.cpp'}={}){
 const f=fixture(),p=f.batch.payload,m={...p.manifest,runnerSourceProof:source,adapter:{...p.manifest.adapter,kind:adapterKind}},cohortId=stableHash(m),raw=f.trial.payload.trial;
 p.manifest=m;p.cohortId=cohortId;f.trial.payload.cohortId=cohortId;raw.adapter=adapterKind;
 p.coverageReport=summarizeCoverage({identity:{manifest:m,cohortId},cases:buildDomainCases(),known:new Map([[p.trialRefs[0].caseId,{...p.trialRefs[0],trial:raw}]])});
 return f;
}
test('exact old generic transport label accepted without rewriting immutable historical manifest or measured trial',()=>{
 const f=historicalAdapterFixture(),before=stableHash(f.rows),r=f.verify();
 assert.equal(knownLegacyProof.commit,'910345baface60f6164bd2f5cc3818a1655c0d80');
 assert.equal(stableHash(knownLegacyProof),'1d7cb2d3de571563ebd3504a75881aa6673490031aa64baf2909d9bf5afd18a5');
 assert.deepEqual(r.legacyAdapterManifests,[{batchId:f.batch.id,cohortId:f.batch.payload.cohortId,runnerSourceDigest:stableHash(knownLegacyProof),archivedAdapterKind:'llama.cpp',nativeRuntime:'llama.cpp-cuda'}]);
 assert.equal(r.guardedMeasurementCount,0);assert.equal(r.partialCoverageTrialCount,1);assert.equal(stableHash(f.rows),before);
 assert.equal(f.batch.payload.manifest.adapter.kind,'llama.cpp');assert.equal(f.trial.payload.trial.adapter,'llama.cpp');
});
test('unknown generic aliases or modified exact legacy source and independent guard evidence remain protected',()=>{
 const altered=structuredClone(knownLegacyProof);altered.files[0].sha256='f'.repeat(64);altered.closureDigest=stableHash(altered.files);
 for(const f of [
  historicalAdapterFixture({source:runnerProof}),
  historicalAdapterFixture({source:{...knownLegacyProof,commit:'e'.repeat(40)}}),
  historicalAdapterFixture({source:altered}),
  historicalAdapterFixture({adapterKind:'llama.cpp-metal'}),
 ])assert.throws(f.verify,/Exact partial coverage manifest/);
 for(const mutate of [
  f=>f.b.life.payload.memorySafety.residency='cpu-reported',
  f=>f.b.life.payload.memorySafety.strictCudaEvidence.state='unknown',
  f=>f.b.life.payload.engineEvidence.version='other',
  f=>f.trial.payload.trial.adapter='llama.cpp-cuda',
  f=>f.batch.payload.manifest.launchConfig.gpuLayers=0,
 ]){const f=historicalAdapterFixture();mutate(f);assert.throws(f.verify);}
});

test('late dual orphan after failed-cohort retirement intent vetoes exact unlink',{skip:process.platform!=='linux'},()=>diskFixture(async({f,args,output,bytes})=>{
 const r=await reviewFailedCohortRetirement(args),add=f.store.add;f.store.add=x=>{add(x);if(x.payload.kind===FAILED_INTENT)add({id:'dual-late',kind:'plan',payload:{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}});};
 await assert.rejects(reviewFailedCohortRetirement({...args,confirmDigest:r.digest}),/Dual rating retention veto/);
 assert.deepEqual(await fs.readFile(output),bytes);
}));
