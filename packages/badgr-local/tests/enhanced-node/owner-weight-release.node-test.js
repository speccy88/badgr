import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {openStore,envelope,atomicPrivateJson,stableHash,acquireLock} from '../../src/enhanced/store.js';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
import {metadataIdentity} from '../../src/enhanced/file-identity.js';
import {reviewOwnerWeightRelease} from '../../src/enhanced/owner-weight-release.js';
import {ownerWeightReleaseProof} from '../../src/enhanced/owner-weight-release-proof.js';
import {ownerWeightReleaseBlocks,OWNER_RELEASE_INTENT,OWNER_RELEASE_DONE} from '../../src/enhanced/owner-weight-release-journal.js';
import {domainReacquisitionBlocks} from '../../src/enhanced/domain-reacquisition.js';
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
const run=(name,fn)=>test(name,{skip:process.platform!=='linux'},fn);
const receipt='d'.repeat(64),key='a'.repeat(64),rev='b'.repeat(40),size=8*2**20,bytes=Buffer.alloc(size,42);bytes.write('GGUF');
const sha=createHash('sha256').update(bytes).digest('hex'),artifactId='sha256:'+sha;
const expected={repo:'fixture/model',revision:rev,filename:'model-Q4_K_M.gguf',sha256:sha,sizeBytes:size};
const files=[{path:'packages/badgr-local/src/enhanced/owner-weight-release.js',sha256:'e'.repeat(64),gitBlob:'f'.repeat(40)}],source={protocol:'verified-git-closure-v1',commit:'f'.repeat(40),files,closureDigest:stableHash(files)};
const fullGuard={kind:'llama.cpp-cuda',breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,peakSwapBytes:0,devicePeakBytes:1024,peakGpuProcessBytes:1024,ceilingBytes:8*2**30,processSamples:4,minHostAvailableBytes:4*2**30,hostReserveBytes:2**30,sampleIntervalMs:100,sampleTimeoutMs:1000,minGpuFreeBytes:6*2**30,gpuReserveBytes:256*2**20,strictCudaEvidence:{state:'verified'},residency:'gpu-reported-full'};
async function fixture({failed=false}={}){
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-owner-release-')),managed=path.join(home,'managed-models'),schedule=path.join(home,'schedule');await fs.mkdir(managed,{mode:0o700});await fs.mkdir(schedule,{mode:0o700});
 const {output:file}=await downloadHfGguf({...expected,destinationRoot:managed,maxDownloadBytes:size,maxTransferBytes:size,minDiskBytes:0,dryRun:true,resume:false});
 await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});await fs.writeFile(file,bytes,{mode:0o600});
 const st=await fs.stat(file),store=await openStore(home),add=(kind,p)=>{const r=envelope(kind,p);store.add(r);return r;},now=Date.now();
 const variant={id:'fixture/model@'+rev+':'+expected.filename,repo:expected.repo,revision:rev,source:'huggingface',format:'gguf',complete:true,weightBytes:size,files:[{path:expected.filename,sha256:sha,sizeBytes:size}]};
 const own={file,sha256:sha,...metadataIdentity(st),createdAt:new Date(now).toISOString(),sourceVariant:variant,cacheEvictionEligible:false};
 const common={artifactId,automationIdentity:key,scheduleRunId:'schedule-run',scheduled:true,benchmarkMode:'agent'};
 const quick=failed?null:add('agent',{...common,kind:'run',level:'quick',summary:{measured:4,attempted:4,strictSuccessRate:.25,correctTasksPerMinute:1,disabled:0,cancelled:0,infrastructureFailures:0}});
 const life=add('plan',{...common,kind:'scheduled-result',completed:!failed,stage:failed?'load':'complete',failure:failed?'Host resource guard stopped':null,reportIds:quick?[quick.id]:[],memorySafety:failed?{...fullGuard,breach:{code:'host_swap_pressure'},killRequested:true,swapoutDelta:3}:fullGuard});
 const catalog=add('catalog',{automationCatalog:true,variants:[variant]}),cycle=add('plan',{kind:'automation-cycle',startedAt:new Date(now-1000).toISOString(),finishedAt:new Date(now+1000).toISOString(),catalogId:catalog.id,results:[{id:variant.id,...(!failed?{sha256:sha}:{}),downloadedBytes:size,resumedBytes:0,acquisition:{allowed:true,transferBytes:size},archiveIds:[life.id,...(quick?[quick.id]:[])]}]});
 const state={schema:1,owned:{[sha]:own},attempts:{[key]:{sha256:sha,status:failed?'failed':'completed',archiveIds:[life.id,...(quick?[quick.id]:[])],retryAt:failed?new Date(now+60000).toISOString():null}},best:failed?null:{sha256:sha,archiveIds:[life.id,quick.id],strictSuccessRate:.25}};
 const stateFile=path.join(home,'automation-state.json'),save=()=>atomicPrivateJson(stateFile,state);save();
 const args={home,store,sha,expected,authorizationReceipt:receipt,fetchImpl:async()=>Response.json({id:expected.repo,sha:rev,private:false,gated:false,siblings:[{rfilename:expected.filename,size,lfs:{sha256:sha,size}}]}),verifySource:async()=>source};
 return {home,file,store,state,stateFile,save,life,quick,catalog,cycle,args,add};
}
const cleanup=async f=>{f.store.close();await fs.rm(f.home,{recursive:true,force:true});};
run('owner approved completed best release preserves best/history and exact full-copy allocation; default cannot auto reacquire',async t=>{
 const f=await fixture();try{
  const oldBest=stableHash(f.state.best),oldAttempts=stableHash(f.state.attempts),oldLife=stableHash(f.store.get(f.life.id));
  const review=await reviewOwnerWeightRelease(f.args);assert.equal(review.status,'reviewable-owner-weight-release');assert.equal(review.review.bestAtReview,true);assert.equal(review.review.guardedCompleted,1);assert.equal(review.review.rawRecordsPreserved,true);
  assert.equal((await fs.stat(f.file)).size,size);
  const mock=scopedFreeSpace(t,f.home,f.file);let done;try{done=await reviewOwnerWeightRelease({...f.args,confirmDigest:review.digest});}finally{mock.mock.restore();}assert.equal(fs.statfs,nativeStatfs);assert.equal(done.status,'owner-weight-released');assert.equal(done.observedFreeBytesDelta,2**20);await assert.rejects(fs.stat(f.file),/ENOENT/);
  const state=JSON.parse(await fs.readFile(f.stateFile,'utf8'));assert.equal(stableHash(state.best),oldBest);assert.equal(stableHash(state.attempts),oldAttempts);assert.equal(stableHash(f.store.get(f.life.id)),oldLife);
  assert.equal(state.owned[sha].ownerWeightReleaseCompletedId,done.completionId);assert.equal(f.store.get(done.completionId).payload.benchmarkRecordChanged,false);
  const guard=domainReacquisitionBlocks(state,f.store);assert(guard.blocked.has(sha));assert.equal(guard.retirementUnsettled,false);
 }finally{await cleanup(f);}
});
run('explicit old failed complete copy with future retry can be retired without rewriting failure or inventing a score',async t=>{
 const f=await fixture({failed:true});try{const before=stableHash(f.state.attempts),review=await reviewOwnerWeightRelease(f.args);assert.equal(review.review.failedCleanupConfirmed,1);assert.equal(review.review.guardedCompleted,0);const mock=scopedFreeSpace(t,f.home,f.file);let done;try{done=await reviewOwnerWeightRelease({...f.args,confirmDigest:review.digest});}finally{mock.mock.restore();}assert.equal(fs.statfs,nativeStatfs);assert.equal(done.status,'owner-weight-released');const state=JSON.parse(await fs.readFile(f.stateFile,'utf8'));assert.equal(stableHash(state.attempts),before);assert.equal(state.attempts[key].status,'failed');assert(ownerWeightReleaseBlocks(state,f.store).blocked.has(sha));}finally{await cleanup(f);}
});
run('target proof rejects active lock, partial, hold, malformed evidence, wrong manifest, hard link and stale confirmation',async()=>{
 const f=await fixture();try{
  for(const change of [s=>s.attempts[key].partialPreserved=true,s=>s.attempts[key].status='running',s=>s.coverageCompletion={active:{artifactSha:sha}},s=>s.stagedStudy={active:{sha256:sha}}]){
   const original=structuredClone(f.state);change(f.state);f.save();await assert.rejects(reviewOwnerWeightRelease(f.args));Object.assign(f.state,original);delete f.state.coverageCompletion;delete f.state.stagedStudy;f.save();
  }
  const unlock=acquireLock(path.join(f.home,'schedule'));try{await assert.rejects(reviewOwnerWeightRelease(f.args));}finally{unlock();}
  await assert.rejects(reviewOwnerWeightRelease({...f.args,expected:{...expected,sizeBytes:size+1}}),/manifest differs/);
  await fs.link(f.file,f.file+'.hard');await assert.rejects(reviewOwnerWeightRelease(f.args));await fs.unlink(f.file+'.hard');
  const held=await fs.open(f.file,'r');try{await assert.rejects(reviewOwnerWeightRelease(f.args),/in use/);}finally{await held.close();}
  const review=await reviewOwnerWeightRelease(f.args);await assert.rejects(reviewOwnerWeightRelease({...f.args,confirmDigest:'e'.repeat(64)}),/confirmation digest changed/);
  assert.equal(f.store.list({kind:'plan',payloadKind:OWNER_RELEASE_INTENT}).length,0);assert.equal((await fs.stat(f.file)).size,size);
  assert.throws(()=>ownerWeightReleaseProof({state:f.state,store:{...f.store,retirementHistoryEvidence:()=>Array.from({length:10000},(_,i)=>({id:String(i)}))},sha}),/bounded/);
 }finally{await cleanup(f);}
});
run('post-intent cancellation leaves weight intact and blocks global work until explicit reconciliation',async()=>{
 const f=await fixture();try{
  const review=await reviewOwnerWeightRelease(f.args);let checks=0;
  await assert.rejects(reviewOwnerWeightRelease({...f.args,confirmDigest:review.digest,verifySource:async()=>{if(++checks===3)throw Error('synthetic post-intent cancellation');return source;}}),/intent unresolved/);
  assert.equal((await fs.stat(f.file)).size,size);const state=JSON.parse(await fs.readFile(f.stateFile,'utf8'));assert.equal(domainReacquisitionBlocks(state,f.store).retirementUnsettled,true);assert.equal(f.store.list({kind:'plan',payloadKind:OWNER_RELEASE_DONE}).length,0);
 }finally{await cleanup(f);}
});
run('post-intent new target archive row invalidates replay before unlink',async()=>{
 const f=await fixture();try{const review=await reviewOwnerWeightRelease(f.args);let checks=0;
  await assert.rejects(reviewOwnerWeightRelease({...f.args,confirmDigest:review.digest,verifySource:async()=>{if(++checks===3)f.add('plan',{kind:'late-target-record',artifactId});return source;}}),/intent unresolved/);
  assert.equal((await fs.stat(f.file)).size,size);assert.equal(domainReacquisitionBlocks(JSON.parse(await fs.readFile(f.stateFile,'utf8')),f.store).retirementUnsettled,true);
 }finally{await cleanup(f);}
});
run('file opened by another process after intent is retained and unresolved, never unlinked',async()=>{
 const f=await fixture();let held;
 try{
  const review=await reviewOwnerWeightRelease(f.args);let checks=0;
  await assert.rejects(reviewOwnerWeightRelease({...f.args,confirmDigest:review.digest,verifySource:async()=>{if(++checks===3)held=await fs.open(f.file,'r');return source;}}),/intent unresolved/);
  assert.equal((await fs.stat(f.file)).size,size);assert.equal(domainReacquisitionBlocks(JSON.parse(await fs.readFile(f.stateFile,'utf8')),f.store).retirementUnsettled,true);
 }finally{await held?.close();await cleanup(f);}
});

