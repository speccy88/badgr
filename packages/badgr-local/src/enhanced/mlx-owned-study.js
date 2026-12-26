// SPDX-License-Identifier: Apache-2.0
// Explicit manual native MLX study. Not the legacy native-mlx harness,
// scheduler, engine-observation positive lane or automatic engine selection.
import path from 'node:path';
import os from 'node:os';
import {statfs} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {MlxOwnedBackend} from './mlx-owned-adapter.js';
import {MlxExternalVolume} from './mlx-external-volume.js';
import {validateMacExternalPin} from './mac-engine-review-evidence.js';
import {verifyRunnerSource,validSourceProof} from './coverage-finalization.js';
import {acquireLock,openStore,envelope,stableHash} from './store.js';
import {distribution} from './statistics.js';

const G=2**30,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),count=x=>Number.isSafeInteger(x)&&x>=0;
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const nullableRate=x=>x===null||positive(x);
const req=(ok,m)=>{if(!ok)throw Error(m)},same=(a,b)=>stableHash(a)===stableHash(b);
const exact=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===fields.split(',').sort().join(',');
const canonicalPath=x=>typeof x==='string'&&x.length<=2048&&path.posix.isAbsolute(x)&&path.posix.normalize(x)===x&&!x.endsWith('/')&&!/[\\\x00-\x1f\x7f]/.test(x);
const inside=(root,x)=>canonicalPath(x)&&x.startsWith(root+'/');
const native=()=>process.platform==='darwin'&&process.arch==='arm64'&&Number.isInteger(process.getuid?.())&&process.getuid()>0;
const safeModel=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,179}$/.test(x)&&!x.includes('..');
const repo=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(x)&&!x.includes('..');
const version=x=>typeof x==='string'&&/^[0-9][0-9A-Za-z.+-]{0,79}$/.test(x);
const shaJson=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export const MLX_STUDY_PROTOCOL='modelscout.mlx-owned-native-pp512-tg128.v1';
const REQUESTS=Object.freeze([42,43,44,45].map((seed,index)=>Object.freeze({index,warmup:index===0,promptTokens:512,maxTokens:128,seed,temperature:0,top_p:1,top_k:0,min_p:0,timeoutMs:30000})));
const POLICY=Object.freeze({memoryCeilingBytes:8*G,minHostReserveBytes:2*G,minDiskReserveBytes:4*G,archiveHeadroomBytes:16*2**20,sessionMs:180000,zeroAdditionalPageout:true,zeroAdditionalSwapout:true});
const OPTIONS='manualOptIn,python,pythonRealPath,pythonSha256,venvPath,runtimeClosureFile,runtimeClosureSha256,expectedVersions,modelPath,storageRoot,model,contextTokens,storageVolume,volumeUuid,artifactManifest';
function modelFile(x){return typeof x==='string'&&/^(?:config\.json|generation_config\.json|tokenizer\.json|tokenizer_config\.json|special_tokens_map\.json|added_tokens\.json|vocab\.json|merges\.txt|tokenizer\.model|chat_template\.jinja|model\.safetensors\.index\.json|model(?:-\d{5}-of-\d{5})?\.safetensors)$/.test(x);}
function validateSelection(config,home){
 req(exact(config,'native,modelIdentity')&&exact(config.native,OPTIONS)&&exact(config.modelIdentity,'repository,revision')&&repo(config.modelIdentity.repository)&&/^[a-f0-9]{40}$/.test(config.modelIdentity.revision),'Exact manually selected MLX model identity and native config required');
 const n=config.native;
 req(n.manualOptIn===true&&safeModel(n.model)&&count(n.contextTokens)&&n.contextTokens>=640&&n.contextTokens<=32768,'Explicit MLX opt-in and context >= pp512+tg128 required');
 const pin=validateMacExternalPin({root:n.storageVolume,uuid:n.volumeUuid});
 req(inside(pin.root,home)&&[n.python,n.venvPath,n.runtimeClosureFile,n.modelPath,n.storageRoot].every(x=>inside(pin.root,x))&&canonicalPath(n.pythonRealPath)&&n.python===n.venvPath+'/bin/python'&&![n.modelPath,n.venvPath].some(x=>home===x||inside(x,home)||x===home+'/schedule'||inside(home+'/schedule',x))&&hex(n.pythonSha256)&&hex(n.runtimeClosureSha256),'Exact external home/model/venv/storage and interpreter closure required');
 req(exact(n.expectedVersions,'platform,python,mlx,mlxLm')&&n.expectedVersions.platform==='darwin-arm64'&&['python','mlx','mlxLm'].every(k=>version(n.expectedVersions[k])),'Exact MLX version triplet required');
 req(Array.isArray(n.artifactManifest)&&n.artifactManifest.length>=3&&n.artifactManifest.length<=64&&n.artifactManifest.every(f=>exact(f,'name,sha256,bytes')&&modelFile(f.name)&&hex(f.sha256)&&count(f.bytes)&&f.bytes>0),'Exact local MLX artifact file roster required');
 const files=n.artifactManifest.map(({name,sha256,bytes})=>({name,sha256,bytes})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0),names=files.map(f=>f.name),bytes=files.reduce((a,f)=>a+f.bytes,0);
 req(new Set(names).size===names.length&&names.includes('config.json')&&names.includes('tokenizer_config.json')&&names.some(x=>x.endsWith('.safetensors'))&&count(bytes)&&bytes<=6*G,'Exact bounded MLX artifact manifest required');
 return {options:{...n,volumeUuid:pin.uuid,artifactManifest:files},pin,home,identity:{repository:config.modelIdentity.repository,revision:config.modelIdentity.revision,lineage:'operator-selected-pinned-local-roster-not-independent-publisher-proof',artifactManifestDigest:shaJson(files),artifactBytes:bytes,format:'mlx-safetensors',runtimeClosureDigest:n.runtimeClosureSha256,versions:n.expectedVersions,contextTokens:n.contextTokens},selectionDigest:stableHash({config,home})};
}
export function previewOwnedMlxStudy(config,{home}={}){
 const p=validateSelection(config,home);
 return {schemaVersion:1,protocol:MLX_STUDY_PROTOCOL,engineId:'mlx-lm',implementationFamily:'mlx-lm',nativeBackend:'metal',selectionDigest:p.selectionDigest,identity:p.identity,requests:REQUESTS,policy:POLICY,platform:{platform:process.platform,architecture:process.arch,eligible:native()},status:native()?'preview-unverified':'unsupported-platform',launchAuthorized:false,measured:null,rankEligible:false,publicationEligible:false};
}
function validLoad(r,id,alias){
 req(r?.managed===true&&r.kind==='mlx-lm'&&r.engineId==='mlx-lm'&&r.adapterKind==='managed'&&r.residency==='unified-native'&&r.nativeMetalVerified===true&&r.device==='mlx.core.gpu'&&r.format==='mlx-safetensors'&&r.artifactManifestDigest===id.artifactManifestDigest&&r.artifactBytes===id.artifactBytes&&r.runtimeClosureDigest===id.runtimeClosureDigest&&r.model===alias&&same(r.versions,id.versions)&&r.config?.contextTokens===id.contextTokens&&positive(r.loadMs),'exact-native-load-evidence-unavailable');
 const m=r.modelMetadata;
 req(exact(m,'modelType,quantizationBits,groupSize,quantizationMode,modelContextTokens,vocabSize')&&['llama','mistral','qwen2','qwen3'].includes(m.modelType)&&[2,3,4,5,6,8].includes(m.quantizationBits)&&[32,64,128].includes(m.groupSize)&&m.quantizationMode==='affine'&&count(m.modelContextTokens)&&m.modelContextTokens>=id.contextTokens&&count(m.vocabSize)&&m.vocabSize>=32,'exact-native-model-config-unavailable');
 return {loadMs:r.loadMs,modelMetadata:m,residency:r.residency,device:r.device,loadReceiptDigest:stableHash(r)};
}
function projectSample(r,request,id){
 const p=r?.provenance,m=r?.metrics,u=r?.usage,c=p?.configuration;
 req(p?.engineId==='mlx-lm'&&p.artifactManifestDigest===id.artifactManifestDigest&&p.runtimeClosureDigest===id.runtimeClosureDigest&&same(p.versions,id.versions)&&p.mode==='benchmark'&&p.guardFinalizationPending===true&&same(c,{contextTokens:id.contextTokens,seed:request.seed,temperature:request.temperature,topP:request.top_p,topK:request.top_k,minP:request.min_p,maxTokens:request.maxTokens})&&r.residency==='unified-native'&&r.text===''&&Array.isArray(r.toolCalls)&&r.toolCalls.length===0,'exact-native-response-identity-unavailable');
 req(count(u?.promptTokens)&&u.promptTokens===request.promptTokens&&count(u.outputTokens)&&u.outputTokens<=request.maxTokens&&u.reasoningTokens===null&&['length','stop'].includes(r.finishReason)&&(r.finishReason!=='length'||u.outputTokens===request.maxTokens),'exact-native-token-accounting-unavailable');
 req(m?.promptEvalTokens===u.promptTokens&&m.outputEvalTokens===u.outputTokens&&positive(m.elapsedMs)&&typeof m.ttftMs==='number'&&Number.isFinite(m.ttftMs)&&m.ttftMs>=0&&m.ttftMs<=m.elapsedMs&&nullableRate(m.promptTokensPerSecond)&&nullableRate(m.generationTokensPerSecond)&&m.ttftDefinition==='first MLX-LM stream_generate packet at native worker; model load excluded'&&m.timingsSource==='MLX-LM GenerationResponse native counters and TPS'&&m.endToEndOutputTokensPerSecond===u.outputTokens/(m.elapsedMs/1000)&&m.matchedTokenLengths===(u.outputTokens===request.maxTokens)&&m.allocatorPeakScope==='MLX session aggregate, not whole-machine memory'&&(m.mlxReportedPeakMemoryGB===null||typeof m.mlxReportedPeakMemoryGB==='number'&&Number.isFinite(m.mlxReportedPeakMemoryGB)&&m.mlxReportedPeakMemoryGB>=0),'exact-native-measurement-method-unavailable');
 return {index:request.index,warmup:request.warmup,seed:request.seed,status:'observed',responseDigest:stableHash(r),actualPromptTokens:u.promptTokens,actualOutputTokens:u.outputTokens,finishReason:r.finishReason,lengthMatched:m.matchedTokenLengths,metrics:{promptTokensPerSecond:m.promptTokensPerSecond,generationTokensPerSecond:m.generationTokensPerSecond,ttftMs:m.ttftMs,elapsedMs:m.elapsedMs,endToEndOutputTokensPerSecond:m.endToEndOutputTokensPerSecond,mlxReportedPeakMemoryGB:m.mlxReportedPeakMemoryGB}};
}
function cleanupConfirmed(r){return r?.ok===true&&r.managed===true&&r.anchorReleaseConfirmed===true;}
function validTerminal(r){
 const g=r?.memorySafety,s=r?.storageSafety;
 return cleanupConfirmed(r)&&r.guardPassed===true&&r.storageBreach===null&&r.storageKillRequested===false&&g?.kind==='mlx-lm'&&g.ceilingBytes===POLICY.memoryCeilingBytes&&g.hostReserveBytes>=POLICY.minHostReserveBytes&&g.residency==='unified-native'&&g.breach===null&&g.killRequested===false&&g.cleanup?.attempted===true&&g.cleanup.confirmed===true&&count(g.processSamples)&&g.processSamples>=3&&count(g.baselineSwapouts)&&count(g.baselinePageouts)&&g.swapoutDelta===0&&g.pageoutDelta===0&&count(g.peakPhysicalFootprintBytes)&&g.peakPhysicalFootprintBytes>0&&g.peakPhysicalFootprintBytes<=POLICY.memoryCeilingBytes&&g.devicePeakBytes===g.peakPhysicalFootprintBytes&&count(g.minHostAvailableBytes)&&g.minHostAvailableBytes>=POLICY.minHostReserveBytes&&typeof g.minPressureFreePercent==='number'&&g.minPressureFreePercent>=10&&g.minPressureFreePercent<=100&&s?.failed===false&&s.uuidFresh===true&&s.heldRoot===true&&s.heldStorage===true&&count(s.fullUuidChecks)&&s.fullUuidChecks>0;
}
function terminalProjection(r){
 if(!validTerminal(r))return null;
 const g=r.memorySafety,s=r.storageSafety;
 return {guardDigest:stableHash(g),storageSafetyDigest:stableHash(s),cleanupConfirmed:true,anchorReleaseConfirmed:true,processSamples:g.processSamples,peakPhysicalFootprintBytes:g.peakPhysicalFootprintBytes,minHostAvailableBytes:g.minHostAvailableBytes,minPressureFreePercent:g.minPressureFreePercent,swapoutDelta:g.swapoutDelta,pageoutDelta:g.pageoutDelta,ceilingBytes:g.ceilingBytes,hostReserveBytes:g.hostReserveBytes,volumeChecks:s.fullUuidChecks};
}
function summarize(samples){
 const measured=samples.filter(r=>!r.warmup&&r.status==='observed'),matched=measured.filter(r=>r.lengthMatched),metrics={};
 for(const k of ['promptTokensPerSecond','generationTokensPerSecond','ttftMs','elapsedMs','endToEndOutputTokensPerSecond']){
  const xs=matched.map(r=>r.metrics[k]).filter(Number.isFinite);
  metrics[k]={coverage:{observed:xs.length,expectedMatched:matched.length,requested:3},distribution:distribution(xs)};
 }
 return {requested:3,observed:measured.length,lengthMatched:matched.length,earlyEOS:measured.filter(r=>!r.lengthMatched&&r.finishReason==='stop').length,warmupsObserved:samples.filter(r=>r.warmup&&r.status==='observed').length,metrics,modelAllocatorPeakMemoryGB:measured.some(r=>r.metrics.mlxReportedPeakMemoryGB!==null)?Math.max(...measured.map(r=>r.metrics.mlxReportedPeakMemoryGB).filter(v=>v!==null)):null};
}
const empty=(p,status)=>({schemaVersion:1,kind:'mlx-owned-study-v1',protocol:MLX_STUDY_PROTOCOL,implementationFamily:'mlx-lm',identity:p.identity,selectionDigest:p.selectionDigest,status,rankEligible:false,publicationEligible:false,quality:null,cleanupConfirmed:null,load:null,terminal:null,samples:[],summary:null,sourceClosureDigest:null,sourceCommit:null});
async function lifecycle(backend,p,{signal,fixture=false}={}){
 const start=Date.now(),stop=AbortSignal.any([AbortSignal.timeout(POLICY.sessionMs),...(signal?[signal]:[])]);
 const attempted=[];let load=null,final=null,failure=null;
 try{
  stop.throwIfAborted();load=validLoad(await backend.load(p.options.model,{signal:stop}),p.identity,p.options.model);
  for(const request of REQUESTS){
   stop.throwIfAborted();const {index,warmup,...r}=request;const row={index,warmup,seed:request.seed,status:'attempted'};attempted.push(row);
   const sample=projectSample(await backend.benchmark({...r,signal:stop}),request,p.identity);stop.throwIfAborted();attempted[attempted.length-1]=sample;
  }
 }catch(e){failure=stop.aborted?'cancelled-or-deadline':['exact-native-load-evidence-unavailable','exact-native-model-config-unavailable','exact-native-response-identity-unavailable','exact-native-token-accounting-unavailable','exact-native-measurement-method-unavailable'].includes(e?.message)?e.message:'native-inference-or-admission-unavailable';}
 finally{try{final=await backend.unload();}catch{failure='owned-cleanup-unconfirmed';}}
 const ok=validTerminal(final),publish=ok&&load!==null&&!failure&&attempted.length===REQUESTS.length;
 const result={...empty(p,fixture?'synthetic-fixture-not-physical':publish?'guarded-inference-observed':failure??'guard-finalization-unverified'),evidenceClass:fixture?'scripted-fixture-not-physical':'native-owned-private-observational',cleanupConfirmed:cleanupConfirmed(final),durationMs:Date.now()-start,attemptedRequests:attempted.length,terminal:ok?terminalProjection(final):null};
 // No metric or numeric token evidence escapes an incomplete/failed owned lifecycle.
 if(publish){result.load=load;result.samples=attempted;result.summary=summarize(attempted);result.sampleEvidenceDigest=stableHash(attempted);}
 else result.samples=attempted.map(({index,warmup,seed})=>({index,warmup,seed,status:'unmeasured'}));
 return result;
}
/** Test-only fixture hook. Cannot produce a physical state or write archive. */
export async function exerciseMlxStudyFixture({config,home,backend,signal}={}){
 return lifecycle(backend,validateSelection(config,home),{signal,fixture:true});
}
function sameSource(a,b){return validSourceProof(a)&&validSourceProof(b)&&same(a,b)&&['mlx-owned-study.js','mlx-owned-adapter.js','mlx-owned-worker.py','mlx-external-volume.js','memory-watchdog.js'].every(name=>a.files.some(f=>f.path==='packages/badgr-local/src/enhanced/'+name));}
/** Manual local only. Takes both existing locks under the verified external
 * archive root, never starts anything on other platforms or a failed preflight. */
