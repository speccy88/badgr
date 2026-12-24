// SPDX-License-Identifier: Apache-2.0
// Audited scheduler interface preview only. No production callers, filesystem,
// locks, child processes, network, state mutations or executable configuration.
import {envelope,stableHash} from './store.js';
import {createDualAutomaticDecision,createDualSelectionPayload,resolveDualSelection} from './dual-rating-selection.js';
import {createDualOpen,nextDualHeads} from './dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers,assertDualPostLoadIdentity} from './dual-rating-evidence.js';
import {planDualRatingNext} from './dual-rating-plan.js';
const MAX_HORIZON=48*60*60*1000;
const req=(ok,m)=>{if(!ok)throw Error(m);},eq=(a,b)=>stableHash(a??null)===stableHash(b??null),ref=r=>({id:r.id,digest:stableHash(r)});
const result=(action,extra={})=>({schema:1,kind:'dual-rating-hook-preview-v1',dryRun:true,action,measured:false,runtimeStarted:false,archiveMutation:false,retentionMutation:false,...extra});
// Explicit read methods only. No add, delete, external callbacks, fs or raw DB.
function readView(store){const view={};for(const k of ['get','list','listScheduledAutomation','listCoverageFinalizations','listCoverageBatches','findCoverageLifecycle'])if(typeof store?.[k]==='function')view[k]=store[k].bind(store);req(view.get&&view.list,'Exact archive reader required');return Object.freeze(view);}
function verifiedRow(store,r){req(r&&typeof r.id==='string'&&typeof r.digest==='string','Exact archive row reference required');const row=store.get(r.id);req(row?.id===r.id&&eq(ref(row),r),'Missing or changed exact archive row');return row;}
/** Simulation of the natural-loop capture after normal skip/backoff checks.
 * Refuses manual/forced selections via the actual selector. Receipt is not
 * archived here and confers no permission to acquire or dispatch. */
export function previewDualDecision(input={}){
 try{const payload=createDualAutomaticDecision({...input,store:readView(input.store)});return result('decision-receipt',{proposedPayload:payload,digest:stableHash(payload)});}catch{return result('hold',{reason:'natural-selection-proof-unavailable'});}
}
/** Simulation of post-acquisition archival join using existing receipts only.
 * Actual collectors (file checksum/Podman/native/source) aren't invoked here. */
export function previewDualSelection({store,decision,native,local}={}){
 try{const view=readView(store),payload=createDualSelectionPayload({store:view,decision:verifiedRow(view,decision),native:verifiedRow(view,native),local:verifiedRow(view,local)});return result('selection-receipt',{proposedPayload:payload,digest:stableHash(payload)});}catch{return result('hold',{reason:'exact-local-native-selection-proof-unavailable'});}
}
function checkedEvent({store,heads,event}){
 // Deterministic non-persisted row: demonstrate the real journal transition
 // validation but never return a fabricated archive ID/head or append it.
 const row=envelope('plan',event,{id:'preview-'+stableHash(event),at:new Date(event.at).toISOString()});
 req(!store.get(row.id),'Preview ID collided with archive');nextDualHeads({store,heads,verify:dualArchiveEvidenceVerifiers,row});return structuredClone(event);
}
/** Pending live scheduler integration: return only exact proposed archive
 * payloads and a human-readable lane contract, never executable config. */
export function previewDualSchedulerHook({store,heads,now,remainingMs,selection,expiresAt}={}){
 try{
  const view=readView(store),p=planDualRatingNext({store:view,heads,now,remainingMs});
  if(p.action==='idle'&&selection!==undefined){
   req(Number.isSafeInteger(expiresAt)&&expiresAt>now&&expiresAt-now<=MAX_HORIZON,'Invalid bounded obligation horizon');
   const row=verifiedRow(view,selection),{eligible,...spec}=resolveDualSelection(row,null,view);req(eligible===true,'Independent eligibility required');
   const event=createDualOpen({...spec,selection:ref(row),expiresAt},now);
   return result('open',{proposedPayloads:[checkedEvent({store:view,heads,event})],reason:'validated-obligation-opening'});
  }
  req(selection===undefined&&expiresAt===undefined,'Existing obligation cannot be replaced by a new selection');
  if(p.action==='reserve'){
   const event=checkedEvent({store:view,heads,event:p.event});req(event.planDigest===stableHash(p.reservation.plan),'Reservation/event digest differs');
   return result('reserve',{reason:p.reason,proposedPayloads:[structuredClone(p.reservation),event],lane:p.lane,dispatchId:p.dispatchId,contract:{benchmarkMode:p.lane==='general'?'general-intelligence':'agentic-reference-only',contextTokens:4096,parallel:1,gpuLayers:10000,cacheTypeK:'f16',cacheTypeV:'f16',batchSize:256,microbatchSize:256,batchOrdinal:p.batchOrdinal,batchCaseIds:[...p.batchCaseIds],expectedCohortId:p.expectedCohortId,sourceDigest:p.sourceDigest,hardwareDigest:p.hardwareDigest,runtimeDigest:p.runtimeDigest,configDigest:p.configDigest,studyWindowMs:p.remainingMs,requiresDedicatedLane:p.lane==='agentic',requiresPostLoadIdentity:true}});
  }
  if(p.action==='record-empty-cutoff')return result(p.action,{reason:p.reason,lane:p.lane,proposedPayloads:[structuredClone(p.receipt)]});
  if(p.action==='settle'||p.action==='close')return result(p.action,{reason:p.reason,lane:p.lane,proposedPayloads:[checkedEvent({store:view,heads,event:p.event})]});
  return result(p.action,{reason:p.reason,proposedPayloads:[]});
 }catch{return result('hold',{reason:'exact-scheduler-hook-proof-unavailable',proposedPayloads:[]});}
}
/** Synthetic/post-load archival verification only. Does not own a child and
 * cannot be treated as authorization to infer; it tests the precise call site
 * that a future guarded native executor must use before its first request. */
export function previewDualPostLoad({store,dispatchId,cohort,sourceProof}={}){
 try{const evidence=assertDualPostLoadIdentity({store:readView(store),dispatchId,cohort,sourceProof});return result('postload-proof',{evidence});}catch{return result('hold',{reason:'actual-postload-identity-unavailable'});}
}
