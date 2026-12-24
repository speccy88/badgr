import {verifiedDory2Capability,exactDory2InitialConfig} from './dory2-capability.js';
import {dory2KvEstimate,dory2ArtifactPin,DORY2_TEST_CONTEXT} from './dory2-planning.js';
import {pinnedLfm3Artifact,verifiedLfm3Capability} from './lfm3-capability.js';
/** Conservative, advisory memory estimates. No success claim until launch/telemetry tests.
 * Inspired by Hermes Agent local-runtime's separation of weights, context and budget; independent implementation.
 */
export const GIB=2**30, MIB=2**20;
export const CONTEXTS=[4096,8192,16384,32768,65536,131072];
const number=(n)=>Number.isFinite(n)&&n>0;
const known=(n)=>Number.isFinite(n)&&n>=0;
const finiteArray=(v,i)=>Array.isArray(v)?v[i]:v;
const runtimeFormats={'llama.cpp':['gguf'],'llama.cpp-cpu':['gguf'],'llama.cpp-cuda':['gguf'],'llama.cpp-metal':['gguf'],'llama.cpp-vulkan':['gguf'],'llama.cpp-rocm':['gguf'],mlx:['mlx'],'mlx-lm':['mlx'],ollama:['ollama','gguf'],vllm:['safetensors'],'openai-compatible':[]};
const bits={'f16':2,'bf16':2,'f32':4,'q8_0':34/32,'q4_0':18/32};
// Official LFM3 24-layer layout from the exact complete GGUF header.
// b13688 src/models/lfm3.cpp marks KV-head zero as shortconv recurrent;
// src/llama-hparams.cpp:n_embd_r = n_embd*(shortconv_l_cache-1), and
// llama-model.cpp allocates hybrid recurrent R/S as F32. All attention
// layers are conservatively budgeted at full context; no SWA saving assumed.
function lfm3KvEstimate(s,{contextTokens,concurrency,cacheTypeK,cacheTypeV}){
 const fail=reason=>({bytes:null,reason});
 if(!Number.isSafeInteger(contextTokens)||contextTokens<=0||concurrency!==1||cacheTypeK!=='f16'||cacheTypeV!=='f16')return fail('LFM3 exact guarded accounting currently requires one sequence and F16 attention cache');
 const expectedHeads=[0,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0],expectedSwa=Array.from({length:24},(_,i)=>[4,8,12,16,20].includes(i));
 const expectedTypes=expectedHeads.map((n,i)=>n===0?'recurrent':expectedSwa[i]?'sliding':'full');
 if(s.metadataComplete!==true||!['gguf-header','gguf-owned-header','gguf-resumable-prefix'].includes(s.metadataSource)||s.layers!==24||s.hiddenSize!==2048||s.attentionHeads!==16||s.keyHeadDim!==128||s.valueHeadDim!==128||s.vocabSize!==128000||s.shortconvCacheLength!==7||s.slidingWindow!==256||!Array.isArray(s.kvHeads)||s.kvHeads.length!==24||!s.kvHeads.every((n,i)=>n===expectedHeads[i])||!Array.isArray(s.slidingWindowPattern)||s.slidingWindowPattern.length!==24||!s.slidingWindowPattern.every((n,i)=>[0,1,true,false].includes(n)&&Boolean(n)===expectedSwa[i])||!Array.isArray(s.layerTypes)||s.layerTypes.length!==24||!s.layerTypes.every((t,i)=>t===expectedTypes[i]))return fail('LFM3 requires complete exact authoritative hybrid GGUF layout and shortconv cache');
 const alignedTokens=Math.ceil(contextTokens/256)*256,attentionBytes=11*alignedTokens*4*(128*2+128*2);
 const recurrentStateBytes=13*2048*(7-1)*4;
 // Reserve one extra complete recurrent state and a separate 64MiB hybrid
 // alignment/scratch allowance; generic runtime/weights/logit overhead remains.
 const recurrentReserveBytes=recurrentStateBytes,hybridScratchBytes=64*MIB;
 return {bytes:attentionBytes+recurrentStateBytes+recurrentReserveBytes+hybridScratchBytes,attentionBytes,recurrentStateBytes,recurrentReserveBytes,hybridScratchBytes,fullLayers:11,slidingLayers:0,recurrentLayers:13,assumptions:['Verified LFM3 physical 6 full + 5 SWA + 13 shortconv layout','Conservative full-context attention upper bound including SWA layers, 256-token alignment','Shortconv F32 state, one extra complete recurrent state reserve, 64 MiB hybrid scratch reserve; not measured allocation']};
}
export function kvEstimate(model,{contextTokens=8192,concurrency=1,cacheType='f16',cacheTypeK=cacheType,cacheTypeV=cacheType,respectSlidingWindow=false,doryLoops,doryKvMode}={}) {
  const s=model.shape??model;
  if(s.architecture==='lfm3')return lfm3KvEstimate(s,{contextTokens,concurrency,cacheTypeK,cacheTypeV});
  if(s.architecture==='dory2')return dory2KvEstimate(model,{contextTokens,concurrency,cacheTypeK,cacheTypeV,doryLoops,doryKvMode});
  if((s.architecture??'').match(/(?:mamba|rwkv|recurrent|jamba|retnet|hybrid)/i)&&!Array.isArray(s.layerTypes)&&!Array.isArray(s.kvHeads))return {bytes:null,reason:'hybrid/recurrent architecture requires explicit layer shapes'};
  if(!Number.isSafeInteger(contextTokens)||contextTokens<=0||!Number.isSafeInteger(concurrency)||concurrency<=0||!bits[cacheTypeK]||!bits[cacheTypeV])return {bytes:null,reason:'invalid context, concurrency or cache type'};
  if(!Number.isInteger(s.layers)||s.layers<1||s.layers>4096)return {bytes:null,reason:'layer count unavailable'};
  let total=0,full=0,sliding=0,recurrent=0;
  const perK=bits[cacheTypeK],perV=bits[cacheTypeV]; const sw=s.slidingWindow;
  const mixed=s.keyHeadDimSwa!=null||s.valueHeadDimSwa!=null;
  const pattern=Array.isArray(s.slidingWindowPattern)&&s.slidingWindowPattern.length===s.layers&&s.slidingWindowPattern.every(x=>x===0||x===1||typeof x==='boolean')?s.slidingWindowPattern:null;
  const typed=Array.isArray(s.layerTypes)&&s.layerTypes.length===s.layers?s.layerTypes:null;
  if(mixed&&(!number(s.keyHeadDimSwa)||!number(s.valueHeadDimSwa)))return {bytes:null,reason:'incomplete separate SWA key/value dimensions'};
  for(let l=0;l<s.layers;l++){
    const type=s.layerTypes?.[l]??'full';
    let heads=finiteArray(s.kvHeads,l),kh=finiteArray(s.keyHeadDim,l),vh=finiteArray(s.valueHeadDim,l);
    const ha=finiteArray(s.attentionHeads,l);
    // Explicit zero marks a non-attention layer in GGUF per-layer KV metadata.
    if(heads===0||type==='recurrent'){
      if(!number(s.recurrentStateBytesPerLayer))return {bytes:null,reason:'recurrent-layer state unknown'};
      total+=s.recurrentStateBytesPerLayer;recurrent++;continue;
    }
    if(type==='unknown')return {bytes:null,reason:'unrecognized attention/SSM layer'};
    const explicitSliding=type==='sliding'||pattern?.[l]===1||pattern?.[l]===true;
    if(mixed){
      // Without a trustworthy layer map use the larger dimension for every
      // token/layer. Never shrink context because SWA fields merely exist.
      if(!number(kh)||!number(vh))return {bytes:null,reason:'global attention dimensions unavailable'};
      if(pattern||typed){
        if(explicitSliding){kh=s.keyHeadDimSwa;vh=s.valueHeadDimSwa;}
      }else{kh=Math.max(kh,s.keyHeadDimSwa);vh=Math.max(vh,s.valueHeadDimSwa);}
    }
    if(!number(heads))heads=ha; // upper bound for GQA when query-head count known
    if(!number(kh)&&number(s.hiddenSize)&&number(ha)&&s.hiddenSize%ha===0)kh=s.hiddenSize/ha;
    if(!number(vh))vh=kh;
    if(![heads,kh,vh].every(number))return {bytes:null,reason:'attention shape unavailable'};
    const tokens=respectSlidingWindow&&explicitSliding&&number(sw)?Math.min(contextTokens,sw):contextTokens;
    if(tokens<contextTokens)sliding++;else full++;
    // Cache quantization blocks must accommodate a whole head row.
    if((cacheTypeK.startsWith('q')&&kh%32!==0)||(cacheTypeV.startsWith('q')&&vh%32!==0))return {bytes:null,reason:'KV head dimension incompatible with cache type'};
    total+=tokens*heads*(kh*perK+vh*perV);
  }
  return {bytes:Math.ceil(total*concurrency),fullLayers:full,slidingLayers:sliding,recurrentLayers:recurrent,assumptions:['KV cache estimate from architecture fields','missing KV head count upper-bounded by query heads','SWA capped only with an explicit supported runtime option']};
}
/** Explicit registered architecture, not names or parameter counts.
 * llama.cpp's EAGLE3 model consumes hidden features from its target:
 * https://github.com/ggml-org/llama.cpp/blob/master/src/models/eagle3.cpp
 * Amazon P-EAGLE's creator documents the same target dependency:
 * https://huggingface.co/amazon/GPT-OSS-20B-P-EAGLE
 * No speculative-pairing launch support is implied by this classification.
 */
