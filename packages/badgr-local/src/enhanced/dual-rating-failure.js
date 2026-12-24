// SPDX-License-Identifier: Apache-2.0
// Read-only exact premeasurement/no-child failure receipts and cutoff proof.
// These are proposed code-owned scheduler hooks, not live scheduling/deletion.
import {stableHash} from './store.js';
import {validSourceProof} from './coverage-finalization.js';
import {hardwareProfile} from './coverage-resume.js';
import {resolveDualReservation,resolveDualCleanup,resolveRatingCohort,DUAL_RESERVATION,dualArchiveEvidenceVerifiers} from './dual-rating-evidence.js';
import {inspectDualObligations,DUAL_EVENT} from './dual-rating-obligation.js';
import {resolveDualSelection} from './dual-rating-selection.js';
const req=(v,m)=>{if(!v)throw Error(m)},eq=(a,b)=>stableHash(a??null)===stableHash(b??null),hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),id=v=>typeof v==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(v);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
const ref=r=>({id:r.id,digest:stableHash(r)}),read=(store,r)=>{req(exact(r,['id','digest'])&&id(r.id)&&hex(r.digest),'Invalid evidence reference');const row=store.get(r.id);req(row?.id===r.id&&eq(ref(row),r),'Missing or changed evidence');return row;};
const GIB=2**30,runtime='llama.cpp-cuda',LANES=['agentic','general'];
export const DUAL_FAILURE='dual-rating-dispatch-failure-proof-v1',DUAL_EMPTY_CUTOFF='dual-rating-empty-cutoff-proof-v1';
const guardCodes=new Set(['telemetry_unavailable','telemetry_stale','host_swap_pressure','host_swap','host_reserve','host_memory_pressure','host_memory_ceiling','gpu_reserve','memory_ceiling','gpu_residency_unverified','ownership_unverified','process_disappeared','process_identity_changed']);
const beforeExecutor=new Set(['preflight-fit-denied','preflight-artifact-denied','preflight-role-denied','pre-executor-cancelled']);
const prelaunchStages={ 'artifact-verification-failed':'artifact-verification','post-checksum-guard-denied':'artifact-verification','stabilization-denied':'memory-stabilization','before-load-cancelled':'memory-stabilization','memory-guard-arm-denied':'memory-prelaunch' };
const laneFields=p=>({artifactSha:p.artifactSha,revision:p.revision,scope:p.scope,sourceDigest:p.sourceDigest,hardwareDigest:p.hardwareDigest,lane:p.lane,configDigest:p.configDigest,runtimeDigest:p.runtimeDigest});
const mode=lane=>lane==='general'?'general-intelligence':'agent';
function rows(store,kind,payloadKind,max=10000){
 const out=[];for(let offset=0;offset<max;offset+=100){const c=store.list({kind,payloadKind,limit:100,offset});req(Array.isArray(c)&&c.length<=100,'Bounded archive index unavailable');out.push(...c);if(c.length<100){req(new Set(out.map(r=>r.id)).size===out.length,'Duplicate archive index');return out;}}
 throw Error('Archive evidence bound exceeded');
}
function uniqueLife(store,dispatchId){
 const a=store.listScheduledAutomation(dispatchId);req(Array.isArray(a)&&a.length<=1,'Ambiguous actual scheduled lifecycle');return a[0]??null;
}
// Do not reinterpret a failed batch with raw returned answers as zero work.
// This initial closure can settle only a proven no-measurement failure.
function noRawObservations(store,dispatchId,scheduleRunId){
 const linked=r=>r.payload?.automationIdentity===dispatchId||scheduleRunId&&r.payload?.scheduleRunId===scheduleRunId;
 for(const [k,p] of [['plan','general-attempt'],['plan','general-batch'],['plan','general-batch-finalization'],['plan','general-intelligence-scorecard'],['agent','coverage-trial'],['plan','coverage-batch'],['plan','coverage-finalization'],['agent','trial'],['agent','run'],['performance','run']]){
  req(!rows(store,k,p).some(linked),'Raw or finalized observation exists; premeasurement failure closure forbidden');
 }
}
function scopeReceipt(store,dispatchId,sourceProof,hardwareRow){
 const r=resolveDualReservation(store,dispatchId),p=r.plan;
 req(validSourceProof(sourceProof)&&stableHash(sourceProof)===p.sourceDigest&&hardwareRow?.kind==='hardware'&&eq(store.get(hardwareRow.id),hardwareRow)&&stableHash(hardwareProfile(hardwareRow.payload,runtime))===p.hardwareDigest,'Current exact runner and hardware failure scope unavailable');
 return r;
}
/** Trusted future scheduler-only witness. Call these methods at the actual
 * control-flow boundaries; never expose them as CLI/user/model inputs. No
 * missing-lifecycle inference. Child exit is read from the actual child object.
 * finish consumes actual runScheduled return and immutable lifecycle row. */
