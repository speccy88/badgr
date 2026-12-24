// SPDX-License-Identifier: Apache-2.0
// Explicit local operator action only. No execution, download, deletion,
// automatic retry, score mutation or release of an artifact's SHA exclusion.
import fs from 'node:fs/promises';
import path from 'node:path';
import {acquireLock,atomicPrivateJson,envelope,stableHash} from './store.js';
import {downloadHfGguf} from './hf-download.js';
import {verifyNewDomainArtifact} from './domain-reacquisition.js';
import {quarantineEvidence} from './domain-quarantine-evidence.js';
import {canonicalPathEqual,metadataIdentity,exactStat,sameFullMetadata} from './file-identity.js';
const HEX=/^[a-f0-9]{64}$/;
export async function reviewDomainQuarantine({home,store,planId,lifecycleId,cycleId,confirmDigest=null,signal}){
 if(process.platform!=='linux'||typeof process.getuid!=='function'||!HEX.test(planId??'')||typeof lifecycleId!=='string'||typeof cycleId!=='string'||(confirmDigest!==null&&!HEX.test(confirmDigest)))throw Error('Exact Linux quarantine review identifiers required');
 const stop=AbortSignal.any([AbortSignal.timeout(180000),...(signal?[signal]:[])]);
 stop.throwIfAborted();
 const safeDir=s=>s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o022)===0;
 if(!safeDir(await fs.lstat(home))||!canonicalPathEqual(await fs.realpath(home),home))throw Error('Private canonical automation home required');
 const unlock=acquireLock(home);let unlockSchedule;
 try{
  const schedule=path.join(home,'schedule');if(!safeDir(await fs.lstat(schedule))||!canonicalPathEqual(await fs.realpath(schedule),schedule))throw Error('Private canonical schedule home required');
  unlockSchedule=acquireLock(schedule);
  const file=path.join(home,'automation-state.json'),st=await exactStat(o=>fs.lstat(file,o));
  if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>64*2**20)throw Error('Private exact automation state required');
  const state=JSON.parse(await fs.readFile(file,'utf8'));
  if(state.schema!==1||!state.owned||!state.attempts)throw Error('Invalid automation state');
  const evidence=quarantineEvidence({state,store,planId,lifecycleId,cycleId}),entry=state.domainReacquisitions[planId],own=state.owned[entry.artifactSha],v=own.sourceVariant;
  const managed=path.join(home,'managed-models');
  if(!safeDir(await fs.lstat(managed))||!canonicalPathEqual(await fs.realpath(managed),managed))throw Error('Private canonical managed root required');
  const descriptor={repo:v.repo,revision:v.revision,filename:v.files[0].path,sha256:entry.artifactSha,sizeBytes:own.size};
  const expected=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:own.size,maxTransferBytes:own.size,minDiskBytes:0,dryRun:true,resume:false});
  if(!canonicalPathEqual(expected.output,own.file))throw Error('Retained path differs from pinned publisher path');
  const names=await fs.readdir(path.dirname(expected.output));
  if(names.length!==1||names[0]!==path.basename(expected.output))throw Error('Pending transfer or unfamiliar file at retained path');
  // Reuse the original no-follow full-SHA ownership verifier; no downloader call.
  const before=await exactStat(o=>fs.lstat(own.file,o));
  const proof=await verifyNewDomainArtifact({managed,plan:{expectedOutput:expected.output,transferBytes:own.size,artifactSha:entry.artifactSha},download:{output:expected.output},signal:stop});
  if(stableHash(proof)!==entry.fileProofDigest||stableHash(metadataIdentity(proof))!==stableHash(metadataIdentity(own)))throw Error('Current full checksum/ownership differs from original acquisition');
  stop.throwIfAborted();
  if(!sameFullMetadata(before,await exactStat(o=>fs.lstat(own.file,o))))throw Error('Retained file changed during review');
  if(!sameFullMetadata(st,await exactStat(o=>fs.lstat(file,o))))throw Error('Automation state changed during review');
  if(stableHash(quarantineEvidence({state,store,planId,lifecycleId,cycleId}))!==stableHash(evidence))throw Error('Archive evidence changed during review');
  stop.throwIfAborted();
  const digest=stableHash(evidence);
  if(confirmDigest===null)return {status:'reviewable-retained-quarantine',digest,evidence};
  if(confirmDigest!==digest)throw Error('Review confirmation digest changed');
  // Before append, recheck file and directory metadata/contents to reject an
  // interrupted or concurrent external transfer. Archive before ledger write.
  const after=await exactStat(o=>fs.lstat(own.file,o));
  if(!sameFullMetadata(before,after)||!after.isFile()||after.isSymbolicLink()||after.nlink!==1||after.uid!==process.getuid()||(after.mode&0o022)!==0||stableHash(metadataIdentity(after))!==stableHash(metadataIdentity(proof))||!canonicalPathEqual(await fs.realpath(own.file),expected.output)||(await fs.readdir(path.dirname(expected.output))).length!==1)throw Error('Retained ownership changed before quarantine');
  stop.throwIfAborted();
  const row=envelope('plan',evidence);store.add(row);
  state.domainReacquisitions[planId]={...entry,phase:'quarantined-retained',quarantineId:row.id,quarantinedAt:Date.now()};
  atomicPrivateJson(file,state);
  return {status:'quarantined-retained',quarantineId:row.id,digest,evidence};
 }finally{unlockSchedule?.();unlock();}
}
