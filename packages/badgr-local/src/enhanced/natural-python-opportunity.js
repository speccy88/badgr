// SPDX-License-Identifier: Apache-2.0
// Natural, already-owned Python opportunities are separate from actual child
// intents. Pending work protects only its own weight; started work is governed
// by the independent Python session cleanup journal.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {acquireLock,envelope,stableHash} from './store.js';
import {createDualAutomaticDecision,resolveDualAutomaticDecision,collectDualStaticNativePlan,collectDualOwnedLocalProof,createDualSelectionPayload,resolveDualSelection,dualModelAlias} from './dual-rating-selection.js';
import {guardedCompletionProof} from './owned-cache-eviction.js';
import {validSourceProof,verifyRunnerSource} from './coverage-finalization.js';
import {hardwareProfile} from './coverage-resume.js';
import {metadataIdentity} from './file-identity.js';
import {inspectDualObligations} from './dual-rating-obligation.js';
import {dualArchiveEvidenceVerifiers} from './dual-rating-evidence.js';
import {inspectPythonSessionSafety,PYTHON_SESSION_INTENT,PYTHON_SESSION_SETTLEMENT} from './python-session-safety.js';
import {createPythonScheduledTicket,pythonScheduledSessionIdentity} from './python-scheduled-admission.js';
import {PYTHON_CASE_BUDGET_MS,PYTHON_SEAL_RESERVE_MS,PYTHON_LOAD_COLLECT_RESERVE_MS} from './python-scheduled-session.js';
import {PYTHON_PROTOCOL_DIGEST,PYTHON_CONFIG_DIGEST} from './python-coding.js';
import {readAutomationSettings} from './automation.js';
const req=(ok,m)=>{if(!ok)throw Error(m)},eq=(a,b)=>stableHash(a??null)===stableHash(b??null),ref=r=>({id:r.id,digest:stableHash(r)}),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),at=r=>Date.parse(r.at),MIB=2**20;
const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===k.split(',').sort().join(',');
export const NATURAL_PYTHON_OPEN='natural-python-opportunity-v1',NATURAL_PYTHON_DISPATCH='natural-python-dispatch-v1',NATURAL_PYTHON_CLOSE='natural-python-closure-v1';
export const PYTHON_COMPLETE_BUDGET_MS=12*PYTHON_CASE_BUDGET_MS+PYTHON_SEAL_RESERVE_MS+PYTHON_LOAD_COLLECT_RESERVE_MS;
const HANDOFF_MARGIN_MS=5000, MAX_HORIZON_MS=48*3600000, MAX_PENDING=2;
const status=(action,reason,more={})=>({action,reason,measured:false,runtimeStarted:false,...more});
const read=(store,r)=>{req(keys(r,'id,digest')&&hex(r.digest),'Exact natural Python reference required');const x=store.get(r.id);req(x&&eq(ref(x),r),'Natural Python reference changed');return x;};
function archive(store,kind,payload,id){const r=envelope(kind,payload,id?{id}:{});store.add(r);req(eq(store.get(r.id),r),'Natural Python archive publication unverified');return r;}
function rows(store,kind){const out=store.list({kind:'plan',payloadKind:kind,limit:1001});req(Array.isArray(out)&&out.length<=1000&&new Set(out.map(r=>r.id)).size===out.length&&out.every(r=>r.kind==='plan'&&r.schema===1&&r.payload?.kind===kind&&Number.isFinite(at(r))),'Natural Python receipt index unavailable');return out;}
function openFacts(store,row){
 const p=row?.payload;req(keys(p,'kind,schema,opportunityId,artifactSha,decision,ordinaryLifecycle,sourceProof,ownedIdentityDigest,expiresAt')&&p.schema===1&&p.kind===NATURAL_PYTHON_OPEN&&hex(p.opportunityId)&&row.id==='natural-python-op-'+p.opportunityId&&hex(p.artifactSha)&&hex(p.ownedIdentityDigest)&&validSourceProof(p.sourceProof)&&Number.isSafeInteger(p.expiresAt)&&Number.isFinite(at(row))&&at(row)<p.expiresAt&&p.expiresAt<=at(row)+MAX_HORIZON_MS,'Malformed natural Python opportunity');
 const d=read(store,p.decision),f=resolveDualAutomaticDecision(d,store),s=d.payload.settings,life=read(store,p.ordinaryLifecycle);req(p.artifactSha===f.artifactSha&&s.pythonCodingAuto===true&&s.enabled===true&&p.expiresAt<=s.pythonCodingCutoffAt&&guardedCompletionProof(life,store,{artifactSha:f.artifactSha,automationIdentity:d.payload.choiceKey,benchmarkMode:'agent'})&&at(life)<=at(row),'Exact natural Python ordinary selection/guard absent');
 req(p.opportunityId===stableHash({kind:NATURAL_PYTHON_OPEN,artifactSha:f.artifactSha,revision:f.revision,scope:d.payload.choiceScope,hardwareDigest:f.hardwareDigest,sourceDigest:stableHash(p.sourceProof),protocolDigest:PYTHON_PROTOCOL_DIGEST,configDigest:PYTHON_CONFIG_DIGEST}),'Natural Python opportunity identity changed');
 return {row,p,d,f,s};
}
function dispatchFacts(store,row,o){const p=row?.payload;req(keys(p,'kind,schema,opportunity,selection,sessionId,deadline')&&p.kind===NATURAL_PYTHON_DISPATCH&&p.schema===1&&row.id==='natural-python-dispatch-'+o.p.opportunityId&&eq(p.opportunity,ref(o.row))&&hex(p.sessionId)&&Number.isSafeInteger(p.deadline)&&p.deadline<=o.p.expiresAt&&p.deadline-at(row)>=PYTHON_COMPLETE_BUDGET_MS&&at(row)>=at(o.row),'Malformed natural Python dispatch');
 const selection=read(store,p.selection),facts=resolveDualSelection(selection,null,store),native=read(store,selection.payload.native).payload,local=read(store,selection.payload.local).payload;
 req(eq(selection.payload.decision,o.p.decision)&&facts.artifactSha===o.p.artifactSha&&facts.hardwareDigest===o.f.hardwareDigest&&eq(native.sourceProof,o.p.sourceProof)&&local.ownedIdentityDigest===o.p.ownedIdentityDigest&&p.sessionId===pythonScheduledSessionIdentity(facts,native)&&at(selection)>=at(o.row)&&at(selection)<=at(row),'Fresh natural Python selection differs');
 return {row,p};
}
function closeFacts(store,row,o,d,safety){
 const p=row.payload;req(keys(p,'kind,schema,opportunity,dispatch,disposition,intent,settlement,sourceDigest')&&p.kind===NATURAL_PYTHON_CLOSE&&p.schema===1&&row.id==='natural-python-close-'+o.p.opportunityId&&eq(p.opportunity,ref(o.row))&&eq(p.dispatch,d?ref(d.row):null)&&at(row)>=at(d?.row??o.row),'Malformed natural Python closure');
 if(!d){req(p.disposition==='cutoff-unstarted'&&at(row)>=o.p.expiresAt&&p.intent===null&&p.settlement===null&&p.sourceDigest===null,'Unstarted Python closure lacks cutoff');return;}
 const i=store.get('python-intent-'+d.p.sessionId),f=store.get('python-settlement-'+d.p.sessionId);
 if(p.disposition==='no-session-intent'){req(!i&&!f&&p.intent===null&&p.settlement===null&&p.sourceDigest===stableHash(o.p.sourceProof)&&!safety.unknown&&!safety.pending.includes(d.p.sessionId),'Natural Python no-child receipt lost');return;}
 req(p.disposition==='session-settled'&&i&&f&&i.payload.kind===PYTHON_SESSION_INTENT&&f.payload.kind===PYTHON_SESSION_SETTLEMENT&&eq(ref(i),p.intent)&&eq(ref(f),p.settlement)&&eq(i.payload.selection,d.p.selection)&&eq(f.payload.intent,p.intent)&&i.payload.deadline===d.p.deadline&&p.sourceDigest===i.payload.sourceDigest&&p.sourceDigest===stableHash(o.p.sourceProof)&&i.payload.artifactId==='sha256:'+o.p.artifactSha&&!safety.unknown&&!safety.pending.includes(d.p.sessionId)&&at(i)>=at(d.row)&&at(f)<=at(row),'Natural Python session settlement unverified');
}
export function inspectNaturalPythonOpportunities(store){
 try{const all=new Map(),byId=new Map(),sessions=new Set(),dispatches=rows(store,NATURAL_PYTHON_DISPATCH),closures=rows(store,NATURAL_PYTHON_CLOSE),opens=rows(store,NATURAL_PYTHON_OPEN);
 for(const row of opens){const o=openFacts(store,row);req(!all.has(o.p.opportunityId),'Duplicate Python opportunity');const item={...o,dispatch:null,closed:null};all.set(o.p.opportunityId,item);byId.set(row.id,item);}
 for(const row of dispatches){const o=byId.get(row.payload.opportunity?.id);req(o&&!o.dispatch,'Orphan/duplicate Python dispatch');const d=dispatchFacts(store,row,o);req(!sessions.has(d.p.sessionId),'Duplicate natural Python session');sessions.add(d.p.sessionId);o.dispatch=d;}
 const safety=dispatches.length?inspectPythonSessionSafety(store):{unknown:false,pending:[]};
 for(const row of closures){const o=byId.get(row.payload.opportunity?.id);req(o&&!o.closed,'Orphan/duplicate Python closure');closeFacts(store,row,o,o.dispatch,safety);o.closed=row;}
 const pending=[...all.values()].filter(o=>!o.closed);req(pending.length<=MAX_PENDING,'Natural Python pending cap exceeded');return {unknown:false,opportunities:all,pending};
 }catch{return {unknown:true,opportunities:new Map(),pending:[]};}
}
export function hasNaturalPythonEvidence(store){return [NATURAL_PYTHON_OPEN,NATURAL_PYTHON_DISPATCH,NATURAL_PYTHON_CLOSE].some(payloadKind=>{const r=store.list({kind:'plan',payloadKind,limit:1});req(Array.isArray(r)&&r.length<=1,'Natural Python evidence index unavailable');return r.length>0;});}
export function naturalPythonRetentionVeto({store,artifactSha,operation}={}){
 if(['ordinary-acquisition','historical-reacquisition-transfer'].includes(operation))return null;
 const snap=inspectNaturalPythonOpportunities(store);if(snap.unknown)return 'natural-python-opportunity-evidence-unverified';
 if(snap.pending.some(o=>o.p.artifactSha===artifactSha))return 'natural-python-exact-pending-weight';
 return null;
}
function currentLock(home){const file=path.join(home,'run.lock'),st=fs.lstatSync(file);req(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<=4096,'Exact natural Python lock unavailable');const lock=JSON.parse(fs.readFileSync(file,'utf8'));req(lock.pid===process.pid&&lock.host===os.hostname()&&/^[a-f0-9-]{36}$/.test(lock.token),'Current natural Python lock required');return lock;}
function safeState(home,state){const lock=currentLock(home),file=path.join(home,'automation-state.json'),st=fs.lstatSync(file);req(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<=64*MIB&&eq(JSON.parse(fs.readFileSync(file,'utf8')),state),'Durable automation state differs');return lock;}
async function locked(home,state,fn){const outer=safeState(home,state),schedule=path.join(home,'schedule'),release=acquireLock(schedule);try{const inner=currentLock(schedule);req(inner.token!==outer.token,'Distinct natural Python locks required');const checkpoint=()=>{req(eq(safeState(home,state),outer)&&eq(currentLock(schedule),inner),'Natural Python lock lease changed');};checkpoint();return await fn(checkpoint);}finally{release();}}
function currentSettings(home,settings){const s=readAutomationSettings(home);req(eq(s,settings),'Exact current natural Python preferences changed');return s;}
function ownedProof(state,o){const own=state.owned[o.p.artifactSha];req(own&&!own.deletedAt&&own.sha256===o.p.artifactSha&&eq(own.sourceVariant,o.f.v)&&stableHash(metadataIdentity(own))===o.p.ownedIdentityDigest&&!['intent','uncertain'].includes(own.cacheEviction?.phase),'Natural Python owned weight identity changed');return own;}
function idleDual(state,store){const s=inspectDualObligations({store,heads:state.dualRatingHeads??{},verify:dualArchiveEvidenceVerifiers});return !s.unknown&&![...s.groups.values()].some(g=>!g.closed);}
export function pythonNaturalDeadline({settings,expiresAt,now,remainingMs}){
 req(Number.isSafeInteger(now)&&Number.isFinite(remainingMs)&&remainingMs>=0,'Invalid natural Python budget');
 const end=Math.floor(Math.min(expiresAt,settings.pythonCodingCutoffAt,now+remainingMs,now+settings.maxRunMinutes*60000,now+(settings.maxJobMinutes||settings.maxRunMinutes)*60000,now+2*3600000));return end-now>=PYTHON_COMPLETE_BUDGET_MS+HANDOFF_MARGIN_MS?end:null;
}
/** Called only after a completed natural ordinary job under its actual outer
 * lock; never chooses a model. This intent does not authorize native launch. */
