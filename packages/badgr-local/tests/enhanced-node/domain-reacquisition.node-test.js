import {test} from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {stableHash} from '../../src/enhanced/store.js';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
import {planDomainReacquisition,proveDomainArtifactAbsent,prepareReacquisitionIntent,reacquisitionTransferContract,validateReacquisitionTransfer,unresolvedReacquisition,domainReacquisitionBlocks} from '../../src/enhanced/domain-reacquisition.js';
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
const GIB=2**30,sha='a'.repeat(64),rev='b'.repeat(40),runtime='llama.cpp-cpu',scope='d'.repeat(64);
const files=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:sha,gitBlob:rev}],sourceProof={protocol:'verified-git-closure-v1',commit:rev,files,closureDigest:stableHash(files)};
const hardware={source:'detected',platform:'linux',release:'test',architecture:'x64',cpu:{model:'fixture',logicalCores:2},memory:{totalBytes:8*GIB,unified:false},gpus:[],runtimes:{[runtime]:{version:'test'}}};
const now=Date.parse('2031-01-01');
function fixture(){
 const state={attempts:{},owned:{},coverageReuse:{},domainReacquisitions:{}},rows=[],candidates=[];
 const cfg={launchConfig:{gpuLayers:0},eligible:true,fit:{allowed:true,policy:'safe-fit',maxMemoryBytes:8*GIB}};
 const settings={domainBackfillReacquire:true,domainBackfill:true,domainResume:true,domainStudy:true,domainStudyPolicy:'all-completed',benchmarkMode:'agent',ssdMode:'off',allowDownloads:true,localOnly:false,domainTier:'screen',contextTokens:4096,fitPolicy:'safe-fit',maxMemoryGiB:8,maxModelGiB:8,maxDownloadGiB:8,maxPendingDownloads:2,domainMinutes:15,maxJobMinutes:15,retention:'delete-after-test',ownedCachePolicy:'evict-reacquirable'};
 const add=(name,quality,size=GIB/4)=>{
  const hash=name.repeat(64),key='baseline-'+name,common={scheduled:true,artifactId:'sha256:'+hash,scheduleRunId:'schedule-'+name,automationIdentity:key};
  const variant={source:'huggingface',repo:'fixture/'+name,revision:rev,format:'gguf',complete:true,weightBytes:size,files:[{path:'model.gguf',sha256:hash,sizeBytes:size}],shape:{metadataSource:'publisher-header'}};
  const life={id:'life-'+name,kind:'plan',payload:{...common,kind:'scheduled-result',completed:true,reportIds:['quick-'+name],hardware,engineEvidence:{version:'test'},memorySafety:{kind:runtime,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:100,peakRssBytes:100,ceilingBytes:8*GIB,hostReserveBytes:50,minHostAvailableBytes:100,processSamples:4,sampleIntervalMs:200,sampleTimeoutMs:1000}}};
  const quick={id:'quick-'+name,kind:'agent',payload:{...common,kind:'run',level:'quick',requestedCases:4,completedCases:4,summary:{attempted:4,measured:4,disabled:0,cancelled:0,infrastructureFailures:0,strictSuccessRate:quality,correctTasksPerMinute:2},profileConfig:{runtimeKind:runtime,launchConfig:{...cfg.launchConfig,contextTokens:4096},budget:{context:4096,timeoutMs:30000,maxTokens:768,requestTimeoutMs:30000}}}};
  state.attempts[key]={status:'completed',workloadScope:scope,sha256:hash,archiveIds:[life.id],configuration:cfg};
  state.owned[hash]={sha256:hash,file:path.resolve('/fictional/'+name),size,deletedAt:new Date(now-1000).toISOString(),sourceVariant:structuredClone(variant)};
  const candidate={sha256:hash,variant,bytes:size,installed:false,eligible:false,reason:'Already tested for this hardware/runtime/benchmark identity',fit:cfg.fit,hostLoading:{allowed:true}};
  candidates.push(candidate);rows.push(life,quick);return {life,quick,candidate,owned:state.owned[hash]};
 };
 const a=add('a',.5),b=add('c',1),store={get:id=>rows.find(r=>r.id===id),list:({kind,payloadKind,limit=1000,offset=0}={})=>rows.filter(r=>(!kind||r.kind===kind)&&(!payloadKind||r.payload.kind===payloadKind)).slice(offset,offset+limit),findCompletedAutomation:key=>rows.find(r=>r.payload.kind==='scheduled-result'&&r.payload.automationIdentity===key)};
 return {settings,state,store,candidates,scope,hardware,runtime,sourceProof,configurations:()=>[cfg],managed:path.resolve('/fictional'),freeBytes:8*GIB,pending:new Map(),remainingTransferBytes:8*GIB,remainingMs:1800000,remainingCandidates:1,now,proveAbsent:async({owned})=>({status:'verified-absent',output:owned.file,freeBytes:8*GIB}),rows,a,b,cfg};
}
test('default disabled, retained work preferred; best historical measured quality selected only for separately missing domain plan',async()=>{
 const f=fixture();f.settings.domainBackfillReacquire=false;assert.equal((await planDomainReacquisition(f)).plan,null);
 f.settings.domainBackfillReacquire=true;const noCleanup=fixture();noCleanup.settings.ownedCachePolicy='retain';assert.equal((await planDomainReacquisition(noCleanup)).plan,null);assert.equal((await planDomainReacquisition({...f,retainedChoice:{}})).plan,null);
 const before=stableHash(f.state),r=await planDomainReacquisition(f);assert.equal(r.status,'reviewable-plan');assert.equal(r.eligiblePlans,2);assert.equal(r.plan.artifactSha,'c'.repeat(64));assert.equal(r.plan.measured,false);assert.equal(r.plan.runtimeStarted,false);assert.equal(r.plan.retention,'finalized-domain-success-requires-existing-owned-retention-cleanup');assert.equal(r.plan.diskReserveBytes,2*GIB);assert.equal(stableHash(f.state),before);
});
test('historical mismatches, stale local metadata, domain prior, unresolved/duplicate state and retained artifact are never reacquired',async()=>{
 for(const change of [f=>f.b.life.payload.memorySafety.swapoutDelta=1,f=>f.b.quick.payload.summary.measured=3,f=>f.b.candidate.variant.revision='d'.repeat(40),f=>f.b.candidate.variant.shape.metadataSource='gguf-owned-header',f=>f.b.candidate.hostLoading.allowed=false,f=>delete f.b.owned.deletedAt,f=>f.b.owned.cacheEviction={phase:'uncertain'},f=>f.rows.push({payload:{artifactId:'sha256:'+'c'.repeat(64),fixtureProtocol:'domain-scorecard-v1'}}),f=>f.state.attempts.failed={sha256:'c'.repeat(64),status:'failed'}]){
  const f=fixture();change(f);assert.equal((await planDomainReacquisition(f)).plan.artifactSha,sha);
 }
 const f=fixture();f.state.domainReacquisitions.old={phase:'unresolved'};assert.equal((await planDomainReacquisition(f)).plan,null);const g=fixture();g.state.domainReacquisitions.old={artifactSha:'c'.repeat(64),fixtureProtocol:'domain-scorecard-v1',phase:'completed'};assert.equal((await planDomainReacquisition(g)).plan,null);
});
test('remaining disk reserve/partial claims, transfer/time budget, exact native config and current source fail closed',async()=>{
 const cases=[{freeBytes:2*GIB},{remainingTransferBytes:100},{remainingMs:300000},{remainingCandidates:0},{configurations:()=>[]},{sourceProof:null},{proveAbsent:async()=>({status:'verified-absent',output:'/wrong',freeBytes:8*GIB})},{proveAbsent:async({owned})=>({status:'verified-absent',output:owned.file,freeBytes:2*GIB})},{pending:new Map([['p',{key:'p',reserve:true,remainingBytes:7*GIB}]])}];
 for(const update of cases){const f=fixture();assert.equal((await planDomainReacquisition({...f,...update})).plan,null);}
});
test('actual dry-run canonical path absence rejects preexisting file, unknown partial, lock and symlink; never downloads',{skip:process.platform==='win32'},async()=>{
 const managed=await fs.mkdtemp(path.join(os.tmpdir(),'domain-reacq-'));try{
  const descriptor={repo:'fixture/a',revision:rev,filename:'model.gguf',sizeBytes:10,sha256:sha},opts={managed,descriptor,maxDownloadBytes:100,maxTransferBytes:100,minDiskBytes:0};
  const {output}=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:100,minDiskBytes:0,dryRun:true});
  opts.owned={file:output};assert.equal((await proveDomainArtifactAbsent(opts)).status,'verified-absent');
  await fs.mkdir(path.dirname(output),{recursive:true});assert.equal((await proveDomainArtifactAbsent(opts)).status,'verified-absent');
  for(const file of [output,path.join(path.dirname(output),'.resume-'+sha),path.join(path.dirname(output),'.download.lock')]){await fs.writeFile(file,'untouched');await assert.rejects(proveDomainArtifactAbsent(opts));assert.equal(await fs.readFile(file,'utf8'),'untouched');await fs.unlink(file);}
  await assert.rejects(proveDomainArtifactAbsent({...opts,owned:{file:path.join(managed,'other')}}));
  if(process.platform!=='win32'){await fs.rmdir(path.dirname(output));const target=await fs.mkdtemp(path.join(managed,'unrelated-'));await fs.symlink(target,path.dirname(output),'dir');await assert.rejects(proveDomainArtifactAbsent(opts));assert.equal((await fs.readdir(target)).length,0);}

 }finally{await fs.rm(managed,{recursive:true,force:true})}
});

