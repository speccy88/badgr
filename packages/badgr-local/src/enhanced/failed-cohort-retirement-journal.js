// SPDX-License-Identifier: Apache-2.0
// Separate immutable ordinary-failed retirement tombstones. No automatic retry,
// deletion, or repurposing of historical-domain quarantine ledgers.
import {stableHash} from './store.js';
const HEX=/^[a-f0-9]{64}$/,RESERVE=2*2**30,eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
export const FAILED_INTENT='failed-cohort-retirement-intent-v1',FAILED_COMPLETION='failed-cohort-retirement-completed-v1';
function validCompleted(state,store,sha,e){
 try{
  if(e?.phase!=='failed-cohort-retired'||e.artifactSha!==sha)return false;
  const intent=store.get(e.intentId),done=store.get(e.completionId),i=intent?.payload,d=done?.payload,r=i?.review,p=i?.proof,own=i?.priorOwned,pub=i?.publisher;
  if(intent?.kind!=='plan'||done?.kind!=='plan'||i.kind!==FAILED_INTENT||d.kind!==FAILED_COMPLETION||i.artifactId!=='sha256:'+sha||d.artifactId!==i.artifactId||d.intentId!==intent.id||d.intentDigest!==stableHash(intent)||d.status!=='path-absent-verified'||d.measured!==false||d.allowRetry!==false||!Number.isFinite(Date.parse(d.retiredAt))||!Number.isSafeInteger(d.freeBytesBefore)||d.freeBytesBefore<RESERVE||!Number.isSafeInteger(d.freeBytesAfter)||d.freeBytesAfter<=d.freeBytesBefore||d.observedFreeBytesDelta!==d.freeBytesAfter-d.freeBytesBefore)return false;
  if(r?.kind!=='failed-cohort-retirement-review-v1'||r.artifactSha!==sha||r.ownedDigest!==stableHash(own)||r.proofDigest!==stableHash(p)||r.publisherProofDigest!==stableHash(pub)||!HEX.test(r.authorizationReceipt??'')||!HEX.test(r.fileProofDigest??'')||!HEX.test(r.runnerSourceDigest??'')||!HEX.test(r.settingsDigest??'')||!HEX.test(r.settingsFileDigest??'')||!HEX.test(r.nativeExecutableDigest??'')||r.requiredDiskReserveBytes!==RESERVE||r.allowRetry!==false||r.measured!==false||r.rawRecordsPreserved!==true||i.confirmDigest!==stableHash(r)||!own?.cacheEvictionEligible||own.sha256!==sha||own.deletedAt)return false;
  if(pub?.kind!=='verified-public-pinned-metadata-v1'||pub.sha256!==sha||pub.repo!==own.sourceVariant?.repo||pub.revision!==own.sourceVariant.revision||pub.filename!==own.sourceVariant.files?.[0]?.path||pub.sizeBytes!==own.size||pub.public!==true||pub.gated!==false)return false;
  if(p?.kind!=='failed-cohort-retirement-proof-v1'||p.artifactSha!==sha||p.ownedDigest!==r.ownedDigest||p.guardedMeasurementCount!==0||r.guardedMeasurementCount!==p.guardedMeasurementCount||r.partialCoverageTrialCount!==p.partialCoverageTrialCount||r.directDomainMeasuredCount!==p.directDomainMeasuredCount||p.rawRecordsPreserved!==true||p.measured!==false||p.allowRetry!==false||!Array.isArray(p.records)||p.records.length<1||p.records.length>=1000||new Set(p.records.map(x=>x.id)).size!==p.records.length||!Array.isArray(p.attempts)||!p.attempts.length||p.attempts.length>12||p.supersededTransfers?.length!==0)return false;
  if(!p.records.every(x=>stableHash(store.get(x.id))===x.digest)||!p.attempts.every(a=>stableHash(state.attempts[a.key])===a.attemptDigest))return false;
  const index=store.retirementHistoryEvidence(sha);
  if(index.length>=10000||!eq(index.filter(x=>x.target).map(x=>x.id).sort(),[...p.records.map(x=>x.id),intent.id,done.id].sort()))return false;
  return eq(e,{phase:'failed-cohort-retired',artifactSha:sha,intentId:intent.id,completionId:done.id,retiredAt:d.retiredAt})&&eq(state.owned[sha],{...own,deletedAt:d.retiredAt,failedCohortRetirementCompletedId:done.id});
 }catch{return false}
}
export function failedCohortRetirementBlocks(state,store){
 const blocked=new Set(),ledger=state.failedCohortRetirements??{};let unsettled=false;
 try{
  if(!ledger||typeof ledger!=='object'||Array.isArray(ledger)||Object.keys(ledger).length>1000)return {blocked,unsettled:true};
  const intents=store.list({kind:'plan',payloadKind:FAILED_INTENT,limit:1001}),done=store.list({kind:'plan',payloadKind:FAILED_COMPLETION,limit:1001});
  if(intents.length>1000||done.length>1000)return {blocked,unsettled:true};
  // Older test stores may ignore payload filters; actual SQLite has exact filters.
  const seen=new Set(),closed=new Set();
  for(const row of intents.filter(r=>r.payload?.kind===FAILED_INTENT)){
   const p=row.payload,sha=p.artifactId?.slice(7),e=ledger[sha];
   if(!HEX.test(sha??'')||p.artifactId!=='sha256:'+sha)return {blocked,unsettled:true};blocked.add(sha);
   if(seen.has(sha)||e?.intentId!==row.id||!validCompleted(state,store,sha,e))unsettled=true;
   seen.add(sha);
  }
  for(const row of done.filter(r=>r.payload?.kind===FAILED_COMPLETION)){
   const sha=row.payload.artifactId?.slice(7),e=ledger[sha];
   if(!HEX.test(sha??'')||row.payload.artifactId!=='sha256:'+sha)return {blocked,unsettled:true};blocked.add(sha);
   if(closed.has(sha)||!seen.has(sha)||e?.completionId!==row.id||e.phase!=='failed-cohort-retired')unsettled=true;closed.add(sha);
  }
  for(const [sha,e] of Object.entries(ledger)){if(!HEX.test(sha)||e?.artifactSha!==sha||!seen.has(sha)||!closed.has(sha))unsettled=true;blocked.add(sha);}
  return {blocked,unsettled};
 }catch{return {blocked,unsettled:true};}
}