export function createDualFailureWitness({store,dispatchId,sourceProof,hardwareRow,profile}={}){
 const reservation=scopeReceipt(store,dispatchId,sourceProof,hardwareRow);req(profile?.id==='dual-'+dispatchId,'Exact code-owned scheduler profile required');const capturedProfile=structuredClone(profile);let phase='created',code=null,child=null,childToken=null,backend=null;
 const step=(expected,next)=>{req(phase===expected,'Invalid scheduler witness transition');phase=next;};
 return Object.freeze({
  guardEntered(){step('created','guard-entered');},
  guardRefused(reasonCode){req(beforeExecutor.has(reasonCode)&&reasonCode!=='pre-executor-cancelled','Unknown typed preflight refusal');step('guard-entered','no-executor');code=reasonCode;},
  guardPassed(){step('guard-entered','guard-passed');},
  cancelledBeforeExecutor(signal){req(signal instanceof AbortSignal&&signal.aborted&&(phase==='created'||phase==='guard-passed'),'Actual pre-executor cancellation required');phase='no-executor';code='pre-executor-cancelled';},
  executorEntered(){step('guard-passed','executor-entered');},
  prelaunchRefused(reasonCode){req(Object.hasOwn(prelaunchStages,reasonCode),'Unknown typed prelaunch refusal');step('executor-entered','no-child');code=reasonCode;},
  launchEntered(actualBackend){req(actualBackend&&typeof actualBackend.unload==='function'&&!actualBackend.child,'Exact owned backend before load required');step('executor-entered','launch-entered');backend=actualBackend;},
  childSpawned(actualChild){req(actualChild&&backend?.child===actualChild&&Number.isSafeInteger(actualChild.pid)&&actualChild.pid>1&&actualChild.exitCode===null&&actualChild.signalCode===null,'Actual owned child spawn required');step('launch-entered','child-started');child=actualChild;childToken=stableHash({dispatchId,pid:child.pid});},
  childCleaned(){req(child&&backend&&!backend.child&&(Number.isInteger(child.exitCode)||typeof child.signalCode==='string'&&/^SIG[A-Z0-9]+$/.test(child.signalCode)),'Actual child exit and cleared owned backend required');step('child-started','child-cleaned');},
  finish({schedulerResult,lifecycle=null}={}){
   req(['no-executor','no-child','child-cleaned'].includes(phase),'Incomplete actual scheduler witness');
   const path=phase==='no-executor'?'guard-denied-no-executor':phase==='no-child'?'prelaunch-no-child':'guard-failure-cleaned-child';
   const witness={path,profile:capturedProfile,code:path==='guard-failure-cleaned-child'?lifecycle?.payload?.memorySafety?.breach?.code:code,child:path==='guard-failure-cleaned-child'?{identity:childToken,exitCode:child.exitCode??null,signalCode:child.signalCode??null}:null,schedulerResult};
   const payload={kind:DUAL_FAILURE,schema:1,dispatchId,reservation:reservation.reservationRef,hardware:ref(hardwareRow),sourceProof,witness,lifecycle:lifecycle?ref(lifecycle):null};
   verifyFailurePayload(payload,store);phase='finished';return payload;
  }
 });
}
function verifyFailurePayload(p,store){
 req(exact(p,['kind','schema','dispatchId','reservation','hardware','sourceProof','witness','lifecycle'])&&p.kind===DUAL_FAILURE&&p.schema===1&&hex(p.dispatchId),'Exact typed failure receipt required');
 const hardware=read(store,p.hardware),r=scopeReceipt(store,p.dispatchId,p.sourceProof,hardware),plan=r.plan;
 req(eq(p.reservation,r.reservationRef),'Failure receipt reservation differs');
 const w=p.witness,s=w?.schedulerResult,life=uniqueLife(store,p.dispatchId);
 req(exact(w,['path','profile','code','child','schedulerResult'])&&s?.schema===1&&s.dryRun===false&&s.permanentScheduleInstalled===false&&s.interrupted===0&&Array.isArray(s.decisions)&&s.decisions.filter(d=>d.action==='benchmark-local').length===1&&s.decisions.length===1&&Array.isArray(s.results),'Actual exclusive scheduler outcome required');
 const d=s.decisions[0],variantId=plan.catalogReference.variantId;req(w.profile?.id==='dual-'+p.dispatchId&&d.id===variantId&&d.key===stableHash([variantId,w.profile]),'Exact reserved scheduler decision/profile differs');
 if(w.path==='guard-denied-no-executor'){
  req(beforeExecutor.has(w.code)&&w.child===null&&p.lifecycle===null&&life===null&&s.executed===0&&s.results.length===0&&(w.code==='pre-executor-cancelled'?['runtime budget or cancellation','runtime budget'].includes(s.stopped):s.stopped==='safety guard denied or unavailable'),'No-child pre-executor control path not proven');
  noRawObservations(store,p.dispatchId,null);
 }else{
  req(p.lifecycle&&life&&eq(ref(life),p.lifecycle)&&eq(read(store,p.lifecycle),life)&&life.kind==='plan'&&life.payload.kind==='scheduled-result'&&life.payload.scheduled===true&&life.payload.automationIdentity===p.dispatchId&&life.payload.artifactId==='sha256:'+plan.artifactSha&&life.payload.benchmarkMode===mode(plan.lane)&&life.payload.completed===false&&id(life.payload.scheduleRunId)&&Array.isArray(life.payload.reportIds)&&life.payload.reportIds.length===0&&stableHash(hardwareProfile(life.payload.hardware,runtime))===plan.hardwareDigest,'Exact scoreless failed native lifecycle unavailable');
  req(s.executed===1&&s.results.length===1&&s.results[0].resultId===life.id&&s.results[0].id===d.id&&s.results[0].key===d.key&&s.results[0].profileId===w.profile.id&&['failed','cancelled','timed_out'].includes(s.results[0].status),'Actual failed job linkage differs');
  noRawObservations(store,p.dispatchId,life.payload.scheduleRunId);
  const m=life.payload.memorySafety;
  if(w.path==='prelaunch-no-child'){
   req(Object.hasOwn(prelaunchStages,w.code)&&prelaunchStages[w.code]===life.payload.stage&&w.child===null&&life.payload.engineEvidence===null&&(!m||(m.kind===runtime&&m.processSamples===0&&!m.cleanup?.attempted&&m.killRequested===false)),'No-child executor control path not proven');
  }else{
   req(w.path==='guard-failure-cleaned-child'&&guardCodes.has(w.code)&&m?.breach?.code===w.code&&m.kind===runtime&&Number.isSafeInteger(m.ceilingBytes)&&m.ceilingBytes>0&&m.ceilingBytes<=8*GIB&&m.cleanup?.attempted===true&&m.cleanup.confirmed===true&&exact(w.child,['identity','exitCode','signalCode'])&&hex(w.child.identity)&&(Number.isInteger(w.child.exitCode)&&w.child.signalCode===null||w.child.exitCode===null&&typeof w.child.signalCode==='string'&&/^SIG[A-Z0-9]+$/.test(w.child.signalCode)),'Typed native guard breach or actual owned child cleanup unverified');
  }
 }
 return {facts:{...laneFields(plan),dispatchId:p.dispatchId,planDigest:r.planDigest,cleanup:'confirmed'},path:w.path,life,plan};
}
export function resolveDualFailureCleanup(row,_expect,store){req(row?.kind==='plan'&&row.schema===1&&row.payload?.kind===DUAL_FAILURE,'Exact failure archive row required');const duplicates=rows(store,'plan',DUAL_FAILURE).filter(x=>x.payload.dispatchId===row.payload.dispatchId);req(duplicates.length===1&&duplicates[0].id===row.id&&eq(duplicates[0],row),'Missing or ambiguous failure receipts');return verifyFailurePayload(row.payload,store).facts;}
/** Independently validate the exact settled lane, including clean prior
 * finalized batches and scoreless failures. Quarantine is allowed only for
 * an actual typed guard-failed and confirmed-cleaned child; otherwise wait
 * for cutoff (journal enforces exact authorized expiry). */