export async function runOwnedMlxStudy({config,home,signal}={}){
 const p=validateSelection(config,home);
 if(!native())return {...empty(p,'unsupported-platform'),cleanupConfirmed:true,archiveStatus:'not-written'};
 if(signal?.aborted)return {...empty(p,'cancelled'),cleanupConfirmed:true,archiveStatus:'not-written'};
 const volume=new MlxExternalVolume(p.pin.root,p.pin.uuid);
 let releaseHome,releaseSchedule,store,backend,result,output,hold=false,scheduleProof;
 const scheduleRoot=path.posix.join(home,'schedule');
 const archiveHeadroom=async()=>{const s=await statfs(home);req(Number(s.bavail)*Number(s.bsize)>=POLICY.minDiskReserveBytes+POLICY.archiveHeadroomBytes,'external-archive-headroom-unavailable');};
 try{
  await volume.verify(signal);await volume.bindStorageRoot(home,signal);
  scheduleProof=await volume.directory(scheduleRoot,{privateRoot:true}); // Existing scheduler home only
  await archiveHeadroom();
  releaseHome=acquireLock(home);await volume.fastVerify(signal);await volume.directory(scheduleRoot,{expected:scheduleProof,privateRoot:true});
  releaseSchedule=acquireLock(scheduleRoot);await volume.fastVerify(signal);
  const before=await verifyRunnerSource({signal});
  req(sameSource(before,before),'source-closure-unverified');
  await volume.verify(signal);await volume.directory(scheduleRoot,{expected:scheduleProof,privateRoot:true});await archiveHeadroom();store=await openStore(home);
  backend=new MlxOwnedBackend(p.options);
  hold=true; // until explicit positive child/anchor cleanup receipt
  result=await lifecycle(backend,p,{signal});
  hold=result.cleanupConfirmed!==true;
  const after=await verifyRunnerSource({signal});
  if(!sameSource(before,after)){
   result={...empty(p,'source-closure-changed-or-unverified'),cleanupConfirmed:result.cleanupConfirmed,attemptedRequests:result.attemptedRequests,samples:result.samples.map(({index,warmup,seed})=>({index,warmup,seed,status:'unmeasured'}))};
  }else {result.sourceClosureDigest=before.closureDigest;result.sourceCommit=before.commit;}
  result.hardware={platform:process.platform,architecture:process.arch,osRelease:os.release(),cpuModel:os.cpus()[0]?.model??null,logicalCores:os.cpus().length,systemMemoryBytes:os.totalmem(),gpuTopology:'not-independently-verified',mappedRuntimeClosure:'not-independently-attested'};
  result.observationalProfileDigest=stableHash({protocol:MLX_STUDY_PROTOCOL,identity:result.identity,hardware:result.hardware,requests:REQUESTS,policy:POLICY});
  await volume.verify(signal);await archiveHeadroom();
  const record=envelope('plan',{...result,kind:'mlx-owned-study-v1',runId:randomUUID()});
  req(store.add(record)===true&&same(store.get(record.id),record),'private-archive-write-unverified');
  output={...result,archiveStatus:'written',archiveId:record.id};
 }catch(e){
  output={...empty(p,backend?'native-study-or-archive-unavailable':e?.message==='source-closure-unverified'?'source-closure-unverified':'preflight-unavailable'),cleanupConfirmed:backend?result?.cleanupConfirmed??false:true,archiveStatus:'unavailable'};
 }finally{
  try{store?.close();}catch{output={...empty(p,'archive-close-unverified'),cleanupConfirmed:result?.cleanupConfirmed??!backend,archiveStatus:'unavailable'};}
  // If native cleanup is unresolved, preserve existing locks for explicit
  // operator recovery only after confirming actual owned child absence.
  if(!hold&&releaseHome){
   try{await volume.verify();await volume.directory(scheduleRoot,{expected:scheduleProof,privateRoot:true});releaseSchedule?.();releaseHome();}
   catch{hold=true;output={...empty(p,'external-lock-release-unverified'),cleanupConfirmed:result?.cleanupConfirmed??!backend,archiveStatus:output?.archiveStatus??'unavailable'};}
  }
  if(!hold)try{await volume.close();}catch{output={...empty(p,'external-anchor-release-unverified'),cleanupConfirmed:false,archiveStatus:output?.archiveStatus??'unavailable'};}
 }
 return {...output,locksRetained:hold};
}