test('durable exact intent, transfer bounds, independent fingerprint and terminal unresolved record are mandatory',async()=>{
 const f=fixture(),plan=(await planDomainReacquisition(f)).plan,prepared=prepareReacquisitionIntent({plan,state:f.state,store:f.store,now});
 const intent={id:'intent',kind:'plan',payload:prepared.payload};
 assert.throws(()=>reacquisitionTransferContract({plan,entry:prepared.entry,intent:null,now}));
 const contract=reacquisitionTransferContract({plan,entry:prepared.entry,intent,now});
 assert.equal(contract.download.resume,false);assert.equal(contract.download.maxTransferBytes,plan.transferBytes);assert.equal(contract.download.minDiskBytes,2*GIB);
 const download={sourceChecksumVerified:true,reused:false,resumedBytes:0,downloadedBytes:plan.transferBytes,calculatedSha256:plan.artifactSha,output:plan.expectedOutput};
 const fileProof={sha256:plan.artifactSha,size:plan.transferBytes,regular:true,symlink:false,singleLink:true,path:plan.expectedOutput};
 const args={plan,entry:contract.entry,download,fileProof,now};
 assert.equal(validateReacquisitionTransfer(args).phase,'acquired');
 for(const mutation of [{download:{...download,reused:true}},{download:{...download,resumedBytes:1}},{download:{...download,calculatedSha256:'wrong'}},{fileProof:{...fileProof,singleLink:false}},{fileProof:{...fileProof,symlink:true}},{fileProof:{...fileProof,path:'/other'}},{now:plan.expiresAt}])assert.throws(()=>validateReacquisitionTransfer({...args,...mutation}));
 const failed=unresolvedReacquisition(contract.entry,'interrupted-transfer',now);f.state.domainReacquisitions[plan.id]=failed;
 assert.equal((await planDomainReacquisition(f)).plan,null);assert.throws(()=>prepareReacquisitionIntent({plan,state:f.state,store:f.store,now}));
});

test('orphan archive intent blocks ordinary path and every new reacquisition even without state',async()=>{
 const f=fixture(),id='fixture-plan',intent={id:'fixture-intent',kind:'plan',payload:{kind:'domain-reacquisition-intent-v1',artifactId:'sha256:'+sha,planId:id}};
 f.rows.push(intent);assert(domainReacquisitionBlocks(f.state,f.store).blocked.has(sha));assert.equal((await planDomainReacquisition(f)).plan,null);
 f.state.domainReacquisitions[id]={phase:'completed',artifactSha:sha,intentId:'wrong'};assert(domainReacquisitionBlocks(f.state,f.store).blocked.has(sha));
 f.state.domainReacquisitions[id].intentId=intent.id;assert(domainReacquisitionBlocks(f.state,f.store).blocked.has(sha)); // a completed string is not finalized evidence
});

