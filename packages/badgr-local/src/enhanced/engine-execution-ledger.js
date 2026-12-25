// SPDX-License-Identifier: Apache-2.0
// Private, append-only exclusive research execution ledger. No publisher or
// controlled measurement authority is created by this diagnostic linkage.
import {envelope,stableHash} from './store.js';
import {validQuickGuard} from './quick-baseline-proof.js';
import {engineHardwareFromDetected} from './engine-observation-archive.js';
import {validSourceProof} from './coverage-finalization.js';

const HEX=/^[a-f0-9]{64}$/;
const hex=x=>typeof x==='string'&&HEX.test(x);
const need=(ok,message)=>{if(!ok)throw Error(message)};
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k.split(',').sort().join(',');
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(x);
const ref=r=>({id:r.id,digest:stableHash(r)});
const isRef=r=>keys(r,'id,digest')&&safeId(r.id)&&hex(r.digest);
const rowKind=(r,k)=>r?.schema===1&&r.kind==='plan'&&r.payload?.kind===k&&r.payload.version===1;
export const EXECUTION_RESERVATION='engine-execution-reservation-v1';
export const EXECUTION_SETTLEMENT='engine-execution-settlement-v1';
export const executionReservationId=identity=>'engine-exec-res-'+identity;
export const executionSettlementId=identity=>'engine-exec-end-'+identity;

function reservationPayload(p){
 need(keys(p,'kind,version,identity,artifactSha256,publisherRevision,engineId,backend,executableSha256,engineProbeDigest,engineVersion,hardwareDigest,sourceDigest,workloadDigest,selectionDigest,profileDigest,configurationDigest,requestedCases,caseIds,candidateId,jobKey,maxTokens,guardPolicy,policy,catalog,approval,cutoffAt')&&p.kind===EXECUTION_RESERVATION&&p.version===1,'Malformed execution reservation');
 for(const k of ['identity','artifactSha256','executableSha256','engineProbeDigest','hardwareDigest','sourceDigest','workloadDigest','selectionDigest','profileDigest','configurationDigest','jobKey'])need(hex(p[k]),'Invalid execution identity: '+k);
 need(p.engineId==='llama.cpp'&&['cpu','cuda'].includes(p.backend)&&/^[a-f0-9]{40}$/.test(p.publisherRevision??'')&&typeof p.engineVersion==='string'&&/^[0-9A-Za-z .,_()+-]{1,180}$/.test(p.engineVersion)&&p.requestedCases===3&&Array.isArray(p.caseIds)&&p.caseIds.length===3&&new Set(p.caseIds).size===3&&p.caseIds.every(safeId)&&safeId(p.candidateId)&&p.candidateId==='engine-'+p.profileDigest&&p.maxTokens===128&&isRef(p.policy)&&isRef(p.catalog)&&isRef(p.approval)&&Number.isSafeInteger(p.cutoffAt)&&p.cutoffAt>0,'Unsupported exact execution scope');
 const g=p.guardPolicy;need(keys(g,'maxMemoryBytes,minHostReserveBytes,minGpuReserveBytes,minDiskBytes')&&Object.values(g).every(Number.isSafeInteger)&&g.maxMemoryBytes>=256*2**20&&g.maxMemoryBytes<=1024*2**30&&g.minHostReserveBytes>=2*2**30&&g.minGpuReserveBytes>=768*2**20&&g.minDiskBytes>=2*2**30,'Unsafe engine execution guard policy');
 return p;
}
function exactRow(store,r,k){need(rowKind(r,k)&&safeId(r.id)&&eq(store.get(r.id),r),'Execution archive not exact');return r;}
function validateReservation(store,row){const r=exactRow(store,row,EXECUTION_RESERVATION),p=reservationPayload(r.payload);need(r.id===executionReservationId(p.identity),'Execution reservation identity differs');for(const f of ['policy','catalog','approval']){const original=store.get(p[f].id);need(original&&eq(ref(original),p[f]),'Execution original '+f+' reference unavailable');}return r;}
function exactSettlement(store,r,reservation){
 exactRow(store,r,EXECUTION_SETTLEMENT);const p=r.payload;
 need(keys(p,'kind,version,reservation,identity,state,reason,schedulerDigest,schedulerOutcomeDigest,schedulerReceipt,lifecycle,performance,guardDigest,qualityEvaluated,controlled,publicEligible')&&p.identity===reservation.payload.identity&&r.id===executionSettlementId(p.identity)&&eq(p.reservation,ref(reservation))&&hex(p.schedulerDigest)&&hex(p.schedulerOutcomeDigest)&&stableHash(p.schedulerReceipt)===p.schedulerDigest&&p.qualityEvaluated===false&&p.controlled===false&&p.publicEligible===false,'Execution settlement identity differs');
 const q=p.schedulerReceipt;need(keys(q,'decisionKey,candidateId,phase,executed,status,resultId,stop')&&q.decisionKey===reservation.payload.jobKey&&q.candidateId===reservation.payload.candidateId&&['pre-executor','executor'].includes(q.phase)&&[0,1].includes(q.executed)&&['no-child','completed','failed','timed_out','cancelled'].includes(q.status)&&(q.resultId===null||safeId(q.resultId))&&(q.stop===null||['safety-guard','runtime-budget'].includes(q.stop)),'Exact scheduler receipt invalid');
 need(['guarded-inference-observed','failed-clean','no-child'].includes(p.state)&&typeof p.reason==='string'&&['completed-native-legacy-report','guarded-failure','pre-executor-stop'].includes(p.reason),'Unknown execution settlement');
 need(p.state==='no-child'?(p.reason==='pre-executor-stop'&&q.phase==='pre-executor'&&q.executed===0&&q.status==='no-child'&&q.resultId===null&&q.stop!==null&&p.lifecycle===null&&p.performance===null&&p.guardDigest===null):(q.phase==='executor'&&q.executed===1&&isRef(p.lifecycle)&&q.resultId===p.lifecycle.id&&hex(p.guardDigest)), 'Execution settlement evidence missing');
 if(p.lifecycle){const life=store.get(p.lifecycle.id);need(life&&eq(ref(life),p.lifecycle)&&life.payload?.automationIdentity===p.identity&&stableHash(life.payload.memorySafety)===p.guardDigest,'Settled lifecycle changed');if(p.state==='guarded-inference-observed'){need(p.reason==='completed-native-legacy-report'&&q.status==='completed'&&isRef(p.performance)&&eq(ref(store.get(p.performance.id)),p.performance),'Settled performance changed');verifyObservedLifecycle({store,reservation,life});}else{need(p.state==='failed-clean'&&p.reason==='guarded-failure'&&['failed','timed_out','cancelled'].includes(q.status)&&p.performance===null&&life.payload.completed===false&&life.payload.memorySafety?.cleanup?.attempted===true&&life.payload.memorySafety.cleanup.confirmed===true,'Clean failed lifecycle not exact');}}
 return r;
}
/** Bounded complete typed-lane journal scan; unknown or orphan rows block
 * this lane only, never ordinary automation. No automatic recovery/replay. */