export function resolveDualFailureTerminal(row,expect,store){
 req(row?.payload?.kind===DUAL_FAILURE&&['cutoff-incomplete','quarantined'].includes(expect?.disposition),'Unsupported failure terminal disposition');
 const failure=verifyFailurePayload(row.payload,store);req(Array.isArray(expect.settlements)&&expect.settlements.length>0&&expect.settlements.length<=54,'Exact settled failure lane required');
 const refs=[],lives=[],seen=new Set();let cohortId=null,terminalSeen=false,guardFailed=false;
 for(const x of expect.settlements){
  req(exact(x,['dispatchId','proof'])&&hex(x.dispatchId)&&!seen.has(x.dispatchId),'Duplicate or malformed settlement');seen.add(x.dispatchId);
  const proof=read(store,x.proof);let facts;
  if(proof.payload.kind===DUAL_FAILURE){
   facts=resolveDualFailureCleanup(proof,null,store);guardFailed||=proof.payload.witness.path==='guard-failure-cleaned-child';if(proof.id===row.id)terminalSeen=true;
  }else{
   facts=resolveDualCleanup(proof,null,store);
   const batches=proof.payload.reportIds.map(i=>store.get(i)).filter(b=>b?.payload.kind===(facts.lane==='general'?'general-batch':'coverage-batch'));
   req(batches.length===1,'Missing exact finalized prior batch');const c=facts.lane==='general'?batches[0].payload.cohort.identity:batches[0].payload.cohortId;
   req(hex(c)&&(cohortId===null||cohortId===c),'Mixed accepted cohort');cohortId=c;lives.push(proof.id);
  }
  req(facts.dispatchId===x.dispatchId&&eq(laneFields(facts),laneFields(failure.facts)),'Failure settlement scope differs');
  refs.push({dispatchId:facts.dispatchId,proof:ref(proof)});
 }
 req(terminalSeen&&(expect.disposition!=='quarantined'||guardFailed),'No verified terminal guard failure in settled lane');
 let measuredCases=0;
 if(cohortId){const c=resolveRatingCohort({store,lane:failure.plan.lane,cohortId});req(!c.complete&&eq(c.lifecycles.map(r=>r.id).sort(),lives.sort()),'Accepted finalized roster differs from all settled successes');measuredCases=c.measuredCases;}
 req(measuredCases<54,'Complete cohort must close by native full proof');
 return {...laneFields(failure.facts),protocol:failure.plan.lanes[failure.plan.lane].protocol,disposition:expect.disposition,cohortId,measuredCases,settlements:refs};
}
/** No-start cutoff is explicitly created only from a fresh verified journal
 * under both locks, at actual authorized expiry. Never infer a missing lane
 * from an absent lifecycle alone. */