export function standaloneModelRole(model){
 const architecture=model?.shape?.architecture??model?.architecture??null;
 if(architecture==='eagle3')return {schema:1,role:'speculative-draft',standaloneEligible:false,architecture,evidence:'registered-target-dependent-architecture',reason:'EAGLE3 is a speculative decoding draft requiring a separate target model; standalone benchmark not supported',speculativePairing:'requires-explicit-compatible-target-and-runtime-validation'};
 return {schema:1,role:'unclassified',standaloneEligible:null,architecture,evidence:null,reason:null};
}
function runtimeStatus(model,hardware,options){
  const role=standaloneModelRole(model);
  if(role.standaloneEligible===false)return {state:'unsupported',reason:role.reason,modelRole:role};
  const runtime=options.runtime??null;
  if(!runtime)return {state:'unknown',reason:'choose an inference runtime'};
  const r=hardware.runtimes?.[runtime];
  if(!runtimeFormats[runtime])return {state:'unknown',reason:'runtime format support unknown'};
  if(!model.format)return {state:'unknown',reason:'weight format unknown'};
  if(runtime==='openai-compatible')return {state:'unknown',reason:'endpoint model loading cannot be inferred'};
  if(!runtimeFormats[runtime].includes(model.format))return {state:'unsupported',reason:'weight format incompatible with runtime'};
  if(model.complete===false)return {state:'unsupported',reason:'missing or incomplete weight shards'};
  if(model.format==='gguf'&&model.files?.length>1&&runtime==='ollama')return {state:'unknown',reason:'split GGUF import not verified for Ollama'};
  if(r?.available===false)return {state:'unsupported',reason:'runtime is unavailable'};
  if(r?.available!==true)return {state:'unknown',reason:'installed runtime status unknown'};
  const architecture=model.shape?.architecture??model.architecture;
  if(!architecture)return {state:'unknown',reason:'architecture unavailable'};
  if(architecture==='dory2'){const artifact=dory2ArtifactPin(model);if(runtime!=='llama.cpp-cuda'||!artifact||!verifiedDory2Capability(r.dory2ArchitectureEvidence)||!exactDory2InitialConfig(options)||options.contextTokens!==DORY2_TEST_CONTEXT)return {state:'unsupported',reason:'Dory2 requires exact pinned Q4, verified native build and explicit initial C2048 2-loop last_loop configuration'};return {state:'supported',reason:'Exact hosted Dory2 build capability; guarded effective override and CUDA RS still required',architectureEvidence:{...r.dory2ArchitectureEvidence,artifact}};}
  if(architecture==='lfm3'){const artifact=pinnedLfm3Artifact(model);if(runtime!=='llama.cpp-cuda'||!artifact||!verifiedLfm3Capability(r.lfm3ArchitectureEvidence))return {state:'unsupported',reason:'LFM3 requires exact pinned official artifact and verified official b13688 CUDA runtime'};return {state:'supported',reason:'Exact official LFM3 text runtime capability; guarded launch still required',architectureEvidence:{...r.lfm3ArchitectureEvidence,artifact}};}
  if(r.supportedArchitectures?.length&&!r.supportedArchitectures.includes(architecture))return {state:'unsupported',reason:'not in runtime architecture capabilities'};
  const verified=options.verifiedRuntime===true||r.supportedArchitectures?.includes(architecture)===true;
  return {state:verified?'supported':'unknown',reason:verified?'runtime architecture capability declared; launch still required':'installed runtime found; architecture support unverified'};
}
function memBudget(hw,options){
  const total=hw.memory?.totalBytes, available=hw.memory?.availableBytes;
  const reserve=options.ramReserveBytes??Math.max(512*MIB,Math.min((total??0)*.1,6*GIB));
  const ram=known(available)?Math.max(0,Math.min(available,number(total)?total:available)-reserve):null;
  const gpuReserve=options.gpuReserveBytes??256*MIB;
  const eligible=hw.gpus?.filter(g=>known(g.freeBytes)&&g.unified!==true)??[];
  const usable=eligible.map(g=>({name:g.name,bytes:Math.max(0,g.freeBytes-gpuReserve),vendor:g.vendor}));
  return {ramBytes:ram,ramReserveBytes:reserve,gpus:usable,vramBytes:usable.length?Math.max(...usable.map(g=>g.bytes)):null,unified:hw.memory?.unified===true};
}
/**
 * Model: {format, weightBytes, complete, shape:{architecture,layers,hiddenSize,attentionHeads,kvHeads,keyHeadDim,valueHeadDim,...}}
 * HW: detectHardware() or manually specified {memory:{totalBytes,availableBytes,unified},gpus:[{freeBytes,vendor}],runtimes}.
 * Returns explicit estimate vs verified status, memory breakdown, and reasons. No hybrid/multi-GPU claim without runtime capability.
 */
