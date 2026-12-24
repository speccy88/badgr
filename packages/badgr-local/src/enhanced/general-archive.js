// SPDX-License-Identifier: Apache-2.0
import {stableHash} from './store.js';
import {validateGeneralModelDescriptor,revalidateGeneralModelEvidence} from './general-model-identity.js';
import {CLOSED_BOOK_FILTER_SHA,CLOSED_BOOK_LAUNCHER_SHA} from './general-isolation.js';
import {validQuickGuard} from './quick-baseline-proof.js';
import {validSourceProof} from './coverage-finalization.js';
import {GENERAL_PROTOCOL,GENERAL_PROTOCOL_DIGEST,GENERAL_CONFIG_DIGEST,scoreGeneralIntelligence,validateGeneralProvenance} from './general-intelligence.js';
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
const same=(a,b)=>stableHash(a)===stableHash(b);
const ENGINE_SHA='0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',LIB_SHA='c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858';
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const utc=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function validGeneralCohort(c){
 try{
  const m=c.manifest,p=c.provenance;
  return hex(c.identity)&&c.identity===stableHash(m)&&m.protocol===GENERAL_PROTOCOL&&m.protocolDigest===GENERAL_PROTOCOL_DIGEST&&m.configDigest===GENERAL_CONFIG_DIGEST&&validateGeneralModelDescriptor(m.model)&&m.model.artifactSha256===m.artifactSha256&&m.model.revision===m.revision&&/^[a-f0-9]{40}$/.test(m.revision)&&p.artifactSha256===m.artifactSha256&&p.modelAlias===m.modelAlias&&p.runtimeKind===m.runtimeKind&&m.runtimeKind==='llama.cpp-cuda'&&m.engine.executable===ENGINE_SHA&&m.engine.libraries.some(l=>l.sha256===LIB_SHA)&&m.isolation.protocol==='linux-x64-seccomp-outbound-deny-v1'&&m.isolation.filterSha256===CLOSED_BOOK_FILTER_SHA&&m.isolation.launcherSha256===CLOSED_BOOK_LAUNCHER_SHA&&p.runtimeIdentityDigest===stableHash({engine:m.engine,defaults:m.defaults,launchConfig:m.launchConfig})&&p.sourceClosureDigest===m.source.closureDigest&&p.executionIsolationDigest===stableHash(m.isolation)&&p.hardwareIdentityDigest===stableHash(m.hardware)&&validateGeneralProvenance(p)===true;
 }catch{return false;}
}
const link=(row,batch)=>row?.kind==='plan'&&row.payload.scheduled===true&&row.payload.benchmarkMode==='general-intelligence'&&row.payload.scheduleRunId===batch.payload.scheduleRunId&&row.payload.artifactId===batch.payload.artifactId;
export function finalizeGeneralBatch({store,batchId,lifecycleId,sourceAfter}){
 const batch=store.get(batchId),life=store.get(lifecycleId),p=batch?.payload;
 req(p?.kind==='general-batch'&&validGeneralCohort(p.cohort)&&validSourceProof(p.sourceBefore)&&validSourceProof(sourceAfter)&&same(p.sourceBefore,sourceAfter)&&p.sourceBefore.closureDigest===p.cohort.manifest.source.closureDigest,'Exact General batch/source closure unavailable');
 req(revalidateGeneralModelEvidence({store,model:p.cohort.manifest.model,evidence:p.modelEvidence})&&p.sourceBefore.files.some(f=>f.path==='packages/badgr-local/src/enhanced/closed-book-launcher.py'&&f.sha256===CLOSED_BOOK_LAUNCHER_SHA),'Exact archived General publisher/launcher evidence unavailable');
 req(link(life,batch)&&utc(life.at)&&validQuickGuard(life)&&life.payload.memorySafety.peakSwapBytes===0&&life.payload.reportIds.includes(batchId),'Clean General lifecycle unavailable');
 req(Array.isArray(p.attempts)&&p.attempts.length>0&&p.attempts.length<=54,'General batch roster invalid');
 const attempts=p.attempts.map(ref=>{
  const row=store.get(ref.id);req(link(row,batch)&&row.payload.kind==='general-attempt'&&row.payload.cohortId===p.cohort.identity&&stableHash(row)===ref.digest,'General attempt archive mismatch');return row.payload.trial;
 });
 // Validate all exact requests, unique IDs, verified actual observations.
 const g=scoreGeneralIntelligence({trials:attempts,provenance:p.cohort.provenance,guardPassed:true});
 req(attempts.filter(a=>a.status==='ok').length===g.strict.measured,'Unverified General observation');
 return {kind:'general-batch-finalization',cohortId:p.cohort.identity,batchId,batchDigest:stableHash(batch),lifecycleId,lifecycleDigest:stableHash(life),sourceAfter,attempts:p.attempts,testedAt:life.at,measuredCases:g.strict.measured};
}
function rows(store,kind,cohortId){
 const selected=[];for(let offset=0;offset<10000;offset+=100){
  const chunk=store.list({kind:'plan',payloadKind:kind,limit:100,offset});
  selected.push(...chunk.filter(r=>r.payload.cohortId===cohortId));
  req(selected.length<=512,'General cohort archive bound reached');
  if(chunk.length<100)return selected;
 }
 throw Error('General archive scan bound reached');
}
export function recoverGeneralCohort({store,cohort}){
 req(validGeneralCohort(cohort),'Exact General cohort unavailable');
 const finals=rows(store,'general-batch-finalization',cohort.identity);
 const observed=[],allAttempts=new Set(),finalizationIds=[],testEvidence=[];
 for(const row of finals){
  const p=row.payload,batch=store.get(p.batchId);
  req(batch&&same(batch.payload.cohort,cohort)&&same(finalizeGeneralBatch({store,batchId:p.batchId,lifecycleId:p.lifecycleId,sourceAfter:p.sourceAfter}),{kind:p.kind,cohortId:p.cohortId,batchId:p.batchId,batchDigest:p.batchDigest,lifecycleId:p.lifecycleId,lifecycleDigest:p.lifecycleDigest,sourceAfter:p.sourceAfter,attempts:p.attempts,testedAt:p.testedAt,measuredCases:p.measuredCases}),'General finalized lineage differs');
  finalizationIds.push(row.id);
  if(p.measuredCases>0)testEvidence.push({lifecycleDigest:p.lifecycleDigest,testedAt:p.testedAt,measuredCases:p.measuredCases});
  for(const ref of p.attempts){req(!allAttempts.has(ref.id),'Duplicate General attempt lineage');allAttempts.add(ref.id);const t=store.get(ref.id).payload.trial;if(t.status==='ok')observed.push(t);}
 }
 // Never retry an actual returned answer from an unfinalized/unsafe session.
 // Preserve incomplete raw history, make cohort unrankable pending review.
 for(const row of rows(store,'general-attempt',cohort.identity)){
  if(row.payload.trial?.status==='ok'&&!allAttempts.has(row.id))throw Error('Unfinalized actual General answer: cohort quarantined, no replay');
 }
 const scorecard=scoreGeneralIntelligence({trials:observed,provenance:cohort.provenance,guardPassed:true});
 testEvidence.sort((a,b)=>a.testedAt.localeCompare(b.testedAt)||a.lifecycleDigest.localeCompare(b.lifecycleDigest));
 return {observed,scorecard,finalizationIds,testEvidence,testedAt:testEvidence.at(-1)?.testedAt??null};
}
export function loadGeneralCohort({store,cohortId}){
 req(hex(cohortId),'Exact General cohort ID required');
 const finals=rows(store,'general-batch-finalization',cohortId);
 req(finals.length>0,'No guarded General cohort finalization');
 const cohort=store.get(finals[0].payload.batchId)?.payload?.cohort;
 req(validGeneralCohort(cohort)&&cohort.identity===cohortId,'General cohort unavailable');
 return cohort;
}
export function generalPublicObservation({store,cohort}){
 const {scorecard,finalizationIds,testEvidence,testedAt}=recoverGeneralCohort({store,cohort});
 req(scorecard.complete&&scorecard.comparisonEligible&&scorecard.strict.total===54&&scorecard.criteria.possible===108&&utc(testedAt)&&testEvidence.reduce((n,e)=>n+e.measuredCases,0)===54,'Incomplete General cohort cannot be exported as measured rating');
 const m=cohort.manifest,modelName=m.modelAlias;
 req(typeof modelName==='string'&&/^[A-Za-z0-9 ._():+-]{1,180}$/.test(modelName),'Unsafe public model label');
 // Explicit sanitized separate schema, excludes raw answers, private archive IDs,
 // paths, process identity, timestamps and arbitrary nested hardware fields.
 const strip=x=>({complete:x.complete,strict:x.strict,criteria:x.criteria});
 return {schema:1,kind:'general-intelligence-observation',protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,configDigest:GENERAL_CONFIG_DIGEST,cohortDigest:cohort.identity,testedAt,testEvidence,testEvidenceDigest:stableHash(testEvidence),model:{label:modelName,...m.model,metadataDigest:stableHash(m.model)},runtime:{kind:m.runtimeKind,executableSha256:ENGINE_SHA,librarySha256:LIB_SHA,identityDigest:cohort.provenance.runtimeIdentityDigest,sourceClosureDigest:cohort.provenance.sourceClosureDigest},hardware:{identityDigest:cohort.provenance.hardwareIdentityDigest,gpus:m.hardware.gpus.map(g=>({name:g.name,vendor:g.vendor,totalBytes:g.totalBytes}))},closedBook:{isolationDigest:cohort.provenance.executionIsolationDigest,filterSha256:m.isolation.filterSha256,launcherSha256:m.isolation.launcherSha256,toolsExecuted:0,externalRequests:0,guardedSessions:finalizationIds.length},rating:scorecard.rating,...strip(scorecard),domains:scorecard.domains.map(d=>({domain:d.domain,...strip(d)})),difficulty:scorecard.difficulty.map(d=>({difficulty:d.difficulty,...strip(d)})),cases:scorecard.cases.map(c=>({caseId:c.caseId,caseHash:c.caseHash,requestDigest:c.requestDigest,strictSuccess:c.strictSuccess,earned:c.earned,possible:c.possible,elapsedMs:c.elapsedMs}))};
}
