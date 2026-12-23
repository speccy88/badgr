// Additional conservative admission for near-host-sized CUDA weights. No
// assumption that mmap requires all bytes resident, no physical failure claim,
// no swap/cache modifications, and no change to the independent watchdog.
const GIB=2**30,MIB=2**20;
const bytes=n=>Number.isSafeInteger(n)&&n>=0;
export function hostLoadingAdmission({hardware,runtime,weightBytes,hostReserveBytes,cacheBytes=0,loaderMarginBytes=512*MIB,adaptiveRisk=null}={}){
 const total=hardware?.memory?.totalBytes,available=hardware?.memory?.availableBytes;
 const nvidia=(hardware?.gpus??[]).filter(g=>g.vendor==='nvidia'&&g.unified!==true);
 const adaptive=adaptiveRisk?.verified===true;
 const threshold=adaptive ? .50 : .65;
 const applicable=runtime==='llama.cpp-cuda'&&hardware?.platform==='linux'&&hardware.memory?.unified!==true&&nvidia.length===1&&bytes(total)&&total>0&&total<=16*GIB&&bytes(weightBytes)&&weightBytes>=Math.ceil(total*threshold);
 const base={schema:1,policy:'conservative-discrete-cuda-near-host-sized-loading-v1',applicable,allowed:true,category:null,reason:null,weightBytes:bytes(weightBytes)?weightBytes:null,totalHostBytes:bytes(total)?total:null,availableHostBytes:bytes(available)?available:null,hostReserveBytes:bytes(hostReserveBytes)?hostReserveBytes:null,cacheBytes:bytes(cacheBytes)?cacheBytes:null,requiredHostBytes:null,loaderMarginBytes:null,telemetrySource:hardware?.memory?.source??null,telemetryAt:hardware?.timestamp??null,physicalImpossibilityProven:false,measured:false,minimumWeightFraction:threshold,minimumStableWindowMs:applicable&&adaptive?30000:0,adaptiveRisk:adaptive?{expiresAt:adaptiveRisk.expiresAt??null,observations:adaptiveRisk.observations??[],causation:'unattributed-global-host-swap'}:null,retryCondition:'Fresh host availability must satisfy required staging budget and all stable-window/watchdog guards; no permanent model exclusion.',stage:'pre-acquisition/prelaunch',assumption:'One full weight-file staging allowance plus existing host reserve/cache and configurable loader margin (512 MiB minimum); conservative policy, not measured resident memory.'};
 if(!applicable)return base;
 if(!bytes(available)||!bytes(hostReserveBytes)||!bytes(cacheBytes)||!bytes(loaderMarginBytes)||loaderMarginBytes<512*MIB||loaderMarginBytes>4096*MIB||!bytes(weightBytes+hostReserveBytes+cacheBytes+loaderMarginBytes))return {...base,allowed:false,category:'prelaunch-host-loading-headroom',reason:'Conservative CUDA loading budget telemetry unavailable'};
 const required=weightBytes+hostReserveBytes+cacheBytes+loaderMarginBytes;
 return {...base,loaderMarginBytes,requiredHostBytes:required,availableHostBytes:Math.min(available,total),allowed:Math.min(available,total)>=required,
  ...(Math.min(available,total)<required?{category:'prelaunch-host-loading-headroom',reason:'Temporarily outside conservative host loading headroom for near-host-sized CUDA weights'}:{})};
}
