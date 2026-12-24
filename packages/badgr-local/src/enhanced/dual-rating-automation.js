// SPDX-License-Identifier: Apache-2.0
// Default-off natural automation orchestration. No model acquisition or unlink.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {acquireLock,atomicPrivateJson,envelope,stableHash} from './store.js';
import {createDualAutomaticDecision,collectDualStaticNativePlan,collectDualOwnedLocalProof,createDualSelectionPayload,resolveDualSelection,dualModelAlias,agenticLaunchConfig} from './dual-rating-selection.js';
import {inspectDualObligations,createDualOpen,nextDualHeads,DUAL_EVENT} from './dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers,DUAL_RESERVATION} from './dual-rating-evidence.js';
import {DUAL_FAILURE,DUAL_EMPTY_CUTOFF} from './dual-rating-failure.js';
import {planDualRatingNext} from './dual-rating-plan.js';
import {verifyRunnerSource} from './coverage-finalization.js';
import {hardwareProfile} from './coverage-resume.js';
import {metadataIdentity} from './file-identity.js';
import {quarantineIdleState} from './domain-quarantine-evidence.js';
import {domainReacquisitionBlocks} from './domain-reacquisition.js';
import {inspectCompletionOrphan} from './coverage-completion-hold.js';
import {guardedCompletionProof} from './owned-cache-eviction.js';
import {freshDualMutationVeto} from './dual-rating-retention.js';
const GIB=2**30,MIB=2**20,PRELAUNCH_MS=180000,LANE_WINDOW=3600000;
const req=(v,m)=>{if(!v)throw Error(m);},eq=(a,b)=>stableHash(a??null)===stableHash(b??null),ref=r=>({id:r.id,digest:stableHash(r)});
const heads=s=>Object.hasOwn(s,'dualRatingHeads')?s.dualRatingHeads:{};
/** Archive-first crash may leave categorical evidence without state heads.
 * Inspect before any legacy promotion/dispatch even after opt-out. */
export function hasDualAutomationEvidence(state,store){
 if(Object.hasOwn(state,'dualRatingHeads'))return true;
 return [DUAL_EVENT,DUAL_RESERVATION,DUAL_FAILURE,DUAL_EMPTY_CUTOFF].some(payloadKind=>{
  const rows=store.list({kind:'plan',payloadKind,limit:1});
  req(Array.isArray(rows)&&rows.length<=1,'Dual archive presence query unavailable');return rows.length>0;
 });
}
const statePath=home=>path.join(home,'automation-state.json');
function readRef(store,r){const row=store.get(r?.id);req(row&&eq(ref(row),r),'Immutable dual archive reference changed');return row;}
function lock(home){const l=JSON.parse(fs.readFileSync(path.join(home,'run.lock'),'utf8'));req(l.pid===process.pid&&l.host===os.hostname()&&typeof l.token==='string','Current process lock required');return l;}
function current(home,state){lock(home);const file=statePath(home),st=fs.lstatSync(file);req(st.isFile()&&!st.isSymbolicLink()&&st.size<=64*MIB&&eq(JSON.parse(fs.readFileSync(file,'utf8')),state),'Durable dual automation state differs');}
function locked(home,state,fn){current(home,state);const release=acquireLock(path.join(home,'schedule'));try{return fn(release);}catch(e){release();throw e;}}
async function underBoth(home,state,fn){const release=locked(home,state,r=>r);try{return await fn();}finally{release();}}
function authorizedCutoff(home,settings,at){
 const file=path.join(home,'automation-settings.json'),st=fs.lstatSync(file);
 req(st.isFile()&&!st.isSymbolicLink()&&st.size<=MIB,'Private dual authorization settings unavailable');
 const durable=JSON.parse(fs.readFileSync(file,'utf8'));
 req(durable.dualRatings===true&&durable.dualRatingCutoffAt===settings.dualRatingCutoffAt&&(durable.dualRatingHours??48)===settings.dualRatingHours&&Number.isSafeInteger(durable.dualRatingCutoffAt)&&durable.dualRatingCutoffAt>at,'Exact current explicit dual authorization unavailable');
 return durable.dualRatingCutoffAt;
}
function archive(store,payload,kind='plan'){const r=envelope(kind,payload);store.add(r);return r;}
function appendEvent(home,state,store,event){current(home,state);lock(path.join(home,'schedule'));const row=envelope('plan',event),next=nextDualHeads({store,heads:heads(state),verify:dualArchiveEvidenceVerifiers,row});store.add(row);state.dualRatingHeads=next;atomicPrivateJson(statePath(home),state);return row;}
function safeIdle(state,store,sha){const old=inspectCompletionOrphan(state,store),b=domainReacquisitionBlocks(state,store);return quarantineIdleState(state)&&!state.stagedStudy?.active&&!state.coverageCompletion?.active&&old.status==='none'&&!b.unknown&&!b.globalUnsettled&&!b.retirementUnsettled&&!b.blocked.has(sha);}
const active=(state,store)=>{const s=inspectDualObligations({store,heads:heads(state),verify:dualArchiveEvidenceVerifiers});req(!s.unknown,'Ambiguous dual obligation');return [...s.groups].find(([,g])=>!g.closed)??null;};
const status=(action,reason,more={})=>({schema:1,action,reason,...more});
/** Natural ordinary completion only. The caller has already validated the
 * ordinary benchmark and owns the actual selected queue/choice. Failed
 * admission never creates an obligation or a score. */
