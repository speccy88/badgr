// SPDX-License-Identifier: Apache-2.0
// Read-only exact archive evidence for dual-rating obligations. No dispatch,
// acquisition, state mutation or deletion; unknown or unsupported proof fails.
import {stableHash} from './store.js';
import {validSourceProof,verifyFinalizationChain} from './coverage-finalization.js';
import {validQuickGuard,validExecutionProof} from './quick-baseline-proof.js';
import {hardwareProfile,recoverCoverage,summarizeCoverage} from './coverage-resume.js';
import {validGeneralCohort,loadGeneralCohort,recoverGeneralCohort} from './general-archive.js';
import {GENERAL_PROTOCOL,GENERAL_CONFIG_DIGEST,GENERAL_CASES} from './general-intelligence.js';
import {AGENTIC_PROTOCOL,buildAgenticCases} from './agentic-rating.js';
import {verifyGeneralDiscoveryReference,normalizeGeneralModelReference} from './general-model-identity.js';
import {DUAL_FAILURE,DUAL_EMPTY_CUTOFF,resolveDualFailureCleanup,resolveDualFailureTerminal,resolveDualEmptyCutoff,verifyDualScorelessRetryEvidence} from './dual-rating-failure.js';
import {resolveDualSelection} from './dual-rating-selection.js';
import {balancedGeneralPlan} from './general-runtime.js';
import {lfm3CapabilityIdentity} from './lfm3-capability.js';
const req=(ok,msg)=>{if(!ok)throw Error(msg)}, hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v), pin=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(v);
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
const ref=row=>({id:row.id,digest:stableHash(row)});
const validRef=r=>exact(r,['id','digest'])&&id(r.id)&&hex(r.digest);
const readRef=(store,r)=>{req(validRef(r),'Invalid immutable archive reference');const row=store.get(r.id);req(row?.id===r.id&&eq(ref(row),r),'Missing or changed archive evidence');return row;};
const fullSource=s=>validSourceProof(s)&&s.files.some(f=>f.path==='packages/badgr-local/src/enhanced/coverage-finalization.js')&&s.files.some(f=>f.path==='package-lock.json');
const GIB=2**30, runtime='llama.cpp-cuda', expected=54;
const kinds={general:{protocol:GENERAL_PROTOCOL,batch:'general-batch',final:'general-batch-finalization',mode:'general-intelligence'},agentic:{protocol:AGENTIC_PROTOCOL,batch:'coverage-batch',final:'coverage-finalization',mode:'agent'}};
export const DUAL_RESERVATION='dual-rating-reservation-proof-v1';
function boundedRows(store,kind){
 const out=[];for(let offset=0;offset<10000;offset+=100){const chunk=store.list({kind:'plan',payloadKind:kind,limit:100,offset});
  req(Array.isArray(chunk)&&chunk.length<=100,'Incomplete bounded archive index');out.push(...chunk);if(chunk.length<100){req(new Set(out.map(r=>r.id)).size===out.length,'Ambiguous archive index');return out;}}
 throw Error('Archive scan bound exceeded');
}
function validHardware(h){return h?.platform==='linux'&&h.architecture==='x64'&&h.memory?.unified===false&&Number.isSafeInteger(h.memory.totalBytes)&&h.memory.totalBytes>0&&Array.isArray(h.gpus)&&h.gpus.filter(g=>g.vendor==='nvidia').length===1&&typeof h.runtimeVersion==='string';}
function exactRuntime(m){
 return validHardware(m.hardware)&&m.engine?.executable&&Array.isArray(m.engine.libraries)&&m.engine.libraries.length>0&&m.engine.libraries.length<=32&&m.engine.libraries.every(x=>typeof x.name==='string'&&hex(x.sha256))&&new Set(m.engine.libraries.map(x=>x.name)).size===m.engine.libraries.length&&!!lfm3CapabilityIdentity({version:m.hardware.runtimeVersion,executableSha256:m.engine.executable,librarySha256:m.engine.libraries.find(x=>/^libllama\.so(?:\.|$)/.test(x.name))?.sha256});
}
const generalDefaults={contextTokens:4096,parallel:1,seed:47381,temperature:0,topK:40,topP:1,minP:0,repeatPenalty:1,maxTokens:256,reasoningBudget:0,cachePrompt:false,source:'native-props-sampling-and-exact-pinned-command'};
const agenticRunnerFiles=['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js','agentic-rating.js','agentic-rubric.js','fixtures/agentic-rating.js'];
const launchConfig={contextTokens:4096,batchSize:256,microbatchSize:256,gpuLayers:10000,cacheTypeK:'f16',cacheTypeV:'f16'};
function generalFacts(cohort,source){
 const m=cohort.manifest;
 req(validGeneralCohort(cohort)&&fullSource(source)&&source.closureDigest===m.source.closureDigest&&exactRuntime(m)&&m.runtimeKind===runtime&&eq(m.defaults,generalDefaults)&&eq(m.launchConfig,launchConfig),'Unsupported or mismatched General native reference identity');
 return {artifactSha:m.artifactSha256,revision:m.revision,sourceDigest:stableHash(source),hardwareDigest:stableHash(m.hardware),lane:'general',protocol:GENERAL_PROTOCOL,configDigest:GENERAL_CONFIG_DIGEST,runtimeDigest:cohort.provenance.runtimeIdentityDigest};
}
function agenticFacts(m){
 const cases=buildAgenticCases();
 req(m.fixtureProtocol===AGENTIC_PROTOCOL&&m.protocol==='coverage-resume-v1'&&validExecutionProof(m)&&fullSource(m.runnerSourceProof)&&exactRuntime(m)&&m.engine.version===m.hardware.runtimeVersion&&m.residency==='gpu-reported-full'&&m.adapter.framework==='reference'&&m.adapter.frameworkVersion===null&&m.sandbox.verified===true&&m.sandbox.adapter==='rootless-podman'&&m.launchConfig.gpuLayers===10000&&m.actualConfig.gpuLayers===10000&&Object.keys(m.runnerHashes).length===agenticRunnerFiles.length&&agenticRunnerFiles.every(k=>hex(m.runnerHashes[k])&&m.runnerSourceProof.files.some(f=>f.path==='packages/badgr-local/src/enhanced/'+k&&f.sha256===m.runnerHashes[k]))&&eq(m.caseFingerprints,cases.map(c=>({id:c.id,sha256:stableHash(c)}))),'Unsupported or mismatched Agentic native reference cohort');
 return {artifactSha:m.artifactSha256,revision:m.revision,sourceDigest:stableHash(m.runnerSourceProof),hardwareDigest:stableHash(m.hardware),lane:'agentic',protocol:AGENTIC_PROTOCOL,configDigest:stableHash({protocol:AGENTIC_PROTOCOL,caseFingerprints:m.caseFingerprints,budget:m.budget,adapter:m.adapter,sandbox:m.sandbox}),runtimeDigest:stableHash({engine:m.engine,launchConfig:m.launchConfig,actualConfig:m.actualConfig,args:m.args,residency:m.residency})};
}
function lifeCheck(store,lane,batch,final,manifest){
 const l=store.get(final.payload.lifecycleId),p=l?.payload,g=p?.memorySafety;
 req(l?.id===final.payload.lifecycleId&&validQuickGuard(l)&&g.kind===runtime&&g.ceilingBytes<=8*GIB&&g.peakSwapBytes===0&&p.benchmarkMode===kinds[lane].mode&&p.artifactId==='sha256:'+manifest.artifactSha256&&p.scheduleRunId===batch.payload.scheduleRunId&&p.reportIds.includes(batch.id)&&hex(p.automationIdentity)&&batch.payload.automationIdentity===p.automationIdentity&&final.payload.automationIdentity===p.automationIdentity&&final.payload.scheduleRunId===p.scheduleRunId&&final.payload.artifactId===p.artifactId&&final.payload.benchmarkMode===p.benchmarkMode,'Missing exact guarded dual dispatch lifecycle');
 req(eq(hardwareProfile(p.hardware,runtime),manifest.hardware)&&p.engineEvidence?.version===manifest.hardware.runtimeVersion,'Actual lifecycle hardware or runtime differs');
 return l;
}
/** Recompute accepted cases from immutable native lineage. Never read a cached
 * rating or a caller's completion flag. Legacy unbound archive evidence denies. */