export function estimateCompatibility(model,hardware,options={}){
  const contextTokens=options.contextTokens??8192, concurrency=options.concurrency??1;
  const runtime=runtimeStatus(model,hardware,options);
  const budget=memBudget(hardware,options);
  const weights=model.weightBytes??model.sizeBytes??null;
  const s=model.shape??model;
  const kv=kvEstimate(model,{...options,contextTokens,concurrency});
  const microbatch=options.microbatch??512;
  const logits=number(s.vocabSize)?s.vocabSize*microbatch*4:0;
  // Advisory range only: no distribution/coverage claim. Worst-case microbatch
  // output logits are included at the high end; low end uses one output.
  const overheadRange=number(weights)?{lowerBytes:Math.ceil(256*MIB+weights*.02+(number(s.vocabSize)?s.vocabSize*4:0)),upperBytes:Math.ceil(1536*MIB+weights*.10+logits),source:'uncalibrated-scenario-range'}:null;
  // Deliberately clearly labelled estimate; 1 GiB baseline plus 5% of model weights.
  const overhead=options.runtimeOverheadBytes??(number(weights)?GIB+Math.ceil(weights*.05)+logits:null);
  const output={source:'estimated',runtime,contextTokens,concurrency,weightsBytes:weights,kvBytes:kv.bytes,...(['lfm3','dory2'].includes(s.architecture)?{hybridMemoryEvidence:kv}:{}),overheadBytes:overhead,
    totalBytes:null,overheadRange,budget,placement:'insufficient-information',status:'insufficient-information',reasons:[],speed:{promptTokensPerSecond:null,generationTokensPerSecond:null,source:'unavailable'}};
  if(runtime.state==='unsupported'){output.status='unsupported-runtime';output.reasons.push(runtime.reason);return output;}
  if(number(s.contextLength)&&contextTokens>s.contextLength){output.status='unsupported-context';output.reasons.push('requested context exceeds declared native context');return output;}
  if(!number(weights)||!known(kv.bytes)||!known(overhead)){output.reasons.push(!number(weights)?'weight size unavailable':kv.reason??'runtime overhead unknown');return output;}
  const total=weights+kv.bytes+overhead;output.totalBytes=total;
  output.totalRange=overheadRange?{lowerBytes:weights+kv.bytes+overheadRange.lowerBytes,upperBytes:weights+kv.bytes+overheadRange.upperBytes,source:'uncalibrated-scenario-range'}:null;
  output.reasons.push(options.runtimeOverheadBytes===undefined?'runtime overhead estimated (not calibrated); placement is advisory':'runtime overhead supplied by caller; placement is advisory');
  const rt=options.runtime??'';
  const caps=hardware.runtimes?.[rt]??{};
  const allowGpu=/cuda|vulkan|rocm/.test(rt)||caps.gpu===true;
  const allowCpu=rt==='llama.cpp-cpu'||rt==='llama.cpp'||rt==='ollama'||caps.cpu===true;
  const isUnified=budget.unified&&(/metal|mlx/.test(rt)||caps.unified===true);
  let vram=budget.vramBytes;
  const vendor=rt.includes('cuda')?'nvidia':rt.includes('rocm')?'amd':null;
  const devices=budget.gpus.filter(g=>!vendor||g.vendor===vendor);
  if(vendor)vram=devices.length?Math.max(...devices.map(g=>g.bytes)):null;
  if(caps.tensorSplit===true&&options.useMultipleGpus===true&&devices.length>1)vram=devices.reduce((n,g)=>n+g.bytes,0);
  let remaining=null;
  if(isUnified&&known(budget.ramBytes)&&total<=budget.ramBytes){output.placement='fully-unified-memory-resident';remaining=budget.ramBytes-total;}
  else if(!budget.unified&&allowGpu&&known(vram)&&known(budget.ramBytes)&&total<=vram&&budget.ramBytes>=512*MIB){output.placement='fully-gpu-resident';remaining=vram-total;}
  else if(!budget.unified&&allowGpu&&caps.hybrid===true&&known(vram)&&known(budget.ramBytes)&&vram>=overhead+kv.bytes&&weights<=(vram-overhead-kv.bytes)+budget.ramBytes){
    output.placement='hybrid-gpu-cpu';remaining=vram+budget.ramBytes-total;output.reasons.push('requires runtime-specific layer offload validation; allocation not exact');
  } else if(allowCpu&&known(budget.ramBytes)&&total<=budget.ramBytes){output.placement='cpu-only';remaining=budget.ramBytes-total;}
  else if(known(budget.ramBytes)&&(rt.includes('cpu')||isUnified||(!budget.unified&&allowGpu&&known(vram))))output.placement='insufficient-memory';
  output.remainingBytes=remaining;
  if(output.placement==='insufficient-memory'){output.status=output.placement;output.reasons.push('estimated footprint exceeds supported placement budgets');}
  else if(runtime.state!=='supported'){output.status='insufficient-information';output.reasons.push(runtime.reason);}
  else if(output.placement!=='insufficient-information')output.status=remaining!==null&&remaining<Math.max(256*MIB,total*.1)?'memory-constrained':output.placement;
  // Bandwidth-only roofline, never marketed as benchmark: entire dense weight file must be read per step.
  // MoE weights active per token unknown => do not assume total params or proportional resident weights.
  if(!number(s.experts)&&output.placement!=='hybrid-gpu-cpu'){
    const bandwidth=output.placement==='fully-gpu-resident'?hardware.gpuMemoryBandwidthBytesPerSecond:hardware.memory?.bandwidthBytesPerSecond;
    if(number(bandwidth)&&output.placement!=='insufficient-memory'&&output.placement!=='insufficient-information')output.speed={promptTokensPerSecond:null,generationTokensPerSecond:null,generationRooflineTokensPerSecond:bandwidth/weights,source:'theoretical-weight-bandwidth-upper-bound'};
  }
  return output;
}
export const estimateContextLadder=(model,hw,options={})=>(options.contexts??CONTEXTS).map(contextTokens=>estimateCompatibility(model,hw,{...options,contextTokens}));


