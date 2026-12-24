// SPDX-License-Identifier: Apache-2.0
// A retained quarantine is not a successful measurement, a retry authority,
// or a deletion authority. It may release only the unrelated acquisition gate.
import {stableHash,boundedDomainHistory} from './store.js';
import {guardedDomainBaseline} from './domain-backfill.js';
import {hardwareProfile} from './coverage-resume.js';
const HEX=/^[a-f0-9]{64}$/;
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const requireEvidence=(ok,message)=>{if(!ok)throw Error(message);};
const artifact=sha=>'sha256:'+sha;
// Exact independently reproduced clean Git source proof for commit
// 910345baface60f6164bd2f5cc3818a1655c0d80. That source constructed
// native managed llama.cpp variants with generic transport adapter.kind.
// Do not whitelist the generic failure on any other runner closure.
const LEGACY_ADAPTER_SOURCE='1d7cb2d3de571563ebd3504a75881aa6673490031aa64baf2909d9bf5afd18a5';
function knownPremeasurementReason({store,link,lifecycle,sha}){
 if(lifecycle.failure==='Unverified runtime file')return {reason:'known-premeasurement-runtime-fingerprint-failure'};
 if(lifecycle.failure!=='Backfill historical configuration mismatch'||link.kind!=='retained-domain-backfill-v1'||link.newRunnerSourceDigest!==LEGACY_ADAPTER_SOURCE)throw Error('Not the exact known pre-measurement proof failure');
 const {life,quick,execution:m}=guardedDomainBaseline(store,link.baselineLifecycleId);
 if(link.baselineLifecycleDigest!==stableHash(life)||link.baselineQuickDigest!==stableHash(quick)||m.artifactSha256!==sha||m.adapter.kind!=='llama.cpp-cuda'||m.engine.version!==lifecycle.engineEvidence?.version||!eq(m.hardware,hardwareProfile(lifecycle.hardware,m.adapter.kind))||life.payload.memorySafety.ceilingBytes!==lifecycle.memorySafety.ceilingBytes)throw Error('Legacy native adapter mismatch provenance unavailable');
 // The discarded failed manifest prevents reconstructing the exact field
 // list. This is a known source-level proof fault, NOT a measured result.
 return {reason:'known-legacy-native-adapter-proof-failure',legacyRunnerSourceDigest:LEGACY_ADAPTER_SOURCE,baselineLifecycleDigest:stableHash(life),baselineQuickDigest:stableHash(quick)};
}
export const quarantineIdleState=s=>!Object.values(s.attempts??{}).some(a=>['running','acquiring'].includes(a.status))
 &&!Object.values(s.coverageReuse??{}).some(a=>a.pending||a.status==='unknown-cleanup')
 &&!Object.values(s.practicalFollowups??{}).some(a=>['reserved','unknown-cleanup'].includes(a.status))
 &&!Object.values(s.domainReacquisitions??{}).some(a=>['reserved','acquiring','acquired'].includes(a.phase))
 &&!s.stagedStudy?.active?.pending&&s.stagedStudy?.active?.stage!=='blocked-cleanup';