run('zero observed recovery after real unlink remains unresolved and blocks work, never completed',async t=>{
 const f=await fixture();try{const review=await reviewOwnerWeightRelease(f.args),mock=scopedFreeSpace(t,f.home,f.file,0);
  try{await assert.rejects(reviewOwnerWeightRelease({...f.args,confirmDigest:review.digest}),/intent unresolved; explicit reconciliation required: Actual recovered disk space unconfirmed/);}finally{mock.mock.restore();}
  assert.equal(fs.statfs,nativeStatfs);await assert.rejects(fs.lstat(f.file),{code:'ENOENT'});const state=JSON.parse(await fs.readFile(f.stateFile,'utf8'));assert.equal(state.owned[sha].deletedAt,undefined);const blocks=ownerWeightReleaseBlocks(state,f.store);assert(blocks.unsettled&&blocks.blocked.has(sha));assert.equal(f.store.list({kind:'plan',payloadKind:OWNER_RELEASE_DONE,limit:10}).length,0);
 }finally{await cleanup(f);}
});
run('unmocked native owner release records positive statfs delta or exact unresolved global-space interference',async t=>{
 const f=await fixture();try{assert.equal(fs.statfs,nativeStatfs);const review=await reviewOwnerWeightRelease(f.args);let done=null;
  try{done=await reviewOwnerWeightRelease({...f.args,confirmDigest:review.digest});}catch(e){assert.match(e.message,/^Owner-weight release intent unresolved; explicit reconciliation required: Actual recovered disk space unconfirmed$/);}
  await assert.rejects(fs.lstat(f.file),{code:'ENOENT'});const state=JSON.parse(await fs.readFile(f.stateFile,'utf8')),blocks=ownerWeightReleaseBlocks(state,f.store);assert(blocks.blocked.has(sha));
  if(done){assert.equal(done.status,'owner-weight-released');const p=f.store.get(done.completionId).payload;assert(p.freeBytesAfter>p.freeBytesBefore&&p.observedFreeBytesDelta===p.freeBytesAfter-p.freeBytesBefore);assert.equal(blocks.unsettled,false);t.diagnostic('Native observed recovered bytes: '+p.observedFreeBytesDelta);}
  else{assert.equal(state.owned[sha].deletedAt,undefined);assert(blocks.unsettled);assert.equal(f.store.list({kind:'plan',payloadKind:OWNER_RELEASE_DONE,limit:10}).length,0);t.diagnostic('Native global delta not confirmed; unresolved intent preserved');}
 }finally{await cleanup(f);}
});