export async function openNaturalDualRating({home,state,store,settings,preview,ordered,candidate,choice,ordinaryLifecycleId,sandboxImage,now=Date.now,remainingMs,signal,collectNative=collectDualStaticNativePlan,collectLocal=collectDualOwnedLocalProof,verifySource=verifyRunnerSource}={}){
 if(settings.dualRatings!==true||!Number.isSafeInteger(settings.dualRatingCutoffAt)||settings.dualRatingCutoffAt<=now()+PRELAUNCH_MS||candidate?.installed||!sandboxImage||signal?.aborted||remainingMs()<PRELAUNCH_MS)return status('skipped','dual-admission-not-enabled-or-insufficient-window');
 try{return await underBoth(home,state,async()=>{
  authorizedCutoff(home,settings,now());const typed=await import('./dual-rating-dispatch.js');req(typeof typed.validateDualWorkflow==='function','Typed guarded scheduler unavailable');
  const sha=candidate.sha256;req(guardedCompletionProof(store.get(ordinaryLifecycleId),store,{artifactSha:sha,automationIdentity:choice.key,benchmarkMode:'agent'}),'Exact ordinary guarded completion unavailable');if(active(state,store)||planDualRatingNext({store,heads:heads(state),now:now(),remainingMs:0}).action!=='idle'||!safeIdle(state,store,sha))return status('skipped','dual-or-existing-work-active');
  const own=state.owned[sha];req(own&&!own.deletedAt&&!['intent','uncertain'].includes(own.cacheEviction?.phase),'No exact already-owned natural candidate');
  const hardwareRow=archive(store,preview.hardware,'hardware'),decision=archive(store,createDualAutomaticDecision({store,preview,ordered,candidate,choice,hardwareRow}));
  const sourceProof=await verifySource({signal}),binary=await fs.promises.realpath(settings.binary),alias=dualModelAlias(candidate.variant),managed=path.join(home,'managed-models');
  const native=archive(store,await collectNative({store,hardwareRow,binary,sourceProof,sandboxImage,alias,signal})),local=archive(store,await collectLocal({store,decision,managed,owned:own,signal}));
  const selection=archive(store,createDualSelectionPayload({store,decision,native,local})),{eligible,...spec}=resolveDualSelection(selection,null,store);
  req(eligible&&remainingMs()>0&&!signal?.aborted&&safeIdle(state,store,sha)&&!active(state,store),'Current exact natural admission changed');
  const at=now(),event=createDualOpen({...spec,selection:ref(selection),expiresAt:Math.min(at+settings.dualRatingHours*3600000,authorizedCutoff(home,settings,at))},at);
  appendEvent(home,state,store,event);return status('opened','exact-natural-owned-obligation',{obligation:event.obligation,artifactSha:sha,expiresAt:event.spec.expiresAt});
 });}catch(e){return status('deferred',String(e.message).slice(0,180));}
}
/** Build only the exact code-owned reserved native contract. No user config
 * or ordinary fallback. Current settings may tighten but never expand limits. */