export function createDualEmptyCutoffPayload({store,heads,obligation,lane,now=Date.now()}={}){
 const snap=inspectDualObligations({store,heads,verify:dualArchiveEvidenceVerifiers}),g=snap.groups.get(obligation);
 req(!snap.unknown&&g&&!g.closed&&LANES.includes(lane)&&!g.lanes[lane].closed&&g.lanes[lane].starts.length===0&&LANES.every(l=>g.lanes[l].starts.length===g.lanes[l].settled.length)&&Number.isSafeInteger(now)&&now>=g.spec.expiresAt,'Exact expired untouched lane and no pending child required');
 const open=rows(store,'plan',DUAL_EVENT,1000).filter(r=>r.payload.obligation===obligation&&r.payload.event==='open');req(open.length===1,'Exact obligation opening unavailable');
 return {kind:DUAL_EMPTY_CUTOFF,schema:1,obligation,lane,at:now,opening:ref(open[0]),head:g.head};
}
export function resolveDualEmptyCutoff(row,expect,store){
 const p=row?.payload;req(row?.kind==='plan'&&row.schema===1&&exact(p,['kind','schema','obligation','lane','at','opening','head'])&&p.kind===DUAL_EMPTY_CUTOFF&&p.schema===1&&hex(p.obligation)&&LANES.includes(p.lane)&&expect?.disposition==='cutoff-incomplete'&&Array.isArray(expect.settlements)&&expect.settlements.length===0,'Exact empty cutoff receipt required');
 req(rows(store,'plan',DUAL_EMPTY_CUTOFF).filter(r=>r.payload.obligation===p.obligation&&r.payload.lane===p.lane).length===1&&eq(store.get(row.id),row),'Ambiguous empty cutoff receipt');
 const open=read(store,p.opening),head=read(store,p.head),o=open.payload,s=o.spec;
 req(o.kind===DUAL_EVENT&&o.event==='open'&&o.obligation===p.obligation&&head.payload.obligation===p.obligation&&Number.isSafeInteger(p.at)&&p.at>=s.expiresAt&&p.at>=head.payload.at,'Cutoff before actual authorized expiry or wrong head');
 const f=resolveDualSelection(read(store,s.selection),null,store);const {expiresAt,selection,...spec}=s;const {eligible,...selectionFacts}=f;req(eligible&&eq(spec,selectionFacts),'Opening selection scope differs');
 const events=rows(store,'plan',DUAL_EVENT,1000).filter(r=>r.payload.obligation===p.obligation).sort((a,b)=>a.payload.sequence-b.payload.sequence),chain=events.filter(r=>r.payload.sequence<=head.payload.sequence);
 req(chain.length===head.payload.sequence&&chain[0].id===open.id&&chain.at(-1).id===head.id&&chain.every((r,i)=>r.payload.sequence===i+1&&(i===0||eq(r.payload.previous,ref(chain[i-1])))),'Changed or ambiguous prior obligation chain');
 req(!chain.some(r=>r.payload.lane===p.lane)&&LANES.every(l=>chain.filter(r=>r.payload.lane===l&&r.payload.event==='reserve').length===chain.filter(r=>r.payload.lane===l&&r.payload.event==='settle').length),'Lane started or child pending before cutoff');
 req(!rows(store,'plan',DUAL_RESERVATION).some(r=>r.payload.plan?.scope===s.scope&&r.payload.plan?.lane===p.lane),'Unresolved reservation contradicts empty lane');
 const next=events.find(r=>r.payload.sequence===head.payload.sequence+1);req(!next||next.payload.event==='close'&&next.payload.lane===p.lane&&eq(next.payload.proof,ref(row)),'Cutoff receipt is stale');
 return {...laneFields({...s,lane:p.lane,...s.lanes[p.lane]}),protocol:s.lanes[p.lane].protocol,disposition:'cutoff-incomplete',cohortId:null,measuredCases:0,settlements:[]};
}