run('late dual orphan after explicit owner release intent vetoes anchored unlink',async()=>{
 const f=await fixture();try{
 const r=await reviewOwnerWeightRelease(f.args),add=f.store.add.bind(f.store);f.store.add=x=>{const ok=add(x);if(x.payload.kind===OWNER_RELEASE_INTENT)add(envelope('plan',{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}));return ok;};
 await assert.rejects(reviewOwnerWeightRelease({...f.args,confirmDigest:r.digest}),/Dual rating retention veto/);
 assert.equal((await fs.stat(f.file)).size,size);
 }finally{await cleanup(f);}
});

run('existing exact owner release approval cannot unlink after a late unresolved Python session intent',async()=>{
 const f=await fixture();try{
  const r=await reviewOwnerWeightRelease(f.args);assert.equal(r.status,'reviewable-owner-weight-release');
  const {PYTHON_SESSION_INTENT}=await import('../../src/enhanced/python-session-safety.js'),{PYTHON_PROTOCOL,PYTHON_PROTOCOL_DIGEST,PYTHON_CONFIG_DIGEST}=await import('../../src/enhanced/python-coding.js');
  const id='a'.repeat(64),sourceDigest='b'.repeat(64),other='c'.repeat(64);
  const select=f.add('plan',{kind:'dual-rating-selection-proof-v1'});
  const intent=envelope('plan',{kind:PYTHON_SESSION_INTENT,schema:1,automationIdentity:id,artifactId:'sha256:'+other,protocol:PYTHON_PROTOCOL,protocolDigest:PYTHON_PROTOCOL_DIGEST,configDigest:PYTHON_CONFIG_DIGEST,selection:{id:select.id,digest:stableHash(select)},deadline:Date.now()-1000,profileId:'python-'+id,candidateId:'synthetic',jobKey:'d'.repeat(64),sourceDigest,hardwareDigest:'e'.repeat(64)},{id:'python-intent-'+id,at:new Date(Date.now()-60000).toISOString()});
  f.store.add(intent);const before=stableHash(f.state),life=stableHash(f.store.get(f.life.id));
  await assert.rejects(reviewOwnerWeightRelease({...f.args,confirmDigest:r.digest}),/Python session cleanup veto: python-session-cleanup-unresolved/);
  assert.equal((await fs.stat(f.file)).size,size);
  assert.equal(stableHash(JSON.parse(await fs.readFile(f.stateFile,'utf8'))),before);
  assert.equal(stableHash(f.store.get(f.life.id)),life);
  assert.equal(f.store.list({payloadKind:'python-coding-finalization'}).length,0);
 }finally{await cleanup(f);}
});