/**
 * Evaluate an observation without mislabeling summed RAM, resident-allocator logs or
 * NVML sampled maxima as process peak VRAM. Caller must supply a matched observation.
 * Measured GPU delta is directly comparable only for fully GPU-resident inference;
 * unified pool and RSS counters are deliberately rejected.
 */
export function compareMeasuredFootprint(estimate,observation){
 const fail=reason=>({comparable:false,reason});
 if(!estimate||!observation)return fail('missing estimate or observation');
 if(estimate.placement!=='fully-gpu-resident'||observation.residency!=='fully-gpu-resident')return fail('not confirmed fully GPU-resident');
 if(observation.metric!=='dedicated-gpu-memory-delta')return fail('memory scope differs; need dedicated GPU delta');
 if(observation.contextTokens!==estimate.contextTokens||observation.concurrency!==estimate.concurrency)return fail('context or concurrency mismatch');
 if(!known(observation.baselineBytes)||!known(observation.peakBytes)||observation.peakBytes<observation.baselineBytes||!number(estimate.totalBytes))return fail('missing or invalid measured baseline/peak');
 const delta=observation.peakBytes-observation.baselineBytes;
 if(delta<=0)return fail('measurement did not observe allocation');
 const error=estimate.totalBytes-delta;
 return {comparable:true,source:'measured-observation-vs-estimate',metric:observation.metric,samplingIntervalMs:observation.samplingIntervalMs??null,observedPeakIsLowerBound:observation.samplingIntervalMs>0,
   observedDeltaBytes:delta,estimateBytes:estimate.totalBytes,errorBytes:error,errorPercent:100*error/delta,residualOverheadBytes:Math.max(0,delta-estimate.weightsBytes-estimate.kvBytes),notes:['file weights and runtime tensor allocation may differ','sampled peak can miss transients','host overhead not measured by dedicated GPU counter']};
}

