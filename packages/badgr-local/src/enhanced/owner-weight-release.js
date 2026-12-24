import {freshDualMutationVeto} from './dual-rating-retention.js';
// SPDX-License-Identifier: Apache-2.0
// Explicit one-copy owner-approved release. Never invoked by automation.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {childEnvironment} from './child-environment.js';
import {constants,lstatSync,realpathSync,readdirSync,fstatSync,unlinkSync} from 'node:fs';
import {acquireLock,atomicPrivateJson,envelope,stableHash} from './store.js';
import {downloadHfGguf} from './hf-download.js';
import {domainReacquisitionBlocks,verifyNewDomainArtifact} from './domain-reacquisition.js';
import {canonicalPathEqual,metadataIdentity,exactStat,sameFullMetadata} from './file-identity.js';
import {verifyPinnedPublicPublisher,priorRetirementStore} from './domain-retire-quarantine.js';
import {verifyRunnerSource,validSourceProof} from './coverage-finalization.js';
import {ownerWeightReleaseProof} from './owner-weight-release-proof.js';
import {OWNER_RELEASE_INTENT,OWNER_RELEASE_DONE} from './owner-weight-release-journal.js';
const HEX=/^[a-f0-9]{64}$/,exactHex=x=>typeof x==='string'&&HEX.test(x),RESERVE=2*2**30;
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null),requireProof=(v,m)=>{if(!v)throw Error(m);};
const safeDir=s=>s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o022)===0;
const safeFile=s=>s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&s.nlink===1&&(s.mode&0o022)===0;
const diskFree=async dir=>{const s=await fs.statfs(dir);return Number(s.bavail)*Number(s.bsize);};
const canonicalDir=async dir=>safeDir(await fs.lstat(dir))&&canonicalPathEqual(await fs.realpath(dir),dir);
const exec=promisify(execFile);
/** Targeted psmisc inode query, no contents or unrelated process output.
 * An empty exit 1 is the documented no-use result; warnings/timeout/missing
 * tool fail closed. Cooperating Badgr work is separately excluded by locks. */
async function noObservedUse(file,signal){
 if(!path.isAbsolute(file)||signal?.aborted)return false;
 try{await exec('/usr/bin/fuser',['-I',file],{timeout:5000,maxBuffer:65536,signal,env:childEnvironment()});return false;}
 catch(error){return error.code===1&&!error.killed&&!error.signal&&!signal?.aborted&&!String(error.stdout??'').trim()&&!String(error.stderr??'').trim();}
}

