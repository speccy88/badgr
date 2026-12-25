// SPDX-License-Identifier: Apache-2.0
// Dormant owned runtime adapter. No scheduler import/registration or launch.
// Future caller must retain its existing automation+schedule ownership locks
// from prelaunch admission through lifecycle and finalization.
import {envelope,stableHash} from './store.js';
import {PYTHON_CASES,buildPythonCodingRequest,pythonCodingRequestDigest} from './python-coding.js';
import {collectPythonCodingCohort,runPythonCodingCase} from './python-coding-runtime.js';
import {pythonArchiveCasePayloads,pythonArchiveSessionEvidence,pythonCohortManifest,pythonReservationId,recoverPythonCohort} from './python-coding-archive.js';
const req=(v,m)=>{if(!v)throw Error(m)};
const id=v=>typeof v==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(v);
const ref=r=>({id:r.id,digest:stableHash(r)});
export async function createPythonCodingWriter({store,scope,...native}={}){
 // No supplied cohort, precomputed result, score, alternate runner, model
 // loader or test seam. The actual branded native collector owns the proof.
 req(store&&['add','get','list','ingest'].every(k=>typeof store[k]==='function')&&scope&&Object.keys(scope).sort().join(',')==='automationIdentity,scheduleRunId'&&id(scope.scheduleRunId)&&id(scope.automationIdentity),'Exact private Python archive scope unavailable');
 const before=await collectPythonCodingCohort({store,...native});
 const cohort=pythonCohortManifest(before.manifest);req(cohort.identity===before.identity,'Python native cohort mismatch');
 const prior=recoverPythonCohort({store,cohort});const measured=new Set(prior.evidence.map(c=>c.caseId)),attempts=[];
 let inflight=false,failed=false,closed=false;
 const common={...scope,scheduled:true,benchmarkMode:'python-coding',artifactId:'sha256:'+cohort.manifest.artifactSha256,cohortId:cohort.identity},make=(payload,options)=>envelope('plan',{...payload,...common},options),processDigest=stableHash(before.processIsolation);
 const commit=records=>{req(store.ingest(records)===records.length,'Python archive append incomplete');for(const record of records)req(stableHash(store.get(record.id))===stableHash(record),'Python archive readback mismatch');};
 async function runNext(){
  req(!closed&&!failed&&!inflight,'Python writer unavailable after error/close or concurrent call');native.signal?.throwIfAborted();
  const c=PYTHON_CASES.find(c=>!measured.has(c.id));if(!c)return null;
  inflight=true;
  try{
   const reserve=make({kind:'python-coding-reservation',caseId:c.id,requestDigest:pythonCodingRequestDigest(c.id,buildPythonCodingRequest(c.id,cohort.manifest.modelAlias)),runtimeProcessDigest:processDigest},{id:pythonReservationId(cohort.identity,c.id)});
   // Deterministic case ID remains even if the native response or process dies.
   // No replay across writers. Existing locks are still mandatory.
   req(!store.get(reserve.id)&&store.add(reserve)===true&&stableHash(store.get(reserve.id))===stableHash(reserve),'Python case already reserved or reservation not durable');
   const result=await runPythonCodingCase({cohort:before,caseId:c.id,signal:native.signal});
   const {groupPayloads,attemptPayload}=pythonArchiveCasePayloads({cohort,caseRecord:result}),groups=groupPayloads.map(g=>make(g)),attempt=make({...attemptPayload,reservation:ref(reserve),groups:groups.map(ref)});
   commit([...groups,attempt]);attempts.push(ref(attempt));
   if(!['measured','invalid-answer'].includes(result.trial.status)){failed=true;throw Error('Python infrastructure incomplete; archived permanently, not ranked');}
   measured.add(c.id);return {caseId:c.id,attemptId:attempt.id};
  }catch(e){failed=true;throw e;}finally{inflight=false;}
 }
 async function sealBatch(){
  req(!closed&&!failed&&!inflight&&attempts.length>0,'No complete Python batch to seal');closed=true;
  const after=await collectPythonCodingCohort({store,...native}),session=make(pythonArchiveSessionEvidence({before,after}));
  const batch=make({kind:'python-coding-batch',cohort,modelEvidence:before.modelEvidence,sourceBefore:before.sourceProof,session:ref(session),sessionDigest:stableHash(session),runtimeProcessDigest:processDigest,artifactIdentityDigest:before.artifactIdentityDigest,attempts});
  commit([session,batch]);
  // Caller must unload, close actual watchdog, independently verify source
  // after cleanup, append real scheduled-result and finalize. No score here.
  return {batchId:batch.id,pythonCodingSessionDigest:stableHash(session),pythonCodingProcessDigest:processDigest,pythonCodingArtifactIdentityDigest:before.artifactIdentityDigest};
 }
 const selectionEvidence=Object.freeze({engineDigest:stableHash(before.manifest.engine),hardwareDigest:stableHash(before.manifest.hardware),sourceDigest:stableHash(before.sourceProof),artifactIdentityDigest:before.artifactIdentityDigest});
 return Object.freeze({cohortId:cohort.identity,selectionEvidence,runNext,sealBatch,remaining:()=>PYTHON_CASES.length-measured.size});
}