test('absence proof rejects writable managed root and writable existing ancestor before early missing-child success',{skip:process.platform==='win32'},async()=>{
 const managed=await fs.mkdtemp(path.join(os.tmpdir(),'domain-private-'));try{
  const descriptor={repo:'fixture/a',revision:rev,filename:'model.gguf',sizeBytes:10,sha256:sha},opts={managed,descriptor,maxDownloadBytes:100,maxTransferBytes:100,minDiskBytes:0};
  const {output}=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:100,minDiskBytes:0,dryRun:true});opts.owned={file:output};
  await fs.chmod(managed,0o777);await assert.rejects(proveDomainArtifactAbsent(opts),/Nonprivate managed root/);
  await fs.chmod(managed,0o700);assert.equal((await proveDomainArtifactAbsent(opts)).status,'verified-absent');
  const parent=path.dirname(path.dirname(output));await fs.mkdir(parent,{mode:0o700});await fs.chmod(parent,0o770);
  await assert.rejects(proveDomainArtifactAbsent(opts),/Nonprivate or noncanonical artifact directory/);
  await fs.chmod(parent,0o700);assert.equal((await proveDomainArtifactAbsent(opts)).status,'verified-absent');
 }finally{await fs.rm(managed,{recursive:true,force:true})}
});

import {quarantineEvidence} from '../../src/enhanced/domain-quarantine-evidence.js';
import {reviewDomainQuarantine} from '../../src/enhanced/domain-quarantine.js';
import {verifyNewDomainArtifact} from '../../src/enhanced/domain-reacquisition.js';
import {metadataIdentity} from '../../src/enhanced/file-identity.js';
import {acquireLock,atomicPrivateJson} from '../../src/enhanced/store.js';
import {createHash} from 'node:crypto';
function quarantineFixture(f,hash='c'.repeat(64),own=null,proofDigest='f'.repeat(64)){
 const planId='d'.repeat(64),artifactId='sha256:'+hash,intentId='q-intent',acquisitionId='q-acquisition',lifecycleId='q-life',cycleId='q-cycle',fixtureProtocol='domain-scorecard-v1';
 const x=own??f.state.owned[hash],v=x.sourceVariant,descriptor={repo:v.repo,revision:v.revision,filename:v.files[0].path,sizeBytes:x.size,sha256:hash};
 delete x.deletedAt;x.domainReacquisitionId=planId;f.state.owned[hash]=x;
 const intent={id:intentId,kind:'plan',payload:{kind:'domain-reacquisition-intent-v1',planId,artifactId,descriptor,fixtureProtocol,planDigest:'a'.repeat(64),priorOwnedDigest:'b'.repeat(64),baselineLifecycleId:'baseline-life',measured:false,runtimeStarted:false}};
 const verified={id:acquisitionId,kind:'plan',payload:{kind:'domain-reacquisition-verified',planId,artifactId,intentId,priorOwnedDigest:intent.payload.priorOwnedDigest,bytes:x.size,publisherShaVerified:true,measured:false,runtimeStarted:false}};
 const key=stableHash({protocol:'coverage-reuse-job-v1',cohort:planId,call:1});
 const life={id:lifecycleId,kind:'plan',payload:{kind:'scheduled-result',scheduled:true,benchmarkMode:'agent',artifactId,automationIdentity:key,scheduleRunId:'q-run',stage:'coverage-only',completed:false,failure:'Unverified runtime file',reportIds:[],resourceDeferral:null,memorySafety:{kind:'llama.cpp-cuda',breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,residency:'gpu-reported-full',processSamples:9,strictCudaEvidence:{state:'verified'},peakGpuProcessBytes:100,minGpuFreeBytes:50,gpuReserveBytes:10,peakSwapBytes:0,swapoutDelta:0,devicePeakBytes:100,ceilingBytes:8*GIB,minHostAvailableBytes:100,hostReserveBytes:50}}};
 const cycle={id:cycleId,kind:'plan',payload:{kind:'automation-cycle',domainReacquisition:{status:'unresolved',lifecycleId,measured:null},coverageReuse:{lifecycleId}}};
 f.state.domainReacquisitions[planId]={schema:1,phase:'unresolved',planId,artifactSha:hash,fixtureProtocol,planDigest:intent.payload.planDigest,intentDigest:stableHash(intent.payload),intentId,acquisitionId,fileProofDigest:proofDigest,measured:null,runtimeStarted:null};
 f.state.coverageReuse[planId]={pending:null,calls:1,artifactSha:hash,lifecycleId,backfillProtocol:fixtureProtocol,backfill:{artifactOrigin:'reacquired-exact-publisher',revision:v.revision,baselineLifecycleId:'baseline-life',reacquisitionIntentId:intentId,reacquisitionIntentDigest:stableHash(intent),reacquisitionVerifiedId:acquisitionId,reacquisitionVerifiedDigest:stableHash(verified)}};
 f.rows.push(intent,verified,life,cycle);
 f.store.findCoverageLifecycle=id=>f.rows.find(r=>r.payload.kind==='scheduled-result'&&r.payload.scheduleRunId===id);
 f.store.add=row=>f.rows.push(row);
 return {planId,lifecycleId,cycleId,life,cycle,entry:f.state.domainReacquisitions[planId]};
}
test('valid retained quarantine reopens only unrelated historical lane; exact SHA remains blocked across all protocols',async()=>{
 const f=fixture(),q=quarantineFixture(f);
 assert.equal((await planDomainReacquisition(f)).plan,null);
 const evidence=quarantineEvidence({...f,...q}),row={id:'quarantine',kind:'plan',payload:evidence};f.rows.push(row);
 assert.equal(domainReacquisitionBlocks(f.state,f.store).globalUnsettled,true); // crash after archive before atomic ledger write
 f.state.domainReacquisitions[q.planId]={...q.entry,phase:'quarantined-retained',quarantineId:row.id,quarantinedAt:now};
 const blocks=domainReacquisitionBlocks(f.state,f.store);
 assert.equal(blocks.globalUnsettled,false);assert(blocks.blocked.has(q.entry.artifactSha));
 // Restore a deleted ownership marker only in a forged state; quarantine
 // becomes invalid rather than allowing acquisition or eviction of that SHA.
 assert.equal((await planDomainReacquisition(f)).plan.artifactSha,sha);
 f.state.owned[q.entry.artifactSha].deletedAt='2031-01-01';assert.equal((await planDomainReacquisition(f)).plan,null);
});
test('missing linkage, unconfirmed cleanup, own/global swap, any observation, or active state cannot settle',()=>{
 for(const change of [
  f=>f.q.life.payload.memorySafety.breach={code:'guard'},
  f=>f.q.life.payload.memorySafety.cleanup.confirmed=false,
  f=>f.q.life.payload.memorySafety.swapoutDelta=1,
  f=>f.q.life.payload.memorySafety.peakSwapBytes=1,
  f=>f.q.life.payload.reportIds.push('anything'),
  f=>f.rows.push({id:'trial',kind:'agent',payload:{scheduleRunId:'q-run'}}),
  f=>f.q.cycle.payload.coverageReuse.lifecycleId='wrong',
  f=>f.state.attempts.active={status:'running'},
  f=>f.state.attempts.active={status:'acquiring'},
  f=>f.state.coverageReuse.other={pending:'inflight'},
  f=>f.state.coverageReuse.other={pending:null,status:'unknown-cleanup'},
  f=>f.state.practicalFollowups={other:{status:'reserved'}},
  f=>f.state.practicalFollowups={other:{status:'unknown-cleanup'}},
  f=>f.state.stagedStudy={active:{sha256:'e'.repeat(64),pending:{key:'inflight'}}},
  f=>f.state.stagedStudy={active:{sha256:'e'.repeat(64),pending:null,stage:'blocked-cleanup'}},
  f=>f.state.domainReacquisitions.other={phase:'reserved'},
  f=>f.state.domainReacquisitions.other={phase:'acquiring'},
  f=>f.state.domainReacquisitions.other={phase:'acquired'},
  f=>f.q.entry.cleanupIntentId='prior-unlink',
 ]){const f=fixture();f.q=quarantineFixture(f);change(f);assert.throws(()=>quarantineEvidence({...f,...f.q}));assert.equal(domainReacquisitionBlocks(f.state,f.store).globalUnsettled,true);}
});
test('explicit dry review and digest confirmation require fresh private locks and exact full SHA; no file deletion',{skip:process.platform!=='linux'},async()=>{
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'domain-quarantine-'));try{
  const managed=path.join(home,'managed-models');await fs.mkdir(managed,{mode:0o700});await fs.mkdir(path.join(home,'schedule'),{mode:0o700});
  const bytes=Buffer.from('synthetic acquired artifact'),hash=createHash('sha256').update(bytes).digest('hex'),descriptor={repo:'fixture/quarantine',revision:rev,filename:'model.gguf',sizeBytes:bytes.length,sha256:hash};
  const {output}=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:bytes.length,minDiskBytes:0,dryRun:true});
  await fs.mkdir(path.dirname(output),{recursive:true,mode:0o700});await fs.writeFile(output,bytes,{mode:0o600});
  const proof=await verifyNewDomainArtifact({managed,plan:{expectedOutput:output,transferBytes:bytes.length,artifactSha:hash},download:{output}});
  const own={file:output,sha256:hash,...metadataIdentity(proof),sourceVariant:{source:'huggingface',repo:descriptor.repo,revision:rev,format:'gguf',complete:true,weightBytes:bytes.length,files:[{path:descriptor.filename,sha256:hash,sizeBytes:bytes.length}]}};
  const f=fixture(),q=quarantineFixture(f,hash,own,stableHash(proof)),stateFile=path.join(home,'automation-state.json');
  f.state.schema=1;atomicPrivateJson(stateFile,f.state);const args={home,store:f.store,...q};
  const before=await fs.readFile(stateFile),review=await reviewDomainQuarantine(args);
  assert.equal(review.status,'reviewable-retained-quarantine');assert.deepEqual(await fs.readFile(stateFile),before);
  const lock=acquireLock(path.join(home,'schedule'));try{await assert.rejects(reviewDomainQuarantine({...args,confirmDigest:review.digest}),/lock exists/);}finally{lock();}
  await assert.rejects(reviewDomainQuarantine({...args,confirmDigest:'0'.repeat(64)}),/digest changed/);
  const partial=path.join(path.dirname(output),'.download.lock');await fs.writeFile(partial,'occupied');await assert.rejects(reviewDomainQuarantine(args),/Pending transfer/);await fs.unlink(partial);
  // Abort after the second synchronous archive verification has completed.
  // The final filesystem checks yield; neither the private archive nor ledger
  // may be committed after cancellation.
  const cancel=new AbortController(),priorList=f.store.list;let seen=0;
  f.store.list=(...x)=>{const rows=priorList(...x);if(++seen===2)queueMicrotask(()=>cancel.abort());return rows;};
  const beforeRows=f.rows.length;
  await assert.rejects(reviewDomainQuarantine({...args,confirmDigest:review.digest,signal:cancel.signal}),/abort/i);
  assert.equal(seen,2);assert.equal(f.rows.length,beforeRows);assert.deepEqual(await fs.readFile(stateFile),before);
  f.store.list=priorList;
  const applied=await reviewDomainQuarantine({...args,confirmDigest:review.digest});assert.equal(applied.status,'quarantined-retained');
  const next=JSON.parse(await fs.readFile(stateFile));assert.equal(domainReacquisitionBlocks(next,f.store).globalUnsettled,false);assert(domainReacquisitionBlocks(next,f.store).blocked.has(hash));
  assert.deepEqual(await fs.readFile(output),bytes);await assert.rejects(reviewDomainQuarantine(args),/unresolved entry/);
 }finally{await fs.rm(home,{recursive:true,force:true})}
});

