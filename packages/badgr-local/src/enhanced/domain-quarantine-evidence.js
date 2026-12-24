// SPDX-License-Identifier: Apache-2.0
// A retained quarantine is not a successful measurement, a retry authority,
// or a deletion authority. It may release only the unrelated acquisition gate.
import {stableHash} from './store.js';
const HEX=/^[a-f0-9]{64}$/;
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const requireEvidence=(ok,message)=>{if(!ok)throw Error(message);};
const artifact=sha=>'sha256:'+sha;
const noActive=s=>!Object.values(s.attempts??{}).some(a=>['running','acquiring'].includes(a.status))
 &&!Object.values(s.coverageReuse??{}).some(a=>a.pending||a.status==='unknown-cleanup')
 &&!Object.values(s.practicalFollowups??{}).some(a=>['reserved','unknown-cleanup'].includes(a.status))
 &&!Object.values(s.domainReacquisitions??{}).some(a=>['reserved','acquiring','acquired'].includes(a.phase))
 &&!s.stagedStudy?.active?.pending&&s.stagedStudy?.active?.stage!=='blocked-cleanup';
export function quarantineEvidence({state,store,planId,lifecycleId,cycleId,settled=false}){
 const entry=state.domainReacquisitions?.[planId],sha=entry?.artifactSha,own=state.owned?.[sha],reservation=state.coverageReuse?.[planId];
 requireEvidence(HEX.test(planId??'')&&HEX.test(sha??'')&&entry.planId===planId&&entry.phase===(settled?'quarantined-retained':'unresolved')&&entry.schema===1&&entry.measured===null&&entry.runtimeStarted===null&&HEX.test(entry.fileProofDigest??'')&&!entry.cleanupIntentId&&!entry.settlementId,'No exact fully acquired unresolved entry');
 requireEvidence(own&&own.domainReacquisitionId===planId&&own.sha256===sha&&!own.deletedAt&&!own.cacheEviction&&!own.domainRetentionCompletedId&&typeof own.file==='string'&&Number.isSafeInteger(own.size)&&own.size>0,'Exact retained ownership unavailable');
 requireEvidence(state.best?.sha256!==sha&&state.stagedStudy?.active?.sha256!==sha,'Artifact protected by best/staged study');
 if(!settled)requireEvidence(noActive(state),'Active or uncertain job prevents quarantine');
 const intent=store.get(entry.intentId),i=intent?.payload,verified=store.get(entry.acquisitionId),v=verified?.payload;
 const descriptor=i?.descriptor,variant=own.sourceVariant;
 requireEvidence(intent?.kind==='plan'&&i?.kind==='domain-reacquisition-intent-v1'&&i.planId===planId&&i.artifactId===artifact(sha)&&i.planDigest===entry.planDigest&&i.fixtureProtocol===entry.fixtureProtocol&&i.measured===false&&i.runtimeStarted===false&&stableHash(i)===entry.intentDigest,'Exact archived acquisition intent unavailable');
 requireEvidence(verified?.kind==='plan'&&v?.kind==='domain-reacquisition-verified'&&v.planId===planId&&v.intentId===intent.id&&v.artifactId===artifact(sha)&&v.priorOwnedDigest===i.priorOwnedDigest&&v.bytes===own.size&&v.publisherShaVerified===true&&v.measured===false&&v.runtimeStarted===false,'Exact verified acquisition record unavailable');
 requireEvidence(variant?.source==='huggingface'&&variant.gated!==true&&variant.private!==true&&variant.complete===true&&variant.format==='gguf'&&variant.files?.length===1&&/^[a-f0-9]{40}$/.test(descriptor?.revision??'')&&eq(descriptor,{repo:variant.repo,revision:variant.revision,filename:variant.files[0].path,sizeBytes:own.size,sha256:sha})&&variant.files[0].sha256===sha&&variant.files[0].sizeBytes===own.size&&variant.weightBytes===own.size,'Immutable publisher descriptor mismatch');
 const b=reservation?.backfill;
 requireEvidence(reservation?.pending===null&&reservation.artifactSha===sha&&reservation.calls===1&&reservation.lifecycleId===lifecycleId&&reservation.backfillProtocol===entry.fixtureProtocol&&b?.artifactOrigin==='reacquired-exact-publisher'&&b.reacquisitionIntentId===intent.id&&b.reacquisitionIntentDigest===stableHash(intent)&&b.reacquisitionVerifiedId===verified.id&&b.reacquisitionVerifiedDigest===stableHash(verified)&&b.baselineLifecycleId===i.baselineLifecycleId&&b.revision===descriptor.revision,'Exact coverage reservation linkage missing');
 const key=stableHash({protocol:'coverage-reuse-job-v1',cohort:planId,call:1}),life=store.get(lifecycleId),l=life?.payload,g=l?.memorySafety;
 requireEvidence(life?.kind==='plan'&&l?.kind==='scheduled-result'&&l.scheduled===true&&l.benchmarkMode==='agent'&&l.automationIdentity===key&&l.artifactId===artifact(sha)&&l.stage==='coverage-only'&&l.completed===false&&l.failure==='Unverified runtime file'&&Array.isArray(l.reportIds)&&l.reportIds.length===0&&l.resourceDeferral===null,'Not the exact known pre-measurement fingerprint failure');
 requireEvidence(g?.kind==='llama.cpp-cuda'&&g.breach===null&&g.cleanup?.attempted===true&&g.cleanup.confirmed===true&&g.killRequested===false&&g.residency==='gpu-reported-full'&&Number.isSafeInteger(g.processSamples)&&g.processSamples>=3&&g.strictCudaEvidence?.state==='verified'&&g.devicePeakBytes===g.peakGpuProcessBytes&&Number.isFinite(g.minGpuFreeBytes)&&Number.isFinite(g.gpuReserveBytes)&&g.minGpuFreeBytes>=g.gpuReserveBytes&&g.peakSwapBytes===0&&g.swapoutDelta===0&&Number.isFinite(g.devicePeakBytes)&&g.devicePeakBytes>0&&g.devicePeakBytes<=g.ceilingBytes&&Number.isFinite(g.minHostAvailableBytes)&&g.minHostAvailableBytes>=g.hostReserveBytes,'Guarded clean runtime closure unavailable');
 requireEvidence(store.findCoverageLifecycle(l.scheduleRunId)?.id===life.id,'Ambiguous lifecycle evidence');
 const cycle=store.get(cycleId),c=cycle?.payload;
 requireEvidence(cycle?.kind==='plan'&&c?.kind==='automation-cycle'&&c.domainReacquisition?.status==='unresolved'&&c.domainReacquisition.lifecycleId===life.id&&c.domainReacquisition.measured===null&&c.coverageReuse?.lifecycleId===life.id,'Exact automation cycle linkage missing');
 const history=store.list({limit:10000});
 requireEvidence(history.length<10000,'Complete bounded archive unavailable');
 requireEvidence(!history.some(r=>r.id!==life.id&&(r.payload?.scheduleRunId===l.scheduleRunId||r.payload?.automationIdentity===key)),'Lifecycle has another observation or ambiguous identity');
 requireEvidence(!history.some(r=>r.payload?.planId===planId&&['domain-reacquisition-retention-intent','domain-reacquisition-retention-completed','domain-reacquisition-settled'].includes(r.payload?.kind)),'Existing retention/finalized settlement prevents quarantine');
 const prior={...entry};delete prior.quarantineId;delete prior.quarantinedAt;prior.phase='unresolved';
 return {kind:'domain-reacquisition-quarantine-v1',planId,artifactId:artifact(sha),intentId:intent.id,intentDigest:stableHash(intent),acquisitionId:verified.id,acquisitionDigest:stableHash(verified),lifecycleId:life.id,lifecycleDigest:stableHash(life),cycleId:cycle.id,cycleDigest:stableHash(cycle),reservationDigest:stableHash(reservation),priorEntryDigest:stableHash(prior),ownedDigest:stableHash(own),fileProofDigest:entry.fileProofDigest,bytes:own.size,reason:'known-premeasurement-runtime-fingerprint-failure',measured:false,retained:true,allowRetry:false,allowDeletion:false};
}
export function validRetainedQuarantine(state,store,entry){
 try{
  if(entry.phase!=='quarantined-retained'||!entry.quarantineId)return false;
  const row=store.get(entry.quarantineId),p=row?.payload;
  if(row?.kind!=='plan'||p?.kind!=='domain-reacquisition-quarantine-v1'||p.planId!==entry.planId||p.artifactId!==artifact(entry.artifactSha))return false;
  return eq(p,quarantineEvidence({state,store,planId:entry.planId,lifecycleId:p.lifecycleId,cycleId:p.cycleId,settled:true}));
 }catch{return false;}
}
