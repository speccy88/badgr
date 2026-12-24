import {freshDualMutationVeto} from './dual-rating-retention.js';
// SPDX-License-Identifier: Apache-2.0
// Explicit operator review and separate exact confirmation for one ordinary
// failed cohort. No automatic application, no benchmark/retrial/deletion loop.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {constants,lstatSync,realpathSync,readdirSync,fstatSync} from 'node:fs';
import {acquireLock,atomicPrivateJson,envelope,stableHash} from './store.js';
import {downloadHfGguf} from './hf-download.js';
import {domainReacquisitionBlocks,verifyNewDomainArtifact} from './domain-reacquisition.js';
import {canonicalPathEqual,metadataIdentity,exactStat,sameFullMetadata} from './file-identity.js';
import {verifyPinnedPublicPublisher,priorRetirementStore} from './domain-retire-quarantine.js';
import {verifyRunnerSource,validSourceProof} from './coverage-finalization.js';
import {failedCohortProof} from './failed-cohort-retirement-proof.js';
import {FAILED_INTENT,FAILED_COMPLETION} from './failed-cohort-retirement-journal.js';
const HEX=/^[a-f0-9]{64}$/,exactHex=x=>typeof x==='string'&&HEX.test(x),RESERVE=2*2**30;
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null),requireProof=(v,m)=>{if(!v)throw Error(m);};
const safeDir=s=>s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o022)===0;
const safeFile=s=>s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&s.nlink===1&&(s.mode&0o022)===0;
const diskFree=async dir=>{const s=await fs.statfs(dir);return Number(s.bavail)*Number(s.bsize);};
// Read exact current private settings and absolute selected native executable.
// No binary invocation beyond the existing read-only native preview.
async function sealedFile(file,{privateMode=false,maxBytes,signal}){
 requireProof(path.isAbsolute(file)&&canonicalPathEqual(await fs.realpath(file),file),'Canonical file identity unavailable');
 const before=await exactStat(o=>fs.lstat(file,o));requireProof(safeFile(before)&&(!privateMode||(before.mode&0o077)===0)&&before.size>0&&before.size<=maxBytes,'Exact bounded file identity unavailable');
 const fd=await fs.open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const opened=await exactStat(o=>fd.stat(o));requireProof(sameFullMetadata(before,opened)&&safeFile(opened),'File changed before seal');
  const buf=Buffer.alloc(1024*1024),digest=createHash('sha256');let offset=0;
  while(offset<opened.size){signal.throwIfAborted();const r=await fd.read(buf,0,Math.min(buf.length,opened.size-offset),offset);requireProof(r.bytesRead>0,'File truncated during seal');digest.update(buf.subarray(0,r.bytesRead));offset+=r.bytesRead;}
  requireProof(sameFullMetadata(opened,await exactStat(o=>fd.stat(o)))&&sameFullMetadata(opened,await exactStat(o=>fs.lstat(file,o))),'File changed during seal');
  return {file,stat:opened,digest:digest.digest('hex')};
 }finally{await fd.close();}
}
const sealDigest=x=>stableHash({file:x.file,...metadataIdentity(x.stat),ctimeMs:x.stat.ctimeMs,digest:x.digest});
const stillSealed=x=>safeFile(lstatSync(x.file))&&sameFullMetadata(x.stat,lstatSync(x.file))&&canonicalPathEqual(realpathSync(x.file),x.file);
const nativePreview=async args=>(await import('./automation.js')).previewAutomation({...args,refresh:false});

