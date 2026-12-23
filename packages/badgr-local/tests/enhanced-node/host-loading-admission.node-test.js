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
