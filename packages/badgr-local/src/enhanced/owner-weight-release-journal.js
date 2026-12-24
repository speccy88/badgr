// SPDX-License-Identifier: Apache-2.0
// Explicit owner retirement records, never automatic. Orphan intent blocks work.
import {stableHash} from './store.js';
export const OWNER_RELEASE_INTENT='owner-weight-release-intent-v1',OWNER_RELEASE_DONE='owner-weight-release-completed-v1';
const HEX=/^[a-f0-9]{64}$/,eq=(a,b)=>stableHash(a??null)===stableHash(b??null),RESERVE=2*2**30;
function valid(state,store,sha,pointer){
 try{
  const i=store.get(pointer.intentId),d=store.get(pointer.completionId),p=i?.payload,q=d?.payload,r=p?.review,proof=p?.proof,own=p?.priorOwned,pub=p?.publisher;
  if(pointer.phase!=='owner-weight-released'||pointer.artifactSha!==sha||i?.kind!=='plan'||d?.kind!=='plan'||p.kind!==OWNER_RELEASE_INTENT||q.kind!==OWNER_RELEASE_DONE||p.artifactId!=='sha256:'+sha||q.artifactId!==p.artifactId||q.intentId!==i.id||q.intentDigest!==stableHash(i)||q.status!=='path-absent-verified'||q.benchmarkRecordChanged!==false||q.allowAutomaticReacquisition!==false||!Number.isFinite(Date.parse(q.releasedAt))||!Number.isSafeInteger(q.freeBytesBefore)||q.freeBytesBefore<RESERVE||!Number.isSafeInteger(q.freeBytesAfter)||q.freeBytesAfter<=q.freeBytesBefore||q.observedFreeBytesDelta!==q.freeBytesAfter-q.freeBytesBefore)return false;
  if(r?.kind!=='owner-weight-release-review-v1'||r.artifactSha!==sha||r.ownedDigest!==stableHash(own)||r.proofDigest!==stableHash(proof)||r.publisherProofDigest!==stableHash(pub)||!HEX.test(r.authorizationReceipt??'')||!HEX.test(r.fileProofDigest??'')||r.requiredDiskReserveBytes!==RESERVE||r.rawRecordsPreserved!==true||r.allowAutomaticReacquisition!==false||p.confirmDigest!==stableHash(r)||own?.sha256!==sha||own.deletedAt)return false;
  if(pub?.kind!=='verified-public-pinned-metadata-v1'||pub.sha256!==sha||pub.repo!==own.sourceVariant?.repo||pub.revision!==own.sourceVariant?.revision||pub.filename!==own.sourceVariant?.files?.[0]?.path||pub.sizeBytes!==own.size||pub.public!==true||pub.gated!==false)return false;
  if(proof?.kind!=='owner-weight-release-proof-v1'||proof.artifactSha!==sha||proof.ownedDigest!==r.ownedDigest||proof.rawRecordsPreserved!==true||!Array.isArray(proof.records)||!proof.records.length||proof.records.length>=2000||new Set(proof.records.map(x=>x.id)).size!==proof.records.length||!Array.isArray(proof.attempts)||!proof.attempts.length||proof.attempts.length>=1000)return false;
  if(!proof.records.every(x=>HEX.test(x.digest??'')&&stableHash(store.get(x.id))===x.digest)||!proof.attempts.every(a=>HEX.test(a.digest??'')&&stableHash(state.attempts[a.key])===a.digest))return false;
  return eq(pointer,{phase:'owner-weight-released',artifactSha:sha,intentId:i.id,completionId:d.id,releasedAt:q.releasedAt})&&eq(state.owned[sha],{...own,deletedAt:q.releasedAt,ownerWeightReleaseCompletedId:d.id});
 }catch{return false;}
}
export function ownerWeightReleaseBlocks(state,store){
 const blocked=new Set(),ledger=state.ownerWeightReleases??{};let unsettled=false;
 try{
  if(!ledger||typeof ledger!=='object'||Array.isArray(ledger)||Object.keys(ledger).length>1000)return {blocked,unsettled:true};
  const intents=store.list({kind:'plan',payloadKind:OWNER_RELEASE_INTENT,limit:1001}),done=store.list({kind:'plan',payloadKind:OWNER_RELEASE_DONE,limit:1001});
  if(intents.length>1000||done.length>1000)return {blocked,unsettled:true};
  const seen=new Set(),closed=new Set();
  for(const row of intents.filter(x=>x.payload?.kind===OWNER_RELEASE_INTENT)){
   const sha=row.payload.artifactId?.slice(7),e=ledger[sha];if(!HEX.test(sha??'')||row.payload.artifactId!=='sha256:'+sha)return {blocked,unsettled:true};
   blocked.add(sha);if(seen.has(sha)||e?.intentId!==row.id||!valid(state,store,sha,e))unsettled=true;seen.add(sha);
  }
  for(const row of done.filter(x=>x.payload?.kind===OWNER_RELEASE_DONE)){
   const sha=row.payload.artifactId?.slice(7),e=ledger[sha];if(!HEX.test(sha??'')||row.payload.artifactId!=='sha256:'+sha)return {blocked,unsettled:true};
   blocked.add(sha);if(closed.has(sha)||!seen.has(sha)||e?.completionId!==row.id||e.phase!=='owner-weight-released')unsettled=true;closed.add(sha);
  }
  for(const [sha,e] of Object.entries(ledger)){blocked.add(sha);if(!HEX.test(sha)||e?.artifactSha!==sha||!seen.has(sha)||!closed.has(sha))unsettled=true;}
  return {blocked,unsettled};
 }catch{return {blocked,unsettled:true};}
}