export function resolveRatingCohort({store,lane,cohortId}={}){
 req(kinds[lane]&&hex(cohortId),'Exact distinct rating lane and cohort required');
 let facts,manifest,finals,measured,complete;
 if(lane==='general'){
  const c=loadGeneralCohort({store,cohortId}),r=recoverGeneralCohort({store,cohort:c});
  finals=r.finalizationIds.map(i=>store.get(i));req(finals.length>0,'Missing finalized General evidence');
  manifest=c.manifest;const source=finals[0].payload.sourceAfter;facts=generalFacts(c,source);
  req(finals.every(f=>eq(f.payload.sourceAfter,source)),'General runner commit drift across finalized batches');
  measured=r.observed.length;complete=r.scorecard.complete&&r.scorecard.comparisonEligible&&r.scorecard.strict.total===expected&&r.scorecard.criteria.possible===108&&measured===expected;
  req(GENERAL_CASES.length===expected&&r.scorecard.strict.measured===measured&&r.scorecard.criteria.observedPossible===2*measured,'General measured roster differs');
 }else{
  const chain=verifyFinalizationChain(store,cohortId);finals=chain.ordered;req(finals.length>0,'Missing finalized Agentic evidence');
  manifest=store.get(finals[0].payload.batchId)?.payload.manifest;req(stableHash(manifest)===cohortId,'Invalid Agentic cohort identity');facts=agenticFacts(manifest);
  const identity={cohortId,manifest},recovered=recoverCoverage({store,identity});
  req(recovered.cases.length===expected&&recovered.known.size===chain.known.size&&[...chain.known].every(k=>recovered.known.has(k)),'Agentic finalized roster differs from guarded trial evidence');
  const summary=summarizeCoverage({identity,cases:recovered.cases,known:recovered.known}),card=summary.scorecard;measured=recovered.known.size;
  complete=summary.complete&&card.complete&&card.rankable&&card.coverage.measured===expected&&card.criteria.possible===216&&measured===expected;
  req(card.coverage.measured===measured&&card.criteria.observedPossible===4*measured,'Agentic rubric evidence differs');
 }
 req(Number.isInteger(measured)&&measured>=0&&measured<=expected&&complete===(measured===expected),'Incomplete or inconsistent exact rating roster');
 const lifecycles=finals.map(f=>{const batch=store.get(f.payload.batchId);req(batch?.payload.kind===kinds[lane].batch&&f.payload.cohortId===cohortId,'Cross-protocol finalization');return lifeCheck(store,lane,batch,f,manifest);});
 req(new Set(lifecycles.map(l=>l.id)).size===lifecycles.length&&new Set(lifecycles.map(l=>l.payload.automationIdentity)).size===lifecycles.length,'Repeated accepted rating dispatch');
 return {...facts,cohortId,measuredCases:measured,complete,finalizations:finals.map(ref),lifecycles:lifecycles.map(ref),...(lane==='general'?{model:manifest.model}:{})};
}
export const dualPublisherDescriptor=(reference,artifactSha,revision)=>({repository:reference.repository,filename:reference.filename,quantization:reference.quantization,sizeBytes:reference.sizeBytes,artifactSha256:artifactSha,revision});
// A dual-only exact scope, distinct from the ordinary Quick automation scope.
// Both lane identities and the immutable publisher descriptor participate.
export function dualRatingScope({artifactSha,revision,descriptorDigest,sourceDigest,hardwareDigest,lanes}={}){
 req(pin(revision)&&[artifactSha,descriptorDigest,sourceDigest,hardwareDigest].every(hex)&&exact(lanes,['agentic','general'])&&Object.entries(lanes).every(([lane,v])=>exact(v,['protocol','configDigest','runtimeDigest','expected'])&&v.protocol===kinds[lane].protocol&&v.expected===54&&hex(v.configDigest)&&hex(v.runtimeDigest))&&lanes.agentic.configDigest!==lanes.general.configDigest,'Exact dual scope inputs required');
 return stableHash({kind:'dual-rating-scope-v1',artifactSha,revision,descriptorDigest,sourceDigest,hardwareDigest,lanes});
}
/** Immutable reservation proof must be written by a future code-owned dispatcher
 * before the actual run; scheduler automationIdentity must equal dispatchId.
 * Plan digest is independently recomputed from the whole archived payload. */
