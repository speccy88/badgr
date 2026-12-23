// SPDX-License-Identifier: Apache-2.0
// Private proof for an ordinary quick run. No model acquisition or execution.
import {stableHash} from './store.js';
import {createHash} from 'node:crypto';
import {buildCases,DEFAULT_BUDGET} from './fixtures/suites.js';
import {validSourceProof} from './coverage-finalization.js';
import {hardwareProfile} from './coverage-resume.js';
import {practicalPlan} from './practical-quality.js';
export const QUICK_PROOF='guarded-quick-baseline-v1';
const HEX=/^[a-f0-9]{64}$/, REV=/^[a-f0-9]{40}$/;
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const measured=new Set(['completed','model_failure','model_protocol_failure']);
export function validQuickGuard(life){
 const p=life?.payload,g=p?.memorySafety;
 if(life?.kind!=='plan'||p.kind!=='scheduled-result'||p.scheduled!==true||p.completed!==true||p.failure||g?.breach!==null||g.cleanup?.attempted!==true||g.cleanup?.confirmed!==true||g.killRequested!==false||g.swapoutDelta!==0||!Number.isSafeInteger(g.devicePeakBytes)||g.devicePeakBytes<=0||g.devicePeakBytes>g.ceilingBytes||!Number.isSafeInteger(g.processSamples)||g.processSamples<3||!Number.isSafeInteger(g.minHostAvailableBytes)||g.minHostAvailableBytes<g.hostReserveBytes||!Number.isFinite(g.sampleIntervalMs)||!Number.isFinite(g.sampleTimeoutMs)||!Number.isFinite(g.hostReserveBytes)||!Number.isFinite(g.ceilingBytes))return false;
 return g.kind==='llama.cpp-cuda'?g.strictCudaEvidence?.state==='verified'&&g.residency==='gpu-reported-full'&&g.devicePeakBytes===g.peakGpuProcessBytes&&Number.isFinite(g.minGpuFreeBytes)&&g.minGpuFreeBytes>=g.gpuReserveBytes:g.kind==='llama.cpp-cpu'?g.devicePeakBytes===g.peakRssBytes:g.kind==='llama.cpp-metal'?g.devicePeakBytes===g.peakPhysicalFootprintBytes:false;
}
export function validExecutionProof(m){
 return m&&HEX.test(m.artifactSha256??'')&&REV.test(m.revision??'')&&HEX.test(m.instance??'')&&HEX.test(m.engine?.executable??'')&&typeof m.engine.version==='string'&&m.engine.version.length>0&&Array.isArray(m.engine.libraries)&&m.engine.libraries.length<=32&&m.engine.libraries.every(x=>HEX.test(x.sha256??''))&&m.hardware&&m.launchConfig&&Array.isArray(m.args)&&m.args.length>0&&m.args.length<=256&&m.args.every(x=>typeof x==='string'&&x.length<=4096)&&m.runnerHashes&&Object.entries(m.runnerHashes).length>0&&Object.values(m.runnerHashes).every(v=>HEX.test(v))&&m.actualConfig&&m.actualConfig.contextTokens===m.budget?.context&&m.sandbox?.verified===true&&m.sandbox.adapter==='rootless-podman'&&Number.isFinite(m.sandbox.memoryMiB)&&Number.isFinite(m.sandbox.cpus)&&Number.isInteger(m.sandbox.maxPids)&&/^sha256:[a-f0-9]{64}$/.test(m.sandbox.imageId)&&m.adapter?.framework==='reference'&&m.adapter.frameworkVersion===null&&typeof m.adapter.model==='string'&&typeof m.residency==='string'&&m.residency!=='unknown'&&validSourceProof(m.runnerSourceProof);
}
function sameLink(r,p){return r?.payload?.scheduled===true&&r.payload.artifactId===p.artifactId&&r.payload.scheduleRunId===p.scheduleRunId&&r.payload.automationIdentity===p.automationIdentity}
export function buildQuickProof({execution,run,trialRows}){
 const p=run?.payload;
 if(!validExecutionProof(execution)||run?.kind!=='agent'||p.kind!=='run'||p.level!=='quick'||p.artifactId!=='sha256:'+execution.artifactSha256||!Number.isInteger(p.profileConfig?.seed)||p.profileConfig.study||p.profileConfig.optimization||!eq(p.profileConfig.launchConfig,execution.launchConfig)||!eq({...DEFAULT_BUDGET,...p.profileConfig.budget},execution.budget)||p.profileConfig.runtimeKind!==execution.adapter.kind||p.framework!=='reference'||p.frameworkVersion!==null||!Array.isArray(trialRows)||trialRows.length!==4)throw Error('Incomplete exact quick baseline');
 const cases=buildCases('quick',p.profileConfig.seed),summary=p.summary;
 if(p.requestedCases!==4||p.completedCases!==4||summary?.attempted!==4||summary.measured!==4||summary.timeouts!==0||summary.disabled!==0||summary.cancelled!==0||summary.infrastructureFailures!==0||!eq(p.caseIds,cases.map(c=>c.id)))throw Error('Quick result is incomplete or not canonical');
 const trials=cases.map(c=>{
  const matches=trialRows.filter(r=>r?.payload?.trial?.id===c.id),r=matches[0],t=r?.payload?.trial;
  if(matches.length!==1||r.kind!=='agent'||r.payload.kind!=='trial'||r.payload.level!=='quick'||r.payload.runId!==p.runId||!sameLink(r,p)||t.version!==c.version||t.seed!==c.seed||t.category!==c.category||t.mode!==c.mode||t.adapter!==execution.adapter.kind||t.model!==execution.adapter.model||t.framework!=='reference'||t.frameworkVersion!==null||!eq(t.budget,execution.budget)||!measured.has(t.status)||typeof t.strictSuccess!=='boolean'||(t.status==='completed')!==t.strictSuccess||!Number.isFinite(t.elapsedSeconds)||t.elapsedSeconds<=0||(c.mode==='agent'&&!eq(t.isolation,execution.sandbox)))throw Error('Quick trial proof mismatch');
  // Legacy records with no mission digest are not eligible.
  const caseHash=stableHash(c); // canonical digest separate from the runner's raw JSON digest.
  const expectedRaw=createHash('sha256').update(JSON.stringify(c)).digest('hex');
  if(execution.quickRawHashes?.[c.id]!==expectedRaw||t.caseHash!==expectedRaw)throw Error('Missing exact quick mission evidence');
  return {id:r.id,digest:stableHash(r),caseId:c.id,caseFingerprint:caseHash,strictSuccess:t.strictSuccess,elapsedSeconds:t.elapsedSeconds};
 });
 const n=trials.filter(t=>t.strictSuccess).length,time=trials.reduce((v,t)=>v+t.elapsedSeconds,0);
 if(!Number.isFinite(summary.elapsedSeconds)||!Number.isFinite(summary.correctTasksPerMinute)||n!==summary.strictSuccesses||n/4!==summary.strictSuccessRate||Math.abs(time-summary.elapsedSeconds)>1e-9||Math.abs(60*n/time-summary.correctTasksPerMinute)>1e-9)throw Error('Quick score does not match trials');
 return {kind:'quick-baseline-proof',version:QUICK_PROOF,execution,runId:run.id,runDigest:stableHash(run),trials,strictSuccessRate:n/4,correctTasksPerMinute:60*n/time};
}
export function finalizeQuickProof({proofRow,lifecycle,sourceProof,store}){
 const p=proofRow?.payload,l=lifecycle?.payload;
 if(p?.kind!=='quick-baseline-proof'||p.version!==QUICK_PROOF||!validQuickGuard(lifecycle)||!sameLink(proofRow,l)||!l.reportIds?.includes(proofRow.id)||!l.reportIds.includes(p.runId)||!eq(p.execution.runnerSourceProof,sourceProof)||!validSourceProof(sourceProof)||l.engineEvidence?.version!==p.execution.engine.version||l.memorySafety.residency!==p.execution.residency||!eq(hardwareProfile(l.hardware,p.execution.adapter.kind),p.execution.hardware))throw Error('Baseline finalization proof unavailable');
 const rebuilt=buildQuickProof({execution:p.execution,run:store.get(p.runId),trialRows:p.trials.map(t=>store.get(t.id))});
 for(const [key,value] of Object.entries(rebuilt))if(!eq(value,p[key]))throw Error('Quick proof changed');
 return {kind:'quick-baseline-finalization',version:QUICK_PROOF,proofId:proofRow.id,proofDigest:stableHash(proofRow),lifecycleId:lifecycle.id,lifecycleDigest:stableHash(lifecycle),guardDigest:stableHash(l.memorySafety),sourceProofDigest:stableHash(sourceProof)};
}
/** Read-only planner. Executor must re-collect exact running physical proof after load.
 * No downloading, no retention extension, no automatic reruns on an uncertain history. */
