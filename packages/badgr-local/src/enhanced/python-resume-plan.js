// SPDX-License-Identifier: Apache-2.0
// Read-only phase-two prerequisite. No ticket, lock, write, dispatch or score.
import {stableHash} from './store.js';
import {validSourceProof} from './coverage-finalization.js';
import {hardwareProfile} from './coverage-resume.js';
import {metadataIdentity} from './file-identity.js';
import {pythonCohortManifest,recoverPythonCohort} from './python-coding-archive.js';
import {inspectPythonSessionSafety,PYTHON_SESSION_SETTLEMENT} from './python-session-safety.js';
import {PYTHON_CASES} from './python-coding.js';
import {PYTHON_CASE_BUDGET_MS,PYTHON_LOAD_COLLECT_RESERVE_MS,PYTHON_SEAL_RESERVE_MS} from './python-scheduled-session.js';
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),req=(ok,m)=>{if(!ok)throw Error(m)};
const GIB=2**30,MIB=2**20,HANDOFF=5000,MAX_GROUP=4,MAX_PENDING=2;
const base=()=>({schema:1,advisoryOnly:true,dispatchAuthorized:false,measured:false,comparisonEligible:false});
export function pythonResumeBudget({settings,remainingMs,expiresAt,now,missing}){
 req(Number.isSafeInteger(now)&&Number.isFinite(remainingMs)&&remainingMs>=0&&Number.isSafeInteger(expiresAt)&&Number.isInteger(missing)&&missing>=0&&missing<=PYTHON_CASES.length,'Invalid Python resume budget');
 req(Number.isInteger(settings?.maxRunMinutes)&&settings.maxRunMinutes>0&&Number.isInteger(settings?.maxJobMinutes)&&settings.maxJobMinutes>=0&&Number.isSafeInteger(settings?.pythonCodingCutoffAt),'Exact Python resume cutoff and limits required');
 const deadline=Math.floor(Math.min(expiresAt,settings.pythonCodingCutoffAt,now+remainingMs,now+settings.maxRunMinutes*60000,now+(settings.maxJobMinutes||settings.maxRunMinutes)*60000,now+2*3600000));
 const count=Math.max(0,Math.min(missing,MAX_GROUP,Math.floor((deadline-now-PYTHON_LOAD_COLLECT_RESERVE_MS-PYTHON_SEAL_RESERVE_MS-HANDOFF)/PYTHON_CASE_BUDGET_MS)));
 return {caseCount:count,deadline:count?deadline:null,reservedMs:count?PYTHON_LOAD_COLLECT_RESERVE_MS+PYTHON_SEAL_RESERVE_MS+HANDOFF+count*PYTHON_CASE_BUDGET_MS:0};
}
function finals(store,cohortId){const out=[];for(let offset=0;offset<10000;offset+=100){const page=store.list({kind:'plan',payloadKind:'python-coding-finalization',offset,limit:100});req(Array.isArray(page)&&page.length<=100,'Invalid Python finalization index');out.push(...page.filter(r=>r.payload?.cohortId===cohortId));req(out.length<=PYTHON_CASES.length,'Python finalization bound exceeded');if(page.length<100)return out;}throw Error('Python finalization scan bound exceeded');}
function review(store,{cohort,owned,expiresAt},settings,hardware,sourceProof,now,remainingMs){
 try{
  req(eq(cohort,pythonCohortManifest(cohort?.manifest)),'Invalid Python cohort');const m=cohort.manifest;
  req(hardware?.source==='detected'&&hardware.platform==='linux'&&hardware.architecture==='x64'&&eq(hardwareProfile(hardware,m.runtimeKind),m.hardware),'Python hardware changed');
  req(validSourceProof(sourceProof)&&sourceProof.closureDigest===m.source.closureDigest,'Python source changed');
  req(owned?.sha256===m.artifactSha256&&!owned.deletedAt&&!owned.ownerWeightReleaseCompletedId&&!['intent','uncertain'].includes(owned.cacheEviction?.phase)&&owned.sourceVariant?.revision===m.revision&&owned.sourceVariant.repo===m.model.repository&&owned.sourceVariant.quantization===m.model.quantization&&owned.sourceVariant.files?.some(f=>f.path===m.model.filename&&f.sha256===m.artifactSha256&&f.sizeBytes===m.model.sizeBytes)&&Number.isSafeInteger(owned.size)&&owned.size===m.model.sizeBytes&&Number.isFinite(owned.dev)&&Number.isFinite(owned.ino)&&Number.isFinite(owned.mtimeMs),'Exact current Python owned identity unavailable');
  const ownedDigest=stableHash(metadataIdentity(owned));
  const r=recoverPythonCohort({store,cohort}),history=finals(store,cohort.identity);req(history.length===r.testEvidence.length&&history.length>0,'No independently finalized prior Python batch');
  let guard=null,last=0;const sessions=new Set();
  for(const f of history){const p=f.payload,life=store.get(p.lifecycleId),batch=store.get(p.batchId),id=life?.payload?.automationIdentity,settle=store.get('python-settlement-'+id),intent=store.get('python-intent-'+id),g=life?.payload?.memorySafety;
   req(hex(id)&&!sessions.has(id)&&intent?.payload?.artifactId==='sha256:'+m.artifactSha256&&intent.payload.sourceDigest===stableHash(sourceProof)&&settle?.payload?.kind===PYTHON_SESSION_SETTLEMENT&&settle.payload.disposition==='owned-child-cleaned'&&settle.payload.lifecycle?.id===life.id&&settle.payload.lifecycle.digest===stableHash(life)&&settle.payload.sourceDigest===stableHash(sourceProof)&&eq(batch.payload.sourceBefore,sourceProof)&&batch.payload.artifactIdentityDigest===ownedDigest&&life.payload.pythonCodingArtifactIdentityDigest===ownedDigest,'Python finalized batch settlement/ownership changed');
   req(g.ceilingBytes===Math.floor(settings.maxMemoryGiB*GIB)&&g.ceilingBytes<=8*GIB&&g.hostReserveBytes===2*GIB&&g.gpuReserveBytes===768*MIB&&g.sampleIntervalMs===200&&g.sampleTimeoutMs===1400,'Python guard policy changed');
   const exact={ceilingBytes:g.ceilingBytes,hostReserveBytes:g.hostReserveBytes,gpuReserveBytes:g.gpuReserveBytes,sampleIntervalMs:g.sampleIntervalMs,sampleTimeoutMs:g.sampleTimeoutMs};req(guard===null||eq(guard,exact),'Python guard sampling changed');guard=exact;sessions.add(id);last=Math.max(last,Date.parse(settle.at));
  }
  // The original writer chooses the first missing fixture. A hole is not a
  // permitted resume roster; an orphan is already refused by archive replay.
  const measured=new Set(r.evidence.map(x=>x.caseId)),prefix=PYTHON_CASES.slice(0,measured.size).map(x=>x.id);req(prefix.every(x=>measured.has(x)),'Non-prefix Python case history');
  const missing=PYTHON_CASES.slice(measured.size).map(x=>x.id),budget=pythonResumeBudget({settings,remainingMs,expiresAt,now,missing:missing.length});
  return {cohortId:cohort.identity,status:missing.length?(budget.caseCount?'resume-planned':'insufficient-budget'):'already-complete',finalizedCases:measured.size,expectedCases:PYTHON_CASES.length,finalizedGroups:measured.size*3,remainingCases:missing.length,lastSettledAt:last,caseIds:missing.slice(0,budget.caseCount),...budget};
 }catch{return {cohortId:hex(cohort?.identity)?cohort.identity:null,status:'history-or-identity-unverified',caseIds:[]};}
}
// Supplied current facts remain advisory. No caller evidence grants launch.
export function planPythonResume({store,settings,hardware,sourceProof,candidates,remainingMs,now=Date.now()}={}){
 if(settings?.enabled!==true||settings?.pythonCodingAuto!==true)return {...base(),status:'disabled',selected:null,candidates:[]};
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(settings.pythonCodingCutoffAt)||now>=settings.pythonCodingCutoffAt)return {...base(),status:'cutoff',selected:null,candidates:[]};
 if(!Array.isArray(candidates)||candidates.some(c=>!c||typeof c!=='object')||candidates.length>MAX_PENDING||new Set(candidates.map(c=>c?.cohort?.identity)).size!==candidates.length||new Set(candidates.map(c=>c?.cohort?.manifest?.artifactSha256)).size!==candidates.length)return {...base(),status:'candidate-roster-unverified',selected:null,candidates:[]};
 if(hardware?.platform!=='linux'||hardware?.architecture!=='x64'||hardware?.source!=='detected'||!Number.isFinite(settings.maxMemoryGiB)||settings.maxMemoryGiB<=0||settings.maxMemoryGiB>8)return {...base(),status:'native-or-guard-unavailable',selected:null,candidates:[]};
 if(inspectPythonSessionSafety(store).blocked)return {...base(),status:'session-cleanup-unresolved',selected:null,candidates:[]};
 const rows=candidates.map(c=>review(store,c,settings,hardware,sourceProof,now,remainingMs));
 const selected=rows.filter(r=>r.status==='resume-planned').sort((a,b)=>a.lastSettledAt-b.lastSettledAt||a.finalizedCases-b.finalizedCases||a.cohortId.localeCompare(b.cohortId))[0]??null;
 return {...base(),status:selected?'resume-planned':'no-admissible-resume',selected,candidates:rows};
}
