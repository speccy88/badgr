import {test} from 'node:test';
import assert from 'node:assert/strict';
import {waitForStableResources} from '../../src/enhanced/resource-stabilization.js';
import {createMemoryWatchdog} from '../../src/enhanced/memory-watchdog.js';
const GIB=2**30,limits={minRamBytes:GIB,minVramBytes:GIB,maxMemoryBytes:8*GIB};
const native=(swapouts=100)=>({hostAvailableBytes:6*GIB,swapouts,gpuFreeBytes:7*GIB,gpuTotalBytes:8*GIB,gpuGlobalUsedBytes:GIB,gpuProcessPresent:false,gpuProcessBytes:0});
function clock(){let t=0;return {now:()=>t,sleep:async ms=>{t+=ms}};}
test('continuous swap changes never establish a stable launch window',async()=>{
 let count=0,confirms=0;
 const r=await waitForStableResources({kind:'llama.cpp-cuda',platform:'linux',limits,modelBytes:4*GIB,sample:async()=>native(++count),thermal:async()=>true,confirm:async()=>{confirms++;return{allowed:true}},stableMs:1000,maxWaitMs:3000,intervalMs:200,...clock()});
 assert.equal(r.allowed,false);assert.equal(r.report.lastReason,'host-swap-outs-changing');assert.ok(r.report.swapCounterChanges>1);assert.equal(confirms,0);
});
test('unstable swap, inadequate GPU reserve and thermal telemetry reset window; final confirmation leads to continuous watchdog baseline',async()=>{
 let count=0,confirms=0;
 const r=await waitForStableResources({kind:'llama.cpp-cuda',platform:'linux',limits,modelBytes:4*GIB,sample:async()=>{
  count++;const sample=native(count<4?count:4);if(count===4)sample.gpuFreeBytes=3*GIB;return sample;
 },thermal:async()=>count!==5,confirm:async()=>{confirms++;return{allowed:true,estimatedSafetyBudgetBytes:4*GIB}},stableMs:1000,maxWaitMs:5000,intervalMs:200,...clock()});
 assert.equal(r.allowed,true);assert.equal(r.report.status,'stable');assert.equal(r.initialCounters.swapouts,4);assert.equal(confirms,1);assert.ok(r.report.unstableSamples>=4);assert.ok(r.report.elapsedMs>=1000);
 const watchdog=createMemoryWatchdog({kind:'llama.cpp-cuda',platform:'linux',limits,getChild:()=>null,sample:async()=>native(5),initialCounters:r.initialCounters});
 try{assert.equal(await watchdog.arm(),false);assert.equal(watchdog.report().breach.code,'host_swap_pressure');assert.equal(watchdog.report().killRequested,false);}
 finally{await watchdog.close();}
});
test('macOS page-out changes and inconsistent counters defer; no new baseline hides reset',async()=>{
 let count=0;
 const r=await waitForStableResources({kind:'llama.cpp-metal',platform:'darwin',limits,modelBytes:2*GIB,sample:async()=>({hostAvailableBytes:6*GIB,swapouts:12,pageouts:++count===1?20:19,pressureFreePercent:50,physicalProbeVerified:true}),thermal:async()=>true,stableMs:1000,maxWaitMs:3000,intervalMs:200,...clock()});
 assert.equal(r.allowed,false);assert.equal(r.report.lastReason,'pageout-counter-inconsistent');
});

test('global-only retry evidence rejects completed protocols, own swap, failed cleanup and mismatched identity',async()=>{
 const {globalSwapOnlyRetry}=await import('../../src/enhanced/config-research.js');
 const key='fixture-identity',sha='a'.repeat(64),artifactId='sha256:'+sha;
 const entry={status:'failed',attempt:1,sha256:sha};
 const memorySafety={kind:'llama.cpp-cuda',breach:{code:'host_swap_pressure',phase:'inference'},residency:'gpu-reported-full',strictCudaEvidence:{state:'verified'},peakSwapBytes:0,swapoutDelta:24,processSamples:10,killRequested:true,killAccepted:true,cleanup:{attempted:true,confirmed:true},devicePeakBytes:3*GIB,peakRssBytes:4*GIB,ceilingBytes:8*GIB,minHostAvailableBytes:4*GIB,hostReserveBytes:2*GIB,minGpuFreeBytes:4*GIB,gpuReserveBytes:1*GIB};
 const p={automationIdentity:key,artifactId,scheduleRunId:'run',stage:'performance',completed:false,reportIds:['perf'],memorySafety};
 const perf={kind:'performance',payload:{kind:'run',automationIdentity:key,artifactId,scheduleRunId:'run',summary:{completed:1}}};
 const store=(row=p,report=perf)=>({findCompletedAutomation:()=>null,findLatestScheduledAutomation:()=>({payload:row}),get:()=>report});
 assert.equal(globalSwapOnlyRetry(entry,store(),key,sha),true);
 assert.equal(globalSwapOnlyRetry({...entry,attempt:2},store(),key,sha),false);
 assert.equal(globalSwapOnlyRetry(entry,store(p,{...perf,payload:{...perf.payload,summary:{completed:3}}}),key,sha),false);
 assert.equal(globalSwapOnlyRetry(entry,store({...p,memorySafety:{...memorySafety,peakSwapBytes:1}}),key,sha),false);
 assert.equal(globalSwapOnlyRetry(entry,store({...p,memorySafety:{...memorySafety,cleanup:{attempted:true,confirmed:false}}}),key,sha),false);
 assert.equal(globalSwapOnlyRetry(entry,store({...p,artifactId:'sha256:other'}),key,sha),false);
});
