/** Explicit local LFM3 image path. Never accepted by ordinary text workflows. SPDX-License-Identifier: Apache-2.0 */
import path from 'node:path';
import {VISION_PROTOCOL,VISION_LIMITS,VISION_PINS,VISION_CASES,buildVisionRequest,assertVisionRequest,visionRequestDigest,validateVisionProvenance} from './vision-protocol.js';
import {verifiedLfm3Capability} from './lfm3-capability.js';
const GIB=2**30;
export const VISION_PROJECTOR_BUDGET_BYTES=VISION_PINS.projector.bytes+GIB; // conservative policy, not observed allocation
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
export function normalizeVisionProjector(value){
 req(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')==='modelPath,sha256','Explicit local projector path and SHA required');
 req(typeof value.modelPath==='string'&&path.isAbsolute(value.modelPath)&&path.basename(value.modelPath)===VISION_PINS.projector.name&&value.sha256===VISION_PINS.projector.sha256,'Exact official Q8_0 projector required');
 return {modelPath:value.modelPath,sha256:value.sha256};
}
export function visionDecoderPin(candidate){
 // Current guarded LFM3 fit recognizes only Q4_K_M. Do not use generic Q5 fallback.
 const d=VISION_PINS.decoders[0];
 req(candidate?.sha256===d.sha256&&candidate.revision===d.revision&&path.basename(candidate.modelPath)===d.name,'Exact guarded LFM3-VL Q4_K_M decoder required');
 return d;
}
export function validateVisionMode(config,candidates,settings){
 req(candidates.length===1&&candidates[0].visionProjector&&candidates[0].backend.kind==='llama.cpp-cuda','Vision requires one exact owned CUDA decoder and projector');
 const c=candidates[0];visionDecoderPin(c);normalizeVisionProjector(c.visionProjector);
 req((!config.plan||config.plan.decisions?.length===1&&config.plan.decisions[0].id===c.id&&config.plan.decisions[0].decision==='benchmark-local')&&(!config.benchmark?.sampling||Object.keys(config.benchmark.sampling).length===0),'Vision accepts only the exact single candidate and fixed sampling');
 req(!c.backend.optimization&&!config.practicalFollowup&&!config.coverageOnly&&!config.captureQuickBaselineProof&&!config.domainBackfill&&!settings.study&&!settings.domainStudy&&!settings.promote&&!settings.aiJudge&&!config.allowDownloads,'Vision is isolated from text/agent/SSD/download workloads');
 req(settings.fitPolicy==='safe-fit'&&settings.maxMemoryBytes<=8*GIB&&settings.contextTokens===VISION_LIMITS.contextTokens&&settings.maxTokens===VISION_LIMITS.maxTokens&&settings.seed===VISION_LIMITS.seed,'Vision protocol requires safe-fit, <=8GiB, fixed context/output/seed');
 const b=c.backend.config;
 req(Object.keys(b).every(k=>['batchSize','microbatchSize','contextTokens','gpuLayers','cacheTypeK','cacheTypeV'].includes(k)),'Unsupported vision launch override');
 req((b.batchSize??256)===256&&(b.microbatchSize??256)===256&&(b.contextTokens??4096)===4096&&(b.gpuLayers??10000)===10000&&['f16',undefined].includes(b.cacheTypeK)&&['f16',undefined].includes(b.cacheTypeV),'Vision requires fixed batch/ubatch=256, context=4096, full GPU and f16 cache');
 return true;
}
export function visionBudget(decoderBytes,{freeBytes,maxMemoryBytes,gpuReserveBytes,hostAvailableBytes,hostRequiredBytes}){
 req([decoderBytes,freeBytes,maxMemoryBytes,gpuReserveBytes,hostAvailableBytes,hostRequiredBytes].every(n=>Number.isFinite(n)&&n>=0),'Vision budget telemetry unavailable');
 const added=VISION_PROJECTOR_BUDGET_BYTES,requiredBytes=Math.ceil(decoderBytes+added),requiredHostBytes=Math.ceil(hostRequiredBytes+VISION_PINS.projector.bytes+GIB);
 const allowed=requiredBytes<=maxMemoryBytes&&requiredBytes+gpuReserveBytes<=freeBytes&&requiredHostBytes<=hostAvailableBytes;
 return {allowed,requiredBytes,requiredHostBytes,projectorBytes:VISION_PINS.projector.bytes,conservativeImageScratchBytes:GIB,source:'conservative-policy-not-measured'};
}
function flag(help,name){return new RegExp('(?:^|[\\s,])'+name+'(?=[\\s,=]|$)','m').test(help)}
export function visionLaunchArgs(help,deviceArgs,projector,config){
 normalizeVisionProjector(projector);req(deviceArgs.includes('--device')&&deviceArgs[deviceArgs.indexOf('--device')+1]==='CUDA0','Vision requires exactly CUDA0');
 req(Object.keys(config).every(k=>['batchSize','microbatchSize','contextTokens','gpuLayers','cacheTypeK','cacheTypeV'].includes(k)),'Unsupported vision launch override');
 req(config.contextTokens===4096&&config.batchSize===256&&config.microbatchSize===256&&config.gpuLayers===10000&&['f16',undefined].includes(config.cacheTypeK)&&['f16',undefined].includes(config.cacheTypeV),'Invalid bounded vision launch');
 // Per-case native encode evidence is emitted at trace verbosity. Refuse a
 // runtime without an explicitly advertised level-4 option before it starts.
 const trace=['--log-verbosity','--verbosity','-lv'].filter(f=>flag(help,f)&&deviceArgs.includes(f));
 req(trace.length===1&&deviceArgs[deviceArgs.indexOf(trace[0])+1]==='4'&&deviceArgs.filter(a=>['--log-verbosity','--verbosity','-lv'].includes(a)).length===1,'Vision requires installed explicit trace verbosity 4');
 for(const f of ['--mmproj','--mmproj-device','--mmproj-offload','--image-max-tokens','--mtmd-batch-max-tokens','--alias','--fit','--offline'])req(flag(help,f),'Installed runtime lacks '+f);
 return ['--mmproj',projector.modelPath,'--mmproj-device','CUDA0','--mmproj-offload','--image-max-tokens','512','--mtmd-batch-max-tokens','512'];
}
// b13688 SLT_TRC emits a slot/task-prefixed line before actual mtmd_batch_encode.
export function isVisionEncodeTrace(line){return /\bslot\s+[^:\r\n]{1,12}:\s+id\s+\d+\s+\|\s+task\s+\d+\s+\|\s+encoding mtmd batch from idx = \d+, n_chunks = [1-9]\d*/i.test(String(line));}
export function visionProjectorResidency(log){
 const s=String(log??'');
 if(/(?:mtmd_backends:\s+using CPU backend|mmproj graph uses unsupported operators|(?:output buffer too large|failed to reserve output buffer), using host memory|fall(?:ing)? back to CPU|fallback to CPU|failed to (?:load multimodal model|encode mtmd batch))/i.test(s))return {state:'rejected',reason:'Projector CPU/host fallback or unsupported accelerator graph reported'};
 const backend=/\bmtmd_backends:\s+using CUDA0 backend\b/i.test(s);
 const loaded=/\bloaded multimodal model,/i.test(s);
 // The pinned mtmd loader assigns all model weights to selected backend buffer;
 // loaded + CUDA backend with no unsupported-op/fallback evidence is positive
 // placement proof. The independent watchdog checks actual device allocation.
 if(backend&&loaded)return {state:'verified',reason:'Pinned mtmd CUDA0 backend and successful projector load observed'};
 return {state:'unknown',reason:'Awaiting explicit CUDA0 projector load evidence'};
}
export function visionModelCapability(modelInfo,alias){
 req(modelInfo?.id===alias&&Array.isArray(modelInfo.architecture?.input_modalities)&&modelInfo.architecture.input_modalities.includes('image')&&Array.isArray(modelInfo.architecture?.output_modalities)&&modelInfo.architecture.output_modalities.includes('text'),'Exact managed model did not advertise image input and text output');
 return {imageInputVerified:true,textOutputVerified:true};
}
export function visionProvenance({candidate,capability,alias,decoderEvidence,projectorEvidence,modalities,watchdogArmed}){
 const d=visionDecoderPin(candidate);normalizeVisionProjector(candidate.visionProjector);
 req(verifiedLfm3Capability(capability)&&decoderEvidence?.state==='verified'&&projectorEvidence?.state==='verified','Exact engine and full decoder/projector GPU proof required');
 const p={protocol:VISION_PROTOCOL,engineCommit:VISION_PINS.engineCommit,decoder:d,projector:VISION_PINS.projector,runtimeKind:'llama.cpp-cuda',decoderGpuVerified:true,projectorGpuVerified:true,projectorDevice:'CUDA0',projectorHostFallback:false,...modalities,contextTokens:4096,maxImageTokens:512,parallel:1,watchdogArmed,modelAlias:alias,engineVersion:capability.version,engineExecutableSha256:capability.executableSha256,engineLibrarySha256:capability.librarySha256};
 validateVisionProvenance(p);return p;
}
export async function runVisionCases({backend,signal,timeoutMs=30000,remainingMs=()=>Infinity}){
 req(typeof backend?.generateVision==='function','Managed vision adapter required');
 const trials=[];
 for(const c of VISION_CASES){
  if(signal?.aborted||remainingMs()<timeoutMs+5000)break;
  const request=buildVisionRequest(c.id);assertVisionRequest(c.id,request);
  const base={caseId:c.id,fixtureSha256:c.sha256,requestDigest:visionRequestDigest(c.id,request),mediaCount:1};
  try{
   const r=await backend.generateVision(c.id,{timeoutMs,signal});
   if(signal?.aborted){trials.push({...base,status:'guard-aborted'});break;}
   req(r?.actualInference===true&&r.mediaEncodingVerified===true&&Number.isSafeInteger(r.mediaEncodeBatches)&&r.mediaEncodeBatches>0&&typeof r.responseModel==='string'&&typeof r.text==='string'&&r.text.trim().length&&r.metrics?.elapsedMs>0&&r.finishReason,'Missing returned image inference evidence');
   trials.push({...base,status:'ok',actualInference:true,mediaEncodingVerified:true,mediaEncodeBatches:r.mediaEncodeBatches,responseModel:r.responseModel,answer:r.text,elapsedMs:r.metrics.elapsedMs,usage:r.usage,metrics:r.metrics,finishReason:r.finishReason});
  }catch(e){
   const status=signal?.aborted?'guard-aborted':e.code==='timeout'?'timeout':e.code==='protocol_error'?'protocol-error':'inference-error';
   trials.push({...base,status});break;
  }
 }
 return {trials,complete:trials.length===VISION_CASES.length&&trials.every(t=>t.status==='ok')&&!signal?.aborted};
}