/** Per-artifact/engine/device measurement scope. Never pool different configurations.
 * Repeated telemetry observations are needed for a defensible estimate; one sample
 * is diagnostic only. A sampled peak does not establish a safe allocation limit.
 */
const SCOPE_FIELDS=['artifactId','runtimeId','hardwareId','cacheTypeK','cacheTypeV','flashAttention','batchSize','microbatch','concurrency'];
function canonicalScope(scope){
 if(!scope||typeof scope!=='object')throw new Error('missing calibration scope');
 const fields={};
 for(const key of SCOPE_FIELDS){
  const val=scope[key];
  if(['artifactId','runtimeId','hardwareId','cacheTypeK','cacheTypeV'].includes(key)){
   if(typeof val!=='string'||!val.length||val.length>1000)throw new Error('missing or invalid calibration scope: '+key);
  }else if(key==='flashAttention'){if(typeof val!=='boolean')throw new Error('missing or invalid calibration scope: '+key);}
  else if(!Number.isSafeInteger(val)||val<1)throw new Error('missing or invalid calibration scope: '+key);
  fields[key]=val;
 }
 return fields;
}
export function buildOverheadCalibration(scope,samples){
 const expected=canonicalScope(scope), points=[];
 for(const sample of samples??[]){
  const got=canonicalScope(sample.scope);
  if(JSON.stringify(got)!==JSON.stringify(expected))throw new Error('calibration sample has mismatched runtime/hardware/artifact settings');
  const c=compareMeasuredFootprint(sample.estimate,sample.observation);
  if(!c.comparable)throw new Error('incomparable calibration sample: '+c.reason);
  points.push({contextTokens:sample.estimate.contextTokens,residualBytes:c.residualOverheadBytes,measuredDeltaBytes:c.observedDeltaBytes,
    observedPeakIsLowerBound:c.observedPeakIsLowerBound});
 }
 if(!points.length)throw new Error('no comparable calibration samples');
 const contextValues=[...new Set(points.map(p=>p.contextTokens))];
 const residuals=points.map(p=>p.residualBytes).sort((a,b)=>a-b);
 const m=Math.floor(residuals.length/2),medianBytes=residuals.length%2?residuals[m]:Math.round((residuals[m-1]+residuals[m])/2);
 return {schemaVersion:1,source:'experimental-runtime-specific-calibration',scope:expected,samples:points,
  distinctContexts:contextValues.length,minContextTokens:Math.min(...contextValues),maxContextTokens:Math.max(...contextValues),
  medianBytes,maxResidualBytes:Math.max(...residuals),status:points.length>=3&&contextValues.length>=2?'multiple-observations':'diagnostic-only'};
}
export function predictCalibratedFootprint(estimate,calibration,scope,{diagnosticExtrapolation=false}={}){
 const actual=canonicalScope(scope),expected=canonicalScope(calibration?.scope);
 if(JSON.stringify(actual)!==JSON.stringify(expected))return {available:false,reason:'calibration scope mismatch'};
 if(!number(estimate?.weightsBytes)||!known(estimate?.kvBytes)||!known(calibration?.medianBytes))return {available:false,reason:'missing shape/weight/calibration data'};
 const context=estimate.contextTokens,inside=context>=calibration.minContextTokens&&context<=calibration.maxContextTokens;
 if(!inside&&!diagnosticExtrapolation)return {available:false,reason:'context outside observed calibration range'};
 const estimateBytes=estimate.weightsBytes+estimate.kvBytes+calibration.medianBytes;
 // A conservative candidate retains 25% residual safety plus 128 MiB; this is
 // still a heuristic and not a validated launch budget. Default generic planner
 // remains unchanged pending replicated out-of-sample calibration.
 const paddedBytes=estimate.weightsBytes+estimate.kvBytes+Math.ceil(calibration.maxResidualBytes*1.25+128*MIB);
 return {available:true,estimateBytes,paddedBytes,source:'experimental-calibration',status:inside?calibration.status:'diagnostic-extrapolation',usableAsLaunchGuarantee:false,
  observations:calibration.samples.length,notes:['do not generalize to other runtime/cache/artifact settings','sampled peaks may underestimate actual peak','padded value is heuristic, not confidence interval']};
}