const LEGACY_ADAPTER_SOURCE='1d7cb2d3de571563ebd3504a75881aa6673490031aa64baf2909d9bf5afd18a5';
function legacyAdapterQuarantineFixture(){
 const f=fixture(),q=quarantineFixture(f),hash=q.entry.artifactSha,kind='llama.cpp-cuda';
 const h={...f.hardware,gpus:[{name:'fixture',vendor:'nvidia',totalBytes:8*GIB,driverVersion:'fixture',pcieGeneration:2,pcieWidth:16}],runtimes:{[kind]:{version:'test'}}};
 const baseline={...structuredClone(f.b.life),id:'baseline-life'},quick={...structuredClone(f.b.quick),id:'baseline-quick'};
 baseline.payload={...baseline.payload,artifactId:'sha256:'+hash,hardware:h,engineEvidence:{version:'test'},reportIds:[quick.id],memorySafety:{...q.life.payload.memorySafety,sampleIntervalMs:200,sampleTimeoutMs:1400}};
 quick.payload={...quick.payload,artifactId:baseline.payload.artifactId,profileConfig:{...quick.payload.profileConfig,runtimeKind:kind,launchConfig:{contextTokens:4096,gpuLayers:10000,flashAttention:'on',microbatchSize:512,cacheTypeK:'f16',cacheTypeV:'f16'}}};
 f.rows.push(baseline,quick);
 Object.assign(q.life.payload,{failure:'Backfill historical configuration mismatch',hardware:h,engineEvidence:{version:'test'}});
 const link=f.state.coverageReuse[q.planId].backfill;
 Object.assign(link,{kind:'retained-domain-backfill-v1',newRunnerSourceDigest:LEGACY_ADAPTER_SOURCE,baselineLifecycleDigest:stableHash(baseline),baselineQuickDigest:stableHash(quick)});
 return {...f,q,link,baseline,quick};
}
test('legacy proof-failure quarantine requires exact known runner closure and independent guarded baseline identity',()=>{
 const f=legacyAdapterQuarantineFixture(),e=quarantineEvidence({...f,...f.q});
 assert.equal(e.reason,'known-legacy-native-adapter-proof-failure');
 assert.equal(e.legacyRunnerSourceDigest,LEGACY_ADAPTER_SOURCE);assert.equal(e.measured,false);assert.equal(e.retained,true);assert.equal(e.allowRetry,false);assert.equal(e.allowDeletion,false);
 const row={id:'legacy-quarantine',kind:'plan',payload:e};f.rows.push(row);f.state.domainReacquisitions[f.q.planId]={...f.q.entry,phase:'quarantined-retained',quarantineId:row.id,quarantinedAt:now};
 assert.equal(domainReacquisitionBlocks(f.state,f.store).globalUnsettled,false);assert(domainReacquisitionBlocks(f.state,f.store).blocked.has(f.q.entry.artifactSha));
 for(const change of [
  f=>f.link.newRunnerSourceDigest='0'.repeat(64),
  f=>f.q.life.payload.failure='Backfill historical configuration mismatch: adapter-kind',
  f=>f.q.life.payload.engineEvidence.version='other',
  f=>f.q.life.payload.hardware={...f.hardware},
  f=>f.link.baselineLifecycleDigest='0'.repeat(64),
  f=>f.link.baselineQuickDigest='0'.repeat(64),
  f=>f.baseline.payload.memorySafety.breach={code:'guard'},
  f=>f.q.life.payload.memorySafety.ceilingBytes=7*GIB,
  f=>f.q.life.payload.reportIds=['partial'],
 ]){const f=legacyAdapterQuarantineFixture();change(f);assert.throws(()=>quarantineEvidence({...f,...f.q}));}
});