export function resolveDualReservation(store,dispatchId){
 req(hex(dispatchId),'Exact dispatch ID required');const rows=boundedRows(store,DUAL_RESERVATION).filter(r=>r.payload.dispatchId===dispatchId);req(rows.length===1,'Missing or ambiguous exact dispatch reservation');
 const r=rows[0],p=r.payload;req(r.kind==='plan'&&r.schema===1&&exact(p,['kind','schema','dispatchId','plan'])&&p.kind===DUAL_RESERVATION&&p.schema===1,'Malformed dispatch reservation');
 const plan=p.plan,retry=plan?.expectedCohortId===null&&plan?.batchOrdinal===2;req(exact(plan,['artifactSha','revision','scope','sourceDigest','hardwareDigest','lane','configDigest','runtimeDigest','catalogReference','catalogEvidence','descriptorDigest','lanes','expectedCohortId','batchOrdinal','batchCaseIds',...(retry?['retryEvidence']:[])])&&hex(plan.artifactSha)&&pin(plan.revision)&&[plan.scope,plan.sourceDigest,plan.hardwareDigest,plan.configDigest,plan.runtimeDigest].every(hex)&&kinds[plan.lane]&&(plan.expectedCohortId===null||hex(plan.expectedCohortId))&&Number.isInteger(plan.batchOrdinal)&&plan.batchOrdinal>=1&&plan.batchOrdinal<=54&&(plan.expectedCohortId!==null||plan.batchOrdinal===1||retry)&&Array.isArray(plan.batchCaseIds)&&plan.batchCaseIds.length>=1&&plan.batchCaseIds.length<=27&&new Set(plan.batchCaseIds).size===plan.batchCaseIds.length&&plan.batchCaseIds.every(i=>(plan.lane==='general'?balancedGeneralPlan('placeholder').map(x=>x.id):buildAgenticCases().map(x=>x.id)).includes(i)),'Invalid exact reserved plan');
 const evidence=verifyGeneralDiscoveryReference({store,reference:normalizeGeneralModelReference(plan.catalogReference),revision:plan.revision,sha256:plan.artifactSha}),descriptor=dualPublisherDescriptor(plan.catalogReference,plan.artifactSha,plan.revision);
 req(eq(evidence,plan.catalogEvidence)&&plan.descriptorDigest===stableHash(descriptor)&&plan.scope===dualRatingScope(plan)&&plan.configDigest===plan.lanes[plan.lane].configDigest&&plan.runtimeDigest===plan.lanes[plan.lane].runtimeDigest,'Publisher or exact dual scope differs');
 if(retry)verifyDualScorelessRetryEvidence({store,plan,dispatchId});
 return {plan,planDigest:stableHash(plan),descriptor,reservationRef:ref(r)};
}
/** Future scheduler hook: call after owned guarded load and verified actual
 * engine mapping/isolation/harness, BEFORE any inference. Static expected
 * runtime identity is never substituted for actual native cohort evidence. */
