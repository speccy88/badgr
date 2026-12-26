import {assertPythonCrossWorkSafe} from './python-session-safety.js';
import {startupFailureRecord,effectiveStartupLaunchConfig} from './startup-diagnostics.js';
import {executionReservationId} from './engine-execution-ledger.js';
import {validateEngineExecutionTicket,openEngineExecutionTicket,checkpointEngineExecution,settleEngineExecution} from './engine-research-admission.js';
import {createPythonScheduledTicket,validatePythonScheduledTicket,openPythonScheduledTicket,assertPythonScheduledLease,assertPythonScheduledHardware,assertNoPythonScheduledFallback,settlePythonScheduledTicket} from './python-scheduled-admission.js';
import {preparePythonNativeArtifact} from './python-native-admission.js';
import {createPythonCodingWriter} from './python-coding-writer.js';
import {finalizePythonBatch,recoverPythonCohort} from './python-coding-archive.js';
import {PYTHON_PROTOCOL} from './python-coding.js';
import {PYTHON_SEAL_RESERVE_MS,PYTHON_CASE_BUDGET_MS,PYTHON_LOAD_COLLECT_RESERVE_MS,runBoundedPythonWriter} from './python-scheduled-session.js';
import {validateDualWorkflow,loadDualDispatch,assertDualHardware,assertDualLease,verifyDualNativeFiles,assertNoDualFallback} from './dual-rating-dispatch.js';
import {createDualFailureWitness} from './dual-rating-failure.js';
import {assertDualPostLoadIdentity} from './dual-rating-evidence.js';
import {agenticDomainBudget} from './dual-rating-selection.js';
import {verifyHashProofs,lockedHash,collectRunningEngineFingerprint} from './coverage-resume.js';
import {normalizeGeneralModelReference,verifyGeneralModel} from './general-model-identity.js';
import {GENERAL_PROTOCOL} from './general-intelligence.js';
import {closedBookNativeEnvironment,closedBookLauncherEnvironment} from './general-isolation.js';
import {validateGeneralMode,collectGeneralCohort,runGeneralBatch} from './general-runtime.js';
import {finalizeGeneralBatch,recoverGeneralCohort} from './general-archive.js';
import {validSourceProof} from './coverage-finalization.js';
import {DORY2_TEST_CONTEXT} from './dory2-planning.js';
import {exactDory2InitialConfig,issueDory2VerifiedArtifactReceipt,verifiedDory2Capability} from './dory2-capability.js';
import {loadDomainBackfillReservation,verifyDomainBackfillLink} from './domain-backfill.js';
import {loadPracticalReservation} from './practical-followup-dispatch.js';
import {buildQuickProof,finalizeQuickProof,planPracticalFollowup,matchesPracticalFollowupExecution,validQuickGuard} from './quick-baseline-proof.js';
import {verifyRunnerSource} from './coverage-finalization.js';
import {practicalPlan,summarizePractical} from './practical-quality.js';
import {PRACTICAL_PROTOCOL} from './fixtures/practical-holdout.js';
import {finalizeCoverageBatch} from './coverage-finalization.js';
import {collectCoverageIdentity,collectQuickExecutionProof,runCoverageBatch,recoverCoverage,COVERAGE_PROTOCOL} from './coverage-resume.js';
import {runProfessionalStudy,selectProfessionalCases,PROFESSIONAL_PROTOCOL} from './professional-work.js';
import {runDomainStudy,summarizeDomainScorecard,selectDomainCases,DOMAIN_PROTOCOL} from './domain-scorecard.js';
import {AGENTIC_PROTOCOL} from './agentic-rating.js';
import {exactStat,metadataIdentity,sameMetadata,normalWindowsPath} from './file-identity.js';
import {waitForStableResources} from './resource-stabilization.js';
import {buildOpenEndedCases,generateSyntheticAnswer,judgeSyntheticAnswer} from './ai-eval.js';
import {normalizeSampling,samplingRequest} from './context-sampling-research.js';
import {childEnvironment} from './child-environment.js';
// Actual opt-in local scheduled benchmark workflow. SPDX-License-Identifier: Apache-2.0
import os from 'node:os';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {envelope,stableHash} from './store.js';
import {runScheduled} from './schedule-runner.js';
import {detectHardware,parseLinuxMem,parseMacVm} from './hardware.js';
import {lfm3ArtifactModality} from './lfm3-capability.js';
import {readGgufMetadata,fromGguf} from './gguf.js';
import {standaloneModelRole} from './compatibility.js';
import {hostLoadingAdmission} from './host-loading-admission.js';
import {verifyAdaptiveContentionRisk} from './host-load-ranking.js';
import {fitReserves,evaluateFitPolicy} from './fit-policy.js';
import {createBackend,BackendError,ManagedServerBackend} from './runtime.js';
import {createMemoryWatchdog,sampleMemoryTelemetry,timedTelemetryProbe,DEFAULT_MAX_MEMORY_BYTES} from './memory-watchdog.js';
import {benchmarkBackend} from './tune.js';
import {runSuite,buildCases,summarize,PodmanSandbox,redact,ModelProtocolError,InfrastructureError} from './agent.js';

const exec=promisify(execFile),GIB=2**30;
// Same narrow environment as the independently reviewed static native receipt.
const exactDualHardwareProbe=({diskPath,llamaBinary})=>detectHardware({diskPath,llamaBinary,exec:async(file,args)=>{
 const env=file===llamaBinary||file==='ldd'?closedBookNativeEnvironment(llamaBinary):closedBookLauncherEnvironment();
 const r=await exec(file,args,{timeout:5000,maxBuffer:2**20,env});return String(r.stdout??'')+'\n'+String(r.stderr??'');
}});
const INFERENCE_PROMPTS=[
 {id:'long-neutral-narrative',messages:[{role:'user',content:'Write a detailed fictional travel narrative of at least 600 words. Begin directly with the story and continue until the length limit.'}]},
 {id:'long-explanation',messages:[{role:'user',content:'Explain in at least 600 words how a public library organizes its collection and helps its readers. Begin directly and continue until the length limit.'}]},
 {id:'long-description',messages:[{role:'user',content:'Describe a fictional botanical garden in at least 600 words, with concrete sensory detail. Begin directly and continue until the length limit.'}]}
];
// Exact existing fixture identity for the new metadata planner. No change to
// prompts, warmup, repetitions, generation, dispatch or measurement.
export function scheduledInferenceWorkloadDescriptor(){
 return Object.freeze({protocol:'badgr.automation-inference.v1',promptsDigest:stableHash(INFERENCE_PROMPTS),expectedCases:INFERENCE_PROMPTS.length,caseIds:Object.freeze(INFERENCE_PROMPTS.map(x=>x.id)),repetitions:1,warmups:1,maxOutputTokens:128,cacheState:'runtime-warmed'});
}