export function inspectEngineExecutionJournal(store){
 try{
  const reservations=store.list({kind:'plan',payloadKind:EXECUTION_RESERVATION,limit:1001}),settlements=store.list({kind:'plan',payloadKind:EXECUTION_SETTLEMENT,limit:1001});
  need(reservations.length<=1000&&settlements.length<=1000,'Execution journal limit reached');
  const map=new Map(),done=new Map();for(const row of reservations){const r=validateReservation(store,row),id=r.payload.identity;need(!map.has(id),'Duplicate execution reservation');map.set(id,r);}
  for(const row of settlements){const r=map.get(row.payload?.identity);need(r&&!done.has(r.payload.identity),'Orphan or duplicate execution settlement');done.set(r.payload.identity,exactSettlement(store,row,r));}
  const pending=[...map.keys()].filter(x=>!done.has(x));return {valid:true,blocked:pending.length>0,pending,identities:[...map.keys()],settled:[...done.keys()],settledScopes:[...done.keys()].map(id=>{const p=map.get(id).payload;return {artifactSha256:p.artifactSha256,engineProbeDigest:p.engineProbeDigest,hardwareDigest:p.hardwareDigest,sourceDigest:p.sourceDigest,workloadDigest:p.workloadDigest,configurationDigest:p.configurationDigest};})};
 }catch{return {valid:false,blocked:true,pending:[],identities:[],settled:[],settledScopes:[]};}
}
export function appendExecutionReservation({store,payload,now=Date.now()}){
 const p=reservationPayload(payload),journal=inspectEngineExecutionJournal(store);
 need(journal.valid&&!journal.blocked&&!journal.identities.includes(p.identity)&&now<p.cutoffAt,'Execution journal unresolved, duplicate or expired');
 need(typeof store.listScheduledAutomation==='function'&&store.listScheduledAutomation(p.identity).length===0,'Prior exact engine lifecycle exists without reservation');
 const row=envelope('plan',p,{id:executionReservationId(p.identity),at:new Date(now).toISOString()});
 for(const f of ['policy','catalog','approval']){const linked=store.get(p[f].id);need(linked&&eq(ref(linked),p[f]),'Original execution proof changed');}
 need(!store.get(row.id)&&store.add(row)===true,'Execution reservation append failed');return ref(validateReservation(store,row));
}
const scoped=(r,l,p)=>r?.schema===1&&r.payload?.scheduled===true&&r.payload.automationIdentity===p.identity&&r.payload.artifactId==='sha256:'+p.artifactSha256&&safeId(r.payload.scheduleRunId)&&r.payload.scheduleRunId===l.payload.scheduleRunId&&r.payload.benchmarkMode==='inference';
function verifyObservedLifecycle({store,reservation,life}){
 const p=reservation.payload,l=life.payload,g=l.memorySafety,m=l.engineEvidence?.platformNativeIdentity;
 need(scoped(life,life,p)&&validQuickGuard(life)&&g.kind==='llama.cpp-'+p.backend&&g.peakSwapBytes===0&&g.ceilingBytes<=p.guardPolicy.maxMemoryBytes&&g.hostReserveBytes>=p.guardPolicy.minHostReserveBytes&&(p.backend!=='cuda'||g.gpuReserveBytes>=p.guardPolicy.minGpuReserveBytes)&&engineHardwareFromDetected(l.hardware).identityDigest===p.hardwareDigest,'Actual guarded inference identity unavailable');
 need(m?.state==='verified'&&eq(m,l.engineEvidence.platformNativeIdentityAfter)&&m.executableSha256===p.executableSha256&&m.sourceDigest===p.sourceDigest&&Array.isArray(m.libraries)&&m.libraries.length<=64&&m.libraries.every(x=>keys(x,'name,sha256')&&typeof x.name==='string'&&hex(x.sha256))&&l.engineEvidence.version===p.engineVersion,'Mapped native runtime evidence differs');
 need(Array.isArray(l.reportIds)&&l.reportIds.length===1&&typeof l.reportIds[0]==='string','Exact inference report missing');
 const r=store.get(l.reportIds[0]),q=r?.payload;
 need(r?.kind==='performance'&&q.kind==='run'&&scoped(r,life,p)&&q.qualityEvaluated===false&&q.benchmarkVersion==='automation-inference-v1'&&q.backend==='llama.cpp-'+p.backend&&engineHardwareFromDetected(q.hardware).identityDigest===p.hardwareDigest&&q.matchedGenerationLength===p.maxTokens&&stableHash(q.profileConfig?.launchConfig)===p.configurationDigest&&q.settings?.maxTokens===p.maxTokens&&q.settings?.repetitions===1&&q.settings?.warmups===1&&q.settings?.seed===42&&q.summary?.completed===p.requestedCases&&!q.loadFailure&&!q.cleanupFailure&&q.summary?.infrastructureFailures===0&&Array.isArray(q.trials)&&q.trials.length===p.requestedCases&&eq(q.trials.map(x=>x.caseId).sort(),[...p.caseIds].sort())&&q.trials.every(x=>x.status==='ok'&&x.correct===null&&Number.isSafeInteger(x.usage?.outputTokens)&&x.usage.outputTokens>0&&x.usage.outputTokens<=p.maxTokens&&Number.isFinite(x.metrics?.generationTokensPerSecond)&&x.metrics.generationTokensPerSecond>0),'Exact measured inference report unavailable');
 return r;
}
/** Called only under both live locks by executor-owned witness. If the
 * process dies or evidence is incomplete, no synthetic settlement is written. */