export function quarantineEvidence({state,store,planId,lifecycleId,cycleId,settled=false}){
 const entry=state.domainReacquisitions?.[planId],sha=entry?.artifactSha,own=state.owned?.[sha],reservation=state.coverageReuse?.[planId];
 requireEvidence(HEX.test(planId??'')&&HEX.test(sha??'')&&entry.planId===planId&&entry.phase===(settled?'quarantined-retained':'unresolved')&&entry.schema===1&&entry.measured===null&&entry.runtimeStarted===null&&HEX.test(entry.fileProofDigest??'')&&!entry.cleanupIntentId&&!entry.settlementId,'No exact fully acquired unresolved entry');
 requireEvidence(own&&own.domainReacquisitionId===planId&&own.sha256===sha&&!own.deletedAt&&!own.cacheEviction&&!own.domainRetentionCompletedId&&typeof own.file==='string'&&Number.isSafeInteger(own.size)&&own.size>0,'Exact retained ownership unavailable');
 requireEvidence(state.best?.sha256!==sha&&state.stagedStudy?.active?.sha256!==sha,'Artifact protected by best/staged study');
 if(!settled)requireEvidence(quarantineIdleState(state),'Active or uncertain job prevents quarantine');
 const intent=store.get(entry.intentId),i=intent?.payload,verified=store.get(entry.acquisitionId),v=verified?.payload;
 const descriptor=i?.descriptor,variant=own.sourceVariant;
 requireEvidence(intent?.kind==='plan'&&i?.kind==='domain-reacquisition-intent-v1'&&i.planId===planId&&i.artifactId===artifact(sha)&&i.planDigest===entry.planDigest&&i.fixtureProtocol===entry.fixtureProtocol&&i.measured===false&&i.runtimeStarted===false&&stableHash(i)===entry.intentDigest,'Exact archived acquisition intent unavailable');
 requireEvidence(verified?.kind==='plan'&&v?.kind==='domain-reacquisition-verified'&&v.planId===planId&&v.intentId===intent.id&&v.artifactId===artifact(sha)&&v.priorOwnedDigest===i.priorOwnedDigest&&v.bytes===own.size&&v.publisherShaVerified===true&&v.measured===false&&v.runtimeStarted===false,'Exact verified acquisition record unavailable');
 requireEvidence(variant?.source==='huggingface'&&variant.gated!==true&&variant.private!==true&&variant.complete===true&&variant.format==='gguf'&&variant.files?.length===1&&/^[a-f0-9]{40}$/.test(descriptor?.revision??'')&&eq(descriptor,{repo:variant.repo,revision:variant.revision,filename:variant.files[0].path,sizeBytes:own.size,sha256:sha})&&variant.files[0].sha256===sha&&variant.files[0].sizeBytes===own.size&&variant.weightBytes===own.size,'Immutable publisher descriptor mismatch');
 const b=reservation?.backfill;
 requireEvidence(reservation?.pending===null&&reservation.artifactSha===sha&&reservation.calls===1&&reservation.lifecycleId===lifecycleId&&reservation.backfillProtocol===entry.fixtureProtocol&&b?.artifactOrigin==='reacquired-exact-publisher'&&b.reacquisitionIntentId===intent.id&&b.reacquisitionIntentDigest===stableHash(intent)&&b.reacquisitionVerifiedId===verified.id&&b.reacquisitionVerifiedDigest===stableHash(verified)&&b.baselineLifecycleId===i.baselineLifecycleId&&b.revision===descriptor.revision,'Exact coverage reservation linkage missing');
 const key=stableHash({protocol:'coverage-reuse-job-v1',cohort:planId,call:1}),life=store.get(lifecycleId),l=life?.payload,g=l?.memorySafety;
 requireEvidence(life?.kind==='plan'&&l?.kind==='scheduled-result'&&l.scheduled===true&&l.benchmarkMode==='agent'&&l.automationIdentity===key&&l.artifactId===artifact(sha)&&l.stage==='coverage-only'&&l.completed===false&&Array.isArray(l.reportIds)&&l.reportIds.length===0&&l.resourceDeferral===null,'Not an exact known pre-measurement proof failure');
 requireEvidence(g?.kind==='llama.cpp-cuda'&&g.breach===null&&g.cleanup?.attempted===true&&g.cleanup.confirmed===true&&g.killRequested===false&&g.residency==='gpu-reported-full'&&Number.isSafeInteger(g.processSamples)&&g.processSamples>=3&&g.strictCudaEvidence?.state==='verified'&&g.devicePeakBytes===g.peakGpuProcessBytes&&Number.isFinite(g.minGpuFreeBytes)&&Number.isFinite(g.gpuReserveBytes)&&g.minGpuFreeBytes>=g.gpuReserveBytes&&g.peakSwapBytes===0&&g.swapoutDelta===0&&Number.isFinite(g.devicePeakBytes)&&g.devicePeakBytes>0&&g.devicePeakBytes<=g.ceilingBytes&&Number.isFinite(g.minHostAvailableBytes)&&g.minHostAvailableBytes>=g.hostReserveBytes,'Guarded clean runtime closure unavailable');
 const knownReason=knownPremeasurementReason({store,link:b,lifecycle:l,sha});
 requireEvidence(store.findCoverageLifecycle(l.scheduleRunId)?.id===life.id,'Ambiguous lifecycle evidence');
 const cycle=store.get(cycleId),c=cycle?.payload;
 requireEvidence(cycle?.kind==='plan'&&c?.kind==='automation-cycle'&&c.domainReacquisition?.status==='unresolved'&&c.domainReacquisition.lifecycleId===life.id&&c.domainReacquisition.measured===null&&c.coverageReuse?.lifecycleId===life.id,'Exact automation cycle linkage missing');
 const history=boundedDomainHistory(store);
 requireEvidence(history.length<10000,'Complete bounded archive unavailable');
 requireEvidence(!history.some(r=>r.id!==life.id&&(r.payload?.scheduleRunId===l.scheduleRunId||r.payload?.automationIdentity===key)),'Lifecycle has another observation or ambiguous identity');
 requireEvidence(!history.some(r=>r.payload?.planId===planId&&['domain-reacquisition-retention-intent','domain-reacquisition-retention-completed','domain-reacquisition-settled'].includes(r.payload?.kind)),'Existing retention/finalized settlement prevents quarantine');
 const prior={...entry};delete prior.quarantineId;delete prior.quarantinedAt;prior.phase='unresolved';
 return {kind:'domain-reacquisition-quarantine-v1',planId,artifactId:artifact(sha),intentId:intent.id,intentDigest:stableHash(intent),acquisitionId:verified.id,acquisitionDigest:stableHash(verified),lifecycleId:life.id,lifecycleDigest:stableHash(life),cycleId:cycle.id,cycleDigest:stableHash(cycle),reservationDigest:stableHash(reservation),priorEntryDigest:stableHash(prior),ownedDigest:stableHash(own),fileProofDigest:entry.fileProofDigest,bytes:own.size,...knownReason,measured:false,retained:true,allowRetry:false,allowDeletion:false};
}
export function validRetainedQuarantine(state,store,entry){
 try{
  if(entry.phase!=='quarantined-retained'||!entry.quarantineId)return false;
  const row=store.get(entry.quarantineId),p=row?.payload;
  if(row?.kind!=='plan'||p?.kind!=='domain-reacquisition-quarantine-v1'||p.planId!==entry.planId||p.artifactId!==artifact(entry.artifactSha))return false;
  return eq(p,quarantineEvidence({state,store,planId:entry.planId,lifecycleId:p.lifecycleId,cycleId:p.cycleId,settled:true}));
 }catch{return false;}
}