const MANAGED=new Set(['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal']);
const isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/i.test(x);
const integer=(v,d,min,max,k)=>{const n=v??d;if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid '+k);return n};
const number=(v,d,min,max,k)=>{const n=v??d;if(!Number.isFinite(n)||n<min||n>max)throw Error('Invalid '+k);return n};
function candidate(c){
 if(!c||typeof c!=='object'||typeof c.id!=='string'||!c.id||c.id.length>512||!isHash(c.sha256)||typeof c.modelPath!=='string'||!path.isAbsolute(c.modelPath)||!c.modelName||typeof c.modelName!=='string'||c.modelName.length>200||!MANAGED.has(c.backend?.kind))throw Error('Expected candidate ID, immutable SHA-256, absolute local GGUF path, modelName and owned llama.cpp CPU/CUDA/Metal backend');
 if(path.extname(c.modelPath).toLowerCase()!=='.gguf'||/-\d{5}-of-\d{5}\.gguf$/i.test(c.modelPath))throw Error('Scheduled execution currently requires a single-file GGUF');
 if(c.backend.binary!==undefined&&(typeof c.backend.binary!=='string'||!c.backend.binary||c.backend.binary.length>4096))throw Error('Invalid operator-selected runtime binary');
 const options={kind:c.backend.kind,binary:c.backend.binary??'llama-server',config:c.backend.config??{}};
 if(c.backend.expectedExecutableSha256!==undefined){if(!isHash(c.backend.expectedExecutableSha256)||!path.isAbsolute(options.binary))throw Error('Pinned runtime requires an absolute executable and SHA-256');options.expectedExecutableSha256=c.backend.expectedExecutableSha256;}
 if(c.backend.engineProfile!==undefined){
  const e=c.backend.engineProfile;if(!e||typeof e!=='object'||Array.isArray(e)||e.id!=='llama.cpp'||Object.keys(e).some(k=>!['id','variantLabel'].includes(k))||(e.variantLabel!==undefined&&(typeof e.variantLabel!=='string'||e.variantLabel.length>1024)))throw Error('Invalid scheduled llama.cpp engine profile');
  options.engineProfile={...e};
 }
 if(c.backend.optimization!==undefined&&c.backend.optimization?.mode!=='none'){
  const o=c.backend.optimization;
  if(!o||typeof o!=='object'||Array.isArray(o)||o.mode!=='ngram-cache'||typeof o.directory!=='string'||!path.isAbsolute(o.directory)||!Number.isSafeInteger(o.maxBytes)||o.maxBytes<1||o.maxBytes>128*GIB||Object.keys(o).some(k=>!['mode','directory','maxBytes','staticCachePath','staticSha256','retain'].includes(k)))throw Error('Invalid explicitly opted-in SSD optimization settings');
  if(o.staticCachePath!==undefined&&(!path.isAbsolute(o.staticCachePath)||!isHash(o.staticSha256)))throw Error('Static SSD cache requires local path and SHA-256');
  if(o.staticSha256!==undefined&&!isHash(o.staticSha256))throw Error('Invalid static SSD cache SHA-256');
  if(o.retain!==undefined&&typeof o.retain!=='boolean')throw Error('Invalid SSD cache retention setting');
  options.optimization={...o};
 }else if(c.backend.optimization?.mode==='none'&&Object.keys(c.backend.optimization).length!==1)throw Error('Explicit none optimization cannot contain cache options');
 if(options.config===null||typeof options.config!=='object'||Array.isArray(options.config))throw Error('Invalid managed backend config');
 if(Object.values(options.config).some(v=>typeof v==='object'||typeof v==='function'))throw Error('Backend config must contain scalar supported launch knobs');
 if(c.backend.kind==='llama.cpp-cpu'&&options.config.gpuLayers!==undefined&&options.config.gpuLayers!==0)throw Error('CPU run must not offload to GPU');
 const sha256=c.sha256.toLowerCase(),artifactId='sha256:'+sha256;
 const key=artifactId+':'+stableHash({kind:options.kind,binary:options.expectedExecutableSha256??options.binary,config:options.config,engineProfile:options.engineProfile??null,optimization:options.optimization??null,...(options.expectedExecutableSha256?{expectedExecutableSha256:options.expectedExecutableSha256}:{})}).slice(0,32);
 const modality=lfm3ArtifactModality(sha256,c.revision),modelName=modality==='text-only-decoder'?c.modelName.slice(0,180)+' (text-only decoder)':c.modelName;
 return {id:c.id,key,artifactId,sha256,revision:/^[a-f0-9]{40}$/.test(c.revision??'')?c.revision:null,modelPath:c.modelPath,modelName,backend:options,...(c.generalModel!==undefined?{generalModel:normalizeGeneralModelReference(c.generalModel)}:{}),...(c.pythonModel!==undefined?{pythonModel:normalizeGeneralModelReference(c.pythonModel)}:{})};
}
function studySettings(value,contextTokens){
 if(value===undefined)return null;
 if(!value||typeof value!=='object'||!isHash(value.identity)||!['context','sampling'].includes(value.kind)||!Array.isArray(value.seeds)||!value.seeds.every(x=>Number.isInteger(x)&&x>=0&&x<=2147483647))throw Error('Invalid guarded research study');
 const c=value.contextStudy;
 if(value.kind==='context'){
   if(value.workload!=='long-context-retrieval-v1'||!c||c.protocol!=='long-context-retrieval-v1'||c.targetContextTokens!==contextTokens||c.promptTargetFraction!==.7||c.cases!==2||c.seed!==42||Object.keys(c).sort().join(',')!=='cases,promptTargetFraction,protocol,seed,targetContextTokens'||value.seeds.length!==1||value.seeds[0]!==42)throw Error('Invalid bounded context study');
 }else if(c!==null||!['sampling-quick-repeat-v1','sampling-confirmation-v1','sampling-control-v1'].includes(value.workload)||JSON.stringify(value.seeds)!==JSON.stringify(value.workload!=='sampling-quick-repeat-v1'?[223344,557799]:[42,100045]))throw Error('Invalid matched sampling repeat study');
 return {kind:value.kind,identity:value.identity,workload:value.workload,seeds:[...value.seeds],contextStudy:c};
}
function settings(config){
 const l=config.limits??{},p=config.promotion??{},b=config.benchmark??{},j=config.aiJudge??{},z=config.stabilization??{},d=config.domainStudy??{};
 const promotionProtocol=p.protocol??'badgr.synthetic.v1';
 if(!['badgr.synthetic.v1',PRACTICAL_PROTOCOL].includes(promotionProtocol))throw Error('Unknown promotion protocol');
 if(promotionProtocol===PRACTICAL_PROTOCOL&&![6,12].includes(p.maxStandardCases??12))throw Error('Practical holdout requires 6 or 12 cases');
 const domainStudyPolicy=d.policy??'promoted';if(!['promoted','all-completed'].includes(domainStudyPolicy))throw Error('Invalid domain study policy');
 const domainTier=d.tier??"screen";if(!["screen","professional","agentic"].includes(domainTier))throw Error("Invalid domain tier");
 if(domainTier==="agentic"&&(d.enabled!==true||d.resume!==true||config.domainBackfill===true))throw Error("Agentic rating requires exact resumable coverage with no historical backfill");
 const professional=domainTier==="professional",domainCases=integer(d.maxCases,professional?24:27,professional?8:9,professional?24:27,"domainStudy.maxCases");if(domainCases%(professional?8:9))throw Error("Invalid balanced domain case cap");
 const stableMs=integer(z.stableMs,10000,1000,30000,'stableMs'),maxWaitMs=integer(z.maxWaitMs,60000,stableMs,180000,'maxWaitMs'),intervalMs=integer(z.intervalMs,1000,100,stableMs,'stabilizationIntervalMs');
 if(j.enabled===true&&(typeof j.model!=='string'||!/^gpt-[A-Za-z0-9._-]{1,80}$/.test(j.model)))throw Error('Invalid optional AI judge model');
 const fitPolicy=config.fitPolicy??'safe-fit',reserves=fitReserves(fitPolicy,{minRamBytes:l.minRamBytes,minVramBytes:l.minVramBytes});
 return {
  stabilization:{stableMs,maxWaitMs,intervalMs},
  maxModelBytes:number(l.maxModelBytes,16*GIB,1024,512*GIB,'maxModelBytes'),
  maxMemoryBytes:integer(l.maxMemoryBytes,DEFAULT_MAX_MEMORY_BYTES,256*2**20,1024*GIB,'maxMemoryBytes'),
  minDiskBytes:number(l.minDiskBytes,2*GIB,0,1024*GIB,'minDiskBytes'),
  fitPolicy,
  minRamBytes:number(reserves.ramReserveBytes,2*GIB,512*2**20,256*GIB,'minRamBytes'),
  minVramBytes:number(reserves.gpuReserveBytes,768*2**20,256*2**20,64*GIB,'minVramBytes'),
  cudaLoadMarginBytes:integer(l.cudaLoadMarginBytes,512*2**20,512*2**20,4096*2**20,'cudaLoadMarginBytes'),
  maxHostLoad:number(l.maxHostLoad,.8,.1,1,'maxHostLoad'),
  maxGpuUtilization:number(l.maxGpuUtilization,10,0,30,'maxGpuUtilization'),
  maxTemperatureC:number(l.maxTemperatureC,75,45,90,'maxTemperatureC'),
  allowBattery:config.allowBattery===true,
  allowMissingTemperature:config.allowMissingTemperature===true,
  contextTokens:integer(b.contextTokens,4096,512,131072,'contextTokens'),
  sampling:normalizeSampling(b.sampling??{}),study:studySettings(b.study,b.contextTokens??4096),
  maxTokens:integer(b.maxTokens,256,16,1536,'maxTokens'), seed:integer(b.seed,42,0,2147483647,'seed'),
  taskTimeoutMs:integer(b.taskTimeoutMs,60000,1000,240000,'taskTimeoutMs'),
  requestTimeoutMs:integer(b.requestTimeoutMs,30000,1000,120000,'requestTimeoutMs'),
  // No success-only denominator: all attempted cases required and scored. No default promotion.
  promotionProtocol,promote:p.enabled===true, minQuickSuccess:number(p.minQuickSuccess,.75,0,1,'minQuickSuccess'),
  minQuickCorrectPerMinute:number(p.minQuickCorrectPerMinute,1,0,10000,'minQuickCorrectPerMinute'),
  maxStandardCases:integer(p.maxStandardCases,12,1,48,'maxStandardCases'),
  minRemainingMs:integer(p.minRemainingMs,60000,1000,3600000,'minRemainingMs'),
  domainStudy:d.enabled===true,domainResume:d.resume===true,domainStudyPolicy,domainTier,domainCases,domainMaxMs:integer(d.maxDurationMs,1800000,60000,3600000,"domainStudy.maxDurationMs"),
  aiJudge:j.enabled===true,aiJudgeModel:j.model??'gpt-6.3-astra',aiJudgeCases:integer(j.cases,1,1,2,'aiJudgeCases'),
 };
}
function inside(root,file){if(process.platform==='win32'){root=normalWindowsPath(root);file=normalWindowsPath(file);if(!root||!file)return false;}const r=path.relative(root,file);return r!==''&&!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r)}
async function inspectFile(c,roots,limit){
 if(!Array.isArray(roots)||!roots.length||roots.length>100||roots.some(x=>typeof x!=='string'||!path.isAbsolute(x)))throw Error('Authorized local modelRoots are required');
 const actual=await fs.realpath(c.modelPath),allowed=await Promise.all(roots.map(x=>fs.realpath(x)));
 if(!allowed.some(r=>inside(r,actual)))throw Error('Artifact outside approved model roots');
 const stat=await exactStat(o=>fs.stat(actual,o));if(!stat.isFile()||stat.size<=0||stat.size>limit)throw Error('Artifact missing or outside size limit');
 const fd=await fs.open(actual,'r');
 try{const buf=Buffer.alloc(4),{bytesRead}=await fd.read(buf,0,4,0);if(bytesRead!==4||buf.toString('ascii')!=='GGUF')throw Error('GGUF magic missing')}finally{await fd.close()}
 return {actual,...metadataIdentity(stat)};
}
async function verifyArtifact(info,c,signal){
 const hash=createHash('sha256');let size=0;
 for await(const chunk of createReadStream(info.actual,{signal,highWaterMark:1024*1024})){size+=chunk.length;hash.update(chunk);if(size>info.size)throw Error('Artifact changed during verification')}
 const stat=await exactStat(o=>fs.stat(info.actual,o));
 const computedSha256=hash.digest('hex');
 if(size!==info.size||!sameMetadata(stat,info)||computedSha256!==c.sha256)throw Error('Artifact immutable SHA/size/date verification failed');
 return computedSha256;
}
async function linuxAc(){
 const base='/sys/class/power_supply';let names;
 try{names=await fs.readdir(base)}catch{return null}
 let battery=false,ac=false,acKnown=false;
 for(const n of names){try{
  const type=(await fs.readFile(path.join(base,n,'type'),'utf8')).trim();
  if(type==='Battery')battery=true;
  if(['Mains','USB','USB_C','USB_PD'].includes(type)){acKnown=true;ac ||= (await fs.readFile(path.join(base,n,'online'),'utf8')).trim()==='1'}
 }catch{}}
 return battery?(acKnown?ac:null):true;
}
async function onAc(){
 if(process.platform==='darwin')try{const {stdout}=await exec('pmset',['-g','batt'],{timeout:4000,maxBuffer:4096,env:childEnvironment()});return /AC Power/.test(stdout)?true:/Battery Power/.test(stdout)?false:null}catch{return null}
 if(process.platform==='linux')return linuxAc();return null;
}
async function gpuIdle(max){
 try{
  const [apps,util]=await Promise.all([exec('nvidia-smi',['--query-compute-apps=pid','--format=csv,noheader,nounits'],{timeout:4000,maxBuffer:64000,env:childEnvironment()}),exec('nvidia-smi',['--query-gpu=utilization.gpu','--format=csv,noheader,nounits'],{timeout:4000,maxBuffer:64000,env:childEnvironment()})]);
  const vals=util.stdout.trim().split('\n').map(Number);
  return !apps.stdout.trim()&&vals.length>0&&vals.every(n=>Number.isFinite(n)&&n<=max);
 }catch{return false}
}
async function temperatures(){
 if(process.platform!=='linux')return [];
 const base='/sys/class/thermal';let entries=[];
 try{entries=(await fs.readdir(base)).filter(s=>/^thermal_zone\d+$/.test(s))}catch{return []}
 const temps=[];
 for(const e of entries.slice(0,128)){try{
  const n=Number((await fs.readFile(path.join(base,e,'temp'),'utf8')).trim())/1000;if(Number.isFinite(n)&&n>=-20&&n<=150)temps.push(n);
 }catch{}}
 return temps;
}
async function preflightDefault(c,info,config,s,home,{store,now=Date.now}={}){
 const metadata=await readGgufMetadata(info.actual,{maxBytes:64*2**20}),shape=fromGguf(metadata);
 const modelRole=standaloneModelRole(shape);
 if(modelRole.standaloneEligible===false)return {allowed:false,reason:modelRole.reason,modelRole};
 const doryConfig=Object.hasOwn(c.backend.config,'doryLoops')||Object.hasOwn(c.backend.config,'doryKvMode');
 if(shape.architecture==='dory2'&&(!exactDory2InitialConfig(c.backend.config)||c.backend.kind!=='llama.cpp-cuda'||s.fitPolicy!=='maximum-capacity'||s.contextTokens!==DORY2_TEST_CONTEXT||c.backend.optimization||(c.backend.config.cacheTypeK??'f16')!=='f16'||(c.backend.config.cacheTypeV??'f16')!=='f16'))return {allowed:false,reason:'Dory2 requires explicit initial guarded 2-loop last_loop full CUDA F16 configuration without SSD optimization'};
 if(shape.architecture!=='dory2'&&doryConfig)return {allowed:false,reason:'Dory2 typed override requires matching Dory2 architecture'};
 const hw=await (config.dualRating!==undefined||config.pythonCoding!==undefined?exactDualHardwareProbe:detectHardware)({diskPath:home,llamaBinary:c.backend.binary});
 if(!s.allowBattery&&await onAc()!==true)return {allowed:false,reason:'Battery operation or unknown AC state'};
 const load=os.loadavg()[0]/Math.max(1,os.availableParallelism());
 if(!Number.isFinite(load)||load>s.maxHostLoad)return {allowed:false,deferable:true,reason:'Host load above configured margin'};
 if(!Number.isFinite(hw.disk?.freeBytes)||hw.disk.freeBytes<s.minDiskBytes+(c.backend.optimization?.maxBytes??0))return {allowed:false,reason:'Insufficient disk headroom including opted-in SSD optimization budget'};
 const cacheBudget=c.backend.optimization?.maxBytes??0;
 if(!Number.isFinite(hw.memory?.availableBytes)||hw.memory.availableBytes<s.minRamBytes+cacheBudget)return {allowed:false,deferable:true,reason:'Insufficient host RAM headroom including opted-in SSD lookup cache budget'};
 const adaptiveRisk=verifyAdaptiveContentionRisk(config.hostLoadingRisk,{store,hardware:hw,runtime:c.backend.kind,binary:c.backend.binary,benchmarkMode:config.benchmarkMode??'agent',fitPolicy:s.fitPolicy,contextTokens:s.contextTokens,seed:s.seed,maxMemoryBytes:s.maxMemoryBytes,scope:config.hostLoadingScope,ssdMode:c.backend.optimization?'enabled':'off',now:now()});
 const hostLoading={...hostLoadingAdmission({hardware:hw,runtime:c.backend.kind,weightBytes:info.size,hostReserveBytes:s.minRamBytes,cacheBytes:cacheBudget,loaderMarginBytes:s.cudaLoadMarginBytes,adaptiveRisk}),adaptiveRiskReview:adaptiveRisk.reason};
 if(hostLoading.allowed===false)return {allowed:false,deferable:true,reason:hostLoading.reason,hostLoading,hardware:hw};
 if(cacheBudget>s.maxMemoryBytes)return {allowed:false,reason:'SSD lookup cache budget exceeds configured host memory ceiling'};
 let modelBudget=info.size*1.2+GIB; // safe-fit conservative coarse gate
 let fit=null;
 if(config.dualRating!==undefined||config.pythonCoding!==undefined||s.fitPolicy==='maximum-capacity'||['lfm3','dory2'].includes(shape.architecture)){
  // Use the actual local artifact, not catalog guesses; repeated after SHA verification.
  const launch=c.backend.config;
  if(c.backend.kind!=='llama.cpp-cpu'&&launch.gpuLayers!==undefined&&launch.gpuLayers<shape.layers+1)return {allowed:false,reason:'Maximum capacity supports full GPU offload only; choose sufficient gpuLayers'};
  fit=evaluateFitPolicy({format:'gguf',complete:metadata.complete,weightBytes:info.size,artifactSha:c.sha256,revision:c.revision,shape},hw,{runtime:c.backend.kind,contextTokens:s.contextTokens,fitPolicy:s.fitPolicy,minRamBytes:s.minRamBytes,minVramBytes:s.minVramBytes,maxMemoryBytes:s.maxMemoryBytes,cacheTypeK:launch.cacheTypeK??'f16',cacheTypeV:launch.cacheTypeV??'f16',microbatch:launch.microbatchSize??512,doryLoops:launch.doryLoops,doryKvMode:launch.doryKvMode});
  if(!fit.allowed)return {allowed:false,deferable:['Insufficient host RAM headroom','Outside guarded GPU headroom','Outside guarded RAM headroom'].includes(fit.reason),reason:fit.reason};
  modelBudget=fit.requiredBytes;
 }
 if(c.backend.kind!=='llama.cpp-cuda')modelBudget+=cacheBudget;
 if(modelBudget>s.maxMemoryBytes)return {allowed:false,reason:'Estimated runtime allocation including memory-resident lookup cache exceeds configured memory ceiling'};
 if(c.backend.kind==='llama.cpp-cuda'){
  const nv=hw.gpus?.filter(g=>g.vendor==='nvidia')??[];
  if(nv.length!==1)return {allowed:false,reason:'Automatic CUDA guard supports one detected NVIDIA GPU only'};
  const g=nv[0];
  if(!Number.isFinite(g.freeBytes)||g.freeBytes<modelBudget+s.minVramBytes)return {allowed:false,deferable:true,reason:'Insufficient estimated GPU headroom'};
  if(!Number.isFinite(g.temperatureC)||g.temperatureC>s.maxTemperatureC)return {allowed:false,deferable:true,reason:'GPU too warm or temperature unavailable'};
  if(!await gpuIdle(s.maxGpuUtilization))return {allowed:false,deferable:true,reason:'GPU busy or compute occupancy unknown'};
 }else{
  if(hw.memory.availableBytes<modelBudget+s.minRamBytes)return {allowed:false,deferable:true,reason:'Insufficient RAM for local CPU/Metal model'};
  if(c.backend.kind==='llama.cpp-metal'&&(!hw.memory.unified||hw.platform!=='darwin'))return {allowed:false,reason:'Apple unified memory not detected'};
  const temp=await temperatures();
  if((!temp.length&&!s.allowMissingTemperature)||temp.some(v=>v>s.maxTemperatureC))return {allowed:false,deferable:true,reason:'Temperature unavailable or above margin'};
 }
 return {allowed:true,hardware:hw,estimatedSafetyBudgetBytes:modelBudget,fit,hostLoading};
}
async function thermalDefault(c,s,{signal}={}){
 if(signal?.aborted)return false;
 if(s.fitPolicy==='maximum-capacity'){
  try{
   const available=process.platform==='linux'?parseLinuxMem(await fs.readFile('/proc/meminfo','utf8')).availableBytes:
    process.platform==='darwin'?parseMacVm((await exec('vm_stat',[],{timeout:4000,maxBuffer:4096,env:childEnvironment()})).stdout):os.freemem();
   if(!Number.isFinite(available)||available<s.minRamBytes)return false;
   if(c.backend.kind==='llama.cpp-cuda'){
    const {stdout}=await exec('nvidia-smi',['--query-gpu=memory.free','--format=csv,noheader,nounits'],{timeout:4000,maxBuffer:1024,env:childEnvironment()});
    const values=stdout.trim().split('\n').map(Number);
    if(!stdout.trim()||values.length!==1||!Number.isFinite(values[0])||values[0]*2**20<s.minVramBytes)return false;
   }
  }catch{return false}
 }
 if(c.backend.kind==='llama.cpp-cuda')try{
  const {stdout}=await exec('nvidia-smi',['--query-gpu=temperature.gpu','--format=csv,noheader,nounits'],{timeout:4000,maxBuffer:1024,env:childEnvironment()});
  const vals=stdout.trim().split('\n').map(Number);return vals.length===1&&Number.isFinite(vals[0])&&vals[0]<=s.maxTemperatureC;
 }catch{return false}
 const vals=await temperatures();return (vals.length>0||s.allowMissingTemperature)&&vals.every(v=>v<=s.maxTemperatureC);
}
function monitor(c,s,jobSignal,sample){
 const stop=new AbortController();let task=null,reason=null;
 const signal=AbortSignal.any([jobSignal,stop.signal]);
 const check=()=>{if(task||signal.aborted)return;task=Promise.resolve().then(()=>sample(c,s,{signal})).then(ok=>{if(ok!==true){reason='Thermal or telemetry guard stopped workflow';stop.abort()}}).catch(()=>{reason='Thermal telemetry unavailable';stop.abort()}).finally(()=>{task=null})};
 const timer=setInterval(check,5000);timer.unref?.();
 return {signal,reason:()=>reason,async close(){clearInterval(timer);await task}};
}
function eligible(report,level,count,s){
 const x=report?.summary;
 return Boolean(x&&report.results?.length===count&&x.measured===count&&x.disabled===0&&x.infrastructureFailures===0&&x.cancelled===0&&x.timeouts===0&&Number.isFinite(x.strictSuccessRate)&&x.strictSuccessRate>=s.minQuickSuccess&&Number.isFinite(x.correctTasksPerMinute)&&x.correctTasksPerMinute>=s.minQuickCorrectPerMinute);
}
// The managed factory uses generic llama.cpp for its HTTP transport while
// retaining the actual native acceleration on the backend. The evaluation
// identity must describe that verified native runtime, not the transport.
export function verifiedManagedAdapterKind(backend,load,expected){
 if(!(backend instanceof ManagedServerBackend))return backend.kind; // injected protocol fixtures retain their own identity
 if(backend.kind!=='llama.cpp'||!['cpu','cuda','metal'].includes(backend.acceleration)||load?.managed!==true||backend.residency!==load.residency)throw Error('Managed native adapter identity unverified');
 const kind='llama.cpp-'+backend.acceleration;
 if(kind!==expected||kind==='llama.cpp-cuda'&&(backend.strictGpu!==true||load.strictGpu!==true||load.residency!=='gpu-reported-full'))throw Error('Managed native adapter acceleration or residency mismatch');
 return kind;
}
function backendAdapter(backend,load,expected){
 return {kind:verifiedManagedAdapterKind(backend,load,expected),model:backend.model,async complete({messages,tools,seed,budget,signal}){
  let r;try{r=await backend.generate({messages,tools:tools.length?tools:undefined,maxTokens:budget.maxTokens,timeoutMs:budget.requestTimeoutMs,seed,temperature:budget.temperature,top_p:budget.topP,top_k:budget.topK,thinking:budget.thinking,signal})}
  catch(e){if(e instanceof BackendError&&['protocol_error','inference_error'].includes(e.code))throw new ModelProtocolError(e.message);throw new InfrastructureError(e.message)}
  return {message:{role:'assistant',content:r.text??'',tool_calls:r.toolCalls??[]},usage:{prompt_tokens:r.usage?.promptTokens,completion_tokens:r.usage?.outputTokens,...(Number.isSafeInteger(r.usage?.reasoningTokens)&&r.usage.reasoningTokens>=0&&r.usage.reasoningTokens<=r.usage?.outputTokens?{completion_tokens_details:{reasoning_tokens:r.usage.reasoningTokens}}:{})},finishReason:r.finishReason,requestSettings:{temperature:budget.temperature,topP:budget.topP,topK:budget.topK,thinking:budget.thinking,maxTokens:budget.maxTokens,seed},metrics:r.metrics}
 }}
}
function persist(store,kind,payload){const row=envelope(kind,redact(payload));store.add(row);return row.id}
// Optional exact executable pin for the new registry bridge. Legacy
// candidates do not acquire additional privileges or change identity.
export async function pinnedScheduledExecutable(candidate,{signal,previous}={}){
 const selected=candidate?.backend?.binary,expected=candidate?.backend?.expectedExecutableSha256;
 if(expected===undefined)return null;
 if(!isHash(expected)||typeof selected!=='string'||!path.isAbsolute(selected))throw Error('Pinned runtime requires exact absolute selection');
 signal?.throwIfAborted();const actual=await fs.realpath(selected);
 if(previous){if(actual!==previous.file||previous.sha256!==expected)throw Error('Pinned executable identity changed');await verifyHashProofs([previous],signal);return previous;}
 const proof=await lockedHash(actual,{signal,maxBytes:256*2**20,returnProof:true});if(proof.sha256!==expected||await fs.realpath(selected)!==actual)throw Error('Pinned executable SHA-256 mismatch');
 return proof;
}
function normalizedPlan(plan,candidates){
 const byId=new Map(candidates.map(x=>[x.id,x]));
 if(byId.size!==candidates.length)throw Error('Duplicate candidate ID');
 const byKey=new Map(candidates.map(x=>[x.key,x]));
 if(!plan)plan={schema:1,source:'planned-not-executed',decisions:candidates.map(x=>({id:x.id,decision:'benchmark-local'}))};
 if(plan.schema!==1||plan.source!=='planned-not-executed'||!Array.isArray(plan.decisions)||plan.decisions.length>10000)throw Error('Invalid versioned plan');
 const decisions=plan.decisions.map(d=>{
  const c=byId.get(d.id);
  if(d.decision==='benchmark-local'&&!c)return {id:d.id,decision:'review',reason:'No explicit SHA-verified local backend configuration'};
  return {...d,id:c?.key??d.id};
 });
 return {plan:{...plan,decisions},byKey};
}
/** Actual CLI integration. Model files are never fetched, installed, changed or deleted. Inference
 * is an owned private runtime and raw result records remain in the configured private store. */
