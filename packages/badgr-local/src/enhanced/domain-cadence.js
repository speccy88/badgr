// SPDX-License-Identifier: Apache-2.0
// Periodic opportunity, not model admission. Every third enabled natural cycle
// (starting with the first) offers historical domain-only work before ordinary
// acquisition. The exact current planner still decides whether anything fits.
import {stableHash} from './store.js';
const KIND='historical-domain-cadence-v1';
const valid=r=>r?.kind==='plan'&&r.payload?.kind===KIND&&r.payload.schema===1&&Number.isSafeInteger(r.payload.ordinal)&&r.payload.ordinal>=1&&r.payload.period===3&&r.payload.historicalSlot===((r.payload.ordinal-1)%3===0)&&r.payload.measured===false&&r.payload.runtimeStarted===false&&Number.isFinite(r.payload.startedAt)&&r.payload.startedAt>=0&&(r.payload.ordinal===1?r.payload.previousId===null&&r.payload.previousDigest===null:typeof r.payload.previousId==='string'&&/^[a-f0-9]{64}$/.test(r.payload.previousDigest??''));
const matches=(r,p)=>valid(r)&&p?.ordinal===r.payload.ordinal&&p.archiveId===r.id&&p.archiveDigest===stableHash(r);
const points=(r,prior)=>r.payload.ordinal===prior.payload.ordinal+1&&r.payload.previousId===prior.id&&r.payload.previousDigest===stableHash(prior);
/** No mutable cycle count alone can grant a historical slot. A single orphan
 * archive from interrupted state persistence consumes its opportunity; recovery
 * advances past it, never grants it again. Unverifiable history permits normal
 * ordinary work but no prioritized historical acquisition. */
export function nextHistoricalCadence({state,store,now=Date.now()}){
 try{
  const rows=store.list({kind:'plan',payloadKind:KIND,limit:10});
  if(!Array.isArray(rows)||rows.some(r=>!valid(r))||new Set(rows.map(r=>r.payload.ordinal)).size!==rows.length)return {allowed:false,reason:'invalid-cadence-archive'};
  rows.sort((a,b)=>b.payload.ordinal-a.payload.ordinal);
  const latest=rows[0],prior=state.historicalDomainCadence??null;
  if(!latest&&prior)return {allowed:false,reason:'cadence-archive-missing'};
  if(latest&&!prior&&(latest.payload.ordinal!==1||latest.payload.previousId!==null||latest.payload.previousDigest!==null))return {allowed:false,reason:'cadence-origin-unverified'};
  if(latest&&prior&&!matches(latest,prior)){
   const previous=rows[1];
   if(!matches(previous,prior)||!points(latest,previous))return {allowed:false,reason:'cadence-archive-state-mismatch'};
  }
  if(latest&&rows[1]&&!points(latest,rows[1]))return {allowed:false,reason:'cadence-chain-mismatch'};
  const ordinal=(latest?.payload.ordinal??0)+1;if(!Number.isSafeInteger(ordinal))return {allowed:false,reason:'cadence-ordinal-unavailable'};
  const payload={schema:1,kind:KIND,ordinal,period:3,historicalSlot:(ordinal-1)%3===0,previousId:latest?.id??null,previousDigest:latest?stableHash(latest):null,startedAt:now,measured:false,runtimeStarted:false};
  return {allowed:true,payload};
 }catch{return {allowed:false,reason:'cadence-evidence-unavailable'}}
}
export function cadencePointer(row){
 if(!valid(row))throw Error('Invalid historical cadence decision');return {ordinal:row.payload.ordinal,archiveId:row.id,archiveDigest:stableHash(row)};
}