export function dualWorkflowConfig({home,settings,proposal,group,store,state,now,remainingMs}){
 const p=proposal.reservation.plan,selection=readRef(store,group.spec.selection),decision=readRef(store,selection.payload.decision),native=readRef(store,selection.payload.native),own=state.owned[p.artifactSha];
 req(proposal.action==='reserve'&&settings.dualRatings===true&&settings.mode==='automatic'&&settings.benchmarkMode==='agent'&&settings.ssdMode==='off'&&own&&!own.deletedAt&&own.sha256===p.artifactSha&&safeIdle(state,store,p.artifactSha),'Exclusive current dual opportunity unavailable');
 const cap=Math.floor(Math.min(8,settings.maxMemoryGiB,decision.payload.settings.maxMemoryGiB)*GIB),modelCap=Math.floor(Math.min(settings.maxModelGiB,decision.payload.settings.maxModelGiB)*GIB),margin=Math.floor(Math.max(settings.cudaLoadMarginMiB,decision.payload.settings.cudaLoadMarginMiB)*MIB);
 const budget=Math.floor(Math.min(LANE_WINDOW,remainingMs,group.spec.expiresAt-now,settings.dualRatingCutoffAt-now,settings.maxJobMinutes>0?settings.maxJobMinutes*60000:LANE_WINDOW));
 req(own.size<=modelCap&&own.size<=cap&&budget>=PRELAUNCH_MS+proposal.batchCaseIds.length*(proposal.lane==='general'?35000:30000)+5000,'Current model or runtime budget cannot admit exact roster');
 const general=proposal.lane==='general',alias=native.payload.alias.replace(/ \(text-only decoder\)$/,'');
 return {enabled:true,dualRating:{schema:1,obligation:proposal.obligation,dispatchId:proposal.dispatchId},automationIdentity:proposal.dispatchId,profile:{id:'dual-'+proposal.dispatchId},benchmarkMode:general?'general-intelligence':'agent',fitPolicy:'safe-fit',modelRoots:[path.join(home,'managed-models')],...(general?{}:{sandboxImage:native.payload.sandbox.imageId}),candidates:[{id:p.catalogReference.variantId,sha256:p.artifactSha,revision:p.revision,modelPath:own.file,modelName:alias,backend:{kind:'llama.cpp-cuda',binary:settings.binary,config:agenticLaunchConfig()},...(general?{generalModel:p.catalogReference}:{})}],benchmark:{contextTokens:4096,maxTokens:general?256:768,seed:general?47381:42,taskTimeoutMs:60000,requestTimeoutMs:30000},...(general?{generalIntelligence:{batchId:proposal.dispatchId,batchCap:proposal.batchCaseIds.length,...(p.expectedCohortId?{expectedCohortId:p.expectedCohortId}:{})}}:{}),stabilization:{stableMs:settings.stabilizationSeconds*1000,maxWaitMs:settings.stabilizationWaitSeconds*1000,intervalMs:1000},limits:{maxCandidates:1,maxRuntimeMs:budget,maxJobMs:budget,maxModelBytes:modelCap,maxMemoryBytes:cap,cudaLoadMarginBytes:margin}};
}
/** Process archive-only settlements/closure, then at most one fair native
 * batch. Any reserved crash/unknown lifecycle stays held, never replayed.
 * Caller owns the automation lock; schedule lock released only during the
 * typed native runner which reacquires it and checks exact durable state. */