import {domainReacquisitionFilter} from '../../src/enhanced/domain-reacquisition.js';
test('one immutable phase proof for 2000 candidates; fresh action boundary sees newly archived orphan intent',()=>{
 const f=fixture(),q=quarantineFixture(f),e=quarantineEvidence({...f,...q}),r={id:'quarantine',kind:'plan',payload:e};f.rows.push(r);
 f.state.domainReacquisitions[q.planId]={...q.entry,phase:'quarantined-retained',quarantineId:r.id,quarantinedAt:now};
 let full=0,intents=0;const prior=f.store.list;
 f.store.list=(o={})=>{if(o.kind)intents++;else full++;return prior(o);};
 const phase=domainReacquisitionFilter(f.state,f.store);
 const candidates=Array.from({length:2000},(_,i)=>({sha:i===1?q.entry.artifactSha:i===2?sha:'unowned-'+i,owned:i===1||i===2}));
 assert.deepEqual(candidates.filter(c=>c.owned&&!phase(c.sha)).map(c=>c.sha),[sha]);// Two more categorical reads: owner-release intent/completion, once per phase.
 assert.deepEqual({full,intents},{full:1,intents:7});
 // A mutation between planning and real action must be re-proved, not
 // inherited from a cached filter. The old snapshot is never authority.
 f.rows.push({id:'late',kind:'plan',payload:{kind:'domain-reacquisition-intent-v1',artifactId:'sha256:'+sha,planId:'orphan'}});
 assert.equal(phase(sha),false);assert.equal(domainReacquisitionFilter(f.state,f.store)(sha),true);assert.deepEqual({full,intents},{full:2,intents:14});
 f.rows.push({id:'malformed',kind:'plan',payload:{kind:'domain-reacquisition-intent-v1',artifactId:'invalid',planId:'bad'}});
 const unknown=domainReacquisitionFilter(f.state,f.store);assert.equal(unknown('unrelated'),true);
});