export async function planPracticalFollowup({finalization,store,candidate,owned,retainedUntil,sourceProof,hardware,runtime,launchConfig,cap=6,minimumStrict=.75,minimumCorrectPerMinute=1,remainingMs,now=Date.now(),verifyOwned}){
 try{
  if(!Number.isFinite(minimumStrict)||minimumStrict<0||minimumStrict>1||!Number.isFinite(minimumCorrectPerMinute)||minimumCorrectPerMinute<0)return null;
  const f=finalization?.payload;if(finalization?.kind!=='plan'||f?.kind!=='quick-baseline-finalization'||f.version!==QUICK_PROOF)return null;
  const proofRow=store.get(f.proofId),lifecycle=store.get(f.lifecycleId),p=proofRow?.payload,m=p?.execution;
  if(!eq(finalizeQuickProof({proofRow,lifecycle,sourceProof,store}),Object.fromEntries(Object.entries(f).filter(([k])=>['kind','version','proofId','proofDigest','lifecycleId','lifecycleDigest','guardDigest','sourceProofDigest'].includes(k)))))return null;
  if(!candidate||candidate.installed||candidate.fit?.allowed!==true||candidate.sha256!==m.artifactSha256||candidate.variant?.revision!==m.revision||owned?.sha256!==m.artifactSha256||owned.deletedAt||runtime!==m.adapter.kind||!eq(hardwareProfile(hardware,runtime),m.hardware)||!eq(launchConfig,m.launchConfig)||p.strictSuccessRate<minimumStrict||p.correctTasksPerMinute<minimumCorrectPerMinute)return null;
  const plan=practicalPlan(cap),budget={...m.budget,maxTokens:Math.max(m.budget.maxTokens,768)};
  const minimumMs=plan.length*budget.timeoutMs+60000;
  const expires=retainedUntil===true?Infinity:retainedUntil;
  if(!Number.isFinite(remainingMs)||remainingMs<minimumMs||!(expires>now+minimumMs))return null;
  const guardSettings=guardProfile(lifecycle.payload.memorySafety);
  const identity=stableHash({protocol:'practical-followup-v1',execution:m,baseline:p.runDigest,guardSettings,casePlan:plan,budget});
  // Query all bounded agent trials/runs, failing closed at the cap; ordinary v2
  // and abandoned runs also exclude this artifact, even when exact matching is unknown.
  const prior=store.list({kind:'agent',limit:10000});
  if(!Array.isArray(prior)||prior.length>=10000||prior.some(r=>r.payload?.artifactId==='sha256:'+m.artifactSha256&&(r.payload.level==='practical-heldout-v2'||r.payload.trial?.version==='practical-heldout-v2')))return null;
  const jobs=store.listScheduledAutomation(identity);
  if(!Array.isArray(jobs)||jobs.length!==0||typeof verifyOwned!=='function'||!await verifyOwned(candidate,owned))return null;
  return {identity,baselineFinalizationId:finalization.id,baselineProofId:proofRow.id,artifactSha:m.artifactSha256,revision:m.revision,seed:store.get(p.runId).payload.profileConfig.seed,execution:m,guardSettings,minimumStrict,minimumCorrectPerMinute,cap,budget,budgetMs:Math.min(remainingMs,expires-now),caseIds:plan.map(c=>c.id),requiresPostLoadProof:true};
 }catch{return null}
}

const guardProfile=g=>({kind:g.kind,ceilingBytes:g.ceilingBytes,hostReserveBytes:g.hostReserveBytes,gpuReserveBytes:g.gpuReserveBytes??null,sampleIntervalMs:g.sampleIntervalMs,sampleTimeoutMs:g.sampleTimeoutMs});
// This is a verification primitive only, not authorization to launch. The
// guarded executor needs to have performed independent resource checks.
export function matchesPracticalFollowupExecution(plan,{executionProof,guardSettings}){
 return plan?.requiresPostLoadProof===true&&validExecutionProof(executionProof)&&eq(executionProof,plan.execution)&&eq(guardSettings,plan.guardSettings);
}