export async function openNaturalPythonOpportunity({home,state,store,settings,preview,ordered,candidate,choice,ordinaryLifecycleId,now=Date.now,signal,verifySource=verifyRunnerSource}={}){
 if(settings.pythonCodingAuto!==true||settings.pythonCodingCutoffAt<=now()||!settings.enabled||candidate?.installed||preview?.hardware?.platform!=='linux'||preview?.hardware?.architecture!=='x64'||signal?.aborted)return status('skipped','natural-python-disabled-or-cutoff');
 if(pythonNaturalDeadline({settings,expiresAt:settings.pythonCodingCutoffAt,now:now(),remainingMs:settings.maxRunMinutes*60000})===null)return status('deferred','natural-python-saved-complete-budget-unavailable');
 try{return await locked(home,state,async checkpoint=>{
  currentSettings(home,settings);req(eq(preview.settings,settings),'Exact natural Python settings differ');const snap=inspectNaturalPythonOpportunities(store);req(!snap.unknown,'Natural Python opportunity archive unverified');if(snap.pending.length>=MAX_PENDING)return status('deferred','natural-python-pending-cap');const sha=candidate.sha256,own=state.owned[sha],life=store.get(ordinaryLifecycleId),prior=state.attempts[choice.key];
  req(prior?.status==='completed'&&prior.scope===choice.scope&&prior.sha256===sha&&prior.archiveIds?.includes(ordinaryLifecycleId)&&own&&!own.deletedAt&&own.sha256===sha&&guardedCompletionProof(life,store,{artifactSha:sha,automationIdentity:choice.key,benchmarkMode:'agent'}),'Exact natural completed owned candidate unavailable');
  const hardwareRow=archive(store,'hardware',preview.hardware),decision=archive(store,'plan',createDualAutomaticDecision({store,preview,ordered,candidate,choice,hardwareRow})),facts=resolveDualAutomaticDecision(decision,store),sourceProof=await verifySource({signal});
  req(validSourceProof(sourceProof)&&!signal?.aborted&&currentSettings(home,settings).pythonCodingCutoffAt>now(),'Exact current Python source or cutoff unavailable');
  const opportunityId=stableHash({kind:NATURAL_PYTHON_OPEN,artifactSha:sha,revision:facts.revision,scope:decision.payload.choiceScope,hardwareDigest:facts.hardwareDigest,sourceDigest:stableHash(sourceProof),protocolDigest:PYTHON_PROTOCOL_DIGEST,configDigest:PYTHON_CONFIG_DIGEST});
  if(snap.opportunities.has(opportunityId))return status('skipped','natural-python-opportunity-already-recorded');
  if(snap.pending.some(o=>o.p.artifactSha===sha))return status('deferred','natural-python-exact-weight-already-pending');
  const expiresAt=Math.min(settings.pythonCodingCutoffAt,now()+MAX_HORIZON_MS),payload={kind:NATURAL_PYTHON_OPEN,schema:1,opportunityId,artifactSha:sha,decision:ref(decision),ordinaryLifecycle:ref(life),sourceProof,ownedIdentityDigest:stableHash(metadataIdentity(own)),expiresAt};
  const r=envelope('plan',payload,{id:'natural-python-op-'+opportunityId});checkpoint();openFacts(store,r);ownedProof(state,{p:payload,f:facts});store.add(r);req(eq(store.get(r.id),r),'Natural Python opportunity not durable');return status('opened','natural-python-exact-weight-pending',{opportunityId,expiresAt});
 });}catch{return status('deferred','natural-python-opportunity-unverified');}
}
async function finish(store,o,now,verifySource,checkpoint){
 const d=o.dispatch;
 if(inspectPythonSessionSafety(store).blocked)return null;const i=d?store.get('python-intent-'+d.p.sessionId):null,f=d?store.get('python-settlement-'+d.p.sessionId):null;
 if(!d&&now<o.p.expiresAt||d&&i&&!f)return null;
 if(d&&!i){let current;try{current=await verifySource({});}catch{return null;}if(!eq(current,o.p.sourceProof))return null;}
 const disposition=!d?'cutoff-unstarted':i?'session-settled':'no-session-intent',payload={kind:NATURAL_PYTHON_CLOSE,schema:1,opportunity:ref(o.row),dispatch:d?ref(d.row):null,disposition,intent:i?ref(i):null,settlement:f?ref(f):null,sourceDigest:d?stableHash(o.p.sourceProof):null};
 const row=envelope('plan',payload,{id:'natural-python-close-'+o.p.opportunityId});checkpoint();const safety=inspectPythonSessionSafety(store);if(safety.blocked)return null;closeFacts(store,row,o,d,safety);store.add(row);req(eq(store.get(row.id),row),'Python opportunity closure not durable');return disposition;
}
/** Current natural coordinator. Actual ticket is minted only after fresh
 * exact repository/hardware/native/owned proofs under both existing locks;
 * the sole guarded scheduler owns all execution and its independent cleanup. */