import {reviewDomainRetirement,verifyPinnedPublicPublisher,retirementBestProof} from '../../src/enhanced/domain-retire-quarantine.js';
const RECEIPT='f'.repeat(64);
function publicMetadata(d,change={}){return new Response(JSON.stringify({id:d.repo,sha:d.revision,private:false,gated:false,siblings:[{rfilename:d.filename,size:d.sizeBytes,lfs:{size:d.sizeBytes,sha256:d.sha256}}],...change}),{headers:{'content-type':'application/json'}});}
test('pinned public publisher retirement proof requires exact anonymous revision and LFS SHA',async()=>{
 const d={repo:'fixture/model',revision:rev,filename:'model.gguf',sha256:sha,sizeBytes:100};
 const p=await verifyPinnedPublicPublisher(d,{fetchImpl:async(url,o)=>{assert.equal(url,'https://huggingface.co/api/models/fixture/model/revision/'+rev+'?blobs=true');assert.equal(o.redirect,'error');assert(!o.headers.authorization);return publicMetadata(d);}});
 assert.equal(p.sha256,sha);
 for(const change of [{gated:true},{private:true},{sha:'c'.repeat(40)},{siblings:[]},{siblings:[{rfilename:d.filename,size:100,lfs:{size:100,sha256:'c'.repeat(64)}}]}])await assert.rejects(verifyPinnedPublicPublisher(d,{fetchImpl:async()=>publicMetadata(d,change)}));
});
async function retirementFixture(fn){
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'domain-retirement-'));try{
  const managed=path.join(home,'managed-models');await fs.mkdir(managed,{mode:0o700});await fs.mkdir(path.join(home,'schedule'),{mode:0o700});
  const bytes=Buffer.alloc(2*1024*1024,42),hash=createHash('sha256').update(bytes).digest('hex'),descriptor={repo:'fixture/retirement',revision:rev,filename:'model.gguf',sizeBytes:bytes.length,sha256:hash};
  const {output}=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:bytes.length,minDiskBytes:0,dryRun:true});
  await fs.mkdir(path.dirname(output),{recursive:true,mode:0o700});await fs.writeFile(output,bytes,{mode:0o600});
  const proof=await verifyNewDomainArtifact({managed,plan:{expectedOutput:output,transferBytes:bytes.length,artifactSha:hash},download:{output}});
  const own={file:output,sha256:hash,...metadataIdentity(proof),cacheEvictionEligible:true,sourceVariant:{source:'huggingface',repo:descriptor.repo,revision:rev,format:'gguf',complete:true,weightBytes:bytes.length,files:[{path:descriptor.filename,sha256:hash,sizeBytes:bytes.length}]}};
  const f=fixture(),q=quarantineFixture(f,hash,own,stableHash(proof));
  f.state.attempts['baseline-c'].sha256=hash;f.b.life.payload.artifactId='sha256:'+hash;f.b.quick.payload.artifactId='sha256:'+hash;f.b.quick.payload.summary.strictSuccessRate=.25;
  const evidence=quarantineEvidence({...f,...q}),row={id:'quarantine-record',kind:'plan',payload:evidence};f.rows.push(row);
  f.state.domainReacquisitions[q.planId]={...q.entry,phase:'quarantined-retained',quarantineId:row.id,quarantinedAt:now};
  const stateFile=path.join(home,'automation-state.json');f.state.schema=1;atomicPrivateJson(stateFile,f.state);
  const other=path.join(home,'user-owned.txt');await fs.writeFile(other,'untouched');
  const args={home,store:f.store,planId:q.planId,quarantineId:row.id,authorizationReceipt:RECEIPT,fetchImpl:async()=>publicMetadata(descriptor)};
  await fn({f,q,args,row,stateFile,output,other,bytes,hash,descriptor});
 }finally{await fs.rm(home,{recursive:true,force:true})}
}
test('explicit per-copy authorized retirement preserves immutable quarantine and permanent SHA block; actual path absent only on confirmed apply',{skip:process.platform!=='linux'},t=>retirementFixture(async({f,args,row,stateFile,output,other,bytes,hash})=>{
 const before=await fs.readFile(stateFile),originalQ=stableHash(row);
 const noAuth=await reviewDomainRetirement({...args,authorizationReceipt:null});assert.equal(noAuth.status,'authorization-required');assert.equal(noAuth.digest,null);
 await assert.rejects(reviewDomainRetirement({...args,authorizationReceipt:null,confirmDigest:RECEIPT}),/authorization receipt/);
 await assert.rejects(reviewDomainRetirement({...args,planId:[args.planId,args.planId]}));
 await assert.rejects(reviewDomainRetirement({...args,planId:[args.planId]}));
 await assert.rejects(reviewDomainRetirement({...args,authorizationReceipt:[RECEIPT]}));
 const r=await reviewDomainRetirement(args);assert.equal(r.status,'reviewable-quarantine-retirement');assert.deepEqual(await fs.readFile(stateFile),before);
 await assert.rejects(reviewDomainRetirement({...args,confirmDigest:'0'.repeat(64)}),/confirmation digest changed/);
 const lock=acquireLock(path.join(args.home,'schedule'));try{await assert.rejects(reviewDomainRetirement({...args,confirmDigest:r.digest}),/lock exists/);}finally{lock();}
 const unrelated=path.join(path.dirname(output),'pending');await fs.writeFile(unrelated,'other');await assert.rejects(reviewDomainRetirement({...args,confirmDigest:r.digest}),/Pending transfer/);await fs.unlink(unrelated);
 assert.deepEqual(await fs.readFile(output),bytes);
 const mock=scopedFreeSpace(t,args.home,output);let done;try{done=await reviewDomainRetirement({...args,confirmDigest:r.digest});}finally{mock.mock.restore();}assert.equal(fs.statfs,nativeStatfs);assert.equal(done.status,'quarantined-retired');assert.equal(done.observedFreeBytesDelta,2**20);
 await assert.rejects(fs.lstat(output),/ENOENT/);assert.equal(await fs.readFile(other,'utf8'),'untouched');
 assert.equal(stableHash(row),originalQ);assert.equal(row.payload.allowDeletion,false);
 const state=JSON.parse(await fs.readFile(stateFile)),b=domainReacquisitionBlocks(state,f.store);assert.equal(b.globalUnsettled,false);assert(b.blocked.has(hash));
 assert.equal(state.owned[hash].deletedAt,state.domainReacquisitions[args.planId].retiredAt);
 // Another confirmation cannot repeat an unlink, even after retirement.
 await assert.rejects(reviewDomainRetirement({...args,confirmDigest:r.digest}),/settled retained quarantine/);
 // A duplicate completion remains ambiguous even with otherwise valid links.
 const completed=f.rows.find(x=>x.id===done.completionId);f.rows.push({...completed,id:'duplicate-completion'});
 assert(domainReacquisitionBlocks(state,f.store).globalUnsettled);f.rows.pop();
 // Missing or altered retirement completion fails closed globally.
 f.rows.find(x=>x.id===done.completionId).payload.intentDigest='0'.repeat(64);
 assert(domainReacquisitionBlocks(state,f.store).globalUnsettled);
}));
test('late orphan intent after retirement publication prevents unlink; no automatic retry, permanent SHA block',{skip:process.platform!=='linux'},()=>retirementFixture(async({f,args,stateFile,output,other,bytes,hash})=>{
 const r=await reviewDomainRetirement(args),add=f.store.add;
 f.store.add=x=>{add(x);if(x.payload.kind==='domain-quarantine-retirement-intent-v1')add({id:'late-orphan',kind:'plan',payload:{kind:'domain-reacquisition-intent-v1',artifactId:'sha256:'+'e'.repeat(64),planId:'orphan'}});};
 await assert.rejects(reviewDomainRetirement({...args,confirmDigest:r.digest}),/intent unresolved/);
 assert.deepEqual(await fs.readFile(output),bytes);assert.equal(await fs.readFile(other,'utf8'),'untouched');
 const state=JSON.parse(await fs.readFile(stateFile));assert.equal(state.domainReacquisitions[args.planId].phase,'quarantine-retirement-intent');const b=domainReacquisitionBlocks(state,f.store);assert(b.globalUnsettled);assert(b.blocked.has(hash));
 await assert.rejects(reviewDomainRetirement({...args,confirmDigest:r.digest}),/settled retained quarantine/);
}));
test('retirement refuses tied/best/advanced/unknown ownership and cancellation after intent',{skip:process.platform!=='linux'},()=>retirementFixture(async({f,args,stateFile,output,bytes,hash})=>{
 assert(retirementBestProof(f.state,f.store,hash).length);
 f.b.quick.payload.summary.strictSuccessRate=.5;assert.throws(()=>retirementBestProof(f.state,f.store,hash),/best model|tied/);f.b.quick.payload.summary.strictSuccessRate=.25;
 const original=JSON.parse(await fs.readFile(stateFile));
 for(const change of [s=>s.best={sha256:hash},s=>s.owned[hash].cacheEvictionEligible=false,s=>s.practicalFollowups={other:{status:'unknown-cleanup'}},s=>s.attempts['baseline-c'].heldout={comparable:true}]){
  const next=structuredClone(original);change(next);atomicPrivateJson(stateFile,next);await assert.rejects(reviewDomainRetirement(args));assert.deepEqual(await fs.readFile(output),bytes);
 }
 atomicPrivateJson(stateFile,original);const r=await reviewDomainRetirement(args),cancel=new AbortController(),add=f.store.add;
 f.store.add=x=>{add(x);if(x.payload.kind==='domain-quarantine-retirement-intent-v1')cancel.abort();};
 await assert.rejects(reviewDomainRetirement({...args,confirmDigest:r.digest,signal:cancel.signal}),/intent unresolved/);assert.deepEqual(await fs.readFile(output),bytes);
 const state=JSON.parse(await fs.readFile(stateFile));assert(domainReacquisitionBlocks(state,f.store).globalUnsettled);
}));

