// Explicit opt-in, pressure-only eviction of sole-owner immutable acquisitions.
// This module never reclassifies benchmark attempts or performs an unlink.
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {exactStat,sameMetadata,sameFullMetadata,canonicalPathEqual} from './file-identity.js';
import {inspectOwnedGgufHeader} from './resumable-header.js';
import {acquisitionCheck,DISK_RESERVE_BYTES} from './acquisition-policy.js';
const MIB=2**20,hash=/^[a-f0-9]{64}$/i,finite=n=>Number.isSafeInteger(n)&&n>=0;
export const CACHE_EVICTION_MARGIN=128*MIB;
export function choosePressureEvictions({policy,candidate,freeBytes,pending,maxPendingDownloads,victims=[]}={}){
 const no=reason=>({allowed:false,reason,needBytes:0,victims:[]});
 if(policy!=='evict-reacquirable')return no('cache-policy-retain');
 if(!candidate||candidate.installed||candidate.acquired?.owned||!candidate.diskOnlyBlocked||!finite(freeBytes)||!(pending instanceof Map))return no('no-verified-disk-only-acquisition');
 const plan=acquisitionCheck({candidate,freeBytes,pending,maxPendingDownloads});
 if(plan.allowed||!/disk|reserved for existing partial/i.test(plan.reason??'')||!finite(plan.transferBytes)||!finite(plan.diskReserveBytes))return no('not-solely-disk-pressure');
 const goal=plan.transferBytes+Math.max(DISK_RESERVE_BYTES,plan.diskReserveBytes)+CACHE_EVICTION_MARGIN;
 if(!finite(goal)||goal<=freeBytes)return no('invalid-pressure-target');
 const needBytes=goal-freeBytes;
 const seen=new Set(),eligible=[];
 for(const v of victims){
  if(!v?.eligible||!hash.test(v.sha256??'')||!finite(v.bytes)||v.bytes===0||v.sha256===candidate.sha256||seen.has(v.sha256))continue;
  seen.add(v.sha256);eligible.push(v);
 }
 const singles=eligible.filter(v=>v.bytes>=needBytes).sort((a,b)=>a.bytes-b.bytes||a.sha256.localeCompare(b.sha256));
 let selected=singles.slice(0,1);
 if(!selected.length){selected=[];let total=0;for(const v of eligible.sort((a,b)=>b.bytes-a.bytes||a.sha256.localeCompare(b.sha256))){selected.push(v);total+=v.bytes;if(total>=needBytes)break;}if(total<needBytes)return no('insufficient-verified-reclaimable-capacity');}
 return {allowed:true,reason:'explicit-cache-pressure',needBytes,goalBytes:goal,victims:selected};
}
/** POSIX only until a secure native Windows delete-by-handle equivalent is
 * validated. The existing metadata reader checks every managed ancestor,
 * canonical paths, owner, nlink, and ACL where available. Full SHA verification
 * uses a no-follow descriptor and rejects changes throughout the read.
 */
export async function verifyCacheEvictionArtifact(variant,entry,managed,{signal}={}){
 if(process.platform==='win32'||!constants.O_NOFOLLOW||typeof process.getuid!=='function')throw Error('Strict cache eviction unavailable on this platform');
 if(entry?.cacheEvictionEligible!==true||entry.deletedAt||entry.cacheEviction?.phase==='intent'||entry.cacheEviction?.phase==='uncertain')throw Error('Not eligible future solely-owned cache acquisition');
 const header=await inspectOwnedGgufHeader(variant,managed,entry);
 if(header.status!=='complete'||header.shape?.metadataComplete!==true)throw Error('Exact complete owned GGUF evidence unavailable');
 const safe=st=>st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.uid===process.getuid()&&(st.mode&0o022)===0;
 const before=await exactStat(o=>fs.lstat(entry.file,o));
 if(!safe(before)||!sameMetadata(before,entry)||!canonicalPathEqual(await fs.realpath(entry.file),entry.file))throw Error('Owned eviction file identity unverified');
 const handle=await fs.open(entry.file,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const opened=await exactStat(o=>handle.stat(o));
  if(!safe(opened)||!sameFullMetadata(opened,before))throw Error('Owned eviction file changed before hash');
  const digest=createHash('sha256'),buffer=Buffer.alloc(1024*1024);let n=0;
  while(n<opened.size){if(signal?.aborted)throw Error('Cache eviction verification cancelled');const r=await handle.read(buffer,0,Math.min(buffer.length,opened.size-n),n);if(!r.bytesRead)throw Error('Owned eviction file truncated');digest.update(buffer.subarray(0,r.bytesRead));n+=r.bytesRead;}
  const after=await exactStat(o=>handle.stat(o)),current=await exactStat(o=>fs.lstat(entry.file,o));
  if(!safe(after)||!safe(current)||!sameFullMetadata(after,opened)||!sameFullMetadata(current,opened)||digest.digest('hex')!==entry.sha256)throw Error('Owned eviction file checksum or identity changed');
  const checked=await inspectOwnedGgufHeader(variant,managed,entry);
  if(checked.status!=='complete'||!sameFullMetadata(await exactStat(o=>fs.lstat(entry.file,o)),opened))throw Error('Owned eviction file changed after full checksum');
  return {sha256:entry.sha256,bytes:n,allocatedBytes:Number.isSafeInteger(before.blocks)&&before.blocks>0?Math.min(n,before.blocks*512):null,role:header.shape.architecture,shape:header.shape,metadata:{dev:opened.dev,ino:opened.ino,size:opened.size,mtimeMs:opened.mtimeMs,ctimeMs:opened.ctimeMs},publisherShaVerified:true};
 }finally{await handle.close();}
}

/** Verify the exact matched benchmark report linked by a clean lifecycle,
 * not a state 'completed' string or arbitrary result ID.
 */
export function guardedCompletionProof(row,store,{artifactSha,automationIdentity,benchmarkMode}={}){
 const p=row?.payload,artifactId='sha256:'+artifactSha;
 if(row?.kind!=='plan'||p?.kind!=='scheduled-result'||p.artifactId!==artifactId||p.automationIdentity!==automationIdentity||!p.scheduleRunId||p.completed!==true||p.memorySafety?.breach!==null||p.memorySafety.cleanup?.attempted!==true||p.memorySafety.cleanup?.confirmed!==true||!Array.isArray(p.reportIds)||!p.reportIds.length||p.reportIds.length>100)return null;
 const mode=p.benchmarkMode??'agent';if(mode!==benchmarkMode)return null;
 const matched=p.reportIds.map(id=>store.get(id)).filter(r=>r?.payload?.artifactId===artifactId&&r.payload.automationIdentity===automationIdentity&&r.payload.scheduleRunId===p.scheduleRunId&&r.payload.kind==='run');
 const report=matched.find(r=>{const s=r.payload.summary;
  if(mode==='inference')return r.kind==='performance'&&r.payload.comparable===true&&s?.completed===3&&Number.isFinite(s.generationTokensPerSecond?.median)&&s.generationTokensPerSecond.median>0;
  return mode==='agent'&&r.kind==='agent'&&r.payload.level==='quick'&&s?.measured===4&&s.attempted===4&&!s.infrastructureFailures&&!s.disabled&&!s.cancelled&&Number.isFinite(s.strictSuccessRate)&&s.strictSuccessRate>=0&&s.strictSuccessRate<=1&&Number.isFinite(s.correctTasksPerMinute)&&s.correctTasksPerMinute>=0;
 });
 return report?{archiveIds:[row.id,...p.reportIds],reportId:report.id}:null;
}