export async function advanceNaturalPythonOpportunity({home,state,store,settings,hardware,selectSandbox,now=Date.now,remainingMs,signal,verifySource=verifyRunnerSource,collectNative=collectDualStaticNativePlan,collectLocal=collectDualOwnedLocalProof,canDispatch=async()=>true,allowDispatch=true}={}){
 let handedOff=false;try{
 const step=await locked(home,state,async checkpoint=>{
  const snap=inspectNaturalPythonOpportunities(store);req(!snap.unknown,'Natural Python archive unverified');
  for(const o of snap.pending){if(o.dispatch||now()>=o.p.expiresAt){const disposition=await finish(store,o,now(),verifySource,checkpoint);if(!disposition)return {result:status('hold','natural-python-session-cleanup-unresolved')};}}
  const fresh=inspectNaturalPythonOpportunities(store);req(!fresh.unknown,'Natural Python archive unverified');
  const waiting=fresh.pending.sort((a,b)=>at(a.row)-at(b.row)||a.row.id.localeCompare(b.row.id));if(!waiting.length)return {result:status('idle','no-natural-python-opportunity')};
  if(!allowDispatch||settings.pythonCodingAuto!==true||signal?.aborted||!idleDual(state,store))return {result:status('deferred','natural-python-disabled-or-dual-precedence')};
  currentSettings(home,settings);if(!await canDispatch())return {result:status('deferred','natural-python-current-admission-changed')};
  let reason='natural-python-current-evidence-unverified';
  for(const o of waiting){try{
   if(!eq(settings,o.s)){reason='natural-python-current-admission-changed';continue;}
   let deadline=pythonNaturalDeadline({settings,expiresAt:o.p.expiresAt,now:now(),remainingMs:remainingMs()});if(deadline===null){reason='natural-python-complete-budget-unavailable';continue;}
   req(hardware?.source==='detected'&&hardware.platform==='linux'&&hardware.architecture==='x64'&&stableHash(hardwareProfile(hardware,'llama.cpp-cuda'))===o.f.hardwareDigest,'Natural Python current hardware differs');
   const owned=ownedProof(state,o),sourceProof=await verifySource({signal});req(eq(sourceProof,o.p.sourceProof),'Natural Python source changed');
   const hardwareRow=archive(store,'hardware',hardware),binary=await fs.promises.realpath(settings.binary);req(binary===settings.binary,'Natural Python canonical runtime differs');
   const sandboxImage=await selectSandbox?.();if(!sandboxImage)return {result:status('deferred','natural-python-sandbox-unavailable')};
   const native=archive(store,'plan',await collectNative({store,hardwareRow,binary,sourceProof,sandboxImage,alias:dualModelAlias(o.f.v),signal})),local=archive(store,'plan',await collectLocal({store,decision:o.d,managed:path.join(home,'managed-models'),owned,signal})),selection=archive(store,'plan',createDualSelectionPayload({store,decision:o.d,native,local}));
   deadline=pythonNaturalDeadline({settings,expiresAt:o.p.expiresAt,now:now(),remainingMs:remainingMs()});if(deadline===null){reason='natural-python-complete-budget-unavailable';continue;}
   req(!signal?.aborted&&idleDual(state,store)&&currentSettings(home,settings).pythonCodingAuto&&ownedProof(state,o)&&eq(await verifySource({signal}),sourceProof),'Natural Python admission changed before ticket');
   const ticket=await createPythonScheduledTicket({home,store,selection,deadline,signal});checkpoint();const live=inspectNaturalPythonOpportunities(store);req(!live.unknown&&live.pending.some(x=>x.p.opportunityId===o.p.opportunityId&&!x.dispatch)&&![...live.opportunities.values()].some(x=>x.dispatch?.p.sessionId===ticket.sessionId),'Natural Python exact session already handed off');req(ticket.config.limits.maxJobMs>=PYTHON_COMPLETE_BUDGET_MS&&ticket.config.limits.maxRuntimeMs>=PYTHON_COMPLETE_BUDGET_MS,'Natural Python complete session window lost');
   const payload={kind:NATURAL_PYTHON_DISPATCH,schema:1,opportunity:ref(o.row),selection:ref(selection),sessionId:ticket.sessionId,deadline:ticket.config.pythonCoding.deadline},r=envelope('plan',payload,{id:'natural-python-dispatch-'+o.p.opportunityId});dispatchFacts(store,r,o);
   // Once a dispatch could be durable, do not try another candidate even when
   // insertion/readback throws: next locked replay owns resolution.
   handedOff=true;store.add(r);req(eq(store.get(r.id),r),'Natural Python dispatch not durable');
   return {ticket,id:o.p.opportunityId};
  }catch{if(handedOff)throw Error('Natural Python dispatch receipt unverified');if(signal?.aborted)break;reason='natural-python-current-evidence-unverified';}}
  return {result:status('deferred',reason)};
 });
 if(step.result)return step.result;handedOff=true;
 try{const {runScheduledWorkflow}=await import('./scheduled-workflow.js');await runScheduledWorkflow({config:step.ticket.config,home,store,signal,dryRun:false,pythonTicket:step.ticket});}catch{/* Independent archive determines no-child or actual cleanup. */}
 return await locked(home,state,async checkpoint=>{const x=inspectNaturalPythonOpportunities(store),o=x.opportunities.get(step.id);req(!x.unknown&&o&&!o.closed&&o.dispatch,'Natural Python dispatch replay unavailable');const disposition=await finish(store,o,now(),verifySource,checkpoint);return status(disposition?'settled':'hold',disposition??'natural-python-session-cleanup-unresolved',{attempted:true,runtimeStarted:null});});
 }catch{return status(handedOff?'hold':'deferred','natural-python-current-evidence-unverified',handedOff?{attempted:true,runtimeStarted:null}:{});}
}

/** Closure only removes the pending veto. This separate proof revalidates
 * the original completed ordinary job for the pre-existing delete policy. */
export function closedNaturalPythonOrdinaryEvidence({store,state,artifactSha,scope}={}){
 try{const snap=inspectNaturalPythonOpportunities(store);if(snap.unknown||snap.pending.some(o=>o.p.artifactSha===artifactSha))return null;
 for(const o of snap.opportunities.values()){
  if(!o.closed||o.p.artifactSha!==artifactSha||o.d.payload.choiceScope!==scope||o.d.payload.ordinaryScope!==scope||o.s.researchMode!=='off')continue;
  const prior=state.attempts[o.d.payload.choiceKey],life=read(store,o.p.ordinaryLifecycle);ownedProof(state,o);
  if(prior?.status!=='completed'||prior.scope!==scope||prior.sha256!==artifactSha||!prior.archiveIds?.includes(life.id))continue;
  const proof=guardedCompletionProof(life,store,{artifactSha,automationIdentity:o.d.payload.choiceKey,benchmarkMode:'agent'});if(proof)return {...proof,opportunityClosure:ref(o.closed)};
 }return null;
 }catch{return null;}
}
