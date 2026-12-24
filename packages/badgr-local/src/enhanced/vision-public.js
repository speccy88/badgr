/** Separate public vision observation; never a text leaderboard contribution.
 *  Finalization binds the private scorecard to the actual guarded lifecycle. */
import {stableHash} from './store.js';
import {validQuickGuard} from './quick-baseline-proof.js';
import {validSourceProof} from './coverage-finalization.js';
import {VISION_PROTOCOL,VISION_PROTOCOL_DIGEST,VISION_CASES,scoreVisionResults,validateVisionProvenance} from './vision-protocol.js';
const req=(x,msg)=>{if(!x)throw Error(msg)};
const HEX=/^[a-f0-9]{64}$/;
function validateRows(scoreRow,life){
 const s=scoreRow?.payload,l=life?.payload,c=s?.scorecard;
 req(scoreRow?.kind==='plan'&&s?.kind==='vision-scorecard'&&s.scheduled===true&&s.benchmarkMode==='vision'&&s.guardPassed===true&&validQuickGuard(life)&&l.benchmarkMode==='vision','Missing completed guarded vision lifecycle');
 req(l.reportIds?.includes(scoreRow.id)&&l.runId===s.runId&&l.scheduleRunId===s.scheduleRunId&&l.artifactId===s.artifactId&&l.automationIdentity===s.automationIdentity,'Vision lifecycle and scorecard are unrelated');
 req(c?.protocol===VISION_PROTOCOL&&c.protocolDigest===VISION_PROTOCOL_DIGEST&&c.modality==='image-to-text'&&c.coverage==='complete'&&c.separateFromText===true&&c.results?.length===VISION_CASES.length,'Incomplete or wrong vision protocol');
 validateVisionProvenance(c.provenance);
 req(s.nativeEvidence?.decoderEvidence?.state==='verified'&&s.nativeEvidence?.projectorEvidence?.state==='verified'&&s.nativeEvidence?.modalities?.imageInputVerified===true&&s.nativeEvidence?.modalities?.textOutputVerified===true&&s.nativeEvidence?.alias===c.provenance.modelAlias,'Missing native image placement/modality evidence');
 req(s.artifactId==='sha256:'+c.provenance.decoder.sha256,'Decoder identity differs from measured lifecycle');
 const trials=c.results.map(r=>({...r,mediaCount:1,actualInference:true,responseModel:c.provenance.modelAlias}));
 const reconstructed=scoreVisionResults({provenance:c.provenance,trials,guardPassed:true});
 req(reconstructed.score===c.score&&reconstructed.correctCases===c.correctCases&&stableHash(reconstructed.results)===stableHash(c.results)&&stableHash(reconstructed.pairedContrast)===stableHash(c.pairedContrast),'Vision score recomputation mismatch');
 return {s,l,c};
}
export function finalizeVisionObservation({scoreRow,lifecycle,sourceBefore,sourceAfter}){
 validateRows(scoreRow,lifecycle);
 req(validSourceProof(sourceBefore)&&validSourceProof(sourceAfter)&&stableHash(sourceBefore)===stableHash(sourceAfter),'Vision runner source closure not identical and verified');
 return {kind:'vision-finalization',protocol:VISION_PROTOCOL,protocolDigest:VISION_PROTOCOL_DIGEST,scorecardId:scoreRow.id,scorecardDigest:stableHash(scoreRow),lifecycleId:lifecycle.id,lifecycleDigest:stableHash(lifecycle),sourceCommit:sourceAfter.commit,sourceDigest:sourceAfter.closureDigest};
}
export function publicVisionObservation({finalization,scoreRow,lifecycle}){
 const f=finalization?.payload??finalization,{s,l,c}=validateRows(scoreRow,lifecycle);
 req(f?.kind==='vision-finalization'&&f.protocol===VISION_PROTOCOL&&f.protocolDigest===VISION_PROTOCOL_DIGEST&&f.scorecardId===scoreRow.id&&f.lifecycleId===lifecycle.id&&f.scorecardDigest===stableHash(scoreRow)&&f.lifecycleDigest===stableHash(lifecycle)&&/^[a-f0-9]{40}$/.test(f.sourceCommit??'')&&HEX.test(f.sourceDigest??''),'Missing immutable vision finalization');
 const nv=l.hardware?.gpus?.filter(g=>g.vendor==='nvidia'&&g.unified!==true)??[];
 req(nv.length===1&&typeof nv[0].name==='string'&&/^[A-Za-z0-9 ._()-]{3,100}$/.test(nv[0].name)&&Number.isSafeInteger(nv[0].totalBytes)&&nv[0].totalBytes>0,'Unverified public GPU label');
 const p=c.provenance,g=l.memorySafety;
 req(Number.isSafeInteger(g.peakGpuProcessBytes)&&g.peakGpuProcessBytes>0&&g.peakSwapBytes===0&&Number.isSafeInteger(g.peakRssBytes)&&g.peakRssBytes>0&&g.peakRssBytes<=g.ceilingBytes,'Incomplete no-spill vision memory observation');
 return {schemaVersion:1,kind:'vision-observation',modality:'image-to-text',separateFromText:true,protocol:VISION_PROTOCOL,protocolDigest:VISION_PROTOCOL_DIGEST,observedAt:lifecycle.at,badgrCommit:f.sourceCommit,sourceDigest:f.sourceDigest,scorecardDigest:f.scorecardDigest,lifecycleDigest:f.lifecycleDigest,hardware:{gpu:nv[0].name,vramBytes:nv[0].totalBytes},runtime:{kind:p.runtimeKind,commit:p.engineCommit,version:p.engineVersion,executableSha256:p.engineExecutableSha256,librarySha256:p.engineLibrarySha256,contextTokens:p.contextTokens,maxImageTokens:p.maxImageTokens,parallel:p.parallel},artifacts:{decoder:p.decoder,projector:p.projector},guard:{ceilingBytes:g.ceilingBytes,devicePeakBytes:g.devicePeakBytes,peakRssBytes:g.peakRssBytes,peakSwapBytes:g.peakSwapBytes,swapoutDelta:g.swapoutDelta,processSamples:g.processSamples,minGpuFreeBytes:g.minGpuFreeBytes,minHostAvailableBytes:g.minHostAvailableBytes},score:{correct:c.correctCases,completed:c.completedCases,planned:c.plannedCases,fraction:c.score,pairedContrast:c.pairedContrast,elapsedMs:c.elapsedMs},cases:c.results.map(r=>({caseId:r.caseId,task:r.task,fixtureSha256:r.fixtureSha256,requestDigest:r.requestDigest,correct:r.correct,mediaEncodingVerified:r.mediaEncodingVerified,mediaEncodeBatches:r.mediaEncodeBatches,elapsedMs:r.elapsedMs,usage:r.usage,metrics:r.metrics}))};
}
