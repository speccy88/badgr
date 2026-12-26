// SPDX-License-Identifier: Apache-2.0
// Read-only next-action proposals. Never opens obligations, starts children,
// appends events, grants cleanup authority or alters existing retention.
import {stableHash} from './store.js';
import {inspectDualObligations,createDualEvent} from './dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers,resolveRatingCohort,resolveDualCleanup,resolveDualTerminal,DUAL_RESERVATION} from './dual-rating-evidence.js';
import {recoverCoverage} from './coverage-resume.js';
import {createDualReservationPayload} from './dual-rating-selection.js';
import {DUAL_FAILURE,DUAL_EMPTY_CUTOFF,createDualEmptyCutoffPayload} from './dual-rating-failure.js';
import {recoverGeneralCohort,loadGeneralCohort} from './general-archive.js';
import {balancedGeneralPlan} from './general-runtime.js';
import {buildAgenticCases} from './agentic-rating.js';
const LANES=['agentic','general'], MAX_BATCH_CASES=27, MAX_ZERO_BATCHES=2, MAX_RESERVATIONS=54;
const req=(ok,m)=>{if(!ok)throw Error(m);},eq=(a,b)=>stableHash(a??null)===stableHash(b??null),ref=r=>({id:r.id,digest:stableHash(r)});
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const roster=lane=>lane==='agentic'?buildAgenticCases().map(c=>c.id):balancedGeneralPlan('canonical-reference-roster').map(c=>c.id);
const planFields=s=>({artifactSha:s.artifactSha,revision:s.revision,scope:s.scope,sourceDigest:s.sourceDigest,hardwareDigest:s.hardwareDigest});
const laneFields=(s,lane)=>({...planFields(s),lane,configDigest:s.lanes[lane].configDigest,runtimeDigest:s.lanes[lane].runtimeDigest});
const read=(store,r)=>{const row=store.get(r.id);req(row?.id===r.id&&eq(ref(row),r),'Changed immutable proof');return row;};
const asResult=(action,reason,extras={})=>({action,reason,measured:false,runtimeStarted:false,...extras});
/** Canonical native roster and bounded window. The selected case count is a
 * scheduling upper bound, not an assertion that inference can finish in time.
 * Actual native guards/deadlines still gate each request. */