export function settleExecutionReservation({store,reservation,scheduler,phase,sourceAfter,now=Date.now()}){
 const r=validateReservation(store,store.get(reservation?.id)),p=r.payload;
 need(eq(ref(r),reservation)&&validSourceProof(sourceAfter)&&stableHash(sourceAfter)===p.sourceDigest,'Execution final source/reservation differs');
 const prior=store.get(executionSettlementId(p.identity));
 need(scheduler?.dryRun===false&&scheduler.schema===1&&Array.isArray(scheduler.results)&&Array.isArray(scheduler.decisions)&&scheduler.decisions.length===1&&scheduler.results.length<=1&&scheduler.decisions[0].key===p.jobKey&&scheduler.decisions[0].id===p.candidateId,'Exact scheduler outcome unavailable');
 const lives=store.listScheduledAutomation(p.identity);
 need(Array.isArray(lives)&&lives.length<=1,'Ambiguous engine execution lifecycle');
 let life=null,perf=null,state,reason,guardDigest=null;const stop=scheduler.stopped==='safety guard denied or unavailable'?'safety-guard':typeof scheduler.stopped==='string'&&/^(?:runtime budget|runtime budget or cancellation)$/.test(scheduler.stopped)?'runtime-budget':null;
 if(phase==='pre-executor'&&scheduler.results.length===0&&scheduler.executed===0&&lives.length===0&&scheduler.decisions[0].action==='benchmark-local'&&stop!==null){
  state='no-child';reason='pre-executor-stop';
 }else{
  need(phase==='executor'&&scheduler.results.length===1&&lives.length===1,'Unresolved engine execution; no replay');
  life=lives[0];const job=scheduler.results[0],l=life.payload,g=l.memorySafety;
  need(job.key===p.jobKey&&job.id===p.candidateId&&job.profileId==='engine-execution-'+p.identity&&job.resultId===life.id&&scoped(life,life,p)&&g?.cleanup?.attempted===true&&g.cleanup.confirmed===true,'Owned process cleanup or scheduler lifecycle unknown');
  guardDigest=stableHash(g);
  if(job.status==='completed'&&l.completed===true){perf=verifyObservedLifecycle({store,reservation:r,life});state='guarded-inference-observed';reason='completed-native-legacy-report';}
  else{need(l.completed===false&&['failed','cancelled','timed_out'].includes(job.status),'Ambiguous engine terminal state');state='failed-clean';reason='guarded-failure';}
 }
 const schedulerReceipt={decisionKey:p.jobKey,candidateId:p.candidateId,phase,executed:scheduler.executed,status:state==='no-child'?'no-child':scheduler.results[0].status,resultId:life?.id??null,stop};
 const payload={kind:EXECUTION_SETTLEMENT,version:1,reservation,identity:p.identity,state,reason,schedulerDigest:stableHash(schedulerReceipt),schedulerOutcomeDigest:stableHash(scheduler),schedulerReceipt,lifecycle:life?ref(life):null,performance:perf?ref(perf):null,guardDigest,qualityEvaluated:false,controlled:false,publicEligible:false};
 if(prior){const checked=exactSettlement(store,prior,r);need(eq(checked.payload,payload),'Conflicting engine settlement replay');return ref(checked);}
 const row=envelope('plan',payload,{id:executionSettlementId(p.identity),at:new Date(now).toISOString()});
 need(store.add(row)===true,'Execution settlement append failed');return ref(exactSettlement(store,row,r));
}