export function assertDualPostLoadIdentity({store,dispatchId,cohort,sourceProof}={}){
 const {plan,planDigest,descriptor}=resolveDualReservation(store,dispatchId),lane=plan.lane;
 let facts,cohortId,measured,roster;
 if(lane==='general'){
  req(validGeneralCohort(cohort),'Actual guarded General cohort required');facts=generalFacts(cohort,sourceProof);cohortId=cohort.identity;
  const {ggufFileType,...model}=cohort.manifest.model;req(eq(model,descriptor),'Actual native General publisher descriptor mismatch');
  const r=recoverGeneralCohort({store,cohort});measured=new Set(r.observed.map(t=>t.caseId));roster=balancedGeneralPlan(cohort.manifest.modelAlias).map(c=>c.id);
 }else{
  req(hex(cohort?.cohortId)&&stableHash(cohort.manifest)===cohort.cohortId,'Actual guarded Agentic cohort required');
  facts=agenticFacts(cohort.manifest);cohortId=cohort.cohortId;req(eq(sourceProof,cohort.manifest.runnerSourceProof),'Actual Agentic runner source differs');
  const chain=verifyFinalizationChain(store,cohortId),r=recoverCoverage({store,identity:cohort});
  req(r.known.size===chain.known.size&&[...chain.known].every(k=>r.known.has(k)),'Actual Agentic finalized roster differs');
  measured=new Set(r.known.keys());roster=r.cases.map(c=>c.id);
 }
 for(const k of ['artifactSha','revision','sourceDigest','hardwareDigest','lane','configDigest','runtimeDigest'])req(eq(plan[k],facts[k]),'Actual post-load identity differs: '+k);
 req(plan.expectedCohortId===null?measured.size===0:plan.expectedCohortId===cohortId,'Reserved cohort changed or existing measured cases require explicit resume');
 const next=roster.filter(i=>!measured.has(i)).slice(0,plan.batchCaseIds.length);req(eq(next,plan.batchCaseIds),'Reserved next roster differs from independently recovered native cohort');
 return {cohortId,dispatchId,planDigest,lane,batchOrdinal:plan.batchOrdinal,batchCaseIds:next,measuredBefore:measured.size};
}
function cleanupEvidence(row,store){
 const p=row?.payload;req(row?.kind==='plan'&&p.kind==='scheduled-result'&&p.scheduled===true&&hex(p.automationIdentity)&&id(p.scheduleRunId)&&store.findCoverageLifecycle(p.scheduleRunId)?.id===row.id,'Invalid exact linked scheduled lifecycle');
 const {plan,planDigest,descriptor}=resolveDualReservation(store,p.automationIdentity),lane=plan.lane;
 req(p.benchmarkMode===kinds[lane].mode&&p.artifactId==='sha256:'+plan.artifactSha,'Reserved artifact or lane differs');
 const batches=p.reportIds?.map(i=>store.get(i)).filter(b=>b?.payload.kind===kinds[lane].batch);req(batches?.length===1,'No independently finalized batch; cleanup proof unavailable');
 const b=batches[0].payload;
 if(lane==='general'){
  const actual=b.attempts.map(r=>store.get(r.id)?.payload?.trial?.caseId);req(actual.length<=plan.batchCaseIds.length&&eq(actual,plan.batchCaseIds.slice(0,actual.length)),'General actual attempts differ from reserved ordered roster');
 }else req(eq(b.plannedCaseIds,plan.batchCaseIds)&&b.attemptedCaseIds.every(id=>plan.batchCaseIds.includes(id)),'Agentic actual planned or attempted roster differs from reservation');
 const cohortId=lane==='general'?b.cohort?.identity:b.cohortId;
 const resolved=resolveRatingCohort({store,lane,cohortId});
 for(const key of ['artifactSha','revision','sourceDigest','hardwareDigest','lane','configDigest','runtimeDigest'])req(eq(plan[key],resolved[key]),'Reservation-to-native cohort mismatch '+key);
 req(plan.expectedCohortId===null||plan.expectedCohortId===cohortId,'Reserved exact cohort differs');
 req(resolved.lifecycles.some(r=>eq(r,ref(row))),'Lifecycle not accepted by guard finalization');
 if(lane==='general'){const {ggufFileType,...model}=resolved.model;req(eq(model,descriptor),'Reserved publisher model differs from verified native General descriptor');}
 return {facts:{artifactSha:plan.artifactSha,revision:plan.revision,scope:plan.scope,sourceDigest:plan.sourceDigest,hardwareDigest:plan.hardwareDigest,lane,configDigest:plan.configDigest,runtimeDigest:plan.runtimeDigest,dispatchId:p.automationIdentity,planDigest,cleanup:'confirmed'},cohort:resolved,descriptor};
}
export function resolveDualCleanup(row,_expect,store){return row?.payload?.kind===DUAL_FAILURE?resolveDualFailureCleanup(row,_expect,store):cleanupEvidence(row,store).facts;}
/** Terminal proof references an actual finalized row, not a declaration.
 * This first resolver admits only complete or cutoff-incomplete cohorts with
 * all accepted lifecycles exactly covered by settled reservations. Ineligible,
 * no-child, quarantine and unsupported cases need independently audited adapters. */