export function nextRatingBatch(lane,known,remainingMs){
 req(LANES.includes(lane)&&Array.isArray(known)&&Number.isSafeInteger(remainingMs)&&remainingMs>=0,'Invalid batch inputs');
 const ids=roster(lane);req(ids.length===54&&new Set(ids).size===54&&new Set(known).size===known.length&&known.every(id=>ids.includes(id)),'Unexpected or repeated rating case');
 const missing=ids.filter(id=>!known.includes(id));
 // Preserve the native minimum per-case admission (Agentic 30 s, General
 // request timeout 30 s + 5 s). Reserve 5 s for orchestration finalization.
 const budget=Math.floor(Math.max(0,remainingMs-5000)/(lane==='general'?35000:30000));
 // The exclusive dual runner already admits an exact 1–27 case roster.
 // In a short window, retain the canonical prefix rather than discard every
 // available slot below a full nine-case wave. Ordinary domain waves unchanged.
 const cap=Math.min(MAX_BATCH_CASES,budget,missing.length);
 return missing.slice(0,cap);
}
function uniqueLifecycle(store,dispatchId){
 req(typeof store.listScheduledAutomation==='function','Exact lifecycle index unavailable');
 const rows=store.listScheduledAutomation(dispatchId);req(Array.isArray(rows)&&rows.length<=1,'Ambiguous reserved lifecycle');return rows[0]??null;
}
function receiptRows(store,kind){
 let rows=[];for(let offset=0;offset<1000;offset+=100){const chunk=store.list({kind:'plan',payloadKind:kind,limit:100,offset});req(Array.isArray(chunk)&&chunk.length<=100,'Invalid bounded receipt archive index');rows.push(...chunk);if(chunk.length<100)break;req(offset<900,'Receipt archive bound exceeded');}
 req(new Set(rows.map(r=>r.id)).size===rows.length&&rows.every(r=>r.schema===1&&r.kind==='plan'&&r.payload?.kind===kind),'Malformed or duplicate receipt archive');return rows;
}
function reservationIndex(store){
 const index=new Map();for(const row of receiptRows(store,DUAL_RESERVATION)){const id=row.payload.dispatchId;req(hex(id)&&!index.has(id),'Malformed or duplicate reservation');index.set(id,row);}return index;
}
function failureIndex(store,journaled){
 const index=new Map();for(const row of receiptRows(store,DUAL_FAILURE)){
  const id=row.payload.dispatchId,j=journaled.get(id);req(j&&!index.has(id),'Orphan or duplicate failure receipt');
  if(j.settlement)req(eq(j.settlement.proof,ref(row)),'Failure receipt differs from settled evidence');
  else req(eq(resolveDualCleanup(row,null,store),{...laneFields(j.g.spec,j.lane),dispatchId:id,planDigest:j.start.planDigest,cleanup:'confirmed'}),'Pending failure receipt differs from exact reservation');
  index.set(id,row);
 }return index;
}
function emptyCutoffIndex(store,snap){
 const index=new Map();for(const row of receiptRows(store,DUAL_EMPTY_CUTOFF)){
  const p=row.payload,g=snap.groups.get(p.obligation),key=p.obligation+':'+p.lane,l=g?.lanes?.[p.lane];req(l&&!index.has(key),'Orphan or duplicate empty cutoff receipt');
  if(l.closed)req(eq(l.closed.proof,ref(row)),'Empty cutoff receipt differs from closed evidence');
  else {const terminal={...laneFields(g.spec,p.lane),protocol:g.spec.lanes[p.lane].protocol,disposition:'cutoff-incomplete',cohortId:null,measuredCases:0,settlements:[]};req(eq(p.head,g.head)&&eq(resolveDualTerminal(row,terminal,store),terminal),'Pending empty cutoff proof differs');}
  index.set(key,row);
 }return index;
}
function reservation(index,start){const row=index.get(start.dispatchId);req(row&&stableHash(row.payload.plan)===start.planDigest,'Missing or changed exact reservation');return row.payload.plan;
}
function actualBatch(store,life,lane,p){
 const batch=life.payload.reportIds.map(id=>store.get(id)).filter(r=>r?.payload.kind===(lane==='general'?'general-batch':'coverage-batch'));req(batch.length===1,'Missing exact native batch');
 const b=batch[0].payload,cohortId=lane==='general'?b.cohort.identity:b.cohortId;
 const attempted=lane==='agentic'?b.attemptedCaseIds:b.attempts.map(r=>read(store,r).payload.trial.caseId),measured=lane==='agentic'?b.trialRefs.map(r=>r.caseId):b.attempts.map(r=>read(store,r).payload.trial).filter(t=>t.status==='ok').map(t=>t.caseId);
 req(Array.isArray(p.batchCaseIds)&&p.batchCaseIds.length>0&&p.batchCaseIds.length<=27&&(lane==='agentic'?eq(b.plannedCaseIds,p.batchCaseIds)&&attempted.every(id=>p.batchCaseIds.includes(id)):eq(attempted,p.batchCaseIds.slice(0,attempted.length)))&&new Set(attempted).size===attempted.length&&new Set(measured).size===measured.length&&measured.every(id=>attempted.includes(id)),'Actual native batch differs from reserved roster');
 return {cohortId,measured};
}
/** Independently derives row IDs and accepted case IDs, never Quality/score
 * cutoffs. Every finalized lifecycle must be linked to the journal once. */
