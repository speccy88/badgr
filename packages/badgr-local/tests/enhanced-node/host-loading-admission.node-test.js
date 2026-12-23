import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hostLoadingAdmission} from '../../src/enhanced/host-loading-admission.js';
import {waitForStableResources} from '../../src/enhanced/resource-stabilization.js';
const G=2**30,M=2**20;
const hw={platform:'linux',memory:{totalBytes:8*G,availableBytes:5_720_000_000,unified:false,source:'/proc/meminfo'},gpus:[{vendor:'nvidia',unified:false,totalBytes:8*G}]};
const opts={hardware:hw,runtime:'llama.cpp-cuda',weightBytes:6_200_000_000,hostReserveBytes:G};
test('near-host-sized weight policy defers physical-like 8GB CUDA scenario without declaring impossible or measured failure',()=>{
 const r=hostLoadingAdmission(opts);
 assert.equal(r.applicable,true);assert.equal(r.allowed,false);
 assert.equal(r.requiredHostBytes,6_200_000_000+G+512*M);
 assert.equal(r.category,'prelaunch-host-loading-headroom');assert.equal(r.physicalImpossibilityProven,false);assert.equal(r.measured,false);
 const high={...hw,memory:{...hw.memory,availableBytes:8*G}};
 assert.equal(hostLoadingAdmission({...opts,hardware:high}).allowed,true);
 assert.equal(hostLoadingAdmission({...opts,hardware:high,cacheBytes:2*G}).allowed,false);
 assert.equal(hostLoadingAdmission({...opts,hardware:high,loaderMarginBytes:2*G}).allowed,false);
 assert.equal(hostLoadingAdmission({...opts,hardware:high,loaderMarginBytes:256*M}).allowed,false);
});
test('narrow applicability: moderate models, more RAM, unified or CPU are unaffected; invalid fresh telemetry does not grant risk admission',()=>{
 for(const x of [
  {...opts,weightBytes:4*G},{...opts,hardware:{...hw,memory:{...hw.memory,totalBytes:32*G}}},
  {...opts,runtime:'llama.cpp-cpu'},{...opts,runtime:'llama.cpp-metal',hardware:{...hw,platform:'darwin',memory:{...hw.memory,unified:true}}},
  {...opts,hardware:{...hw,gpus:[...hw.gpus,{vendor:'nvidia'}]}}
 ])assert.equal(hostLoadingAdmission(x).applicable,false);
 assert.equal(hostLoadingAdmission({...opts,hardware:{...hw,memory:{...hw.memory,availableBytes:null}}}).allowed,false);
});
test('stable counters alone cannot pass loading headroom; qualifying independent samples and confirmation required',async()=>{
 let t=0,confirmCalls=0;
 const sample=async()=>({hostAvailableBytes:5_720_000_000,swapouts:50,gpuFreeBytes:8*G,gpuTotalBytes:8*G,gpuGlobalUsedBytes:0,gpuProcessPresent:false,gpuProcessBytes:0});
 const required=hostLoadingAdmission(opts).requiredHostBytes;
 const options={kind:'llama.cpp-cuda',platform:'linux',limits:{minRamBytes:G,minVramBytes:256*M},modelBytes:6*G,hostLoadingRequiredBytes:required,
  sample,thermal:async()=>true,confirm:async()=>{confirmCalls++;return {allowed:true,hostLoading:{requiredHostBytes:required}};},stableMs:1000,maxWaitMs:3000,intervalMs:200,now:()=>t,sleep:async ms=>{t+=ms;}};
 const denied=await waitForStableResources(options);assert.equal(denied.allowed,false);assert.equal(denied.report.lastReason,'host-loading-headroom');assert.equal(confirmCalls,0);assert.equal(denied.report.swapCounterChanges,0);
 t=0;const allowed=await waitForStableResources({...options,sample:async()=>({...await sample(),hostAvailableBytes:8*G})});
 assert.equal(allowed.allowed,true);assert.equal(allowed.report.status,'stable');assert.equal(confirmCalls,1);
});