export function resolveDualTerminal(row,expect,store){
 if(row?.payload?.kind===DUAL_FAILURE)return resolveDualFailureTerminal(row,expect,store);
 if(row?.payload?.kind===DUAL_EMPTY_CUTOFF)return resolveDualEmptyCutoff(row,expect,store);
 req(expect?.disposition==='complete'||expect?.disposition==='cutoff-incomplete','No verified terminal proof for this disposition');
 const lane=expect.lane;req(row?.kind==='plan'&&row.payload.kind===kinds[lane]?.final&&hex(row.payload.cohortId),'Exact native finalization required');
 const c=resolveRatingCohort({store,lane,cohortId:row.payload.cohortId});
 req(c.finalizations.some(r=>eq(r,ref(row)))&&Array.isArray(expect.settlements)&&expect.settlements.length>=c.lifecycles.length&&expect.settlements.length<=54&&expect.settlements.length>0,'Missing or extra settlements for accepted finalized cohort');
 const used=new Set(),dispatches=new Set(),verifiedSettlements=[];let scope=null,descriptor=null;
 for(const s of expect.settlements){
  req(exact(s,['dispatchId','proof'])&&hex(s.dispatchId)&&!dispatches.has(s.dispatchId),'Repeated or malformed settlement');dispatches.add(s.dispatchId);
  const life=readRef(store,s.proof);
  if(life.payload?.kind===DUAL_FAILURE){
   const f=resolveDualFailureCleanup(life,null,store);
   req(f.dispatchId===s.dispatchId&&['artifactSha','revision','sourceDigest','hardwareDigest','lane','configDigest','runtimeDigest'].every(k=>eq(f[k],c[k])),'Failure settlement outside exact accepted cohort');
   if(scope===null)scope=f.scope;else req(scope===f.scope,'Mixed failure scope');
   verifiedSettlements.push({dispatchId:f.dispatchId,proof:ref(life)});continue;
  }
  const x=cleanupEvidence(life,store);req(x.facts.dispatchId===s.dispatchId&&x.cohort.cohortId===c.cohortId&&x.facts.lane===lane&&!used.has(life.id)&&c.lifecycles.some(r=>eq(r,ref(life))),'Settlement outside exact accepted cohort');
  if(scope===null)scope=x.facts.scope;else req(scope===x.facts.scope,'Mixed exact native scope');
  if(descriptor===null)descriptor=x.descriptor;else req(eq(descriptor,x.descriptor),'Mixed publisher descriptor');
  used.add(life.id);verifiedSettlements.push({dispatchId:x.facts.dispatchId,proof:ref(life)});
 }
 req(used.size===c.lifecycles.length,'Missing accepted finalized lifecycle settlement');
 const disposition=c.complete?'complete':'cutoff-incomplete';req(disposition===expect.disposition,'Declared terminal disposition disagrees with accepted roster');
 return {artifactSha:c.artifactSha,revision:c.revision,scope,sourceDigest:c.sourceDigest,hardwareDigest:c.hardwareDigest,lane,protocol:c.protocol,configDigest:c.configDigest,runtimeDigest:c.runtimeDigest,disposition,cohortId:c.cohortId,measuredCases:c.measuredCases,settlements:verifiedSettlements};
}
/** The selection projection requires code-owned exact automatic decision and
 * static native preflight rows. Legacy or caller-declared eligibility denies.
 * No live integration or no-obligation/failure adapter. */
export const dualArchiveEvidenceVerifiers=Object.freeze({
 selection:resolveDualSelection,
 cleanup:resolveDualCleanup,terminal:resolveDualTerminal
});