export async function advanceNaturalDualRating({home,state,store,settings,hardware,now=Date.now,remainingMs,signal,execute,verifySource=verifyRunnerSource,collectLocal=collectDualOwnedLocalProof,canDispatch=async()=>true}={}){
 let attempted=false,details=[];
 try{
  for(let i=0;i<10;i++){
   const step=await underBoth(home,state,async()=>{
    const at=now(),budget=Math.max(0,Math.floor(Math.min(remainingMs(),LANE_WINDOW,settings.dualRatingCutoffAt-at,settings.maxJobMinutes>0?settings.maxJobMinutes*60000:LANE_WINDOW)-PRELAUNCH_MS));
    const p=planDualRatingNext({store,heads:heads(state),now:at,remainingMs:budget});
    if(p.action==='settle'||p.action==='close'){appendEvent(home,state,store,p.event);details.push(status(p.action,p.reason,{lane:p.lane,...(p.action==='close'?{disposition:p.event.disposition,measuredCases:p.event.measuredCases}:{})}));return {again:true};}
    if(p.action==='record-empty-cutoff'){archive(store,p.receipt);return {again:true};}
    if(p.action!=='reserve'||attempted||settings.dualRatings!==true||settings.dualRatingCutoffAt<=at||signal?.aborted)return {result:status(p.action==='reserve'?'held':p.action,p.action==='reserve'?'dispatch-deferred':p.reason,{active:p.action!=='idle',attempted,details,ordinaryMayContinue:!attempted&&['insufficient-bounded-window','bounded-zero-progress-or-reservation-limit','guard-failure-no-further-artifact-starts'].includes(p.reason)})};
    authorizedCutoff(home,settings,at);const a=active(state,store),g=a?.[1];req(g&&a[0]===p.obligation&&safeIdle(state,store,p.artifactSha)&&await canDispatch(),'Current dual or legacy resource admission unavailable');
    req(stableHash(hardwareProfile(hardware,'llama.cpp-cuda'))===g.spec.hardwareDigest&&hardware.source==='detected','Current exact hardware differs');
    const source=await verifySource({signal});req(stableHash(source)===g.spec.sourceDigest,'Current exact source differs');
    const selection=readRef(store,g.spec.selection),decision=readRef(store,selection.payload.decision),local=readRef(store,selection.payload.local),owned=state.owned[p.artifactSha];
    req(eq(await collectLocal({store,decision,managed:path.join(home,'managed-models'),owned,signal}),local.payload),'Current exact owned artifact proof differs');
    // Require the reviewed typed module before persisting a reservation. The
    // independent test seam is internal only, not a config/CLI capability.
    const typed=await import('./dual-rating-dispatch.js');req(typeof typed.validateDualWorkflow==='function','Typed guarded scheduler unavailable');
    const binary=await fs.promises.realpath(settings.binary);req(binary===settings.binary,'Native binary must use exact canonical path');
    const config=dualWorkflowConfig({home,settings,proposal:p,group:g,store,state,now:now(),remainingMs:remainingMs()});
    authorizedCutoff(home,settings,now());req(!signal?.aborted&&now()<g.spec.expiresAt&&eq(planDualRatingNext({store,heads:heads(state),now:at,remainingMs:budget}),p),'Exact dispatch proposal changed');
    archive(store,p.reservation);appendEvent(home,state,store,p.event);return {config,p};
   });
   if(step.again)continue;
   if(step.result)return step.result;
   attempted=true;
   try{await execute({home,store,config:step.config,signal,dryRun:false,now});}catch{/* no invented cleanup or retry */}
   details.push(status('reservation-handed-off','typed-native-reservation',{lane:step.p.lane,dispatchId:step.p.dispatchId,runtimeStarted:null,measured:false}));
   // Independently inspect archive, even when runner returned failure.
  }
  return status('hold','bounded-journal-progress-limit',{active:true,attempted,details});
 }catch(e){return status('hold',String(e.message).slice(0,180),{active:true,attempted,details});}
}

/** A closed obligation removes only its dual veto. Ordinary retention still
 * requires the independently verified original completed ordinary run,
 * same current workload scope and durable ownership; no dual score is used. */
export function closedDualOrdinaryEvidence({store,state,artifactSha,scope}={}){
 try{
  if(freshDualMutationVeto({store,state,artifactSha,operation:'terminal-research-retention'}).veto)return null;
  const snap=inspectDualObligations({store,heads:heads(state),verify:dualArchiveEvidenceVerifiers});if(snap.unknown)return null;
  const matches=[...snap.groups.values()].filter(g=>g.closed&&g.spec.artifactSha===artifactSha);
  for(const g of matches){
   const selection=readRef(store,g.spec.selection),decision=readRef(store,selection.payload.decision),d=decision.payload;
   if(d.ordinaryScope!==scope||d.choiceScope!==scope||d.settings.researchMode!=='off')continue;
   const prior=state.attempts[d.choiceKey],own=state.owned[artifactSha],local=readRef(store,selection.payload.local),native=readRef(store,selection.payload.native);
   if(!own||own.deletedAt||stableHash(metadataIdentity(own))!==local.payload.ownedIdentityDigest||prior?.status!=='completed'||prior.sha256!==artifactSha||prior.scope!==scope||!native)continue;
   const rows=store.listScheduledAutomation(d.choiceKey).filter(r=>r.payload.completed===true);if(rows.length!==1||!prior.archiveIds?.includes(rows[0].id))continue;
   const proof=guardedCompletionProof(rows[0],store,{artifactSha,automationIdentity:d.choiceKey,benchmarkMode:'agent'});if(proof)return {...proof,choiceKey:d.choiceKey,obligationHead:g.head};
  }return null;
 }catch{return null;}
}