/** Legacy Mac performance is already real measured evidence when its own
 * guarded archive proves it. This read-only reference never upgrades a
 * legacy observation into a new mapped-engine or controlled benchmark. */
export function inspectLegacyMacInferenceEvidence({store,lifecycleId}={}){
 const life=store.get(lifecycleId),l=life?.payload,g=l?.memorySafety,h=l?.hardware;
 need(validQuickGuard(life)&&l.benchmarkMode==='inference'&&/^sha256:[a-f0-9]{64}$/.test(l.artifactId??'')&&safeId(l.scheduleRunId)&&g.kind==='llama.cpp-metal'&&g.residency==='gpu-reported-full'&&g.pageoutDelta===0&&h?.source==='detected'&&h.platform==='darwin'&&h.architecture==='arm64'&&h.memory?.unified===true&&typeof l.engineEvidence?.version==='string'&&l.engineEvidence.version===h.runtimes?.['llama.cpp-metal']?.version,'No exact completed guarded Apple Silicon inference observation');
 need(Array.isArray(l.reportIds)&&l.reportIds.length===1,'Ambiguous legacy inference reports');
 const r=store.get(l.reportIds[0]),p=r?.payload;
 need(r?.kind==='performance'&&p.kind==='run'&&p.scheduled===true&&p.benchmarkMode==='inference'&&p.artifactId===l.artifactId&&p.scheduleRunId===l.scheduleRunId&&p.automationIdentity===l.automationIdentity&&eq(p.hardware,h)&&p.backend==='llama.cpp-metal'&&p.profileConfig?.runtimeKind==='llama.cpp-metal'&&p.qualityEvaluated===false&&p.benchmarkVersion==='automation-inference-v1'&&!p.loadFailure&&!p.cleanupFailure&&p.summary?.completed===3&&p.summary.infrastructureFailures===0&&Array.isArray(p.trials)&&p.trials.length===3&&new Set(p.trials.map(t=>t.caseId)).size===3&&p.trials.every(t=>t.status==='ok'&&t.correct===null&&Number.isFinite(t.metrics?.generationTokensPerSecond)&&t.metrics.generationTokensPerSecond>0),'Exact legacy inference performance report unavailable');
 return {schemaVersion:1,kind:'legacy-mac-engine-observation-review-v1',lifecycle:ref(life),performance:ref(r),guardDigest:stableHash(g),hardwareDigest:engineHardwareFromDetected(h).identityDigest,measured:true,qualityEvaluated:false,controlled:false,mappedRuntime:'unverified',publicEligibleAsNewEngineObservation:false,measurementScope:'existing-guarded-legacy-inference-observational-only'};
}
