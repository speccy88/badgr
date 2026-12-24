// A discovery cadence guard, not a download or memory admission policy.
import {DISK_RESERVE_BYTES} from './acquisition-policy.js';
export const DISK_LOW_MARGIN_BYTES=256*2**20;
export const DISK_WRITE_HEADROOM_BYTES=16*2**20;
export const DISK_RECHECK_MS=30*60*1000;
export function diskPressure(freeBytes,stateBytes=0){
 if(!Number.isSafeInteger(freeBytes)||freeBytes<0)return null;
 const writeHeadroom=Math.max(DISK_WRITE_HEADROOM_BYTES,2*(Number.isSafeInteger(stateBytes)&&stateBytes>=0?stateBytes:0)+4*2**20);
 const marginBytes=freeBytes-DISK_RESERVE_BYTES;
 return {freeBytes,reserveBytes:DISK_RESERVE_BYTES,marginBytes,writeHeadroomBytes:writeHeadroom,critical:marginBytes<writeHeadroom,low:marginBytes<=DISK_LOW_MARGIN_BYTES};
}
export function diskNoWork(candidates,evidence){
 if(!evidence?.low||!Array.isArray(candidates)||candidates.some(c=>c.eligible===true))return null;
 const denied=candidates.filter(c=>!c.installed&&!c.acquired?.owned&&
  (/^Outside guarded disk headroom/.test(c.reason??'')||
   c.acquisition?.allowed===false&&/^(?:Not enough managed disk space|New download would consume disk reserved)/.test(c.acquisition.reason??'')));
 if(!denied.length)return null;
 return {kind:'disk-reserve-no-work',freeBytes:evidence.freeBytes,reserveBytes:evidence.reserveBytes,marginBytes:evidence.marginBytes,blockedCandidates:denied.length,measured:false,runtimeStarted:false};
}
export function diskBackoffAt(at,intervalHours){return new Date(at+Math.max(DISK_RECHECK_MS,intervalHours*3600000)).toISOString();}