test('orphan retirement intent before ledger publication blocks even valid retained quarantine',()=>{
 const f=fixture(),q=quarantineFixture(f),e=quarantineEvidence({...f,...q}),row={id:'quarantine',kind:'plan',payload:e};f.rows.push(row);
 f.state.domainReacquisitions[q.planId]={...q.entry,phase:'quarantined-retained',quarantineId:row.id,quarantinedAt:now};
 assert.equal(domainReacquisitionBlocks(f.state,f.store).globalUnsettled,false);
 f.rows.push({id:'orphan-retirement',kind:'plan',payload:{kind:'domain-quarantine-retirement-intent-v1',planId:q.planId,artifactId:'sha256:'+q.entry.artifactSha}});
 const b=domainReacquisitionBlocks(f.state,f.store);assert(b.globalUnsettled);assert(b.retirementUnsettled);assert(b.blocked.has(q.entry.artifactSha));assert(domainReacquisitionFilter(f.state,f.store)('unrelated'));
});

test('independent advanced archive protects target despite unchanged ordinary attempts',{skip:process.platform!=='linux'},()=>retirementFixture(async({f,args,output,bytes,hash})=>{
 const before=stableHash(f.state.attempts);
 for(const payload of [
  {kind:'coverage-batch',artifactId:'sha256:'+hash,manifest:{artifactSha256:hash}},
  {kind:'run',level:'practical-heldout-v2',artifactId:'sha256:'+hash,summary:{measured:6}},
  {kind:'trial',level:'professional-work-v1',artifactId:'sha256:'+hash},
  {kind:'scheduled-study',artifactId:'sha256:'+hash},
 ]){f.rows.push({id:'independent',kind:'plan',payload});await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);f.rows.pop();}
 assert.equal(stableHash(f.state.attempts),before);assert.deepEqual(await fs.readFile(output),bytes);
}));
test('orphan arriving during final async directory checks fails synchronous replay before unlink',{skip:process.platform!=='linux'},()=>retirementFixture(async({f,args,stateFile,output,bytes})=>{
 const r=await reviewDomainRetirement(args),add=f.store.add,list=f.store.list;let published=false,queued=false;
 f.store.add=x=>{add(x);if(x.payload.kind==='domain-quarantine-retirement-intent-v1')published=true;};
 f.store.list=o=>{const rows=list(o);if(published&&!queued){queued=true;queueMicrotask(()=>add({id:'late-final-orphan',kind:'plan',payload:{kind:'domain-reacquisition-intent-v1',artifactId:'sha256:'+'e'.repeat(64),planId:'orphan-final'}}));}return rows;};
 await assert.rejects(reviewDomainRetirement({...args,confirmDigest:r.digest}),/intent unresolved/);assert(queued);assert.deepEqual(await fs.readFile(output),bytes);
 const state=JSON.parse(await fs.readFile(stateFile));assert(domainReacquisitionBlocks(state,f.store).retirementUnsettled);
}));

import {summarizeDomainScorecard} from '../../src/enhanced/domain-scorecard.js';
import {buildCases} from '../../src/enhanced/fixtures/suites.js';
test('only independently guarded ordinary Quick legacy-partial projection is exempt from advanced protection',{skip:process.platform!=='linux'},()=>retirementFixture(async({f,args,output,bytes})=>{
 const p=f.b.quick.payload,cases=buildCases('quick',42),card=summarizeDomainScorecard({scope:'legacy-partial',cases,results:[],budget:p.profileConfig.budget});
 p.profileConfig.seed=42;p.caseIds=cases.map(c=>c.id);p.domainScorecard=card;
 assert.equal((await reviewDomainRetirement(args)).status,'reviewable-quarantine-retirement'); // valid absent measured
 p.measured=false;assert.equal((await reviewDomainRetirement(args)).status,'reviewable-quarantine-retirement');delete p.measured;
 for(const bad of [{...card,scope:'dedicated'},{...card,scope:'unknown'},{...card,protocol:'other'},{...card,complete:true},{...card,cohortId:'unexpected'},{...card,rows:card.rows.map((r,i)=>i? r:{...r,trialRefs:[]})},{...card,rows:card.rows.map((r,i)=>i?r:{...r,observedFingerprint:{manifest:{}}})}]){
  p.domainScorecard=bad;await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);
 }
 p.domainScorecard=card;
 for(const [field,value] of [['measured',true],['cohortId','unexpected'],['manifest',{}],['trialRefs',[]],['fixtureProtocol','domain-scorecard-v1'],['scope','dedicated']]){
  p[field]=value;await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);delete p[field];
 }
 p.profileConfig.extra={nested:{manifest:{}}};await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);delete p.profileConfig.extra;
 f.b.life.payload.memorySafety.cleanup.confirmed=false;
 await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);assert.deepEqual(await fs.readFile(output),bytes);
}));