/** One initial retry only, before any child or measurement. A settled actual
 * no-child failure is necessary, not merely absence of a native cohort. */
export function createDualScorelessRetryEvidence({store,heads,obligation,now,selection,plan,dispatchId}={}){
 const snap=inspectDualObligations({store,heads,verify:dualArchiveEvidenceVerifiers}),g=snap.groups.get(obligation),l=g?.lanes[plan.lane];
 req(!snap.unknown&&g&&!g.closed&&l&&!l.closed&&l.starts.length===1&&l.settled.length===1&&LANES.every(k=>g.lanes[k].starts.length===g.lanes[k].settled.length)&&eq(g.spec.selection,ref(selection))&&g.spec.scope===plan.scope&&Number.isSafeInteger(now)&&now>=g.at&&now<g.spec.expiresAt,'Exact prior scoreless failure retry journal required');
 const events=rows(store,'plan',DUAL_EVENT,1000).filter(r=>r.payload.obligation===obligation),open=events.filter(r=>r.payload.event==='open'),settles=events.filter(r=>r.payload.event==='settle'&&r.payload.lane===plan.lane);
 req(open.length===1&&settles.length===1,'Exact retry opening and settlement unavailable');
 const retryEvidence={opening:ref(open[0]),settlement:ref(settles[0]),head:g.head,failure:l.settled[0].proof,at:now};
 verifyDualScorelessRetryEvidence({store,plan:{...plan,retryEvidence},dispatchId});return retryEvidence;
}
export function verifyDualScorelessRetryEvidence({store,plan,dispatchId}={}){
 const e=plan.retryEvidence;req(plan.batchOrdinal===2&&plan.expectedCohortId===null&&exact(e,['opening','settlement','head','failure','at']),'Exact single scoreless retry evidence required');
 const open=read(store,e.opening),head=read(store,e.head),settle=read(store,e.settlement),failure=read(store,e.failure),o=open.payload,s=o.spec;
 req(o.kind===DUAL_EVENT&&o.event==='open'&&head.payload.obligation===o.obligation&&s.scope===plan.scope&&Number.isSafeInteger(e.at)&&e.at>=head.payload.at&&e.at<s.expiresAt,'Exact bounded retry scope or expiry differs');
 const f=resolveDualSelection(read(store,s.selection),null,store),{expiresAt,selection,...spec}=s,{eligible,...selectionFacts}=f;
 req(eligible&&eq(spec,selectionFacts)&&eq(laneFields({...s,lane:plan.lane,...s.lanes[plan.lane]}),laneFields(plan)),'Retry opening selection differs');
 const events=rows(store,'plan',DUAL_EVENT,1000).filter(r=>r.payload.obligation===o.obligation).sort((a,b)=>a.payload.sequence-b.payload.sequence),chain=events.filter(r=>r.payload.sequence<=head.payload.sequence);
 req(chain.length===head.payload.sequence&&chain[0].id===open.id&&chain.at(-1).id===head.id&&chain.every((r,i)=>r.payload.sequence===i+1&&(i===0||eq(r.payload.previous,ref(chain[i-1])))),'Changed or ambiguous prior retry chain');
 const lane=chain.filter(r=>r.payload.lane===plan.lane);
 req(lane.length===2&&lane[0].payload.event==='reserve'&&lane[1].id===settle.id&&settle.payload.event==='settle'&&settle.payload.dispatchId===lane[0].payload.dispatchId&&eq(settle.payload.proof,e.failure)&&LANES.every(k=>chain.filter(r=>r.payload.lane===k&&r.payload.event==='reserve').length===chain.filter(r=>r.payload.lane===k&&r.payload.event==='settle').length),'Exactly one settled prior lane and no pending child required');
 const priorRows=rows(store,'plan',DUAL_RESERVATION).filter(r=>r.payload?.dispatchId===lane[0].payload.dispatchId);req(lane[0].payload.dispatchId!==dispatchId&&priorRows.length===1&&priorRows[0].payload.plan?.batchOrdinal===1&&priorRows[0].payload.plan?.expectedCohortId===null,'Retry cannot recurse to another retry');
 const prior=resolveDualReservation(store,lane[0].payload.dispatchId),cleanup=resolveDualFailureCleanup(failure,null,store);
 req(prior.plan.batchOrdinal===1&&prior.plan.expectedCohortId===null&&prior.planDigest===lane[0].payload.planDigest&&cleanup.dispatchId===lane[0].payload.dispatchId&&cleanup.planDigest===prior.planDigest&&eq(laneFields(cleanup),laneFields(plan))&&eq(prior.plan.batchCaseIds,plan.batchCaseIds)&&['guard-denied-no-executor','prelaunch-no-child'].includes(failure.payload.witness.path),'Retry requires exact prior no-child failure and identical unmeasured roster');
 const next=events.find(r=>r.payload.sequence===head.payload.sequence+1);
 req(!next||next.payload.event==='reserve'&&next.payload.lane===plan.lane&&next.payload.dispatchId===dispatchId&&next.payload.planDigest===stableHash(plan)&&next.payload.at>=e.at&&next.payload.at<s.expiresAt,'Retry receipt is stale or reused');
 return true;
}