function exactExpected(e,sha){return e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).sort().join(',')==='filename,repo,revision,sha256,sizeBytes'&&e.sha256===sha&&typeof e.repo==='string'&&typeof e.filename==='string'&&/^[a-f0-9]{40}$/.test(e.revision??'')&&Number.isSafeInteger(e.sizeBytes)&&e.sizeBytes>0;}
export async function reviewOwnerWeightRelease({home,store,sha,expected,authorizationReceipt=null,confirmDigest=null,signal,fetchImpl=fetch,verifySource=verifyRunnerSource}){
 if(process.platform!=='linux'||typeof process.getuid!=='function'||!constants.O_NOFOLLOW||!exactHex(sha)||!exactExpected(expected,sha)||(authorizationReceipt!==null&&!exactHex(authorizationReceipt))||(confirmDigest!==null&&(!exactHex(confirmDigest)||!exactHex(authorizationReceipt))))throw Error('Exact Linux owner-approved one-copy manifest and separate authorization receipt required');
 const expires=performance.now()+180000,stop=AbortSignal.any([AbortSignal.timeout(180000),...(signal?[signal]:[])]),deadline=()=>{stop.throwIfAborted();requireProof(performance.now()<expires,'Owner weight release deadline exceeded');};
 deadline();requireProof(await canonicalDir(home),'Private canonical automation home required');
 const unlock=acquireLock(home);let unlockSchedule;
 try{
  const schedule=path.join(home,'schedule');requireProof(await canonicalDir(schedule),'Private canonical schedule required');unlockSchedule=acquireLock(schedule);
  const stateFile=path.join(home,'automation-state.json'),st=await exactStat(o=>fs.lstat(stateFile,o));
  requireProof(safeFile(st)&&(st.mode&0o077)===0&&st.size<=64*2**20,'Private exact automation state required');
  const state=JSON.parse(await fs.readFile(stateFile,'utf8'));requireProof(state.schema===1&&state.owned&&state.attempts,'Invalid automation state');
  requireProof(!freshDualMutationVeto({store,state,artifactSha:sha,operation:'owner-weight-release'}).veto,'Dual rating retention veto');
  const source=await verifySource({signal:stop});requireProof(validSourceProof(source),'Verified clean runner source unavailable');
  const prove=(s,db)=>{
   const b=domainReacquisitionBlocks(s,db);requireProof(!b.unknown&&!b.globalUnsettled&&!b.retirementUnsettled&&!b.blocked.has(sha),'Unresolved or permanently retired artifact protected');
   return ownerWeightReleaseProof({state:s,store:db,sha});
  };
  const evidence=prove(state,store),own=state.owned[sha],v=own.sourceVariant,descriptor={repo:v.repo,revision:v.revision,filename:v.files[0].path,sha256:sha,sizeBytes:own.size};
  requireProof(eq(descriptor,expected),'Exact owner-approved manifest differs from managed acquisition');
  const managed=path.join(home,'managed-models');requireProof(await canonicalDir(managed),'Private canonical managed root required');
  const output=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:own.size,maxTransferBytes:own.size,minDiskBytes:0,dryRun:true,resume:false});
  requireProof(canonicalPathEqual(output.output,own.file),'Retired path differs from original pinned acquisition');
  const dir=path.dirname(own.file),dirBefore=await exactStat(o=>fs.lstat(dir,o)),before=await exactStat(o=>fs.lstat(own.file,o));
  requireProof(await canonicalDir(dir)&&safeFile(before)&&before.size===own.size&&Number.isSafeInteger(before.blocks)&&before.blocks>0,'Exact private allocated owned file unavailable');
  const sole=async()=>{const names=await fs.readdir(dir);return names.length===1&&names[0]===path.basename(own.file);};
  requireProof(await sole(),'Partial transfer, lock or unfamiliar sibling at retained path');
  requireProof(await noObservedUse(own.file,stop),'Target file in use or targeted inode probe unavailable');
  const publisher=await verifyPinnedPublicPublisher(descriptor,{fetchImpl,signal:stop});
  const fingerprint=()=>verifyNewDomainArtifact({managed,plan:{expectedOutput:output.output,transferBytes:own.size,artifactSha:sha},download:{output:output.output},signal:stop});
  const fp=await fingerprint();requireProof(eq(metadataIdentity(fp),metadataIdentity(own)),'Current full checksum/ownership differs from original acquisition');
  const current=async()=>await canonicalDir(dir)&&sameFullMetadata(dirBefore,await exactStat(o=>fs.lstat(dir,o)))&&sameFullMetadata(before,await exactStat(o=>fs.lstat(own.file,o)))&&safeFile(await fs.lstat(own.file))&&canonicalPathEqual(await fs.realpath(own.file),own.file)&&await sole();
  requireProof(await current()&&sameFullMetadata(st,await exactStat(o=>fs.lstat(stateFile,o)))&&eq(JSON.parse(await fs.readFile(stateFile,'utf8')),state),'Owner release file or state changed during review');
  requireProof(eq(prove(state,store),evidence)&&await noObservedUse(own.file,stop),'Archive proof changed or target in use during review');
  const freeBefore=await diskFree(managed);requireProof(Number.isSafeInteger(freeBefore)&&freeBefore>=RESERVE,'Existing two GiB disk reserve not verified');
  const review={kind:'owner-weight-release-review-v1',artifactSha:sha,descriptor,ownedDigest:stableHash(own),proofDigest:stableHash(evidence),publisherProofDigest:stableHash(publisher),fileProofDigest:stableHash(fp),runnerSourceDigest:stableHash(source),authorizationReceipt,allocatedBytes:Math.min(own.size,before.blocks*512),requiredDiskReserveBytes:RESERVE,bestAtReview:evidence.bestAtReview,guardedCompleted:evidence.guardedCompleted,failedCleanupConfirmed:evidence.failedCleanupConfirmed,prelaunchNoChild:evidence.prelaunchNoChild,rawRecordsPreserved:true,allowAutomaticReacquisition:false},digest=stableHash(review);
  deadline();
  if(confirmDigest===null)return {status:authorizationReceipt?'reviewable-owner-weight-release':'authorization-required',digest:authorizationReceipt?digest:null,review,freeBytesBefore:freeBefore};
  requireProof(digest===confirmDigest,'Owner weight release confirmation digest changed');
  requireProof(eq(await verifySource({signal:stop}),source)&&await current()&&sameFullMetadata(st,await exactStat(o=>fs.lstat(stateFile,o)))&&eq(JSON.parse(await fs.readFile(stateFile,'utf8')),state),'Source/file/state changed before release intent');
  requireProof(eq(prove(state,store),evidence),'Archive changed before release intent');deadline();
  requireProof(!freshDualMutationVeto({store,state,artifactSha:sha,operation:'owner-weight-release'}).veto,'Dual rating retention veto');
  const intent=envelope('plan',{kind:OWNER_RELEASE_INTENT,artifactId:'sha256:'+sha,confirmDigest,review,publisher,proof:evidence,priorOwned:own});
  store.add(intent);state.ownerWeightReleases??={};state.ownerWeightReleases[sha]={phase:'owner-weight-release-intent',artifactSha:sha,intentId:intent.id};
  atomicPrivateJson(stateFile,state);
  try{
   requireProof(await current()&&eq(store.get(intent.id),intent),'Release intent or file changed');
   const second=await fingerprint();requireProof(eq(second,fp)&&await current(),'Exact owned checksums changed before unlink');
   const published=await exactStat(o=>fs.lstat(stateFile,o));requireProof(safeFile(published)&&(published.mode&0o077)===0&&published.size<=64*2**20&&eq(JSON.parse(await fs.readFile(stateFile,'utf8')),state)&&sameFullMetadata(published,await exactStat(o=>fs.lstat(stateFile,o))),'Published private release ledger changed');
   requireProof(eq(await verifySource({signal:stop}),source),'Runner source changed after intent');
   const freshFree=await diskFree(managed);requireProof(Number.isSafeInteger(freshFree)&&freshFree>=RESERVE,'Disk reserve changed before unlink');
   const priorState={...state,ownerWeightReleases:{...state.ownerWeightReleases}};delete priorState.ownerWeightReleases[sha];
   const priorStore=priorRetirementStore(store,intent.id),replay=()=>{requireProof(eq(store.get(intent.id),intent)&&eq(prove(priorState,priorStore),evidence),'Release archive/ownership proof changed before unlink');};
   replay();
   const directory=await fs.open(dir,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
   try{
    requireProof(sameFullMetadata(dirBefore,await exactStat(o=>directory.stat(o)))&&await current()&&sameFullMetadata(published,await exactStat(o=>fs.lstat(stateFile,o)))&&await noObservedUse(own.file,stop),'Release directory/file/ledger changed or targeted file in use at unlink boundary');
    // Linux proc-fd directory anchor prevents parent-directory substitution.
    // No asynchronous boundary between replay, final lstat, and unlink.
    replay();const anchor='/proc/self/fd/'+directory.fd+'/'+path.basename(own.file),finalFile=lstatSync(anchor),finalDir=fstatSync(directory.fd);
    requireProof(safeFile(finalFile)&&sameFullMetadata(before,finalFile)&&safeFile(lstatSync(own.file))&&sameFullMetadata(before,lstatSync(own.file))&&sameFullMetadata(dirBefore,finalDir)&&safeDir(finalDir)&&sameFullMetadata(published,lstatSync(stateFile))&&realpathSync(anchor)===own.file&&realpathSync(dir)===dir&&readdirSync(dir).length===1,'Final anchored release identity changed');requireProof(!freshDualMutationVeto({store,state,artifactSha:sha,operation:'owner-weight-release'}).veto,'Dual rating retention veto');deadline();unlinkSync(anchor);await directory.sync();
    const after=await directory.stat();requireProof(after.dev===dirBefore.dev&&after.ino===dirBefore.ino,'Release directory identity changed after unlink');
    try{await fs.lstat(anchor);throw Error('Anchored path still exists');}catch(e){if(e.code!=='ENOENT')throw e;}
   }finally{await directory.close();}
   try{await fs.lstat(own.file);throw Error('Released path still exists');}catch(e){if(e.code!=='ENOENT')throw e;}
   requireProof(await canonicalDir(dir)&&(await fs.readdir(dir)).length===0,'Release directory absence not confirmed');
   const freeAfter=await diskFree(managed);requireProof(Number.isSafeInteger(freeAfter)&&freeAfter>=RESERVE&&freeAfter>freshFree,'Actual recovered disk space unconfirmed');
   const releasedAt=new Date().toISOString(),completion=envelope('plan',{kind:OWNER_RELEASE_DONE,artifactId:'sha256:'+sha,intentId:intent.id,intentDigest:stableHash(intent),status:'path-absent-verified',releasedAt,freeBytesBefore:freshFree,freeBytesAfter:freeAfter,observedFreeBytesDelta:freeAfter-freshFree,benchmarkRecordChanged:false,allowAutomaticReacquisition:false});
   store.add(completion);state.owned[sha]={...own,deletedAt:releasedAt,ownerWeightReleaseCompletedId:completion.id};state.ownerWeightReleases[sha]={phase:'owner-weight-released',artifactSha:sha,intentId:intent.id,completionId:completion.id,releasedAt};atomicPrivateJson(stateFile,state);
   return {status:'owner-weight-released',intentId:intent.id,completionId:completion.id,review,freeBytesAfter:freeAfter,observedFreeBytesDelta:freeAfter-freshFree};
  }catch(error){throw Error('Owner-weight release intent unresolved; explicit reconciliation required: '+String(error.message).slice(0,200));}
 }finally{unlockSchedule?.();unlock();}
}
