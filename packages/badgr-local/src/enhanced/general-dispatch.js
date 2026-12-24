// SPDX-License-Identifier: Apache-2.0
// Pure opt-in planner for the existing automatic selection/locked scheduler.
// No discovery/download/launch/delete, no new ranking, no persistence.
import path from 'node:path';
import {stableHash} from './store.js';
import {GENERAL_PROTOCOL,GENERAL_CONFIG} from './general-intelligence.js';
import {verifyGeneralDiscoveryReference} from './general-model-identity.js';
import {validGeneralCohort,recoverGeneralCohort} from './general-archive.js';
import {verifiedLfm3Capability,lfm3ArtifactModality} from './lfm3-capability.js';
const GIB=2**30,hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
const inside=(root,file)=>{const r=path.relative(root,file);return r!==''&&!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r);};
const utc=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function scan(store,kind,predicate){
 const out=[];
 for(let offset=0;offset<10000;offset+=100){
  const rows=store.list({kind:'plan',payloadKind:kind,limit:100,offset});
  out.push(...rows.filter(predicate));
  req(out.length<=512,'General historical selection bound exceeded');
  if(rows.length<100)return out;
 }
 throw Error('General historical selection bound exceeded');
}
function findCohort({store,selected,reference,activeCohortId}){
 const artifactId='sha256:'+selected.sha256;
 const finalRows=scan(store,'general-batch-finalization',r=>r.payload.artifactId===artifactId);
 const cohorts=new Map();
 for(const r of finalRows){
  const c=store.get(r.payload.batchId)?.payload?.cohort;
  req(validGeneralCohort(c),'Invalid prior General cohort; automatic selection deferred');
  const m=c.manifest.model;
  if(m.repository!==reference.repository||m.revision!==selected.variant.revision||m.quantization!==reference.quantization||m.filename!==reference.filename||m.sizeBytes!==reference.sizeBytes||m.artifactSha256!==selected.sha256)continue;
  cohorts.set(c.identity,c);
 }
 // A model answer without a guarded finalization must not be silently
 // repeated in a new automatic cohort.
 for(const r of scan(store,'general-attempt',r=>r.payload.artifactId===artifactId&&r.payload.trial?.status==='ok')){
  if(!cohorts.has(r.payload.cohortId))throw Error('Unfinalized actual General answer for selected artifact; automatic quarantine');
 }
 if(activeCohortId!==undefined){req(hex(activeCohortId)&&cohorts.has(activeCohortId),'Expected active General cohort unavailable');req(cohorts.size===1,'Multiple exact General cohorts require explicit review');}
 if(cohorts.size>1)throw Error('Multiple exact General cohorts require explicit review');
 if(!cohorts.size)return null;
 const c=cohorts.values().next().value;
 return {cohort:c,...recoverGeneralCohort({store,cohort:c})};
}
export function planGeneralDispatch({enabled=false,selected,automaticSelectionVerified=false,catalogId,store,verifiedLocal,modelRoots,runtimeBinary,runtimeCapability,hardware,settings={},approvedUntil,nextBatchOrdinal,activeCohortId,sourceClosureDigest,hardwareIdentityDigest,now=Date.now(),jobBudgetMs}={}){
 const base={kind:'general-dispatch-plan',measured:false,runtimeStarted:false,noDownloads:true,retentionHold:null};
 const stop=(state,reason,extra={})=>({...base,state,reason,...extra});
 if(!enabled)return stop('disabled','Explicit General opt-in required');
 try{
  req(automaticSelectionVerified===true&&selected?.eligible===true&&selected.fit?.allowed===true&&hex(selected.sha256)&&typeof selected.id==='string'&&selected.id.length>0&&selected.id.length<=512,'Existing automatic eligible candidate selection required');
  const v=selected.variant,f=v?.files?.[0];
  req(v?.source==='huggingface'&&v.format==='gguf'&&v.complete===true&&v.gated===false&&v.files?.length===1&&v.weightBytes===selected.bytes&&f?.sha256===selected.sha256,'Selected candidate has no exact public publisher identity');
  const reference={catalogId,variantId:v.id,repository:v.repo,quantization:v.quantization,filename:f.path,sizeBytes:f.sizeBytes};
  verifyGeneralDiscoveryReference({store,reference,revision:v.revision,sha256:selected.sha256});
  // Check completion before any possible reacquisition. A completed eligible
  // cohort releases only the General hold; existing deletion policy decides.
  const prior=findCohort({store,selected,reference,activeCohortId});
  if(prior?.scorecard.complete)return stop('skip-complete','Exact General cohort already complete; no re-download or repeated benchmark',{cohortId:prior.cohort.identity,retention:'release-general-hold'});
  req(utc(approvedUntil)&&Number.isFinite(now)&&now<Date.parse(approvedUntil)&&Number.isSafeInteger(jobBudgetMs)&&jobBudgetMs>0,'Explicit future cutoff and current job budget required');
  req(Number.isInteger(nextBatchOrdinal)&&nextBatchOrdinal>=1&&nextBatchOrdinal<=512&&hex(sourceClosureDigest)&&hex(hardwareIdentityDigest),'Exact source/hardware dispatch identity and durable ordinal required');
  if(prior){
   req(prior.cohort.provenance.sourceClosureDigest===sourceClosureDigest&&prior.cohort.provenance.hardwareIdentityDigest===hardwareIdentityDigest,'Active General cohort source or hardware drift; do not start another cohort');
  }
  req(path.isAbsolute(runtimeBinary)&&verifiedLfm3Capability(runtimeCapability)&&hardware?.platform==='linux'&&hardware.architecture==='x64'&&hardware.gpus?.filter(g=>g.vendor==='nvidia').length===1,'Linux single CUDA exact native reference unavailable');
  const memory=Math.min(8*GIB,Math.floor(settings.maxMemoryGiB*GIB)),modelBytes=Math.min(512*GIB,Math.floor(settings.maxModelGiB*GIB));
  req(Number.isSafeInteger(memory)&&memory>=256*2**20&&Number.isSafeInteger(modelBytes)&&modelBytes>0&&selected.bytes<=Math.min(memory,modelBytes),'Selected candidate exceeds approved fixed General resource ceiling');
  const available=Math.floor(Math.min(24*60*60*1000,jobBudgetMs,Date.parse(approvedUntil)-now-15000));
  // Reserve 120s startup and 65s stabilization, 30s/case plus 5s margin.
  const cap=Math.min(9,54-(prior?.observed.length??0),Math.floor((available-185000)/35000));
  if(cap<1)return stop('defer-cutoff','Insufficient cutoff-safe budget for an isolated General batch',{cohortId:prior?.cohort.identity??null,retention:'release-general-hold'});
  req(verifiedLocal&&verifiedLocal.sha256===selected.sha256&&verifiedLocal.size===selected.bytes&&path.isAbsolute(verifiedLocal.file)&&verifiedLocal.authorizedLocal===true&&Array.isArray(modelRoots)&&modelRoots.length>0&&modelRoots.every(r=>path.isAbsolute(r))&&modelRoots.some(r=>inside(r,verifiedLocal.file)),'Exact authorized local artifact unavailable; no acquisition requested');
  const alias=typeof selected.model==='string'&&/^[A-Za-z0-9 ._():+-]{1,180}$/.test(selected.model)?selected.model:v.repo.split('/').at(-1)+' '+v.quantization;
  req(/^[A-Za-z0-9 ._():+-]{1,180}$/.test(alias),'Unsafe model display alias');
  // Scheduler owns the text-only decoder suffix; do not append it twice on resume.
  const priorAlias=prior?.cohort.manifest.modelAlias;
  const modelName=priorAlias&&lfm3ArtifactModality(selected.sha256,v.revision)==='text-only-decoder'?priorAlias.replace(/ \(text-only decoder\)$/,''):priorAlias??alias;
  const expectedCohortId=prior?.cohort.identity;
  const identity=stableHash({protocol:GENERAL_PROTOCOL,artifactSha256:selected.sha256,revision:v.revision,reference:{repository:reference.repository,quantization:reference.quantization,filename:reference.filename,sizeBytes:reference.sizeBytes},sourceClosureDigest,hardwareIdentityDigest,expectedCohortId:expectedCohortId??null,nextBatchOrdinal});
  const config={enabled:true,benchmarkMode:'general-intelligence',generalIntelligence:{batchId:'auto-gi-'+identity.slice(0,48),batchCap:cap,...(expectedCohortId?{expectedCohortId}:{})},profile:{id:'auto-general-'+identity.slice(0,48)},fitPolicy:'safe-fit',modelRoots:[...modelRoots],candidates:[{id:selected.id,sha256:selected.sha256,revision:v.revision,modelName,modelPath:verifiedLocal.file,generalModel:reference,backend:{kind:'llama.cpp-cuda',binary:runtimeBinary,config:{}}}],benchmark:{contextTokens:GENERAL_CONFIG.contextTokens,maxTokens:GENERAL_CONFIG.maxTokens,seed:GENERAL_CONFIG.seed,requestTimeoutMs:30000},limits:{maxCandidates:1,maxMemoryBytes:memory,maxModelBytes:modelBytes,maxRuntimeMs:available,maxJobMs:available}};
  return {...base,state:'planned',reason:'Exact existing auto-selected local artifact; recheck guarded runtime and cohort before inference',cohortId:expectedCohortId??null,config,retentionHold:{kind:'general-active-cohort-hold-v1',artifactSha256:selected.sha256,expectedCohortId:expectedCohortId??null,dispatchId:identity,expiresAt:approvedUntil,releaseOn:['complete','cutoff','quarantine'],persistBeforeDispatch:true},retention:'protect-current-artifact-only'};
 }catch(e){const reason=String(e.message).slice(0,200);return stop('deferred',reason,{retention:/quarantin/i.test(reason)||utc(approvedUntil)&&Number.isFinite(now)&&now>=Date.parse(approvedUntil)?'release-general-hold':'leave-existing-general-hold-until-expiry'});}
}
