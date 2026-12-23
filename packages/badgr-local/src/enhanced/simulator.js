/** Original hypothetical hardware comparison. Inputs are operator assumptions, never measured claims. */
import {estimateCompatibility,GIB} from './compatibility.js';
const choices=new Set(['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal','llama.cpp-vulkan','llama.cpp-rocm','mlx-lm']);
const num=(v,min,max,name,{optional=false,integer=false}={})=>{
 if(optional&&(v===null||v===undefined||v===''))return null;
 if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error('Invalid '+name);
 return v;
};
const text=(v,max,name)=>{
 if(typeof v!=='string'||v.trim().length===0||v.length>max)throw Error('Invalid '+name);
 return v.trim();
};
export const SIMULATOR_PRESETS=Object.freeze([
 {label:'Modest discrete GPU',runtime:'llama.cpp-cuda',ramGiB:16,availableRamGiB:12,gpuCount:1,vramGiB:8,availableVramGiB:7,unified:false},
 {label:'Single larger GPU',runtime:'llama.cpp-cuda',ramGiB:64,availableRamGiB:48,gpuCount:1,vramGiB:24,availableVramGiB:23,unified:false},
 {label:'Two discrete GPUs',runtime:'llama.cpp-cuda',ramGiB:128,availableRamGiB:96,gpuCount:2,vramGiB:24,availableVramGiB:23,unified:false},
 {label:'Unified memory workstation',runtime:'mlx-lm',ramGiB:128,availableRamGiB:112,gpuCount:0,vramGiB:0,availableVramGiB:0,unified:true},
 {label:'CPU-only system',runtime:'llama.cpp-cpu',ramGiB:64,availableRamGiB:48,gpuCount:0,vramGiB:0,availableVramGiB:0,unified:false},
].map(Object.freeze));
export function economics(input={}){
 const price=num(input.purchaseCAD,0,1e8,'purchase price',{optional:true});
 const rate=num(input.electricityCADPerKWh,0,100,'electricity price',{optional:true});
 const watts=num(input.assumedWatts,0,10000,'system power assumption',{optional:true});
 const speed=num(input.assumedTokensPerSecond,0.0001,1e6,'generation rate assumption',{optional:true});
 const hours=num(input.annualHours,0,8784,'annual operating hours',{optional:true});
 const yearly=watts!==null&&rate!==null&&hours!==null?watts/1000*hours*rate:null;
 return {source:'operator-supplied-assumptions',purchaseCAD:price,electricityCADPerKWh:rate,assumedWatts:watts,assumedTokensPerSecond:speed,annualHours:hours,
 annualEnergyKWh:watts!==null&&hours!==null?watts/1000*hours:null,annualElectricityCAD:yearly,firstYearPurchasePlusElectricityCAD:price!==null&&yearly!==null?price+yearly:null,
 electricityCADPerMillionGeneratedTokens:watts!==null&&rate!==null&&speed!==null?watts/1000*(1000000/speed/3600)*rate:null,
 purchaseCADPerAssumedTokenPerSecond:price!==null&&speed!==null?price/speed:null,
 caveat:'Assumptions only; excludes prompt processing, idle consumption, installation, resale, taxes and other costs.'};
}
export function hypotheticalHardware(profile){
 if(!profile||typeof profile!=='object'||Array.isArray(profile))throw Error('Expected hypothetical profile');
 const label=text(profile.label,100,'profile label'),runtime=profile.runtime;
 if(!choices.has(runtime))throw Error('Choose a supported simulator runtime family');
 const ramGiB=num(profile.ramGiB,1,4096,'RAM'),availableRamGiB=num(profile.availableRamGiB,0,ramGiB,'available RAM');
 const gpuCount=num(profile.gpuCount,0,32,'GPU count',{integer:true});
 const vramGiB=num(profile.vramGiB,0,1024,'VRAM per GPU'),availableVramGiB=num(profile.availableVramGiB,0,vramGiB,'available VRAM per GPU');
 const unified=profile.unified===true;
 const runtimeUnified=runtime==='mlx-lm'||runtime==='llama.cpp-metal';
 if(runtimeUnified!==unified)throw Error('Unified memory profile must use Metal or MLX; choose discrete or CPU otherwise');
 if(unified&&(gpuCount!==0||vramGiB!==0||availableVramGiB!==0))throw Error('Do not double-count unified GPU memory as separate VRAM');
 if(runtime==='llama.cpp-cpu'&&(gpuCount!==0||vramGiB!==0||availableVramGiB!==0))throw Error('CPU profile cannot declare accelerator memory');
 if(!unified&&runtime!=='llama.cpp-cpu'&&(gpuCount<1||vramGiB<=0))throw Error('Discrete acceleration requires a GPU and nonzero VRAM capacity');
 const systemBandwidth=num(profile.memoryBandwidthGBps,0.00001,10000,'system memory bandwidth',{optional:true});
 const gpuBandwidth=num(profile.gpuBandwidthGBps,0.00001,10000,'GPU bandwidth',{optional:true});
 const vendor=runtime.includes('cuda')?'nvidia':runtime.includes('rocm')?'amd':'unspecified';
 const split=profile.assumeTensorSplit===true&&gpuCount>1;
 // Available is an assumption, not a measurement of headroom. Runtime installation / model support remain unverified.
 return {source:'manual-hypothetical',profileVersion:1,label,platform:unified?'hypothetical Apple Silicon':'hypothetical system',architecture:'unverified',
 memory:{totalBytes:Math.round(ramGiB*GIB),availableBytes:Math.round(availableRamGiB*GIB),unified,bandwidthBytesPerSecond:systemBandwidth===null?null:systemBandwidth*1e9},
 gpus:Array.from({length:gpuCount},(_,i)=>({name:'Assumed GPU '+(i+1),vendor,totalBytes:Math.round(vramGiB*GIB),freeBytes:Math.round(availableVramGiB*GIB),unified:false})),
 gpuMemoryBandwidthBytesPerSecond:gpuBandwidth===null||split?null:gpuBandwidth*1e9,
 runtimes:{[runtime]:{available:null,cpu:runtime==='llama.cpp-cpu',unified,gpu:gpuCount>0,hybrid:profile.assumeHybrid===true&&gpuCount>0,tensorSplit:split}},
 simulator:{runtime,split,source:'operator-supplied-assumptions',gpuCount,ramGiB,availableRamGiB,vramGiB,availableVramGiB}};
}
function quantName(model){return String(model.quantization??model.quant??'unknown');}
export function simulateCatalog({variants,profiles,contextTokens=4096,cacheTypeK='f16',cacheTypeV='f16',quantization='',query='',limit=80}={}){
 if(!Array.isArray(variants)||variants.length>10000||!Array.isArray(profiles)||profiles.length<1||profiles.length>4)throw Error('Use 1–4 hypothetical profiles and a bounded catalog');
 num(contextTokens,128,1048576,'context',{integer:true});num(limit,1,200,'catalog row limit',{integer:true});
 if(!['f16','bf16','f32','q8_0','q4_0'].includes(cacheTypeK)||!['f16','bf16','f32','q8_0','q4_0'].includes(cacheTypeV))throw Error('Unsupported simulated KV format');
 if(typeof query!=='string'||query.length>160||typeof quantization!=='string'||quantization.length>80)throw Error('Invalid catalog filters');
 const configurations=profiles.map(profile=>({hardware:hypotheticalHardware(profile),economics:economics(profile)}));
 const filtered=variants.filter(v=>(!quantization||quantName(v).toLowerCase()===quantization.toLowerCase())&&(!query||[v.id,v.repo,v.baseModel,v.name].some(x=>typeof x==='string'&&x.toLowerCase().includes(query.toLowerCase()))));
 const rows=filtered.slice(0,limit).map(model=>({model:{id:model.id??model.modelId??model.name??'unknown',repo:model.repo??null,quantization:quantName(model),weightBytes:model.weightBytes??model.sizeBytes??null,format:model.format??null,complete:model.complete??null,revision:model.revision??null},profiles:configurations.map(({hardware})=>{
  const estimate=estimateCompatibility(model,hardware,{runtime:hardware.simulator.runtime,contextTokens,cacheTypeK,cacheTypeV,useMultipleGpus:hardware.simulator.split});
  return {label:hardware.label,estimate};
 })}));
 return {schema:1,source:'hypothetical-memory-estimates-not-measurements',contextTokens,cacheTypeK,cacheTypeV,matchingVariants:filtered.length,displayedVariants:rows.length,truncated:filtered.length>limit,configurations,rows,
 caveat:'Memory placement is advisory. Runtime installation, actual hardware, model support, speed and power draw are unverified. No model is downloaded or launched.'};
}
