// Reserve only remaining bytes of structurally checked exact immutable prefixes.
// The actual downloader independently checks canonical paths, Range, hash and free space.
export const DISK_RESERVE_BYTES=2*2**30;
// Additional unattended transfer allowance, never deletion authority.
export const OPERATIONAL_TRANSFER_HEADROOM_BYTES=200*2**20;
export const OPERATIONAL_TRANSFER_REASON='Projected operational headroom insufficient after transfer';
const safe=x=>Number.isSafeInteger(x)&&x>=0;
export function pendingAcquisitions(candidates){
 const pending=new Map();
 for(const c of candidates){
  const a=c.acquired;
  if(!a?.reservationKey||!safe(a.resumeBytes)||a.resumeBytes<4||!safe(c.bytes)||a.resumeBytes>c.bytes)continue;
  pending.set(a.reservationKey,{key:a.reservationKey,prefixBytes:a.resumeBytes,remainingBytes:c.bytes-a.resumeBytes,reserve:a.reserve===true,retryAt:a.retryAt??null,backoff:a.backoff===true});
 }
 return pending;
}
export function acquisitionCheck({candidate,freeBytes,pending,maxPendingDownloads,owned=candidate.acquired?.owned===true,prefixBytes=candidate.acquired?.resumeBytes??0,operationalHeadroomBytes=0}){
 if(owned||candidate.installed)return {allowed:true,transferBytes:0,diskReserveBytes:DISK_RESERVE_BYTES,reason:null};
 if(!safe(freeBytes)||!safe(candidate.bytes)||!safe(prefixBytes)||prefixBytes>candidate.bytes)return {allowed:false,reason:'Managed download filesystem capacity unavailable'};
 const transferBytes=candidate.bytes-prefixBytes,key=candidate.acquired?.reservationKey;
 const existing=prefixBytes>=4;
 const reservations=[...pending.values()].filter(p=>p.key!==key);
 const pendingBytes=reservations.reduce((n,p)=>n+(p.reserve===false?0:p.remainingBytes),0);
 // Existing resume may finish independently when there is insufficient space
 // to complete every pending model; new downloads must preserve all claims.
 const diskReserveBytes=DISK_RESERVE_BYTES+(existing?(freeBytes>=DISK_RESERVE_BYTES+transferBytes+pendingBytes?pendingBytes:0):pendingBytes);
 if(!existing&&pending.size>=maxPendingDownloads)return {allowed:false,transferBytes,diskReserveBytes,reason:'Incomplete-download limit reached; finish an existing transfer before starting another'};
 if(freeBytes<transferBytes+diskReserveBytes)return {allowed:false,transferBytes,diskReserveBytes,reason:existing?'Not enough managed disk space to finish this exact partial':'New download would consume disk reserved for existing partial transfers'};
 // Do not release another partial's existing claim just to satisfy this
 // additional allowance. The ordinary reservation calculation stays intact.
 if(operationalHeadroomBytes>0){
  if(!safe(operationalHeadroomBytes)||!safe(diskReserveBytes+operationalHeadroomBytes)||!safe(transferBytes+diskReserveBytes+operationalHeadroomBytes))return {allowed:false,reason:'Managed transfer capacity unavailable'};
  const evidence={transferBytes,hardDiskReserveBytes:diskReserveBytes,diskReserveBytes:diskReserveBytes+operationalHeadroomBytes,operationalHeadroomBytes,projectedFreeBytes:freeBytes-transferBytes,projectedUnreservedBytes:freeBytes-transferBytes-diskReserveBytes};
  if(evidence.projectedUnreservedBytes<operationalHeadroomBytes)return {allowed:false,...evidence,category:'operational-transfer-headroom',reason:OPERATIONAL_TRANSFER_REASON};
  return {allowed:true,...evidence,reason:null};
 }
 return {allowed:true,transferBytes,diskReserveBytes,reason:null};
}
export function prioritizeAcquisitions(candidates,freeBytes,pending,maxPendingDownloads,operationalHeadroomBytes=0){
 for(const c of candidates){
  if(!c.eligible)continue;
  const decision=acquisitionCheck({candidate:c,freeBytes,pending,maxPendingDownloads,operationalHeadroomBytes});
  c.acquisition=decision;
  if(!decision.allowed){c.eligible=false;c.reason=decision.reason;}
 }
 const priority=c=>c.eligible?(c.acquired?.owned?3:c.acquired?.resumeBytes>=4?2:c.installed?1:0):0;
 candidates.sort((a,b)=>priority(b)-priority(a)||(priority(a)===2&&priority(b)===2?(a.bytes-a.acquired.resumeBytes)-(b.bytes-b.acquired.resumeBytes):0));
 return candidates;
}
export function acquisitionSummary(pending,freeBytes,maxPendingDownloads){
 const rows=[...pending.values()];
 return {freeBytes:safe(freeBytes)?freeBytes:null,diskReserveBytes:DISK_RESERVE_BYTES,maxPendingDownloads,pendingCount:rows.length,pendingPrefixBytes:rows.reduce((n,r)=>n+r.prefixBytes,0),pendingRemainingBytes:rows.reduce((n,r)=>n+r.remainingBytes,0),reservedRemainingBytes:rows.reduce((n,r)=>n+(r.reserve===false?0:r.remainingBytes),0),nextRetryAt:rows.filter(r=>r.backoff&&Number.isFinite(Date.parse(r.retryAt))).map(r=>r.retryAt).sort()[0]??null};
}