export async function reviewFailedCohortRetirement({home,store,sha,authorizationReceipt=null,confirmDigest=null,signal,fetchImpl=fetch,previewImpl=nativePreview,verifySource=verifyRunnerSource}){
 if(process.platform!=='linux'||typeof process.getuid!=='function'||!constants.O_NOFOLLOW||!exactHex(sha)||(authorizationReceipt!==null&&!exactHex(authorizationReceipt))||(confirmDigest!==null&&(!exactHex(confirmDigest)||!exactHex(authorizationReceipt))))throw Error('Exact Linux failed-cohort retirement identifiers and separate authorization receipt required');
 const expires=performance.now()+180000,stop=AbortSignal.any([AbortSignal.timeout(180000),...(signal?[signal]:[])]);
 const deadline=()=>{stop.throwIfAborted();requireProof(performance.now()<expires,'Failed-cohort retirement deadline exceeded');};deadline();
 requireProof(safeDir(await fs.lstat(home))&&canonicalPathEqual(await fs.realpath(home),home),'Private canonical automation home required');
 const unlock=acquireLock(home);let unlockSchedule;
 try{
  const schedule=path.join(home,'schedule');requireProof(safeDir(await fs.lstat(schedule))&&canonicalPathEqual(await fs.realpath(schedule),schedule),'Private canonical schedule required');unlockSchedule=acquireLock(schedule);
  const stateFile=path.join(home,'automation-state.json'),st=await exactStat(o=>fs.lstat(stateFile,o));
  requireProof(safeFile(st)&&(st.mode&0o077)===0&&st.size<=64*2**20,'Private exact automation state required');
  const state=JSON.parse(await fs.readFile(stateFile,'utf8'));requireProof(state.schema===1&&state.owned&&state.attempts,'Invalid automation state');
  requireProof(!freshDualMutationVeto({store,state,artifactSha:sha,operation:'failed-cohort-retirement'}).veto,'Dual rating retention veto');
  const {scopeFor}=await import('./automation.js');
  const source=await verifySource({signal:stop});requireProof(validSourceProof(source),'Verified clean runner source unavailable');
  const settingsFile=path.join(home,'automation-settings.json'),settingsSeal=await sealedFile(settingsFile,{privateMode:true,maxBytes:1024*1024,signal:stop});
  const initial=await previewImpl({home,store,signal:stop});
  const binarySeal=await sealedFile(initial.settings.binary,{maxBytes:64*2**20,signal:stop});
  requireProof(stillSealed(settingsSeal)&&stillSealed(binarySeal),'Native settings or executable changed during discovery');
  const prove=(s,db,p)=>{
   const b=domainReacquisitionBlocks(s,db);
   requireProof(!b.unknown&&!b.globalUnsettled&&!b.retirementUnsettled&&!b.blocked.has(sha),'Unresolved or permanently retired artifact protected');
   return failedCohortProof({state:s,store:db,preview:p,sha,scopeFor:h=>scopeFor(h,p.runtime,p.settings,p.ssdCacheSha256)});
  };
  const evidence=prove(state,store,initial),own=state.owned[sha],v=own.sourceVariant,descriptor={repo:v.repo,revision:v.revision,filename:v.files[0].path,sha256:sha,sizeBytes:own.size};
  const managed=path.join(home,'managed-models');requireProof(safeDir(await fs.lstat(managed))&&canonicalPathEqual(await fs.realpath(managed),managed),'Private canonical managed root required');
  const expected=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:own.size,maxTransferBytes:own.size,minDiskBytes:0,dryRun:true,resume:false});
  requireProof(canonicalPathEqual(expected.output,own.file),'Retired path differs from pinned publisher path');
  const dir=path.dirname(own.file),dirBefore=await exactStat(o=>fs.lstat(dir,o)),before=await exactStat(o=>fs.lstat(own.file,o));
  requireProof(safeDir(dirBefore)&&canonicalPathEqual(await fs.realpath(dir),dir)&&safeFile(before)&&Number.isSafeInteger(before.blocks)&&before.blocks>0,'Exact private allocated owned file unavailable');
  const soleFile=async()=>{const names=await fs.readdir(dir);return names.length===1&&names[0]===path.basename(own.file);};
  requireProof(await soleFile(),'Pending transfer or unfamiliar file at retained path');
  const publisher=await verifyPinnedPublicPublisher(descriptor,{fetchImpl,signal:stop});
  const fingerprint=()=>verifyNewDomainArtifact({managed,plan:{expectedOutput:expected.output,transferBytes:own.size,artifactSha:sha},download:{output:expected.output},signal:stop});
  const proof=await fingerprint();requireProof(eq(metadataIdentity(proof),metadataIdentity(own)),'Current full checksum/ownership differs from acquisition');
  const current=async()=>safeDir(await fs.lstat(dir))&&canonicalPathEqual(await fs.realpath(dir),dir)&&sameFullMetadata(dirBefore,await exactStat(o=>fs.lstat(dir,o)))&&sameFullMetadata(before,await exactStat(o=>fs.lstat(own.file,o)))&&safeFile(await fs.lstat(own.file))&&canonicalPathEqual(await fs.realpath(own.file),own.file)&&await soleFile();
  requireProof(await current()&&sameFullMetadata(st,await exactStat(o=>fs.lstat(stateFile,o))),'Retirement file or automation state changed during review');
  const reviewed=await previewImpl({home,store,signal:stop});requireProof(eq(reviewed.settings,initial.settings)&&eq(prove(state,store,reviewed),evidence),'Current native plan or archive changed during review');
  const freeBefore=await diskFree(managed);requireProof(Number.isSafeInteger(freeBefore)&&freeBefore>=RESERVE,'Existing two GiB disk reserve not verified');
  const review={kind:'failed-cohort-retirement-review-v1',artifactSha:sha,ownedDigest:stableHash(own),proofDigest:stableHash(evidence),publisherProofDigest:stableHash(publisher),fileProofDigest:stableHash(proof),runnerSourceDigest:stableHash(source),settingsDigest:stableHash(initial.settings),settingsFileDigest:sealDigest(settingsSeal),nativeExecutableDigest:sealDigest(binarySeal),authorizationReceipt,allocatedBytes:Math.min(own.size,before.blocks*512),requiredDiskReserveBytes:RESERVE,rawRecordsPreserved:true,guardedMeasurementCount:0,partialCoverageTrialCount:evidence.partialCoverageTrialCount,directDomainMeasuredCount:evidence.directDomainMeasuredCount,measured:false,allowRetry:false,allowAutomaticDeletion:false},digest=stableHash(review);
  deadline();
  if(confirmDigest===null)return {status:authorizationReceipt?'reviewable-failed-cohort-retirement':'authorization-required',digest:authorizationReceipt?digest:null,review,freeBytesBefore:freeBefore};
  requireProof(confirmDigest===digest,'Retirement confirmation digest changed');
  // Final exact proof before durable intent publication (no wait afterwards).
  requireProof(eq(await verifySource({signal:stop}),source),'Current runner source changed');
  requireProof(await current()&&sameFullMetadata(st,await exactStat(o=>fs.lstat(stateFile,o))),'Retirement file/state changed before intent');
  requireProof(stillSealed(settingsSeal)&&stillSealed(binarySeal)&&eq(prove(state,store,reviewed),evidence),'Archive or native settings changed before retirement intent');
  requireProof(!freshDualMutationVeto({store,state,artifactSha:sha,operation:'failed-cohort-retirement'}).veto,'Dual rating retention veto');
  const intent=envelope('plan',{kind:FAILED_INTENT,artifactId:'sha256:'+sha,confirmDigest,review,publisher,proof:evidence,priorOwned:own});
  deadline();store.add(intent);
  state.failedCohortRetirements??={};state.failedCohortRetirements[sha]={phase:'failed-cohort-retirement-intent',artifactSha:sha,intentId:intent.id};
  atomicPrivateJson(stateFile,state);
  try{
   requireProof(await current()&&eq(store.get(intent.id),intent),'Retirement intent or file identity changed');
   const second=await fingerprint();requireProof(eq(second,proof)&&await current(),'Exact owned checksum changed before unlink');
   const published=await exactStat(o=>fs.lstat(stateFile,o));
   requireProof(safeFile(published)&&(published.mode&0o077)===0&&published.size<=64*2**20,'Published private ledger unavailable');
   requireProof(eq(JSON.parse(await fs.readFile(stateFile,'utf8')),state)&&sameFullMetadata(published,await exactStat(o=>fs.lstat(stateFile,o))),'Published ledger changed');
   const fresh=await previewImpl({home,store,signal:stop});requireProof(eq(fresh.settings,initial.settings)&&stillSealed(settingsSeal)&&stillSealed(binarySeal),'Native settings or executable changed after retirement intent');
   requireProof(eq(await verifySource({signal:stop}),source),'Runner source changed after intent');
   const freshFree=await diskFree(managed);requireProof(Number.isSafeInteger(freshFree)&&freshFree>=RESERVE,'Disk reserve changed before unlink');
   const priorState={...state,failedCohortRetirements:{...state.failedCohortRetirements}};delete priorState.failedCohortRetirements[sha];
   const priorStore=priorRetirementStore(store,intent.id);
   const replay=()=>{requireProof(eq(store.get(intent.id),intent)&&eq(prove(priorState,priorStore,fresh),evidence),'Retirement archive/native proof changed before unlink');};
   replay();
   const directory=await fs.open(dir,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
   try{
    requireProof(sameFullMetadata(dirBefore,await exactStat(o=>directory.stat(o)))&&await current()&&sameFullMetadata(published,await exactStat(o=>fs.lstat(stateFile,o))),'Retirement directory/file/ledger changed at unlink boundary');
    replay();
    const finalFile=lstatSync(own.file),finalDir=fstatSync(directory.fd),finalState=lstatSync(stateFile);
    requireProof(safeFile(finalFile)&&sameFullMetadata(before,finalFile)&&sameFullMetadata(dirBefore,finalDir)&&safeDir(finalDir)&&sameFullMetadata(published,finalState)&&canonicalPathEqual(realpathSync(own.file),own.file)&&canonicalPathEqual(realpathSync(dir),dir)&&readdirSync(dir).length===1,'Retirement final synchronous identity changed');
    requireProof(stillSealed(settingsSeal)&&stillSealed(binarySeal),'Native settings or executable changed at unlink boundary');requireProof(!freshDualMutationVeto({store,state,artifactSha:sha,operation:'failed-cohort-retirement'}).veto,'Dual rating retention veto');deadline();await fs.unlink(own.file);await directory.sync();
   }finally{await directory.close();}
   try{await fs.lstat(own.file);throw Error('Retired path still exists');}catch(e){if(e.code!=='ENOENT')throw e;}
   requireProof(canonicalPathEqual(await fs.realpath(dir),dir)&&(await fs.readdir(dir)).length===0,'Retirement directory absence not confirmed');
   const freeAfter=await diskFree(managed);requireProof(Number.isSafeInteger(freeAfter)&&freeAfter>=RESERVE&&freeAfter>freshFree,'Actual recovered disk space unconfirmed');
   const retiredAt=new Date().toISOString(),completion=envelope('plan',{kind:FAILED_COMPLETION,artifactId:'sha256:'+sha,intentId:intent.id,intentDigest:stableHash(intent),status:'path-absent-verified',retiredAt,freeBytesBefore:freshFree,freeBytesAfter:freeAfter,observedFreeBytesDelta:freeAfter-freshFree,measured:false,allowRetry:false});
   store.add(completion);state.owned[sha]={...own,deletedAt:retiredAt,failedCohortRetirementCompletedId:completion.id};
   state.failedCohortRetirements[sha]={phase:'failed-cohort-retired',artifactSha:sha,intentId:intent.id,completionId:completion.id,retiredAt};atomicPrivateJson(stateFile,state);
   return {status:'failed-cohort-retired',intentId:intent.id,completionId:completion.id,review,freeBytesAfter:freeAfter,observedFreeBytesDelta:freeAfter-freshFree};
  }catch(error){throw Error('Failed-cohort retirement intent unresolved; explicit reconciliation required: '+String(error.message).slice(0,200));}
 }finally{unlockSchedule?.();unlock();}
}