export async function runScheduledWorkflow({config={},home,store,signal,dryRun=true,pythonTicket,engineExecutionTicket,
 backendFactory=createBackend,suite=runSuite,perf=benchmarkBackend,preflight=preflightDefault,thermal=thermalDefault,
 sandboxFactory=image=>new PodmanSandbox({image}),memorySample=sampleMemoryTelemetry,memoryWatchdogFactory=createMemoryWatchdog,memoryIntervalMs=200,memorySampleTimeoutMs=1400,now=Date.now,judge=judgeSyntheticAnswer,generateJudgeAnswer=generateSyntheticAnswer,stabilize=waitForStableResources,contextRunner,coverageIdentity=collectCoverageIdentity,coverageFinalizer=finalizeCoverageBatch,quickExecutionProof=collectQuickExecutionProof,quickSourceProof=verifyRunnerSource,generalCohortCollector=collectGeneralCohort,dualHardwareProbe=exactDualHardwareProbe,dualNativeFiles=verifyDualNativeFiles,dualNativeRecheck=verifyHashProofs}={}){
 if(!home||typeof home!=='string')throw Error('Private home required');
 const engineExecution=config.engineExecution!==undefined||engineExecutionTicket!==undefined||String(config.profile?.id??'').startsWith('engine-execution-');
 if(engineExecution){
  if(dryRun)throw Error('Engine execution ticket is not a preview');
  validateEngineExecutionTicket(engineExecutionTicket,{home,store,config});
  if(backendFactory!==createBackend||preflight!==preflightDefault||thermal!==thermalDefault||perf!==benchmarkBackend||memorySample!==sampleMemoryTelemetry||memoryWatchdogFactory!==createMemoryWatchdog||stabilize!==waitForStableResources||quickSourceProof!==verifyRunnerSource||now!==Date.now||memoryIntervalMs!==200||memorySampleTimeoutMs!==1400)throw Error('Exact engine execution requires production executor and guards');
 }
 if(!engineExecution&&typeof config.automationIdentity==='string'&&isHash(config.automationIdentity)&&store?.get?.(executionReservationId(config.automationIdentity)))throw Error('Reserved engine execution identity cannot enter an ordinary scheduler');
 const python=config.benchmarkMode==='python-coding'||config.pythonCoding!==undefined||pythonTicket!==undefined;
 if(python){if(dryRun)throw Error('Python native session requires exact internal ticket, no CLI preview or force');validatePythonScheduledTicket(pythonTicket,{home,store,config});if(backendFactory!==createBackend||preflight!==preflightDefault||thermal!==thermalDefault||memorySample!==sampleMemoryTelemetry||memoryWatchdogFactory!==createMemoryWatchdog||stabilize!==waitForStableResources||quickSourceProof!==verifyRunnerSource||now!==Date.now||memoryIntervalMs!==200||memorySampleTimeoutMs!==1400)throw Error('Python native session requires code-owned production executor and guards');}
 else assertNoPythonScheduledFallback(config,store);
 if(dryRun&&config.dualRating!==undefined)throw Error('Use exact read-only dual scheduler hook preview for reserved lanes');
 // Preserve original preview interface (no backend mutation and no model access).
 if(dryRun&&config.plan&&(!config.candidates||config.candidates.length===0))return runScheduled({plan:config.plan,profile:config.profile,home:path.join(home,'schedule'),limits:config.limits,dryRun:true});
 if(!Array.isArray(config.candidates)||!config.candidates.length||config.candidates.length>100)throw Error('Supply 1–100 explicit local GGUF candidates');
 const s=settings(config),candidates=config.candidates.map(candidate),dual=validateDualWorkflow(config,candidates,s);let {plan,byKey}=normalizedPlan(config.plan,candidates);
 // Only exact exclusive dual lanes use the immutable publisher candidate ID
 // for the schedule witness/job key; preserve ordinary normalized mapping.
 if(dual||python||engineExecution){const c=candidates[0];if(config.plan&&(config.plan.decisions.length!==1||config.plan.decisions[0].id!==c.id||config.plan.decisions[0].decision!=='benchmark-local'))throw Error('Dual reservation requires its exact candidate only');plan={schema:1,source:'planned-not-executed',decisions:[{id:c.id,decision:'benchmark-local'}]};byKey=new Map([[c.id,c]]);}
 for(const c of candidates){
  if(c.backend.optimization&&path.resolve(c.backend.optimization.directory)!==path.resolve(home))throw Error('SSD optimization directory must be the private workflow home');
  if(c.backend.engineProfile||c.backend.optimization){
   const {validateEngineProfile}=await import('./engine-profile.js');
   validateEngineProfile(c.backend.kind,c.backend.engineProfile,c.backend.optimization,{managed:true});
  }
 }
 const mode=config.benchmarkMode??'agent';if(engineExecution&&(mode!=='inference'||candidates.length!==1||dual||python||config.allowDownloads===true||config.coverageOnly||config.practicalFollowup||s.study||s.promote||s.domainStudy||s.aiJudge||candidates[0].backend.optimization))throw Error('Exact engine execution requires exclusive native inference-only workload');if(!['agent','inference','general-intelligence','python-coding'].includes(mode))throw Error('Invalid benchmark mode');
 if(mode==='general-intelligence')validateGeneralMode(config,candidates,s);else if(config.generalIntelligence!==undefined||candidates.some(c=>c.generalModel))throw Error('General configuration requires exclusive General benchmark mode');
 if(mode!=='python-coding'&&candidates.some(c=>c.pythonModel))throw Error('Python publisher reference requires exclusive Python native session');
 if(config.coverageExpectedCohort!==undefined&&(!config.coverageOnly||!isHash(config.coverageExpectedCohort)))throw Error('Invalid expected coverage cohort');
 if(config.practicalFollowup!==undefined&&(!isHash(config.practicalFollowup)||config.automationIdentity!==config.practicalFollowup||candidates.length!==1||mode!=='agent'||s.study||config.coverageOnly||config.captureQuickBaselineProof||s.domainStudy||s.promote||s.aiJudge||candidates[0].backend.optimization))throw Error('Invalid exclusive practical-only reservation');
 if(config.captureQuickBaselineProof!==undefined&&typeof config.captureQuickBaselineProof!=='boolean')throw Error('Invalid quick proof opt-in');
 if(config.captureQuickBaselineProof===true&&(mode!=='agent'||s.study||config.coverageOnly))throw Error('Quick proof capture requires ordinary agent workload');
 if(config.domainBackfill===true&&(!config.coverageOnly||config.coverageExpectedCohort||candidates.length!==1||s.promote||s.aiJudge||candidates[0].backend.optimization))throw Error('Invalid exclusive initial domain reservation');
 if(config.coverageOnly===true&&(!s.domainStudy||!s.domainResume||mode!=='agent'||s.study))throw Error('Coverage-only reuse requires opt-in exact agent coverage');
 if(s.study?.kind==='sampling'&&mode!=='agent')throw Error('Taguchi sampling study requires the agent quality workload');
 const profile={id:config.profile?.id??'scheduled-local-v1',suiteVersion:python?PYTHON_PROTOCOL:dual?.lane==='agentic'?AGENTIC_PROTOCOL:s.study?.workload??(mode==='inference'?'badgr.automation-inference.v1':mode==='general-intelligence'?GENERAL_PROTOCOL:'badgr.synthetic.v1'),settings:s,sandboxImage:config.sandboxImage??null,...(mode==='general-intelligence'?{generalBatch:config.generalIntelligence}:{})};
 if(dryRun)return runScheduled({plan,profile,home:path.join(home,'schedule'),limits:config.limits,dryRun:true});
 if(config.enabled!==true||!store?.add||(mode==='agent'&&(!config.sandboxImage||typeof config.sandboxImage!=='string')))throw Error('Real workflow requires enabled=true, private store, and an explicitly selected local sandbox image');
 if(config.allowDownloads===true)throw Error('Scheduled automatic download is not implemented; acquire and verify artifacts separately');
 if(!dual)assertNoDualFallback(config,store);
 const prepared=new Map(),guardStops=[];let dualAdmission=null,dualWitness=null,dualNative=null,dualFailureReceiptId=null,pythonAdmission=null,engineAdmission=null;
 const dualCurrentSource=async signal=>{const proof=await quickSourceProof({signal});if(!validSourceProof(proof)||stableHash(proof)!==dualAdmission.plan.sourceDigest)throw Error('Dual current source identity changed');return proof;};
 const recheckDualDispatch=async signal=>{const sourceProof=await dualCurrentSource(signal);const fresh=await loadDualDispatch({home,dual,candidate:candidates[0],config,settings:s,store,now:now(),sourceProof,signal});if(fresh.reservation.planDigest!==dualAdmission.reservation.planDigest||fresh.lease.stateDigest!==dualAdmission.lease.stateDigest||stableHash(fresh.lease.lock)!==stableHash(dualAdmission.lease.lock)||stableHash(fresh.lease.scheduleLock)!==stableHash(dualAdmission.lease.scheduleLock))throw Error('Dual admission changed');return sourceProof;};
 const initDual=async({profile:actualProfile,plan:actualPlan,state,signal:lockedSignal})=>{
  const c=candidates[0],jobKey=stableHash([c.id,actualProfile]);if(Object.values(state.jobs).some(x=>x.status==='running'||x.profileId===actualProfile.id)||state.jobs[jobKey])throw Error('Previous scheduler job or unresolved runtime blocks dual reservation');
  const sourceProof=await quickSourceProof({signal:lockedSignal});dualAdmission=await loadDualDispatch({home,dual,candidate:c,config,settings:s,store,now:now(),sourceProof,signal:lockedSignal});
  dualNative=await dualNativeFiles({binary:c.backend.binary,admission:dualAdmission,signal:lockedSignal});if(stableHash(dualNative?.engine)!==stableHash(dualAdmission.native.engine))throw Error('Dual verified native files differ');
  const hardware=await dualHardwareProbe({diskPath:home,llamaBinary:c.backend.binary});assertDualHardware(dualAdmission,hardware);await dualNativeRecheck(dualNative.proofs,lockedSignal);await assertDualLease(dualAdmission,lockedSignal);if(actualPlan.decisions.length!==1||actualPlan.decisions[0].id!==c.id)throw Error('Dual scheduler candidate differs');
  dualWitness=createDualFailureWitness({store,dispatchId:dual.dispatchId,sourceProof,hardwareRow:dualAdmission.hardwareRow,profile:actualProfile});
 };
 const initEngine=async({profile,plan,state,signal})=>{engineAdmission=await openEngineExecutionTicket(engineExecutionTicket,{home,store,config,profile,plan,state,signal});};
 const initPython=async({profile,plan,state,signal})=>{pythonAdmission=await openPythonScheduledTicket(pythonTicket,{home,store,config,profile,plan,state,signal});};
 const pythonCheckpoint=async signal=>{if(!pythonAdmission)throw Error('Python exact admission missing');await assertPythonScheduledLease(pythonAdmission,signal);await verifyHashProofs(pythonAdmission.nativeFiles.proofs,signal);};
 const guard=async({id,signal})=>{
  try{
   const c=byKey.get(id);if(!c)return {allowed:false};if(!python)assertPythonCrossWorkSafe(store);if(engineExecution)await checkpointEngineExecution(engineAdmission,{signal});if(python)await pythonCheckpoint(signal);
   if(dual){if(!dualWitness||now()>=dualAdmission.expiresAt)throw Error('Dual reserved admission missing or expired');dualWitness.guardEntered();await assertDualLease(dualAdmission,signal);}
   const pinned=await pinnedScheduledExecutable(c,{signal});
   if(pinned&&process.platform!=='linux')throw Error('Pinned running native identity proof unavailable on this platform');
   if(pinned)c.backend.binary=pinned.file; // execute the canonical proven file, not a mutable alias
   let info;try{info=await inspectFile(c,config.modelRoots,s.maxModelBytes);}catch(e){if(dual)dualWitness.guardRefused('preflight-artifact-denied');throw e;}
   if(dual&&(!sameMetadata(info,dualAdmission.owned)||info.actual!==dualAdmission.owned.file))throw Error('Dual owned local file differs');
   if(dual)await dualNativeRecheck(dualNative.proofs,signal);
   const result=await preflight(c,info,config,s,home,{store,now});
   if(!result?.allowed&&!result?.deferable){if(dual)dualWitness.guardRefused(result?.modelRole?.standaloneEligible===false?'preflight-role-denied':'preflight-fit-denied');guardStops.push({id,reason:result?.reason??'Resource preflight denied',...(result?.modelRole?{category:'static-standalone-role-incompatible',measured:false,runtimeStarted:false,modelRole:result.modelRole}:{})});return {allowed:false}}
   if(signal?.aborted)return {allowed:false};
   const sandbox=mode==='agent'?sandboxFactory(config.sandboxImage):null;
   if(engineExecution){if(!result.hardware)throw Error('Exact engine preflight hardware unavailable');await checkpointEngineExecution(engineAdmission,{signal,hardware:result.hardware});}
   if(python&&result.hardware)assertPythonScheduledHardware(pythonAdmission,result.hardware);
   if(dual){if(result.hardware)assertDualHardware(dualAdmission,result.hardware);dualWitness.guardPassed();}
   if(pinned)await pinnedScheduledExecutable(c,{signal,previous:pinned});
   prepared.set(id,{info,hardware:result.hardware??null,sandbox,pinned});return {allowed:true};
  }catch(e){guardStops.push({id,reason:e.message});return {allowed:false}}
 };
 const executor=async({id,signal,maxRunMs})=>{
  const c=byKey.get(id),p=prepared.get(id),start=now();
  if(!c||!p)return {completed:false};
  if(engineExecution)await checkpointEngineExecution(engineAdmission,{signal,executorEntered:true});
  if(dual){dualWitness.executorEntered();const remaining=Math.max(1,Math.floor(dualAdmission.expiresAt-now()));signal=AbortSignal.any([signal,AbortSignal.timeout(remaining)]);maxRunMs=Math.min(maxRunMs,remaining);}
  if(python){pythonAdmission.witness.executorEntered();await pythonCheckpoint(signal);const remaining=Math.max(1,Math.floor(pythonAdmission.deadline-now()));signal=AbortSignal.any([signal,AbortSignal.timeout(remaining)]);maxRunMs=Math.min(maxRunMs,remaining);}
  let dualChildSeen=false,pythonChild=null,pythonArtifact=null,pythonSealed=null,pythonOutcome=null,pythonSourceAfter=null;
  const reportIds=[],runId=randomUUID();
  let m={signal,reason:()=>null,close:async()=>{}};let backend,watchdog,completed=false,stage='artifact-verification',failure=null,stabilization=null,resourceDeferral=null,cleanup={attempted:false,confirmed:false},engineEvidence=null,startupFailure=null,startupArtifactSha=null,startupLaunchConfig=null,optimizationEvidence=null,hostLoading=null,quickProofId=null,quickRunRecord=null,quickTrialRecords=[],practicalPlanProof=null,practicalRunId=null,domainBackfill=null,generalSourceBefore=null,generalCohort=null,generalBatchId=null,generalModelProof=null;
  const record=(kind,payload)=>{const scoped={...payload,scheduled:true,benchmarkMode:mode,scheduleRunId:runId,automationIdentity:config.automationIdentity??null,artifactId:c.artifactId,model:c.modelName,hardware:p.hardware};if(!python)return persist(store,kind,scoped);const row=envelope(kind,redact(scoped));if(store.add(row)!==true||stableHash(store.get(row.id))!==stableHash(row))throw Error('Python lifecycle archive append/readback failed');return row.id;};
  try{
   let computedSha256;try{computedSha256=await verifyArtifact(p.info,c,signal);startupArtifactSha=computedSha256;}catch(e){if(dual)dualWitness.prelaunchRefused('artifact-verification-failed');throw e;}
   if(dual)await assertDualLease(dualAdmission,signal);if(python)await pythonCheckpoint(signal);
   if(mode==='general-intelligence'){generalModelProof=verifyGeneralModel({store,candidate:c,info:p.info,computedSha256,metadata:await readGgufMetadata(p.info.actual,{maxBytes:64*2**20})});generalSourceBefore=await quickSourceProof({signal});if(!validSourceProof(generalSourceBefore))throw Error('Verified clean General source closure unavailable before launch');}
   const dory2ArtifactReceipt=exactDory2InitialConfig(c.backend.config)?issueDory2VerifiedArtifactReceipt(p.info,c,computedSha256):null;
   if(exactDory2InitialConfig(c.backend.config)&&!dory2ArtifactReceipt)throw Error('Dory2 exact artifact receipt unavailable after full SHA verification');
   if(dual)await dualNativeRecheck(dualNative.proofs,signal);
   if(p.pinned)await pinnedScheduledExecutable(c,{signal,previous:p.pinned});
   const refreshed=await preflight(c,p.info,config,s,home,{store,now});
   hostLoading=refreshed?.hostLoading??null;
   if(!refreshed?.allowed&&!refreshed?.deferable){if(dual)dualWitness.prelaunchRefused('post-checksum-guard-denied');failure=refreshed?.reason??'Resource preflight denied after checksum';return {completed:false}}
   p.hardware=refreshed.hardware??p.hardware;
   if(engineExecution)await checkpointEngineExecution(engineAdmission,{signal,hardware:p.hardware});
   if(dual&&p.hardware)assertDualHardware(dualAdmission,p.hardware);if(python)assertPythonScheduledHardware(pythonAdmission,p.hardware);
   if(config.practicalFollowup){
    stage='practical-followup-prelaunch-proof';
    const {reservation,owned}=await loadPracticalReservation({home,identity:config.practicalFollowup,candidate:c,now:now()});
    const sourceProof=await quickSourceProof({signal});
    practicalPlanProof=await planPracticalFollowup({finalization:store.get(reservation.baselineFinalizationId),store,candidate:{sha256:c.sha256,variant:{revision:c.revision},installed:false,fit:{allowed:refreshed.allowed===true||refreshed.deferable===true}},owned,retainedUntil:reservation.retainedUntil??true,sourceProof,hardware:p.hardware,runtime:c.backend.kind,launchConfig:c.backend.config,cap:reservation.cap,minimumStrict:reservation.minimumStrict,minimumCorrectPerMinute:reservation.minimumCorrectPerMinute,remainingMs:Math.min(maxRunMs-(now()-start),reservation.deadline-now()),now:now(),verifyOwned:async()=>true}); // checksum and canonical managed file already independently verified above
    if(!practicalPlanProof||practicalPlanProof.identity!==config.practicalFollowup)throw Error('Exact practical follow-up prelaunch proof unavailable');
   }
   if(config.domainBackfill===true){stage='domain-backfill-prelaunch-proof';domainBackfill=await loadDomainBackfillReservation({home,identity:config.automationIdentity,candidate:c,store,hardware:p.hardware,now:now()});}
   stage='memory-stabilization';
   const effectiveStableMs=Math.max(s.stabilization.stableMs,hostLoading?.minimumStableWindowMs??0);
   const remainingForWait=Math.floor(Math.min(s.stabilization.maxWaitMs,maxRunMs-(now()-start)-5000));
   if(signal.aborted||remainingForWait<effectiveStableMs+s.stabilization.intervalMs){
    if(dual)dualWitness.prelaunchRefused('stabilization-denied');
    failure='Prelaunch stabilization has insufficient remaining job time';resourceDeferral={category:hostLoading?.adaptiveRisk?'prelaunch-host-loading-headroom':'prelaunch-resource-stabilization',reason:hostLoading?.adaptiveRisk?'adaptive-stable-window-time-budget':'insufficient-time-budget',runtimeStarted:false};
    return {completed:false};
   }
   stabilization=await stabilize({kind:c.backend.kind,limits:s,modelBytes:refreshed.estimatedSafetyBudgetBytes??0,cacheBytes:c.backend.optimization?.maxBytes??0,hostLoadingRequiredBytes:hostLoading?.requiredHostBytes??0,sample:memorySample,thermal:sig=>thermal(c,s,{signal:sig}),signal,...s.stabilization,stableMs:effectiveStableMs,maxWaitMs:remainingForWait,
    confirm:async sig=>{
     if(sig.aborted)return {allowed:false,deferable:true,reason:'Stabilization cancelled'};
     if(dual)await dualNativeRecheck(dualNative.proofs,sig);if(python)await pythonCheckpoint(sig);
     if(p.pinned)await pinnedScheduledExecutable(c,{signal:sig,previous:p.pinned});
     const x=await preflight(c,p.info,config,s,home,{store,now});
     if(x?.hostLoading)hostLoading=x.hostLoading;
     if(x.allowed&&p.sandbox)try{await p.sandbox.verify();}catch{return {allowed:false,deferable:false,reason:'Agent sandbox verification failed'};}
     return x;
    }});
   if(!stabilization?.allowed){if(dual)dualWitness.prelaunchRefused('stabilization-denied');failure=stabilization?.report?.status==='denied'?stabilization.confirmation?.reason??'Final resource preflight denied':'Prelaunch resources did not stabilize: '+(stabilization?.report?.lastReason??'telemetry unavailable');
    if(stabilization?.report?.status!=='denied')resourceDeferral={category:hostLoading?.applicable&&(hostLoading.allowed===false||stabilization?.report?.lastReason==='host-loading-headroom')?'prelaunch-host-loading-headroom':'prelaunch-resource-stabilization',reason:stabilization?.report?.lastReason??'telemetry-unavailable',runtimeStarted:false};
    guardStops.push({id,reason:failure,resourceDeferral});return {completed:false};
   }
   p.hardware=stabilization.confirmation?.hardware??p.hardware;
   const fresh=await exactStat(o=>fs.stat(p.info.actual,o));if(!sameMetadata(fresh,p.info))throw Error('Artifact metadata changed after checksum verification');
   if(signal.aborted){if(dual)dualWitness.prelaunchRefused('before-load-cancelled');return {completed:false};}
   if(python){assertPythonScheduledHardware(pythonAdmission,p.hardware);await pythonCheckpoint(signal);if(maxRunMs-(now()-start)<PYTHON_CASE_BUDGET_MS+PYTHON_SEAL_RESERVE_MS+PYTHON_LOAD_COLLECT_RESERVE_MS)throw Error('Insufficient bounded Python load/case/finalization budget');}
   if(dual){assertDualHardware(dualAdmission,p.hardware);await recheckDualDispatch(signal);await dualNativeRecheck(dualNative.proofs,signal);if(mode==='agent'&&stableHash(await p.sandbox.verify())!==stableHash(dualAdmission.native.sandbox))throw Error('Dual approved sandbox identity changed');if(now()>=dualAdmission.expiresAt)throw Error('Dual reservation expired before native launch');}
   m=monitor(c,s,signal,thermal);
   const launchConfig=effectiveStartupLaunchConfig(c.backend.config,{runtime:c.backend.kind,contextTokens:s.contextTokens,fitPolicy:s.fitPolicy});
   // Always full discrete GPU offload for scheduled CUDA; runtime verifies logs and
   // actual CUDA device/KV placement. The watchdog independently samples live memory.
   if(c.backend.kind==='llama.cpp-cuda')launchConfig.gpuLayers=10000;
   if(mode==='general-intelligence')Object.assign(launchConfig,{contextTokens:4096,batchSize:256,microbatchSize:256,cacheTypeK:'f16',cacheTypeV:'f16'});
   stage='memory-prelaunch';
   const guardedSample=async(args)=>{
    // Native independent memory/host counters and runtime placement/SSD logs are
    // separate evidence. Runtime stats are local metadata, not a memory substitute.
    const [native,status]=await Promise.all([memorySample(args),args.pid&&typeof backend?.stats==='function'?timedTelemetryProbe('runtime-status',()=>backend.stats(),{diagnostic:args.diagnostic}):null]);
    return {...native,runtimeStatus:status};
   };
   watchdog=memoryWatchdogFactory({kind:c.backend.kind,limits:s,getChild:()=>backend?.child??null,signal:m.signal,sample:guardedSample,intervalMs:memoryIntervalMs,sampleTimeoutMs:memorySampleTimeoutMs,optimization:c.backend.optimization,initialCounters:stabilization.initialCounters});
   if(!await watchdog.arm()){if(dual)dualWitness.prelaunchRefused('memory-guard-arm-denied');failure=watchdog.reason()??'Memory guard could not be armed';if(/host swap-out|host available memory|gpu memory|page-out|memory.pressure/i.test(failure))resourceDeferral={category:'prelaunch-resource-stabilization',reason:'counter-or-reserve-changed-before-launch',runtimeStarted:false};return {completed:false}}
   if(dual){await dualNativeRecheck(dualNative.proofs,watchdog.signal);await assertDualLease(dualAdmission,watchdog.signal);watchdog.signal.throwIfAborted();}
   if(python){stage='python-artifact-proof';await pythonCheckpoint(watchdog.signal);pythonArtifact=await preparePythonNativeArtifact({store,candidate:c,managedRoot:pythonAdmission.managed,owned:pythonAdmission.owned,watchdog,signal:watchdog.signal});await pythonCheckpoint(watchdog.signal);}
   if(!python){assertPythonCrossWorkSafe(store);watchdog.signal.throwIfAborted();}
   if(python)pythonAdmission.witness.launchEntered();
   if(p.pinned)await pinnedScheduledExecutable(c,{signal:watchdog.signal,previous:p.pinned});
   if(engineExecution)await checkpointEngineExecution(engineAdmission,{signal:watchdog.signal,hardware:p.hardware});
   backend=backendFactory({...c.backend,config:launchConfig,...(mode==='general-intelligence'?{generalIntelligence:true}:python?{pythonCodingReference:true,pythonWatchdog:watchdog,pythonArtifactReceipt:pythonArtifact}:dual?.lane==='agentic'?{dualAgenticReference:true}:{}),...(dory2ArtifactReceipt?{dory2ArtifactReceipt}:{}),strictGpu:c.backend.kind==='llama.cpp-cuda',onChildSpawn:child=>{watchdog.childStarted(child);if(python){pythonChild=child;pythonAdmission.witness.childSpawned(child);}if(dual){dualWitness.childSpawned(child);dualChildSeen=true;}},modelPath:p.info.actual,model:c.modelName,startTimeoutMs:Math.max(1000,Math.min(120000,maxRunMs-(now()-start)))});
   stage='load';startupLaunchConfig=launchConfig;
   if(dual)dualWitness.launchEntered(backend);
   const load=await backend.load(backend.model,launchConfig,{signal:watchdog.signal});
   if(!load?.managed)throw Error('Scheduled workflow refuses externally owned runtime');
   engineEvidence=load.engine??null;
   if(exactDory2InitialConfig(launchConfig)){if(load.dory2NativeEvidence?.state!=='verified'||!verifiedDory2Capability(load.dory2NativeEvidence.capability)||!exactDory2InitialConfig(load.dory2NativeEvidence))throw Error('Dory2 exact applied configuration, native build and CUDA recurrent residency unavailable');engineEvidence={...engineEvidence,dory2NativeEvidence:load.dory2NativeEvidence};}
   optimizationEvidence=load.optimization?{load:load.optimization}:null;
   if(c.backend.optimization&&!load.optimization)throw Error('Opted-in SSD optimization did not provide runtime evidence');
   if(!await watchdog.verifyLoaded(load)){failure=watchdog.reason()??'Memory or residency safety check failed';return {completed:false}}
   if(p.pinned){stage='engine-identity-verification';const stop=AbortSignal.any([watchdog.signal,AbortSignal.timeout(30000)]);await pinnedScheduledExecutable(c,{signal:stop,previous:p.pinned});const mapped=await collectRunningEngineFingerprint({load,backend,signal:stop});const source=await verifyRunnerSource({signal:stop});if(mapped.executable!==p.pinned.sha256||!validSourceProof(source))throw Error('Pinned running native executable or source identity mismatch');engineEvidence={...engineEvidence,platformNativeIdentity:{state:'verified',executableSha256:mapped.executable,libraries:mapped.libraries,sourceDigest:stableHash(source)}};stop.throwIfAborted();}

   if(python){
    stage='python-direct-closed-book';await pythonCheckpoint(watchdog.signal);
    const remainingMs=()=>Math.min(maxRunMs-(now()-start),pythonAdmission.deadline-now());if(remainingMs()<PYTHON_CASE_BUDGET_MS+PYTHON_SEAL_RESERVE_MS)throw Error('Insufficient guarded Python case/finalization budget');
    const writer=await createPythonCodingWriter({store,scope:{scheduleRunId:runId,automationIdentity:config.automationIdentity},candidate:c,modelProof:{model:pythonArtifact.model,evidence:pythonArtifact.evidence},load,backend,watchdog,hardware:p.hardware,sandboxImageId:config.sandboxImage,signal:watchdog.signal});
    const selected=pythonAdmission.native,exactSelection={engineDigest:stableHash({executable:selected.engine.executable,libraries:selected.engine.libraries}),hardwareDigest:pythonAdmission.facts.hardwareDigest,sourceDigest:pythonAdmission.facts.sourceDigest,artifactIdentityDigest:pythonArtifact.artifactIdentityDigest};if(stableHash(writer.selectionEvidence)!==stableHash(exactSelection))throw Error('Actual mapped Python engine/source/hardware/artifact differs from exact static natural selection');
    pythonOutcome=await runBoundedPythonWriter({writer,remainingMs,signal:watchdog.signal,checkpoint:()=>pythonCheckpoint(watchdog.signal)});pythonSealed=pythonOutcome.sealed;if(pythonSealed)reportIds.push(pythonSealed.batchId);completed=!!pythonSealed&&!watchdog.signal.aborted;return {completed};
   }
   if(mode==='general-intelligence'){
    stage='general-direct-closed-book';
    generalCohort=await generalCohortCollector({candidate:c,modelProof:generalModelProof,load,backend,hardware:p.hardware,source:generalSourceBefore,signal:watchdog.signal});
    if(dual){const currentSource=await recheckDualDispatch(watchdog.signal);const post=assertDualPostLoadIdentity({store,dispatchId:dual.dispatchId,cohort:generalCohort,sourceProof:currentSource});if(post.batchCaseIds.length*35000+5000>Math.min(maxRunMs-(now()-start),dualAdmission.expiresAt-now()))throw Error('Dual General reserved roster has insufficient remaining guarded time');}
    if(config.generalIntelligence.expectedCohortId!==undefined&&generalCohort.identity!==config.generalIntelligence.expectedCohortId)throw Error('General expected active cohort differs: no inference executed');
    const prior=recoverGeneralCohort({store,cohort:generalCohort});
    if(prior.scorecard.complete){reportIds.push(record('plan',{kind:'general-already-complete',cohortId:generalCohort.identity,scorecard:prior.scorecard}));completed=true;return {completed:true};}
    const attempts=[];
    const run=await runGeneralBatch({backend,cohort:generalCohort,prior:prior.observed,cap:config.generalIntelligence.batchCap,signal:watchdog.signal,remainingMs:()=>maxRunMs-(now()-start),timeoutMs:s.requestTimeoutMs,onAttempt:trial=>{
      const attemptId=record('plan',{kind:'general-attempt',cohortId:generalCohort.identity,trial});
      const row=store.get(attemptId);if(stableHash(row?.payload?.trial)!==stableHash(trial))throw Error('General attempt changed by archive privacy normalization; cohort quarantined');
      attempts.push({id:attemptId,digest:stableHash(row)});
    }});
    if(attempts.length){
      // Confirm actual running engine/library closure still matches before unload.
      const after=await generalCohortCollector({candidate:c,modelProof:generalModelProof,load,backend,hardware:p.hardware,source:generalSourceBefore,signal:watchdog.signal});
      if(stableHash(after)!==stableHash(generalCohort))throw Error('General runtime identity changed during session');
      generalBatchId=record('plan',{kind:'general-batch',cohort:generalCohort,modelEvidence:generalModelProof.evidence,sourceBefore:generalSourceBefore,attempts,cohortComplete:run.complete,priorCount:prior.observed.length});
      reportIds.push(generalBatchId);
      completed=!watchdog.signal.aborted;
    }
    return {completed};
   }

   const adapter=backendAdapter(backend,load,c.backend.kind);
   const budget={context:s.contextTokens,maxTokens:s.maxTokens,timeoutMs:s.taskTimeoutMs,requestTimeoutMs:s.requestTimeoutMs,...(config.benchmark?.sampling? s.sampling:{})};
   const profileConfig={runtimeKind:c.backend.kind,launchConfig,budget,seed:s.seed,...(s.study?{study:s.study,sampling:s.sampling}:{}),maxMemoryBytes:s.maxMemoryBytes,strictGpu:c.backend.kind==='llama.cpp-cuda',...(c.backend.engineProfile?{engineProfile:c.backend.engineProfile}:{}),...(c.backend.optimization?{optimization:c.backend.optimization}: {})};
   if(config.practicalFollowup){
    stage='practical-followup-only';
    await loadPracticalReservation({home,identity:config.practicalFollowup,candidate:c,now:now()});
    const executionProof=await quickExecutionProof({seed:practicalPlanProof.seed,candidate:c,hardware:p.hardware,launchConfig,load,backend,sandbox:p.sandbox,budget,adapter,home,signal:watchdog.signal});
    const guardSettings={kind:c.backend.kind,ceilingBytes:s.maxMemoryBytes,hostReserveBytes:s.minRamBytes,gpuReserveBytes:c.backend.kind==='llama.cpp-cuda'?s.minVramBytes:null,sampleIntervalMs:memoryIntervalMs,sampleTimeoutMs:memorySampleTimeoutMs};
    if(!matchesPracticalFollowupExecution(practicalPlanProof,{executionProof,guardSettings}))throw Error('Exact practical post-load execution proof mismatch');
    const cases=practicalPlan(practicalPlanProof.cap),caseBudget=practicalPlanProof.budget;
    if(maxRunMs-(now()-start)<cases.length*caseBudget.timeoutMs+15000||watchdog.signal.aborted)throw Error('Insufficient remaining practical-only budget');
    const agentRunId=randomUUID(),trialIds=[];
    const result=await suite({level:PRACTICAL_PROTOCOL,cases,adapter,sandbox:p.sandbox,signal:watchdog.signal,budget:caseBudget,onResult:trial=>{trialIds.push(record('agent',{kind:'trial',runId:agentRunId,level:PRACTICAL_PROTOCOL,trial}));}});
    const {results,...rest}=result,scorecard=summarizePractical({results,cap:cases.length,budget:caseBudget});
    practicalRunId=record('agent',{...rest,level:PRACTICAL_PROTOCOL,practicalScorecard:scorecard,kind:'run',runId:agentRunId,runtimeKind:c.backend.kind,profileConfig:{...profileConfig,budget:caseBudget,seed:cases[0].seed},requestedCases:cases.length,completedCases:results.length,caseIds:cases.map(x=>x.id),trialIds,baselineFinalizationId:practicalPlanProof.baselineFinalizationId,followupIdentity:practicalPlanProof.identity});
    reportIds.push(practicalRunId);
    completed=scorecard.complete&&!watchdog.signal.aborted;
    if(!completed)failure='Practical follow-up incomplete';
    return {completed};
   }
   if(s.study?.kind==='context'){
    stage='context-retrieval';
    const {runLongContextStudy,reviewLongContextReport}=await import('./long-context.js'),runner=contextRunner??runLongContextStudy;
    const contextStudy={...s.study.contextStudy,maxOutputTokens:128},requestSettings=samplingRequest(s.sampling);
    const report=await runner({backend,contextStudy,requestSettings,signal:watchdog.signal,timeoutMs:s.requestTimeoutMs,maxStudyMs:Math.max(1000,Math.min(3600000,maxRunMs-(now()-start)-1000))});
    const replay=reviewLongContextReport({report,contextStudy,requestSettings});
    completed=replay.verified===true&&!watchdog.signal.aborted;
    reportIds.push(record('plan',{kind:'scheduled-study',runId,studyIdentity:s.study.identity,workload:s.study.workload,repetitions:1,matched:completed,strictSuccessRate:completed?replay.correctRate:null,report:{profileConfig,...report}}));
    if(!completed)failure='Context study lacked complete verified evidence';
    return {completed};
   }
   if(s.study?.kind==='sampling'){
    stage='sampling-taguchi';
    const all=[],pairedCases=[];
    for(const seed of s.study.seeds){
     if(watchdog.signal.aborted)throw Error('Sampling cancelled');
     const cases=buildCases('quick',seed);
     const trial=await suite({level:'quick',cases,adapter,sandbox:p.sandbox,budget,signal:watchdog.signal});
     if(trial.results.length!==cases.length||trial.summary?.infrastructureFailures||trial.summary?.disabled||trial.summary?.cancelled||watchdog.signal.aborted)throw Error('Sampling repeated workload incomplete');
     all.push(...trial.results);
     for(const x of trial.results)pairedCases.push({repeatSeed:seed,caseId:x.id,strictSuccess:x.strictSuccess===true,elapsedSeconds:x.elapsedSeconds});
    }
    const summary=summarize(all);
    completed=summary.measured===all.length&&all.length===8&&!watchdog.signal.aborted;
    reportIds.push(record('plan',{kind:'scheduled-study',runId,studyIdentity:s.study.identity,workload:s.study.workload,repetitions:s.study.seeds.length,matched:completed,strictSuccessRate:summary.strictSuccessRate,correctTasksPerMinute:summary.correctTasksPerMinute,report:{profileConfig,summary,pairedCases}}));
    return {completed};
   }
   if(dual?.lane==='agentic'){
    stage='dual-agentic-reference';
    const domainBudget=agenticDomainBudget(),identity=await coverageIdentity({protocol:AGENTIC_PROTOCOL,candidate:c,hardware:p.hardware,launchConfig,load,backend,sandbox:p.sandbox,budget:domainBudget,adapter,home,signal:watchdog.signal});
    const sourceProof=await recheckDualDispatch(watchdog.signal),post=assertDualPostLoadIdentity({store,dispatchId:dual.dispatchId,cohort:identity,sourceProof});
    const remaining=Math.floor(Math.min(3600000,maxRunMs-(now()-start)-5000,dualAdmission.expiresAt-now()-5000));if(remaining<post.batchCaseIds.length*30000)throw Error('Dual Agentic reserved roster has insufficient remaining guarded time');
    const coverage=await runCoverageBatch({identity,store,adapter,sandbox:p.sandbox,batchCap:post.batchCaseIds.length,maxStudyMs:remaining,signal:watchdog.signal,record,suite});
    if(stableHash(coverage.plannedCaseIds)!==stableHash(post.batchCaseIds))throw Error('Actual dual Agentic batch differs from reserved roster');
    reportIds.push(record('plan',coverage));completed=!watchdog.signal.aborted;return {completed};
   }
   if(config.coverageOnly===true){
    stage='coverage-only';
    const domainProtocol=s.domainTier==='professional'?PROFESSIONAL_PROTOCOL:s.domainTier==='agentic'?AGENTIC_PROTOCOL:DOMAIN_PROTOCOL,domainBudget={...budget,maxTokens:Math.max(budget.maxTokens,768)};
    const identity=await coverageIdentity({protocol:domainProtocol,candidate:c,hardware:p.hardware,launchConfig,load,backend,sandbox:p.sandbox,budget:domainBudget,adapter,home,signal:watchdog.signal});
    if(config.coverageExpectedCohort&&config.coverageExpectedCohort!==identity.cohortId)throw Error('Unmatched exact-cohort coverage reuse');
    const history=recoverCoverage({store,identity});
    if(domainBackfill){if(history.known.size||history.rejected.length)throw Error('Initial domain cohort is not empty');verifyDomainBackfillLink(store,domainBackfill,identity.manifest);}
    else if(!history.known.size)throw Error('Coverage-only reuse requires earlier verified exact-cohort observations');
    const remaining=Math.floor(Math.min(s.domainMaxMs,maxRunMs-(now()-start)-15000));
    if(history.known.size<history.cases.length&&remaining<30000)throw Error('Coverage-only reuse has insufficient remaining time');
    const width=s.domainTier==='professional'?8:9,cap=domainBackfill?Math.min(s.domainCases,Math.floor(remaining/(width*Math.max(30000,s.taskTimeoutMs)))*width):s.domainCases;
    if(cap<1)throw Error('Insufficient balanced domain backfill time');
    const coverage=await runCoverageBatch({identity,store,adapter,sandbox:p.sandbox,batchCap:cap,maxStudyMs:Math.max(1000,remaining),signal:watchdog.signal,record,suite});
    reportIds.push(record('plan',{...coverage,...(domainBackfill?{domainBackfill}:{})}));
    completed=!watchdog.signal.aborted;
    return {completed};
   }
   stage='performance';
   const maxOutput=Math.min(s.maxTokens,128);
   const perfResult=await perf(backend,{...(mode==='inference'?{prompts:INFERENCE_PROMPTS}:{}),load:false,unload:false,repetitions:1,warmups:mode==='inference'?1:0,maxTokens:maxOutput,timeoutMs:s.requestTimeoutMs,seed:s.seed,signal:watchdog.signal,requestSettings:samplingRequest(s.sampling),
     onTrial:trial=>record('performance',{kind:'trial',runId,backend:c.backend.kind,trial})});
   const comparable=mode==='inference'&&perfResult.trials?.length===INFERENCE_PROMPTS.length&&perfResult.trials.every(t=>t.status==='ok'&&t.usage?.outputTokens===maxOutput&&Number.isFinite(t.metrics?.generationTokensPerSecond));
   reportIds.push(record('performance',{...perfResult,kind:'run',runId,backend:c.backend.kind,profileConfig,...(mode==='inference'?{benchmarkVersion:'automation-inference-v1',comparable,matchedGenerationLength:maxOutput,qualityEvaluated:false}:{} )}));
   if(watchdog.signal.aborted||perfResult.loadFailure||perfResult.cleanupFailure||perfResult.summary?.infrastructureFailures)return {completed:false};
   if(mode==='inference'){
    stage='inference-only';
    completed=perfResult.summary?.completed===INFERENCE_PROMPTS.length&&!watchdog.signal.aborted;
    if(!completed)failure='Inference-only workload incomplete';
    if(engineExecution&&completed){
     completed=false;stage='engine-post-inference-identity';const stop=AbortSignal.any([watchdog.signal,AbortSignal.timeout(30000)]);
     await checkpointEngineExecution(engineAdmission,{signal:stop,hardware:p.hardware});
     const mapped=await collectRunningEngineFingerprint({load,backend,signal:stop}),source=await verifyRunnerSource({signal:stop});
     const after={state:'verified',executableSha256:mapped.executable,libraries:mapped.libraries,sourceDigest:stableHash(source)};
     if(!validSourceProof(source)||stableHash(after)!==stableHash(engineEvidence?.platformNativeIdentity))throw Error('Native engine/source mapping changed during inference');
     engineEvidence={...engineEvidence,platformNativeIdentityAfter:after};stop.throwIfAborted();completed=true;
    }
    return {completed};
   }
   const quickCases=buildCases('quick',s.seed);
   const runAgent=async(level,cases,caseBudget=budget)=>{
    const agentRunId=randomUUID();
    const result=await suite({level,cases,adapter,sandbox:p.sandbox,signal:watchdog.signal,budget:caseBudget,
      onResult:trial=>{const id=record('agent',{kind:'trial',runId:agentRunId,level,trial});if(level==='quick'&&config.captureQuickBaselineProof===true)quickTrialRecords.push(id);}});
    const {results,...rest}=result;
    const domainScorecard=summarizeDomainScorecard({scope:"legacy-partial",cases,results,budget:caseBudget});
    const practicalScorecard=level===PRACTICAL_PROTOCOL?summarizePractical({results,cap:cases.length,budget:caseBudget}):null;
    const recordId=record('agent',{...rest,domainScorecard,...(practicalScorecard?{practicalScorecard}:{}),kind:'run',runId:agentRunId,runtimeKind:c.backend.kind,profileConfig:practicalScorecard?{...profileConfig,budget:caseBudget,seed:cases[0].seed}:profileConfig,requestedCases:cases.length,completedCases:results.length,caseIds:cases.map(x=>x.id)});
    if(level==='quick'&&config.captureQuickBaselineProof===true)quickRunRecord=recordId;
    reportIds.push(recordId);return result;
   };
   stage='quick';
   const quick=await runAgent('quick',quickCases);
   if(quick.results.length!==quickCases.length||quick.summary?.infrastructureFailures||quick.summary?.disabled||quick.summary?.cancelled||watchdog.signal.aborted){
    if(s.domainStudy&&s.domainStudyPolicy==='all-completed')reportIds.push(record('plan',{kind:'scheduled-domain-promotion',runId,domainPromotion:'quick-unsafe-or-incomplete',domainStudyPolicy:s.domainStudyPolicy,requestedCases:s.domainCases,selectedCases:0,protocol:s.domainResume?COVERAGE_PROTOCOL:s.domainTier==='professional'?PROFESSIONAL_PROTOCOL:s.domainTier==='agentic'?AGENTIC_PROTOCOL:DOMAIN_PROTOCOL}));
    return {completed:false};
   }
   if(config.captureQuickBaselineProof===true&&s.promotionProtocol==='badgr.synthetic.v1'&&eligible(quick,'quick',quickCases.length,s)&&maxRunMs-(now()-start)>30000&&!watchdog.signal.aborted){
    try{
     const execution=await quickExecutionProof({seed:s.seed,candidate:c,hardware:p.hardware,launchConfig,load,backend,sandbox:p.sandbox,budget,adapter,home,signal:watchdog.signal});
     const proof=buildQuickProof({execution,run:store.get(quickRunRecord),trialRows:quickTrialRecords.map(id=>store.get(id))});
     quickProofId=record('plan',proof);reportIds.push(quickProofId);
    }catch{record('plan',{kind:'quick-baseline-proof-unavailable',runId,reason:'exact-evidence-unavailable'});}
   }
   let promotion='not-requested';
   let domainPromotion='not-requested';
   const professional=s.domainTier==='professional', domainProtocol=professional?PROFESSIONAL_PROTOCOL:s.domainTier==='agentic'?AGENTIC_PROTOCOL:DOMAIN_PROTOCOL;
   let selectedDomainCases=s.domainCases;
   const measureDomain=async()=>{
   if(s.domainStudy&&promotion!=='incomplete'&&!watchdog.signal.aborted){
    const remaining=Math.floor(Math.min(s.domainMaxMs,maxRunMs-(now()-start)-15000));
    const all=s.domainStudyPolicy==='all-completed',width=professional?8:9;
    const fullyMeasured=quick.results.length===quickCases.length&&quick.summary?.attempted===quickCases.length&&quick.summary?.measured===quickCases.length&&quick.summary?.infrastructureFailures===0&&quick.summary?.disabled===0&&quick.summary?.cancelled===0&&quick.results.every(r=>['completed','model_failure','model_protocol_failure','timeout','budget_exceeded'].includes(r.status));
    if(all){const minimum=Math.max(30000,s.taskTimeoutMs),proofReserve=s.domainResume?15000:0;selectedDomainCases=Math.min(s.domainCases,Math.floor(Math.max(0,remaining-proofReserve)/(minimum*width))*width);}
    if(all&&!fullyMeasured){selectedDomainCases=0;domainPromotion='quick-not-fully-measured';}
    else if(all&&selectedDomainCases<width)domainPromotion='insufficient-balanced-time-budget';
    else if(!all&&!eligible(quick,'quick',quickCases.length,s))domainPromotion='quick-screening-threshold-not-met';
    else if(!all&&remaining<(s.domainResume?30000:s.domainCases*30000))domainPromotion='insufficient-time-budget';
    else{
     stage=professional?'professional-scorecard':'domain-scorecard';
     const agentRunId=randomUUID(),domainBudget={...budget,maxTokens:Math.max(budget.maxTokens,768)};
     try{
      if(s.domainResume){
       stage='coverage-resume';
       const identity=await coverageIdentity({protocol:domainProtocol,candidate:c,hardware:p.hardware,launchConfig,load,backend,sandbox:p.sandbox,budget:domainBudget,adapter,home,signal:watchdog.signal});
       const coverageRemaining=Math.floor(Math.min(remaining,maxRunMs-(now()-start)-15000));
       const coverage=await runCoverageBatch({identity,store,adapter,sandbox:p.sandbox,batchCap:selectedDomainCases,maxStudyMs:coverageRemaining,signal:watchdog.signal,record,suite});
       reportIds.push(record('plan',coverage));
       domainPromotion=coverage.status==='complete'?'completed':coverage.coverageReport.measured?'partial':'not-measured';
      }else{
      const result=await (professional?runProfessionalStudy:runDomainStudy)({adapter,sandbox:p.sandbox,signal:watchdog.signal,budget:domainBudget,maxCases:selectedDomainCases,maxStudyMs:remaining,suite,onResult:trial=>record('agent',{kind:'trial',runId:agentRunId,level:domainProtocol,trial})});
      const {results,...rest}=result,scorecard=professional?rest.professionalScorecard:rest.domainScorecard;
      reportIds.push(record('agent',{...rest,kind:'run',runId:agentRunId,runtimeKind:c.backend.kind,profileConfig:{...profileConfig,budget:domainBudget,seed:scorecard.seed},requestedCases:selectedDomainCases,completedCases:results?.length??0,caseIds:(professional?selectProfessionalCases:selectDomainCases)(selectedDomainCases).map(x=>x.id)}));
      domainPromotion=scorecard.complete?'completed':scorecard.rows.some(r=>r.measured>0)?'partial':'not-measured';
      }
     }catch{domainPromotion=s.domainResume?'exact-coverage-unavailable':'not-measured';}
    }
   }
   };
   const domainDecision=()=>{if(s.domainStudy)reportIds.push(record('plan',{kind:s.domainResume?'scheduled-coverage-promotion':professional?'scheduled-professional-promotion':'scheduled-domain-promotion',runId,domainPromotion,domainStudyPolicy:s.domainStudyPolicy,requestedCases:s.domainCases,selectedCases:selectedDomainCases,protocol:s.domainResume?COVERAGE_PROTOCOL:domainProtocol}));};
   if(s.domainStudyPolicy==='all-completed')await measureDomain();
   if(s.promote){
    if(watchdog.signal.aborted)promotion='incomplete';
    else if(!eligible(quick,'quick',quickCases.length,s))promotion='quick-screening-threshold-not-met';
    else if(maxRunMs-(now()-start)<Math.max(s.minRemainingMs,(s.promotionProtocol===PRACTICAL_PROTOCOL||s.domainStudy&&s.domainStudyPolicy==='all-completed')?s.maxStandardCases*s.taskTimeoutMs+15000:0))promotion='insufficient-time-budget';
    else {
     stage='standard-heldout';
     const practical=s.promotionProtocol===PRACTICAL_PROTOCOL;
     const seen=new Set(quickCases.map(x=>x.id)),pool=buildCases('standard',s.seed).filter(x=>!seen.has(x.id)),cases=practical?practicalPlan(s.maxStandardCases):pool.slice(0,s.maxStandardCases);
     if(!cases.length)throw Error('No held-out standard cases');
     const level=practical?PRACTICAL_PROTOCOL:cases.length===pool.length?'standard-heldout':'standard-heldout-screening';
     const standard=await runAgent(level,cases,practical?{...budget,maxTokens:Math.max(budget.maxTokens,768)}:budget);
     promotion=(!practical||summarizePractical({results:standard.results,cap:cases.length,budget:{...budget,maxTokens:Math.max(budget.maxTokens,768)}}).complete)&&standard.results.length===cases.length&&!standard.summary?.infrastructureFailures&&!standard.summary?.disabled&&!standard.summary?.cancelled&&!watchdog.signal.aborted?'completed':'incomplete';
    }
   }
   if(s.domainStudyPolicy==='promoted')await measureDomain();
   domainDecision();
   if(s.aiJudge&&promotion!=='incomplete'&&!watchdog.signal.aborted){
    const threshold=eligible(quick,'quick',quickCases.length,s);
    const cases=buildOpenEndedCases().slice(0,s.aiJudgeCases);
    const records=[];
    if(!threshold)records.push({status:'unscored',reason:'quick-screening-threshold-not-met'});
    else for(const fixture of cases){
     // Keep the deterministic benchmark and cleanup time primary. Both requests
     // share the already active independent watchdog and the bounded job signal.
     if(maxRunMs-(now()-start)<85000||watchdog.signal.aborted){records.push({caseId:fixture.id,status:'unscored',reason:'insufficient-time-budget'});break;}
     try{
      const answer=await generateJudgeAnswer({caseId:fixture.id,adapter,seed:s.seed,timeoutMs:45000,signal:watchdog.signal});
      if(answer?.status!=='completed'){records.push({caseId:fixture.id,status:'unscored',reason:answer?.reason??'generation-unavailable'});continue;}
      const scored=await judge(answer,{allowSyntheticUpload:true,judgeModel:s.aiJudgeModel,maxOutputTokens:900,timeoutMs:20000,signal:watchdog.signal});
      // Only supplementary structured rubric verdicts and usage; no answer or
      // judge-generated text/quotes stored in the scheduled result archive.
      const assessment=scored?.assessment;
      records.push({status:scored?.status==='scored'?'scored':'unscored',caseId:fixture.id,reason:scored?.reason??null,fixtureDigest:scored?.fixtureDigest,seed:scored?.seed,generationProfileDigest:scored?.generationProfileDigest,actualContextTokens:s.contextTokens,judgeModel:scored?.judgeModel??s.aiJudgeModel,usage:scored?.calls?.map(x=>x.usage??null)??[],assessment:assessment?{score:assessment.score??null,findings:assessment.findings?.map(f=>({criterionId:f.criterion_id,verdict:f.verdict}))??[]}:null});
     }catch{records.push({caseId:fixture.id,status:'unscored',reason:'supplementary-judge-unavailable'});}
    }
    reportIds.push(record('plan',{kind:'scheduled-ai-judge',runId,method:'single-rubric',supplementary:true,judgeModel:s.aiJudgeModel,requestedCases:s.aiJudgeCases,records}));
   }
   completed=!watchdog.signal.aborted&&promotion!=='incomplete';
   reportIds.push(record('plan',{kind:'scheduled-promotion',runId,stage:'quick-to-standard',promotion,requestedPromotion:s.promote,quickSuccess:quick.summary?.strictSuccessRate??null,quickCorrectTasksPerMinute:quick.summary?.correctTasksPerMinute??null,thresholds:{minSuccess:s.minQuickSuccess,minCorrectTasksPerMinute:s.minQuickCorrectPerMinute,minRemainingMs:s.minRemainingMs},reportIds:[...reportIds]}));
  }catch(e){failure=e.message;
   if(stage==='load'&&startupArtifactSha&&startupLaunchConfig&&backend){
    const reported=typeof backend.startupFailureEvidence==='function'?backend.startupFailureEvidence():null;
    startupFailure=startupFailureRecord(reported,{artifactSha:startupArtifactSha,runtime:c.backend.kind,launchConfig:startupLaunchConfig,hardwareVersion:p.hardware?.runtimes?.[c.backend.kind]?.version});
    if(startupFailure)failure=startupFailure.category==='native-spawn'?'Managed runtime process could not start.':startupFailure.category==='readiness-timeout'?'Managed runtime readiness timed out.':startupFailure.category==='cancelled'?'Managed runtime launch cancelled.':'Managed runtime exited before readiness.';
   }
   if(config.practicalFollowup&&stage==='practical-followup-prelaunch-proof'&&!backend)resourceDeferral={category:'practical-proof-deferred',reason:'exact-evidence-unavailable',runtimeStarted:false};}
  finally{
   // Final high-water sample before unloading. A breach kills only the owned child
   // and cannot be mistaken for a successful run even if inference returned normally.
   if(watchdog){try{await watchdog.close()}catch{failure='Memory watchdog cleanup or final sample failed';completed=false}}
   await m.close();
   if(backend){
    cleanup.attempted=true;
    try{
     if(c.backend.optimization&&typeof backend.stats==='function'){const x=await backend.stats();optimizationEvidence={...optimizationEvidence,last:x?.optimization??null};}
     const stopped=await backend.unload();
     cleanup.confirmed=stopped?.ok===true&&!backend.child;
     if(python){cleanup.confirmed=cleanup.confirmed&&!!pythonChild&&(Number.isInteger(pythonChild.exitCode)||typeof pythonChild.signalCode==='string'&&pythonChild.signalCode.length>0)&&Number.isSafeInteger(pythonChild.pid)&&pythonChild.pid>1;if(cleanup.confirmed){try{await fs.lstat('/proc/'+pythonChild.pid);cleanup.confirmed=false;}catch(e){if(e.code!=='ENOENT')cleanup.confirmed=false;}}if(cleanup.confirmed){cleanup.pythonOwnedChildExited=true;cleanup.pythonOwnedPidAbsent=true;pythonAdmission.witness.childCleaned(pythonChild);}}
     if(dual&&dualChildSeen&&cleanup.confirmed)dualWitness.childCleaned();
     if(c.backend.optimization){
      const o=stopped?.optimization;
      optimizationEvidence={...optimizationEvidence,cleanup:o??null};
      if(!o||o.valid!==true||o.peakBytes>c.backend.optimization.maxBytes){failure='SSD cache cleanup or cap evidence did not confirm';completed=false;}
     }
     if(!cleanup.confirmed){failure='Owned backend cleanup did not confirm';completed=false}
    }catch{failure='Owned backend cleanup failed';completed=false}
   }
   if(m.reason()){failure=m.reason();completed=false}
   if(watchdog?.reason()){failure=watchdog.reason();completed=false;guardStops.push({id,reason:failure,memorySafety:true})}
   if(signal.aborted||watchdog?.signal.aborted)completed=false;
   if(python&&completed){try{await pythonCheckpoint(signal);pythonSourceAfter=await verifyRunnerSource({signal});if(!validSourceProof(pythonSourceAfter)||stableHash(pythonSourceAfter)!==stableHash(pythonAdmission.sourceProof))throw Error('Python source closure changed');await pythonCheckpoint(signal);}catch{completed=false;failure='Exact Python postcleanup source/ownership proof unavailable';}}
   const memorySafety=watchdog?.report(cleanup)??null;
   const recordId=record('plan',{kind:'scheduled-result',runId,completed,stage,failure,reportIds,memorySafety,engineEvidence,...(startupFailure?{startupFailure}:{}),optimizationEvidence,hostLoading,stabilization:stabilization?.report??null,resourceDeferral,...(python?{pythonCodingSessionDigest:pythonSealed?.pythonCodingSessionDigest??null,pythonCodingProcessDigest:pythonSealed?.pythonCodingProcessDigest??null,pythonCodingArtifactIdentityDigest:pythonSealed?.pythonCodingArtifactIdentityDigest??null,pythonCodingMeasuredCases:pythonOutcome?.measured??0,pythonCodingComplete:completed&&pythonOutcome?.complete===true}: {})});
   if(pythonSealed&&completed&&!signal.aborted){try{await pythonCheckpoint(signal);const finalized=finalizePythonBatch({store,batchId:pythonSealed.batchId,lifecycleId:recordId,sourceAfter:pythonSourceAfter});const finId=record('plan',finalized);const cohort=store.get(pythonSealed.batchId).payload.cohort,resumed=recoverPythonCohort({store,cohort});record('plan',{kind:'python-coding-scorecard',cohortId:cohort.identity,finalizationId:finId,scorecard:resumed.scorecard,complete:resumed.scorecard.complete});}catch{completed=false;record('plan',{kind:'python-coding-finalization-unavailable',batchId:pythonSealed.batchId,lifecycleId:recordId,reason:'exact-source-guard-or-lineage-unavailable'});}}
   if(generalBatchId&&completed&&!signal.aborted){
    try{
     const sourceAfter=await quickSourceProof({signal}),finalized=finalizeGeneralBatch({store,batchId:generalBatchId,lifecycleId:recordId,sourceAfter});
     record('plan',finalized);
     const resumed=recoverGeneralCohort({store,cohort:generalCohort});
     record('plan',{kind:'general-intelligence-scorecard',cohortId:generalCohort.identity,finalizationIds:resumed.finalizationIds,scorecard:resumed.scorecard,complete:resumed.scorecard.complete});
    }catch{completed=false;record('plan',{kind:'general-finalization-unavailable',cohortId:generalCohort?.identity,batchId:generalBatchId,lifecycleId:recordId,reason:'exact-source-guard-or-lineage-unavailable'});}
   }
   if(practicalPlanProof&&practicalRunId&&completed&&!signal.aborted){
    try{
     const source=await quickSourceProof({signal}),life=store.get(recordId),run=store.get(practicalRunId);
     if(!validQuickGuard(life)||stableHash(source)!==stableHash(practicalPlanProof.execution.runnerSourceProof)||run.payload.practicalScorecard.complete!==true||run.payload.trialIds.length!==practicalPlanProof.cap)throw Error('Practical final proof unavailable');
     const trials=run.payload.trialIds.map(id=>store.get(id));
     if(trials.some(r=>r?.payload?.scheduleRunId!==runId||r.payload.artifactId!==c.artifactId||r.payload.runId!==run.payload.runId))throw Error('Practical trial link unavailable');
     const observed=summarizePractical({results:trials.map(r=>r.payload.trial),cap:practicalPlanProof.cap,budget:practicalPlanProof.budget});
     if(!observed.complete||stableHash(observed)!==stableHash(run.payload.practicalScorecard))throw Error('Practical trial and scorecard mismatch');
     record('plan',{kind:'practical-followup-finalization',identity:practicalPlanProof.identity,baselineFinalizationId:practicalPlanProof.baselineFinalizationId,lifecycleId:recordId,lifecycleDigest:stableHash(life),runId:practicalRunId,runDigest:stableHash(run),trials:trials.map(r=>({id:r.id,digest:stableHash(r)})),guardDigest:stableHash(memorySafety),sourceDigest:stableHash(source)});
    }catch{record('plan',{kind:'practical-followup-finalization-unavailable',identity:config.practicalFollowup,lifecycleId:recordId,reason:'source-or-guard-proof-unavailable'});}
   }
   if(quickProofId&&completed&&!signal.aborted){
    try{
     const sourceProof=await quickSourceProof({signal});
     const finalization=finalizeQuickProof({proofRow:store.get(quickProofId),lifecycle:store.get(recordId),sourceProof,store});
     record('plan',finalization);
    }catch{record('plan',{kind:'quick-baseline-finalization-unavailable',proofId:quickProofId,lifecycleId:recordId,reason:'source-or-guard-proof-unavailable'});}
   }
   // Link finalization only after the original immutable lifecycle and confirmed cleanup exist.
   for(const batchId of reportIds.filter(id=>store.get(id)?.payload.kind==='coverage-batch')){
    try{
     const finalized=await coverageFinalizer({store,batchId,lifecycleId:recordId,signal});
     if(finalized)record('plan',finalized);
     else record('plan',{kind:'coverage-finalization-unavailable',batchId,lifecycleId:recordId,reason:'source-or-guard-proof-unavailable'});
    }catch{record('plan',{kind:'coverage-finalization-unavailable',batchId,lifecycleId:recordId,reason:'chain-proof-unavailable'});}
   }
   // Abort and early-return branches still preserve a lifecycle record in finally.
   return {completed,recordId};
  }
  return {completed:false};
 };
 const result=await runScheduled({plan,profile,home:path.join(home,'schedule'),limits:config.limits,dryRun:false,enabled:true,executor,guard,signal,now,...(dual?{onLocked:async args=>{assertPythonCrossWorkSafe(store);return initDual(args);},onPreExecutorCancelled:actualSignal=>{dualWitness?.cancelledBeforeExecutor(actualSignal);},afterLocked:async outcome=>{
  if(!dualWitness||outcome.results.some(r=>r.status==='completed'))return;
  try{await assertDualLease(dualAdmission);await dualCurrentSource();const lives=store.listScheduledAutomation(dual.dispatchId);if(lives.length>1)throw Error('Ambiguous dual lifecycle');const receipt=dualWitness.finish({schedulerResult:outcome,lifecycle:lives[0]??null});if(stableHash(redact(receipt))!==stableHash(receipt))throw Error('Dual failure receipt changed by privacy normalization');dualFailureReceiptId=persist(store,'plan',receipt);}catch{/* Unknown or raw observation: retain outstanding exact reservation. */}
 }}:engineExecution?{onLocked:async args=>{assertPythonCrossWorkSafe(store);return initEngine(args);},afterLocked:async outcome=>{if(engineAdmission)try{await settleEngineExecution(engineAdmission,outcome);}catch{/* Remain unresolved; never replay this exact reserved lane. */}}}:python?{onLocked:initPython,afterLocked:async outcome=>{if(pythonAdmission)try{await settlePythonScheduledTicket(pythonAdmission,outcome);}catch{/* Exact Python settlement unavailable: remain unresolved. */}}}:{onLocked:()=>assertPythonCrossWorkSafe(store)})});
 return {...result,guardStops,noDownloads:true,...(dual?{dualFailureReceiptId}:{})};
}

/** Internal future natural selection caller only. No CLI/automation dispatch wired. */
export async function runPythonScheduledWorkflow({home,store,selection,deadline,signal}={}){const ticket=await createPythonScheduledTicket({home,store,selection,deadline,signal});return runScheduledWorkflow({config:ticket.config,home,store,signal,dryRun:false,pythonTicket:ticket});}