function laneProgress(store,g,lane,index){
 const l=g.lanes[lane],s=g.spec;const all=roster(lane);req(all.length===54&&new Set(all).size===54,'Invalid canonical roster');
 if(!l.settled.length)return {known:[],cohort:null,terminalProof:null,zeroBatches:0,guardFailed:false};
 let cohort=null,known=[],zeroBatches=0,finalization=null,failureProof=null,guardFailed=false;const lives=[];
 for(let i=0;i<l.settled.length;i++){
  const settlement=l.settled[i],start=l.starts[i];req(!guardFailed&&start?.dispatchId===settlement.dispatchId,'Out-of-order or post-quarantine settlement');
  // The fresh journal replay above already independently validates every
  // settlement through resolveDualCleanup. Here check its exact roster.
  const life=read(store,settlement.proof),p=reservation(index,start);
  req(p.batchOrdinal===i+1&&p.expectedCohortId===cohort&&Array.isArray(p.batchCaseIds)&&p.batchCaseIds.length>0&&p.batchCaseIds.length<=27&&eq(p.batchCaseIds,all.filter(id=>!known.includes(id)).slice(0,p.batchCaseIds.length)),'Reserved batch no longer matches exact missing roster');
  if(life.payload.kind===DUAL_FAILURE){failureProof=ref(life);guardFailed||=life.payload.witness.path==='guard-failure-cleaned-child';zeroBatches++;continue;}
  req(!guardFailed,'Native observation after terminal guard failure');lives.push(life.id);
  const {cohortId:c,measured}=actualBatch(store,life,lane,p);req(hex(c)&&(cohort===null||cohort===c)&&measured.every(id=>!known.includes(id)),'Mixed cohort or repeated measurement');cohort=c;
  known.push(...measured);zeroBatches=measured.length?0:zeroBatches+1;
 }
 if(!cohort){req(failureProof&&known.length===0,'Missing exact settled cohort');const terminal={...laneFields(s,lane),protocol:s.lanes[lane].protocol,disposition:guardFailed?'quarantined':'cutoff-incomplete',cohortId:null,measuredCases:0,settlements:l.settled};return {known,cohort,terminalProof:failureProof,terminal,zeroBatches,guardFailed};}
 const resolved=resolveRatingCohort({store,lane,cohortId:cohort});
 req(known.length===resolved.measuredCases&&resolved.lifecycles.length===lives.length&&eq(resolved.lifecycles.map(r=>r.id).sort(),lives.slice().sort()),'Unjournaled accepted observation');
 const f=resolved.finalizations.map(r=>read(store,r)).filter(r=>r.payload.lifecycleId===lives.at(-1));req(f.length===1,'Missing exact finalization');finalization=ref(f[0]);
 // Guard against rejected/unfinalized agentic history. General recovery already
 // quarantines any unfinalized returned answer. No automatic replay.
 if(lane==='agentic'){
  const manifest=store.get(store.get(finalization.id).payload.batchId).payload.manifest;
  const history=recoverCoverage({store,identity:{cohortId:cohort,manifest}});
  req(history.rejected.length===0&&eq([...history.known.keys()].sort(),known.slice().sort()),'Unresolved Agentic history');
 }else{const history=recoverGeneralCohort({store,cohort:loadGeneralCohort({store,cohortId:cohort})});req(eq(history.observed.map(t=>t.caseId).sort(),known.slice().sort()),'Unresolved General history');}
 const terminal={...laneFields(s,lane),protocol:s.lanes[lane].protocol,disposition:resolved.complete?'complete':guardFailed?'quarantined':'cutoff-incomplete',cohortId:cohort,measuredCases:known.length,settlements:l.settled};
 return {known,cohort,terminalProof:guardFailed?failureProof:finalization,terminal,zeroBatches,guardFailed};
}
/** Replay the actual journal with code-owned archive verifier. No externally
 * asserted eligibility, cleanup, terminal or score is accepted. The reservation
 * payload and event are sealed read-only; future dispatcher must append both
 * under locks, then re-read exact archive and live guards before starting. */
