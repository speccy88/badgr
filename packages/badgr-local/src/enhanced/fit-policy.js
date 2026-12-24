/** Advisory screening for owned single-device llama.cpp inference. SPDX-License-Identifier: Apache-2.0 */
import {estimateCompatibility,GIB,MIB} from './compatibility.js';
export const FIT_POLICIES=Object.freeze(['safe-fit','maximum-capacity']);
const placements={'llama.cpp-cuda':'fully-gpu-resident','llama.cpp-metal':'fully-unified-memory-resident','llama.cpp-cpu':'cpu-only'};
const positive=n=>Number.isFinite(n)&&n>0;
export function fitReserves(policy,{minRamBytes,minVramBytes}={}){
 if(!FIT_POLICIES.includes(policy))throw Error('Invalid model fit policy');
 const ram=policy==='maximum-capacity'?GIB:2*GIB,gpu=policy==='maximum-capacity'?256*MIB:768*MIB;
 for(const [name,v] of Object.entries({minRamBytes,minVramBytes}))if(v!==undefined&&(!Number.isFinite(v)||v<0))throw Error('Invalid '+name);
 return {ramReserveBytes:Math.max(ram,minRamBytes??0),gpuReserveBytes:Math.max(gpu,minVramBytes??0)};
}
/** Maximum capacity is still an estimate, not observed quality or a guarantee of allocation.
 * Reserve on host remains independent of dedicated GPU memory. Never sum pools or GPUs.
 * The scheduler must recheck real metadata and enforce owned full-device launch. */
export function evaluateFitPolicy(model,hardware,{runtime,contextTokens=4096,fitPolicy='safe-fit',minRamBytes,minVramBytes,maxMemoryBytes,cacheTypeK='f16',cacheTypeV='f16',microbatch=512,doryLoops,doryKvMode}={}){
 const reserves=fitReserves(fitPolicy,{minRamBytes,minVramBytes}),placement=placements[runtime]??null;
 const bytes=model?.weightBytes??model?.sizeBytes;
 const shape=model?.shape??{};
 const gpu=(hardware?.gpus??[]).filter(g=>g.vendor==='nvidia'&&g.unified!==true);
 const cuda=runtime==='llama.cpp-cuda';
 const available=hardware?.memory?.availableBytes,hostTotal=hardware?.memory?.totalBytes;
 const host=positive(available)&&positive(hostTotal)?Math.min(available,hostTotal):null;
 const vram=cuda&&gpu.length===1&&positive(gpu[0].freeBytes)&&positive(gpu[0].totalBytes)?Math.min(gpu[0].freeBytes,gpu[0].totalBytes):null;
 const reserveBytes=cuda?reserves.gpuReserveBytes:reserves.ramReserveBytes;
 const free=cuda?vram:host;
 if(maxMemoryBytes!==undefined&&!positive(maxMemoryBytes))throw Error('Invalid memory ceiling');
 const usableBytes=free===null?null:Math.min(maxMemoryBytes??Infinity,Math.max(0,free-reserveBytes));
 const estimate=placement&&model&&hardware?estimateCompatibility(model,hardware,{runtime,contextTokens,cacheTypeK,cacheTypeV,microbatch,doryLoops,doryKvMode,
   ...(fitPolicy==='maximum-capacity'?reserves:{})}):null;
 const coarseBytes=positive(bytes)?Math.ceil(bytes*1.2+GIB):null;
 const requiredBytes=fitPolicy==='safe-fit'?Math.max(coarseBytes??0,estimate?.totalBytes??0):estimate?.totalBytes??null;
 const output={allowed:false,reason:null,policy:fitPolicy,estimate,placement,requiredBytes,reserveBytes,usableBytes,maxMemoryBytes:maxMemoryBytes??null,hostReserveBytes:reserves.ramReserveBytes,
   warning:'Advisory full-residency estimate; actual launch, memory, thermal and quality checks required. No automatic hybrid placement.'};
 const deny=reason=>({...output,reason});
 if(!placement||hardware?.runtimes?.[runtime]?.available!==true)return deny('No supported installed llama-server runtime detected');
 if(model?.format!=='gguf'||model?.complete!==true||!positive(bytes))return deny('Complete GGUF weight size required');
 if(runtime==='llama.cpp-metal'&&(!hardware.memory?.unified||hardware.platform!=='darwin'))return deny('Apple unified memory not detected');
 if(host===null||host<reserves.ramReserveBytes)return deny('Insufficient host RAM headroom');
 if(cuda&&(gpu.length!==1||vram===null||hardware.memory?.unified===true))return deny('Automatic CUDA fit requires one detected dedicated NVIDIA GPU with free memory telemetry');
 if(!estimate||['unsupported-runtime','unsupported-context'].includes(estimate.status)||!positive(estimate.totalBytes))return deny('Insufficient verified memory/architecture information or fit');
 if(fitPolicy==='maximum-capacity'){
  if(!shape.architecture||!positive(shape.contextLength)||shape.contextLength<contextTokens||!positive(shape.vocabSize))return deny('Maximum capacity requires known architecture, native context, vocabulary and attention shape');
  if(shape.metadataComplete===false)return deny('Maximum capacity requires complete GGUF header metadata');
 }
 // Placement is computed using live free memory; a rejected placement can
 // conceal a known absolute configured cap failure. Keep the existing
 // admission decision/reason order intact but record independent proof.
 const completeHeader=shape.metadataComplete===true&&['gguf-header','gguf-owned-header'].includes(shape.metadataSource)&&typeof shape.architecture==='string'&&shape.architecture.length>0&&positive(shape.contextLength)&&shape.contextLength>=contextTokens&&positive(shape.vocabSize);
 const estimateComponents=estimate.source==='estimated'&&positive(estimate.weightsBytes)&&estimate.weightsBytes===bytes&&Number.isFinite(estimate.kvBytes)&&estimate.kvBytes>=0&&positive(estimate.overheadBytes)&&estimate.totalBytes===estimate.weightsBytes+estimate.kvBytes+estimate.overheadBytes;
 if(completeHeader&&estimateComponents&&Number.isSafeInteger(maxMemoryBytes)&&Number.isSafeInteger(requiredBytes)&&requiredBytes>maxMemoryBytes){
   output.staticMemoryCeiling={schema:1,category:'static-policy-denied-under-current-cap',metadataComplete:true,metadataSource:shape.metadataSource,estimateSource:'deterministic-fit-estimate',requiredBytes,maxMemoryBytes,estimatedTotalBytes:estimate.totalBytes,estimatedRange:estimate.totalRange??null,contextTokens,policy:fitPolicy,physicalImpossibilityProven:false,scope:'current-configured-fit-policy-only'};
 }
 if(estimate.placement!==placement)return deny('Estimated placement is not compatible with selected full-residency runtime; automatic hybrid not supported');
 if(maxMemoryBytes!==undefined&&positive(requiredBytes)&&requiredBytes>maxMemoryBytes)return deny('Outside configured memory ceiling');
 if(usableBytes===null||!positive(requiredBytes)||requiredBytes>usableBytes)return deny(cuda?'Outside guarded GPU headroom':'Outside guarded RAM headroom');
 return {...output,allowed:true};
}
