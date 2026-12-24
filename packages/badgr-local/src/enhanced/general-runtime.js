import {normalizeGeneralModelReference,validateGeneralModelDescriptor} from './general-model-identity.js';
import {CLOSED_BOOK_LAUNCHER_SHA} from './general-isolation.js';
// SPDX-License-Identifier: Apache-2.0
import path from 'node:path';
import {GENERAL_CONFIG,GENERAL_PROTOCOL,GENERAL_PROTOCOL_DIGEST,GENERAL_CONFIG_DIGEST,GENERAL_CASES,GENERAL_DOMAINS,generalPlan,scoreGeneralIntelligence,validateGeneralProvenance} from './general-intelligence.js';
import {stableHash} from './store.js';
import {verifiedLfm3Capability} from './lfm3-capability.js';
import {hardwareProfile,collectRunningEngineFingerprint} from './coverage-resume.js';
import {validSourceProof} from './coverage-finalization.js';
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const same=(a,b)=>stableHash(a)===stableHash(b);
export function validateGeneralMode(config,candidates,s){
 req(candidates.length===1&&candidates[0].backend.kind==='llama.cpp-cuda'&&path.isAbsolute(candidates[0].backend.binary),'General reference requires one exact owned absolute CUDA native runtime');
 const c=candidates[0],b=c.backend.config;normalizeGeneralModelReference(c.generalModel);
 req(!c.backend.optimization&&!config.allowDownloads&&!config.practicalFollowup&&!config.coverageOnly&&!config.captureQuickBaselineProof&&!config.domainBackfill&&!s.study&&!s.domainStudy&&!s.promote&&!s.aiJudge,'General is isolated from agent, SSD, downloads and other studies');
 req(!config.plan||config.plan.decisions?.length===1&&config.plan.decisions[0].id===c.id&&config.plan.decisions[0].decision==='benchmark-local','General requires one explicitly authorized candidate');
 req(/^[a-f0-9]{40}$/.test(c.revision??'')&&s.fitPolicy==='safe-fit'&&Number.isSafeInteger(s.maxMemoryBytes)&&s.maxMemoryBytes<=8*2**30&&s.maxMemoryBytes>0&&s.contextTokens===4096&&s.maxTokens===256&&s.seed===GENERAL_CONFIG.seed&&(!config.benchmark?.sampling||Object.keys(config.benchmark.sampling).length===0),'General requires exact revision, safe fit, <=8GiB and fixed protocol settings');
 req(Object.keys(b).every(k=>['contextTokens','batchSize','microbatchSize','gpuLayers','cacheTypeK','cacheTypeV'].includes(k))&&(b.contextTokens??4096)===4096&&(b.batchSize??256)===256&&(b.microbatchSize??256)===256&&(b.gpuLayers??10000)===10000&&['f16',undefined].includes(b.cacheTypeK)&&['f16',undefined].includes(b.cacheTypeV),'Unsupported General launch override');
 req(config.generalIntelligence&&Object.keys(config.generalIntelligence).every(k=>['batchCap','batchId','expectedCohortId'].includes(k))&&Number.isInteger(config.generalIntelligence.batchCap)&&config.generalIntelligence.batchCap>=1&&config.generalIntelligence.batchCap<=54&&/^[a-zA-Z0-9._-]{1,100}$/.test(config.generalIntelligence.batchId??'')&&(config.generalIntelligence.expectedCohortId===undefined||hex(config.generalIntelligence.expectedCohortId)),'General requires explicit unique batchId and batchCap 1–54');
 return true;
}
const has=(help,flag)=>new RegExp('(?:^|[\\s,])'+flag+'(?=[\\s,=]|$)','m').test(help);
export function generalNativeLaunchArgs(help,strictArgs,b){
 req(Object.keys(b).every(k=>['contextTokens','batchSize','microbatchSize','gpuLayers','cacheTypeK','cacheTypeV'].includes(k))&&b.contextTokens===4096&&b.batchSize===256&&b.microbatchSize===256&&b.gpuLayers===10000&&b.cacheTypeK==='f16'&&b.cacheTypeV==='f16','Invalid fixed General launch');
 req(strictArgs.includes('--device')&&strictArgs[strictArgs.indexOf('--device')+1]==='CUDA0'&&strictArgs.includes('--fit')&&strictArgs[strictArgs.indexOf('--fit')+1]==='off','General reference requires single CUDA0, no automatic fit');
 for(const f of ['--alias','--offline','--parallel','--seed','--temp','--top-k','--top-p','--min-p','--repeat-penalty','--reasoning-budget','--no-cache-prompt','--n-predict'])req(has(help,f),'Native runtime lacks required General flag '+f);
 return ['--seed','47381','--temp','0','--top-k','40','--top-p','1','--min-p','0','--repeat-penalty','1','--reasoning-budget','0','--no-cache-prompt','--n-predict','256'];
}
export function verifyGeneralDefaults(props,{alias,modelPath,isolation}={}){
 // Exact b13688 server-context.cpp get_res_props sets only tparams.sampling;
 // its default n_predict/cache fields are NOT effective task readbacks.
 // Verify exported sampling/context/alias positively; cache, reasoning budget
 // and output cap are verified in exact native /proc cmdline + exact body.
 const g=props?.default_generation_settings,p=g?.params;
 req(isolation?.exactNativeCommandVerified===true&&g&&p&&g.n_ctx===4096&&props.total_slots===1&&props.model_alias===alias&&props.model_path===modelPath&&props.modalities?.vision===false&&props.modalities?.audio===false&&props.modalities?.video===false&&p.seed===47381&&p.temperature===0&&p.top_k===40&&p.top_p===1&&p.min_p===0&&p.repeat_penalty===1,'Exact native General default sampling/context/text identity unavailable');
 return {contextTokens:4096,parallel:1,seed:47381,temperature:0,topK:40,topP:1,minP:0,repeatPenalty:1,maxTokens:256,reasoningBudget:0,cachePrompt:false,source:'native-props-sampling-and-exact-pinned-command'};
}
export async function collectGeneralCohort({candidate,modelProof,load,backend,hardware,source,signal}){
 req(validateGeneralModelDescriptor(modelProof?.model)&&modelProof.model.artifactSha256===candidate.sha256&&modelProof.model.revision===candidate.revision,'Exact verified General publisher model identity unavailable');
 req(validSourceProof(source)&&load?.managed===true&&load.generalEvidence?.isolation?.externalNetworkDeniedVerified===true&&verifiedLfm3Capability(load.generalEvidence.capability)&&load.model===candidate.modelName&&load.residency==='gpu-reported-full','Exact General runtime/source evidence unavailable');
 const engine=await collectRunningEngineFingerprint({load,backend,signal});
 req(engine.executable===load.generalEvidence.capability.executableSha256&&engine.libraries.some(x=>x.sha256===load.generalEvidence.capability.librarySha256),'Actual mapped native runtime differs from official identity');
 const isolation=load.generalEvidence.isolation,defaults=load.generalEvidence.defaults;
 req(isolation.launcherSha256===CLOSED_BOOK_LAUNCHER_SHA&&source.files.some(f=>f.path==='packages/badgr-local/src/enhanced/closed-book-launcher.py'&&f.sha256===isolation.launcherSha256),'Actual isolation launcher differs from verified source closure');
 req(same(defaults,{contextTokens:4096,parallel:1,seed:47381,temperature:0,topK:40,topP:1,minP:0,repeatPenalty:1,maxTokens:256,reasoningBudget:0,cachePrompt:false,source:'native-props-sampling-and-exact-pinned-command'}),'Exact effective General settings mismatch');
 const manifest={protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,configDigest:GENERAL_CONFIG_DIGEST,artifactSha256:candidate.sha256,revision:candidate.revision,model:modelProof.model,runtimeKind:candidate.backend.kind,engine,hardware:hardwareProfile(hardware,candidate.backend.kind),source:{closureDigest:source.closureDigest},defaults,launchConfig:load.config,isolation:{protocol:isolation.protocol,filterSha256:isolation.filterSha256,launcherSha256:isolation.launcherSha256},modelAlias:load.model};
 const identity=stableHash(manifest),provenance={protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,effectiveConfigDigest:GENERAL_CONFIG_DIGEST,artifactSha256:candidate.sha256,runtimeIdentityDigest:stableHash({engine,defaults,launchConfig:load.config}),sourceClosureDigest:source.closureDigest,executionIsolationDigest:stableHash(manifest.isolation),hardwareIdentityDigest:stableHash(manifest.hardware),runtimeKind:candidate.backend.kind,modelAlias:load.model,directTextVerified:true,toolsDisabledVerified:true,externalNetworkDeniedVerified:true,independentTurnsVerified:true,watchdogArmed:true};
 validateGeneralProvenance(provenance);return {identity,manifest,provenance};
}
export function balancedGeneralPlan(alias){
 const all=generalPlan(alias),order=[0,2,4,1,3,5];
 return order.flatMap(i=>GENERAL_DOMAINS.map(domain=>all.filter(x=>x.domain===domain)[i]));
}
export async function runGeneralBatch({backend,cohort,prior=[],cap=54,signal,remainingMs,timeoutMs=30000,onAttempt=()=>{}}){
 req(typeof backend?.generateGeneral==='function'&&hex(cohort?.identity)&&Number.isInteger(cap)&&cap>0&&cap<=54,'Exact owned General adapter and batch required');
 validateGeneralProvenance(cohort.provenance);
 const observed=new Set(prior.map(t=>t.caseId));req(observed.size===prior.length&&prior.every(t=>t.status==='ok'),'Prior General observations are not unique measured cases');
 const attempts=[];for(const p of balancedGeneralPlan(cohort.provenance.modelAlias).filter(x=>!observed.has(x.id)).slice(0,cap)){
  if(signal?.aborted||remainingMs()<timeoutMs+5000)break;
  const base={caseId:p.id,caseHash:p.caseHash,requestDigest:p.requestDigest};
  let attempt;
  try{
   const r=await backend.generateGeneral(p.id,{signal,timeoutMs});
   if(signal?.aborted){attempt={...base,status:'guard-aborted'};}
   else{
    req(r?.actualInference===true&&r.isolationVerified===true&&r.toolCalls===0&&r.externalRequests===0&&r.responseModel===cohort.provenance.modelAlias&&(['stop','length'].includes(r.finishReason)&&r.returnedToolCalls===0||r.finishReason==='tool_calls'&&Number.isInteger(r.returnedToolCalls)&&r.returnedToolCalls>0)&&typeof r.text==='string'&&Number.isFinite(r.elapsedMs)&&r.elapsedMs>0,'General direct inference or isolation proof unavailable');
    attempt={...base,status:'ok',actualInference:true,isolationVerified:true,toolCalls:0,externalRequests:0,responseModel:r.responseModel,finishReason:r.finishReason,returnedToolCalls:r.returnedToolCalls,answer:r.text,elapsedMs:r.elapsedMs};
   }
  }catch(e){attempt={...base,status:signal?.aborted?'guard-aborted':e.code==='timeout'?'timeout':e.code==='protocol_error'?'protocol-error':'inference-error'};}
  attempts.push(attempt);await onAttempt(attempt);if(attempt.status!=='ok')break;
 }
 return {attempts,complete:prior.length+attempts.filter(a=>a.status==='ok').length===GENERAL_CASES.length};
}