export function planDualRatingNext({store,heads,now,remainingMs}={}){
 try{
  req(Number.isSafeInteger(now)&&now>=0&&Number.isSafeInteger(remainingMs)&&remainingMs>=0,'Invalid scheduling window');
  const snap=inspectDualObligations({store,heads,verify:dualArchiveEvidenceVerifiers});req(!snap.unknown,'Obligation journal ambiguous: '+snap.reason);
  const index=reservationIndex(store),journaled=new Map();
  for(const [obligation,g] of snap.groups)for(const lane of LANES)for(const start of g.lanes[lane].starts){req(!journaled.has(start.dispatchId),'Duplicate journal dispatch');journaled.set(start.dispatchId,{g,obligation,lane,start,settlement:g.lanes[lane].settled.find(x=>x.dispatchId===start.dispatchId)??null});}
  req(index.size===journaled.size&&[...journaled].every(([id,j])=>index.has(id)&&stableHash(index.get(id).payload.plan)===j.start.planDigest),'Orphan or missing reservation receipt');
  const failures=failureIndex(store,journaled),cutoffs=emptyCutoffIndex(store,snap);
  const active=[...snap.groups].filter(([,g])=>!g.closed);if(!active.length)return asResult('idle','no-active-obligation');req(active.length===1,'Multiple active obligations');
  const [obligation,g]=active[0],s=g.spec;req(now>=g.at,'Clock moved before latest obligation event');
  const pending=LANES.flatMap(lane=>g.lanes[lane].starts.slice(g.lanes[lane].settled.length).map(start=>({lane,start})));req(pending.length<=1,'Concurrent pending dispatches');
  if(pending.length){const {lane,start}=pending[0],failure=failures.get(start.dispatchId),life=uniqueLifecycle(store,start.dispatchId),proof=failure??life;if(!proof)return asResult('hold','awaiting-exact-lifecycle',{obligation,lane});
   const facts=resolveDualCleanup(proof,null,store);req(eq(facts,{...laneFields(s,lane),dispatchId:start.dispatchId,planDigest:start.planDigest,cleanup:'confirmed'}),'Pending cleanup scope differs');
   const p=reservation(index,start),prior=[],cohorts=new Set();for(const x of g.lanes[lane].settled){const old=g.lanes[lane].starts.find(y=>y.dispatchId===x.dispatchId),row=read(store,x.proof);if(row.payload.kind===DUAL_FAILURE)continue;const xbatch=actualBatch(store,row,lane,reservation(index,old));prior.push(...xbatch.measured);cohorts.add(xbatch.cohortId);}
   req(cohorts.size<=1&&p.expectedCohortId===([...cohorts][0]??null)&&new Set(prior).size===prior.length&&p.batchOrdinal===g.lanes[lane].starts.length&&eq(p.batchCaseIds,roster(lane).filter(id=>!prior.includes(id)).slice(0,p.batchCaseIds.length)),'Pending reserved roster differs');
   if(!failure){const actual=actualBatch(store,life,lane,p);req(actual.measured.every(id=>!prior.includes(id)),'Pending repeated measurement');}
   return asResult('settle',failure?'verified-scoreless-cleanup':'guarded-finalized-lifecycle',{obligation,lane,event:createDualEvent(snap,obligation,'settle',{lane,dispatchId:start.dispatchId,proof:ref(proof)},now)});
  }
  // An already archived exact cutoff receipt binds the current journal head.
  // Close it first, rather than making it stale with an unrelated event.
  for(const lane of LANES){const row=cutoffs.get(obligation+':'+lane);if(!row||g.lanes[lane].closed)continue;req(now>=row.payload.at&&now>=s.expiresAt,'Clock before exact cutoff receipt');return asResult('close','exact-empty-cutoff',{obligation,lane,event:createDualEvent(snap,obligation,'close',{lane,disposition:'cutoff-incomplete',cohortId:null,measuredCases:0,proof:ref(row)},now)});}
  const progress=Object.fromEntries(LANES.filter(l=>!g.lanes[l].closed).map(l=>[l,laneProgress(store,g,l,index)]));
  for(const lane of Object.keys(progress)){const p=progress[lane];if(p.terminalProof&&(p.known.length===54||p.guardFailed||now>=s.expiresAt)){req(eq(resolveDualTerminal(read(store,p.terminalProof),p.terminal,store),p.terminal),'Independent terminal proof differs');return asResult('close',p.known.length===54?'exact-complete':p.guardFailed?'exact-scoreless-guard-quarantine':'exact-cutoff-incomplete',{obligation,lane,event:createDualEvent(snap,obligation,'close',{lane,disposition:p.terminal.disposition,cohortId:p.cohort,measuredCases:p.known.length,proof:p.terminalProof},now)});}}
  if(now>=s.expiresAt){
   for(const lane of Object.keys(progress)){if(g.lanes[lane].starts.length)continue;return asResult('record-empty-cutoff','exact-untouched-lane-cutoff',{obligation,lane,receipt:createDualEmptyCutoffPayload({store,heads,obligation,lane,now})});}
   return asResult('hold','cutoff-without-independent-terminal-proof',{obligation});
  }
  if(LANES.some(l=>g.lanes[l].settled.some(x=>failures.get(x.dispatchId)?.payload.witness.path==='guard-failure-cleaned-child')))return asResult('hold','guard-failure-no-further-artifact-starts',{obligation});
  const budget=Math.min(remainingMs,s.expiresAt-now);
  // Alternate by least completed reservations, then stable lane order.
  // Score and model quality do not participate in scheduling missing cases.
  const candidates=Object.keys(progress).filter(l=>g.lanes[l].starts.length<MAX_RESERVATIONS&&progress[l].zeroBatches<MAX_ZERO_BATCHES).sort((a,b)=>g.lanes[a].starts.length-g.lanes[b].starts.length||LANES.indexOf(a)-LANES.indexOf(b));
  for(const lane of candidates){const p=progress[lane],batchOrdinal=g.lanes[lane].starts.length+1,expectedCohortId=p.cohort;let batchCaseIds=nextRatingBatch(lane,p.known,budget);if(batchOrdinal===2&&expectedCohortId===null){const prior=reservation(index,g.lanes[lane].starts[0]).batchCaseIds;if(batchCaseIds.length<prior.length||!eq(batchCaseIds.slice(0,prior.length),prior))continue;batchCaseIds=prior;}if(batchCaseIds.length){const dispatchId=stableHash({kind:'dual-rating-dispatch-v1',obligation,previous:g.head,lane,batchOrdinal,batchCaseIds,expectedCohortId});const reservation=createDualReservationPayload({store,selection:read(store,s.selection),dispatchId,lane,batchOrdinal,batchCaseIds,expectedCohortId,...(batchOrdinal===2&&expectedCohortId===null?{retryContext:{heads,obligation,now}}:{})});const event=createDualEvent(snap,obligation,'reserve',{lane,dispatchId,planDigest:stableHash(reservation.plan)},now);return asResult('reserve','next-missing-native-batch',{obligation,lane,batchOrdinal,batchCaseIds,expectedCohortId,dispatchId,...laneFields(s,lane),remainingMs:budget,reservation,event});}}
  return asResult('hold',candidates.length?'insufficient-bounded-window':'bounded-zero-progress-or-reservation-limit',{obligation});
 }catch(e){return asResult('hold','unverified-evidence',{detail:String(e.message).slice(0,180)});}
}