test('only canonical skipped supplemental judge linked to unique guarded ordinary Quick is exempt',{skip:process.platform!=='linux'},()=>retirementFixture(async({f,args,hash,output,bytes})=>{
 const quick=f.b.quick.payload,life=f.b.life.payload,cases=buildCases('quick',42);
 quick.profileConfig.seed=42;quick.caseIds=cases.map(c=>c.id);
 quick.domainScorecard=summarizeDomainScorecard({scope:'legacy-partial',cases,results:[],budget:quick.profileConfig.budget});
 const common={scheduled:true,benchmarkMode:'agent',artifactId:'sha256:'+hash,scheduleRunId:'schedule-c',automationIdentity:'f'.repeat(64),model:'fixture/model',hardware};
 Object.assign(quick,common,{runId:'quick-run-c'});
 Object.assign(life,common,{runId:common.scheduleRunId});
 f.state.attempts[common.automationIdentity]=f.state.attempts['baseline-c'];delete f.state.attempts['baseline-c'];
 const judge={id:'judge-c',kind:'plan',payload:{kind:'scheduled-ai-judge',runId:common.scheduleRunId,method:'single-rubric',supplementary:true,judgeModel:'fixture-judge',requestedCases:1,records:[{status:'unscored',reason:'quick-screening-threshold-not-met'}],...common}};
 f.rows.push(judge);life.reportIds.push(judge.id);
 f.store.findCoverageLifecycle=id=>{const matches=f.rows.filter(r=>r.payload.kind==='scheduled-result'&&r.payload.scheduleRunId===id);return matches.length===1?matches[0]:null;};
 atomicPrivateJson(path.join(args.home,'automation-state.json'),f.state);
 const before=await fs.readFile(path.join(args.home,'automation-state.json'));
 assert.equal((await reviewDomainRetirement(args)).status,'reviewable-quarantine-retirement');
 const original=structuredClone(judge.payload);
 for(const changes of [
  {records:[{status:'scored',reason:'quick-screening-threshold-not-met'}]},
  {records:[{status:'unscored',reason:'insufficient-time-budget'}]},
  {records:[{status:'unscored',reason:'quick-screening-threshold-not-met',score:null}]},
  {records:[{status:'unscored',reason:'quick-screening-threshold-not-met',caseId:'x'}]},
  {records:[{status:'unscored',reason:'quick-screening-threshold-not-met'},{status:'unscored',reason:'quick-screening-threshold-not-met'}]},
  {requestedCases:2},{measured:false},{rankingEligible:false},{fixtureProtocol:'x'},{extra:{}},
  {runId:'other'},{scheduleRunId:'other'},{automationIdentity:'d'.repeat(64)},{hardware:{}},{model:'other'},
 ]){
  judge.payload={...original,...changes};await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);
 }
 judge.payload=original;
 life.reportIds.pop();await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);life.reportIds.push(judge.id);
 life.reportIds.push(judge.id);await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);life.reportIds.pop();
 life.reportIds.push('missing');await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);life.reportIds.pop();
 f.rows.push({...f.b.life,id:'duplicate-life'});await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);f.rows.pop();
 quick.runId=original.runId;await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);quick.runId='quick-run-c';
 life.memorySafety.cleanup.confirmed=false;await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);life.memorySafety.cleanup.confirmed=true;
 f.rows.push({id:'independent-domain',kind:'agent',payload:{kind:'run',level:'domain-scorecard-v1',artifactId:'sha256:'+hash}});
 await assert.rejects(reviewDomainRetirement(args),/Independent advanced target/);f.rows.pop();
 assert.equal((await reviewDomainRetirement(args)).status,'reviewable-quarantine-retirement');
 assert.deepEqual(await fs.readFile(path.join(args.home,'automation-state.json')),before);assert.deepEqual(await fs.readFile(output),bytes);
}));


test('historical unattended projected allowance is checked before absence proof and reaches immutable transfer contract',async()=>{
 const f=fixture(),M=2**20,headroom=200*M;let calls=0;
 f.proveAbsent=async({owned,minDiskBytes})=>{calls++;assert.equal(minDiskBytes,2*GIB+headroom);return{status:'verified-absent',output:owned.file,freeBytes:f.freeBytes}};
 f.freeBytes=2*GIB+f.b.candidate.bytes+63*M;
 const denied=await planDomainReacquisition({...f,operationalHeadroomBytes:headroom});assert.equal(denied.plan,null);assert.equal(calls,0);
 f.freeBytes+=137*M;const accepted=await planDomainReacquisition({...f,operationalHeadroomBytes:headroom});
 assert.equal(accepted.plan.diskReserveBytes,2*GIB+headroom);assert.equal(calls,2);
 const prepared=prepareReacquisitionIntent({plan:accepted.plan,state:f.state,store:f.store,now});
 const contract=reacquisitionTransferContract({plan:accepted.plan,entry:prepared.entry,intent:{id:'intent',kind:'plan',payload:prepared.payload},now});
 assert.equal(contract.download.minDiskBytes,2*GIB+headroom);
});

test('late dual orphan after quarantine retirement intent vetoes exact unlink',{skip:process.platform!=='linux'},()=>retirementFixture(async({f,args,output,bytes})=>{
 const r=await reviewDomainRetirement(args),add=f.store.add;
 f.store.add=x=>{add(x);if(x.payload.kind==='domain-quarantine-retirement-intent-v1')add({id:'dual-late',kind:'plan',payload:{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}});};
 await assert.rejects(reviewDomainRetirement({...args,confirmDigest:r.digest}),/Dual rating retention veto/);
 assert.deepEqual(await fs.readFile(output),bytes);
}));