test('Nexus-like 4.373GB candidate is only adaptively deferred with verified recent contention, never permanently excluded',()=>{
 const hardware={...hw,memory:{...hw.memory,availableBytes:5_940_000_000}};
 const nexus={...opts,hardware,weightBytes:4_373_000_000};
 const baseline=hostLoadingAdmission(nexus);assert.equal(baseline.applicable,false);assert.equal(baseline.allowed,true);
 const risk={verified:true,expiresAt:'2026-12-24T15:00:00.000Z',observations:[{archiveId:'a'},{archiveId:'b'}]};
 const adaptive=hostLoadingAdmission({...nexus,adaptiveRisk:risk});
 assert.equal(adaptive.applicable,true);assert.equal(adaptive.allowed,false);assert.equal(adaptive.requiredHostBytes,4_373_000_000+G+512*M);
 assert.equal(adaptive.minimumStableWindowMs,30000);assert.equal(adaptive.physicalImpossibilityProven,false);assert.equal(adaptive.adaptiveRisk.causation,'unattributed-global-host-swap');
 assert.equal(hostLoadingAdmission({...nexus,adaptiveRisk:{verified:false}}).allowed,true);
 assert.equal(hostLoadingAdmission({...nexus,adaptiveRisk:risk,hardware:{...hardware,memory:{...hardware.memory,availableBytes:6.2e9}}}).allowed,true);
 assert.equal(hostLoadingAdmission({...nexus,adaptiveRisk:risk,weightBytes:3*G}).applicable,false);
 assert.equal(hostLoadingAdmission({...nexus,adaptiveRisk:risk,hardware:{...hardware,memory:{...hardware.memory,totalBytes:32*G}}}).applicable,false);
});
test('final native confirmation may strengthen stable interval without counting earlier short samples',async()=>{
 let t=0,confirms=0;
 const sample=async()=>({hostAvailableBytes:8*G,swapouts:50,gpuFreeBytes:8*G,gpuTotalBytes:8*G,gpuGlobalUsedBytes:0,gpuProcessPresent:false,gpuProcessBytes:0});
 const opts={kind:'llama.cpp-cuda',platform:'linux',limits:{minRamBytes:G,minVramBytes:256*M},modelBytes:4*G,sample,thermal:async()=>true,confirm:async()=>{confirms++;return {allowed:true,hostLoading:{minimumStableWindowMs:30000,requiredHostBytes:6*G}};},stableMs:1000,maxWaitMs:40000,intervalMs:1000,now:()=>t,sleep:async ms=>{t+=ms;}};
 const result=await waitForStableResources(opts);assert.equal(result.allowed,true);assert.equal(result.report.stableWindowMs,30000);assert.ok(result.report.elapsedMs>=31000);assert.equal(confirms,2);
 t=0;confirms=0;const short=await waitForStableResources({...opts,maxWaitMs:10000});assert.equal(short.allowed,false);assert.equal(short.report.stableWindowMs,30000);
});

test('a new final host floor without a new interval also restarts stability under that floor',async()=>{
 let t=0,confirms=0;
 const sample=async()=>({hostAvailableBytes:t<=1000?4*G:8*G,swapouts:50,gpuFreeBytes:8*G,gpuTotalBytes:8*G,gpuGlobalUsedBytes:0,gpuProcessPresent:false,gpuProcessBytes:0});
 const result=await waitForStableResources({kind:'llama.cpp-cuda',platform:'linux',limits:{minRamBytes:G,minVramBytes:256*M},modelBytes:4*G,sample,thermal:async()=>true,confirm:async()=>{confirms++;return {allowed:true,hostLoading:{requiredHostBytes:6*G}};},stableMs:1000,maxWaitMs:10000,intervalMs:100,now:()=>t,sleep:async ms=>{t+=ms;}});
 assert.equal(result.allowed,true);assert.equal(result.report.hostLoadingRequiredBytes,6*G);assert.ok(result.report.elapsedMs>=2100);assert.equal(confirms,2);
});
