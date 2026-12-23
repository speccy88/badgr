import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryWatchdog,sampleMemoryTelemetry,timedTelemetryProbe,linuxAvailable,darwinAvailable,darwinSwapCounters,darwinPressureFree,linuxProcessMemory,parseGpuMemory,parseGpuProcesses} from '../../src/enhanced/memory-watchdog.js';
const G=2**30,M=2**20;
const limits={maxMemoryBytes:8*G,minRamBytes:2*G,minVramBytes:512*M};
const child=()=>({pid:123,exitCode:null,signalCode:null,kills:[],kill(s){this.kills.push(s);this.signalCode=s;return true}});
const linuxSafe=(pid)=>({hostAvailableBytes:8*G,swapouts:22,...(pid?{rssBytes:128*M,peakRssBytes:128*M,swapBytes:0}:{})});
const cudaSafe=(pid)=>({...linuxSafe(pid),gpuFreeBytes:2*G,gpuTotalBytes:8*G,gpuGlobalUsedBytes:6*G,gpuProcessPresent:!!pid,gpuProcessBytes:pid?5*G:0});
const macSafe=(pid)=>({hostAvailableBytes:8*G,swapouts:22,pageouts:10,pressureFreePercent:60,...(pid?{physicalFootprintBytes:2*G,peakPhysicalFootprintBytes:3*G}:{physicalProbeVerified:true})});
test('strict telemetry parsers reject unknown counters and never treat N/A as zero',()=>{
 assert.equal(linuxAvailable('MemAvailable: 2000 kB\n'),2000*1024);
 assert.equal(linuxAvailable('MemFree: 2000 kB'),null);
 const vm='Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 100.\nPages inactive: 200.\nPages speculative: 10.\nSwapouts: 25.\nPageouts: 4.\n';
 assert.equal(darwinAvailable(vm),310*16384);assert.deepEqual(darwinSwapCounters(vm),{swapouts:25,pageouts:4});assert.equal(darwinPressureFree('System-wide memory free percentage: 67%'),67);
 assert.equal(darwinAvailable(vm.replace('Pages inactive: 200.','')),null);
 assert.deepEqual(linuxProcessMemory('VmRSS: 100 kB\nVmHWM: 120 kB\nVmSwap: 0 kB'),{rssBytes:100*1024,peakRssBytes:120*1024,swapBytes:0});
 assert.equal(parseGpuMemory('8192, 6000, 2192').gpuFreeBytes,2192*M);
 assert.equal(parseGpuMemory('N/A, 100, 0'),null);
 assert.deepEqual(parseGpuProcesses('1, 10\n123, 300\n123, 400',123),{gpuProcessPresent:true,gpuProcessBytes:700*M});
 assert.equal(parseGpuProcesses('123, N/A',123),null);
});
test('prelaunch host reserve and missing telemetry fail closed without child start',async()=>{
 for(const sample of [async()=>({hostAvailableBytes:1*G,swapouts:0}),async()=>({hostAvailableBytes:null}),async()=>{throw Error('probe inaccessible')}]){
  let c=null;const w=createMemoryWatchdog({kind:'llama.cpp-cpu',limits,getChild:()=>c,sample,platform:'linux'});
  assert.equal(await w.arm(),false);assert.ok(w.signal.aborted);assert.equal(w.report().killRequested,false);await w.close();
 }
});
test('CPU lifetime high-water breach detected independently during loading',async()=>{
 let c=null;
 const w=createMemoryWatchdog({kind:'llama.cpp-cpu',limits,getChild:()=>c,platform:'linux',sample:async({pid})=>({...linuxSafe(pid),...(pid?{peakRssBytes:9*G}:{})})});
 assert.equal(await w.arm(),true);
 c=child();w.childStarted(c);
 await w.check();assert.equal(w.signal.aborted,true);assert.deepEqual(c.kills,['SIGKILL']);
 const r=await w.close();assert.equal(r.breach.code,'memory_ceiling');assert.equal(r.breach.phase,'loading');assert.equal(w.report().devicePeakBytes,9*G);
});
test('CUDA strict full residency required even with apparently available VRAM',async()=>{
 let c=null;const w=createMemoryWatchdog({kind:'llama.cpp-cuda',limits,getChild:()=>c,platform:'linux',sample:async({pid})=>cudaSafe(pid)});
 assert.ok(await w.arm());c=child();w.childStarted(c);assert.equal(await w.verifyLoaded({managed:true,residency:'hybrid-reported'}),false);
 assert.deepEqual(c.kills,['SIGKILL']);assert.equal(w.report().breach.code,'gpu_residency_unverified');await w.close();
});
test('CUDA guarded inference records observed high water and aborts on VRAM ceiling',async()=>{
 let c=null,over=false;
 const w=createMemoryWatchdog({kind:'llama.cpp-cuda',limits,getChild:()=>c,platform:'linux',sample:async({pid})=>({...cudaSafe(pid),...(over?{gpuProcessBytes:8*G+M}:{})})});
 assert.ok(await w.arm());c=child();w.childStarted(c);assert.ok(await w.verifyLoaded({managed:true,residency:'gpu-reported-full'}));
 over=true;await w.check();assert.equal(w.report().breach.code,'memory_ceiling');assert.equal(w.report().peakGpuProcessBytes,8*G+M);
 assert.deepEqual(c.kills,['SIGKILL']);await w.close();
});
test('CUDA process disappears from valid telemetry after load; fail closed',async()=>{
 let c=null,lost=false;
 const w=createMemoryWatchdog({kind:'llama.cpp-cuda',limits,getChild:()=>c,platform:'linux',sample:async({pid})=>({...cudaSafe(pid),...(lost?{gpuProcessPresent:false,gpuProcessBytes:0}:{})})});
 assert.ok(await w.arm());c=child();w.childStarted(c);assert.ok(await w.verifyLoaded({managed:true,residency:'gpu-reported-full'}));
 lost=true;await w.check();assert.equal(w.report().breach.code,'gpu_residency_unverified');assert.deepEqual(c.kills,['SIGKILL']);await w.close();
});
test('mac physical footprint high water, pressure and swap; RSS alone forbidden',async()=>{
 for(const [partial,code] of [[{physicalFootprintBytes:undefined,peakPhysicalFootprintBytes:undefined,rssBytes:1},'telemetry_unavailable'],[{peakPhysicalFootprintBytes:9*G},'memory_ceiling'],[{pressureFreePercent:8},'host_memory_pressure'],[{swapouts:23},'host_swap_pressure']]){
  let c=null,changed=false;
  const w=createMemoryWatchdog({kind:'llama.cpp-metal',limits,getChild:()=>c,platform:'darwin',sample:async({pid})=>({...macSafe(pid),...(changed?partial:{})})});
  assert.ok(await w.arm());c=child();w.childStarted(c);assert.ok(await w.verifyLoaded({managed:true,residency:'gpu-reported-full'}));
  changed=true;await w.check();assert.equal(w.report().breach.code,code);assert.deepEqual(c.kills,['SIGKILL']);await w.close();
 }
});
test('hung telemetry times out and owned child is killed; cleanup report retained',async()=>{
 let c=null,hang=false;
 const w=createMemoryWatchdog({kind:'llama.cpp-cpu',limits,getChild:()=>c,platform:'linux',sampleTimeoutMs:100,intervalMs:50,sample:async({pid})=>hang?new Promise(()=>{}):linuxSafe(pid)});
 assert.ok(await w.arm());c=child();w.childStarted(c);assert.ok(await w.verifyLoaded({managed:true,residency:'cpu-configured-weights-reported'}));
 hang=true;await w.check();await w.close();assert.equal(w.report({attempted:true,confirmed:true}).cleanup.confirmed,true);assert.equal(w.report().breach.code,'telemetry_unavailable');assert.deepEqual(c.kills,['SIGKILL']);
});
test('actual benign Linux telemetry reads this test PID only; no memory stress',{skip:process.platform!=='linux'},async()=>{
 const r=await sampleMemoryTelemetry({kind:'llama.cpp-cpu',pid:process.pid});assert.ok(r.hostAvailableBytes>0);assert.ok(r.rssBytes>0);assert.ok(Number.isSafeInteger(r.swapouts));
});