// Validate the original immutable quarantine against its sealed pre-retirement
// state, not the now-absent file. Best/staged protection is checked again at
// retirement review; this replay is not authorization to delete anything.
export function validRetiredQuarantine(state,store,entry){
 try{
  if(entry.phase!=='quarantined-retired'||!entry.retirementIntentId||!entry.retirementCompletionId)return false;
  const intent=store.get(entry.retirementIntentId),completion=store.get(entry.retirementCompletionId),i=intent?.payload,c=completion?.payload,r=i?.review,old=i?.priorEntry,own=i?.priorOwned,q=store.get(entry.quarantineId);
  if(intent?.kind!=='plan'||i?.kind!=='domain-quarantine-retirement-intent-v1'||completion?.kind!=='plan'||c?.kind!=='domain-quarantine-retirement-completed-v1'||i.planId!==entry.planId||c.planId!==entry.planId||i.artifactId!==artifact(entry.artifactSha)||c.artifactId!==i.artifactId||c.intentId!==intent.id||c.intentDigest!==stableHash(intent)||c.status!=='path-absent-verified'||c.measured!==false||c.allowRetry!==false||!Number.isSafeInteger(c.freeBytesAfter)||c.freeBytesAfter<2*2**30||!Number.isSafeInteger(c.freeBytesBefore)||c.freeBytesBefore<2*2**30||c.freeBytesAfter<=c.freeBytesBefore||c.observedFreeBytesDelta!==c.freeBytesAfter-c.freeBytesBefore||!Number.isFinite(Date.parse(c.retiredAt)))return false;
  if(!old||!own||!q||q.payload?.allowDeletion!==false||q.payload?.retained!==true||r?.kind!=='retained-quarantine-retirement-review-v1'||r.planId!==entry.planId||r.artifactId!==i.artifactId||r.quarantineId!==q.id||r.quarantineDigest!==stableHash(q)||r.priorEntryDigest!==stableHash(old)||r.priorOwnedDigest!==stableHash(own)||r.fileProofDigest!==old.fileProofDigest||!HEX.test(r.authorizationReceipt??'')||!HEX.test(r.publisherProofDigest??'')||r.publisherProofDigest!==stableHash(i.publisher)||!HEX.test(r.bestProtectionDigest??'')||r.bestProtectionDigest!==stableHash(i.bestProof)||!Array.isArray(i.bestProof)||!i.bestProof.length||!Number.isSafeInteger(r.allocatedBytes)||r.allocatedBytes<=0||r.allocatedBytes>own.size||r.measured!==false||r.allowRetry!==false||r.requiredDiskReserveBytes!==2*2**30||i.confirmDigest!==stableHash(r))return false;
  const v=own.sourceVariant,p=i.publisher;
  if(p?.kind!=='verified-public-pinned-metadata-v1'||p.public!==true||p.gated!==false||p.repo!==v?.repo||p.revision!==v.revision||p.filename!==v.files?.[0]?.path||p.sha256!==entry.artifactSha||p.sizeBytes!==own.size)return false;
  for(const row of i.bestProof){for(const score of [row.target,row.strictlyStronger?.score]){if(!score||stableHash(store.get(score.lifeId))!==score.lifeDigest||stableHash(store.get(score.reportId))!==score.reportDigest)return false;}}
  const expected={...old,phase:'quarantined-retired',retirementIntentId:intent.id,retirementCompletionId:completion.id,retiredAt:c.retiredAt};
  if(!eq(entry,expected)||!eq(state.owned?.[entry.artifactSha],{...own,deletedAt:c.retiredAt,quarantineRetirementCompletedId:completion.id}))return false;
  const historical={...state,best:null,stagedStudy:{active:null},owned:{...state.owned,[entry.artifactSha]:own},domainReacquisitions:{...state.domainReacquisitions,[entry.planId]:old}};
  return validRetainedQuarantine(historical,store,old);
 }catch{return false;}
}