test('blocked NVIDIA process probe is attributed without raw output; exact original child killed at same bounded deadline',async()=>{
 let c=null,hang=false;
 const readImpl=async file=>file.endsWith('meminfo')?'MemAvailable: 8388608 kB\n':file.endsWith('vmstat')?'pswpout 22\n':'VmRSS: 131072 kB\nVmHWM: 131072 kB\nVmSwap: 0 kB\n';
 const execImpl=async(_name,args)=>{
  if(args[0].includes('query-gpu'))return {stdout:'8192, 1024, 7168\n'};
  if(hang)return new Promise(()=>{});
  return {stdout:''};
 };
 const w=createMemoryWatchdog({kind:'llama.cpp-cuda',limits,getChild:()=>c,platform:'linux',sampleTimeoutMs:100,intervalMs:50,sample:args=>sampleMemoryTelemetry({...args,readImpl,execImpl})});
 try{
  assert.equal(await w.arm(),true);c=child();hang=true;w.childStarted(c);await w.check();
  const r=w.report();assert.equal(r.breach.code,'telemetry_unavailable');assert.deepEqual(c.kills,['SIGKILL']);
  const failure=r.telemetryDiagnostics.lastFailedSample;
  assert.equal(failure.category,'sample-deadline-exceeded');assert.ok(failure.sampleElapsedMs>=95);assert.equal(failure.sampleDeadlineMs,100);
  assert.deepEqual(failure.pendingSources,['nvidia-process-memory']);assert.equal(failure.sourceTimings.find(x=>x.source==='nvidia-global-memory').status,'completed');
  assert.ok(failure.sourceTimings.find(x=>x.source==='nvidia-process-memory').elapsedMs>=90);
  assert.equal(failure.sourceTimings.find(x=>x.source==='nvidia-process-memory').configuredTimeoutMs,900);
  assert.ok(!JSON.stringify(failure).includes('/proc/'));
 }finally{await w.close();}
});
test('native source error carries categorical attribution, not exception path or command output',async()=>{
 let c=null,fail=false;const raw='private path /home/example/secret-working-directory sensitive output';
 const sample=args=>sampleMemoryTelemetry({...args,readImpl:async file=>{
  if(fail&&file.endsWith('vmstat')){const e=new Error(raw);e.code='EACCES';throw e;}
  return file.endsWith('meminfo')?'MemAvailable: 8388608 kB\n':'pswpout 22\n';
 }});
 const w=createMemoryWatchdog({kind:'llama.cpp-cpu',limits,getChild:()=>c,platform:'linux',sample});
 try{
  assert.ok(await w.arm());c=child();fail=true;w.childStarted(c);await w.check();
  const r=w.report(),f=r.telemetryDiagnostics.lastFailedSample;
  assert.equal(f.source,'linux-host-swap');assert.equal(f.reason,'permission');assert.deepEqual(f.failedSources,['linux-host-swap']);assert.ok(!JSON.stringify(r).includes(raw));assert.ok(!JSON.stringify(r).includes('secret-working-directory'));
  assert.deepEqual(c.kills,['SIGKILL']);
 }finally{await w.close();}
});
test('late successful sample from a blocked event loop is refused even if timer callback has not fired',async()=>{
 let c=null,stall=false;const w=createMemoryWatchdog({kind:'llama.cpp-cpu',limits,getChild:()=>c,platform:'linux',sampleTimeoutMs:100,intervalMs:50,sample:async({pid})=>{
  if(stall)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,150);
  return linuxSafe(pid);
 }});
 try{
  assert.ok(await w.arm());c=child();stall=true;w.childStarted(c);await w.check();
  const r=w.report(),f=r.telemetryDiagnostics.lastFailedSample;
  assert.equal(r.breach.code,'telemetry_unavailable');assert.equal(f.category,'late-sample-completion');assert.ok(f.deadlineOverrunMs>=30);assert.equal(r.telemetryDiagnostics.lateCompletedSamples,1);assert.deepEqual(c.kills,['SIGKILL']);
 }finally{await w.close();}
});
test('main event loop backpressure is recorded as scheduled loop/sample gap delay and fails closed on return',async()=>{
 let c=null;const w=createMemoryWatchdog({kind:'llama.cpp-cpu',limits,getChild:()=>c,platform:'linux',sampleTimeoutMs:100,intervalMs:50,sample:async({pid})=>linuxSafe(pid)});
 try{
  assert.ok(await w.arm());c=child();w.childStarted(c);await w.check();
  // Deliberately block only this test's event loop, not a real inference host.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500);
  await new Promise(r=>setTimeout(r,20));
  const r=w.report(),f=r.telemetryDiagnostics.lastFailedSample;
  assert.equal(r.breach.code,'telemetry_stale');assert.equal(f.category,'sample-interval-overrun');assert.ok(f.loopDelayMs>=400);assert.ok(f.previousSampleGapMs>=450);assert.deepEqual(c.kills,['SIGKILL']);
 }finally{await w.close();}
});
test('source-specific native deadline is also enforced when the underlying command appears to return late',async()=>{
 let now=0;const evidence=[];
 await assert.rejects(timedTelemetryProbe('nvidia-global-memory',async()=>{now=901;return 'fixture';},{now:()=>now,timeoutMs:900,diagnostic:e=>evidence.push(e)}),e=>e.telemetrySource==='nvidia-global-memory'&&e.probeReason==='timeout');
 assert.deepEqual(evidence.map(e=>e.status),['started','failed']);assert.equal(evidence[1].elapsedMs,901);assert.equal(evidence[1].configuredTimeoutMs,900);
});
