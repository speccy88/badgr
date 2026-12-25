import {childEnvironment} from './child-environment.js';
// Independent sampled memory safety guard for owned local inference processes.
// SPDX-License-Identifier: Apache-2.0
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {performance} from 'node:perf_hooks';
const exec=promisify(execFile),MIB=2**20,GIB=2**30;
const finiteBytes=x=>Number.isSafeInteger(x)&&x>=0;
const live=c=>Boolean(c&&Number.isSafeInteger(c.pid)&&c.pid>0&&c.exitCode===null&&c.signalCode===null&&typeof c.kill==='function');
export const DEFAULT_MAX_MEMORY_BYTES=8*GIB;

// Require actual availability counters; no fallback to RSS, os.freemem or guessed pages.
export function linuxAvailable(text){
 const m=/^MemAvailable:\s+(\d+)\s+kB\s*$/m.exec(String(text));
 return m?Number(m[1])*1024:null;
}
export function darwinAvailable(text){
 const s=String(text),page=Number(/page size of (\d+) bytes/.exec(s)?.[1]);
 if(!Number.isSafeInteger(page)||page<=0)return null;
 const vals=['Pages free','Pages inactive','Pages speculative'].map(k=>Number(new RegExp('^'+k+':\\s+(\\d+)\\.?\\s*$','m').exec(s)?.[1]));
 if(vals.some(v=>!Number.isSafeInteger(v)||v<0))return null;
 return vals.reduce((a,b)=>a+b,0)*page;
}
export function darwinSwapCounters(text){
 const s=String(text);
 const n=k=>{const m=new RegExp('^'+k+':\\s+(\\d+)\\.?\\s*$','m').exec(s);return m?Number(m[1]):null;};
 return {swapouts:n('Swapouts'),pageouts:n('Pageouts')};
}
export function darwinPressureFree(text){const m=/System-wide memory free percentage:\s*(\d+)%/i.exec(String(text));const n=m?Number(m[1]):null;return Number.isInteger(n)&&n>=0&&n<=100?n:null;}
export function linuxSwapCounters(text){
 const s=String(text),m=/^pswpout\s+(\d+)\s*$/m.exec(s);return {swapouts:m?Number(m[1]):null};
}
export function linuxProcessMemory(text){
 const s=String(text);
 const val=k=>{const m=new RegExp('^'+k+':\\s+(\\d+)\\s+kB\\s*$','m').exec(s);return m?Number(m[1])*1024:null;};
 return {rssBytes:val('VmRSS'),peakRssBytes:val('VmHWM'),swapBytes:val('VmSwap')};
}
export function parseGpuMemory(text){
 const lines=String(text).trim().split(/\r?\n/).filter(Boolean);
 if(lines.length!==1)return null; // one discrete GPU is the only guarded CUDA topology today
 const m=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*$/.exec(lines[0]);
 if(!m)return null;
 const [total,used,free]=m.slice(1).map(n=>Number(n)*MIB);
 if(![total,used,free].every(finiteBytes)||total===0||used>total||free>total)return null;
 return {gpuTotalBytes:total,gpuGlobalUsedBytes:used,gpuFreeBytes:free};
}
export function parseGpuProcesses(text,pid){
 const s=String(text).trim();
 if(!s||/^No running processes found\.?$/i.test(s))return {gpuProcessPresent:false,gpuProcessBytes:0};
 let found=false,total=0;
 for(const line of s.split(/\r?\n/)){
  // Unknown/N/A telemetry is not treated as a free GPU.
  const m=/^\s*(\d+)\s*,\s*(\d+)\s*$/.exec(line);
  if(!m)return null;
  if(Number(m[1])===pid){found=true;total+=Number(m[2])*MIB;}
 }
 return {gpuProcessPresent:found,gpuProcessBytes:total};
}

// Darwin proc_pid_rusage(RUSAGE_INFO_V4), based on Apple XNU bsd/sys/resource.h:
// ri_phys_footprint and ri_lifetime_max_phys_footprint, not virtual address size or RSS.
// https://github.com/apple-oss-distributions/xnu/blob/main/bsd/sys/resource.h
// Use the OS's native accounting through standard-library ctypes; no package install or root.
export const DARWIN_RUSAGE_V4_PROBE=String.raw`
import ctypes, errno, json, sys
from ctypes import c_uint8, c_uint64, c_int, c_void_p
class RusageV4(ctypes.Structure):
    _fields_=[("ri_uuid",c_uint8*16)]+[(name,c_uint64) for name in (
        "ri_user_time","ri_system_time","ri_pkg_idle_wkups","ri_interrupt_wkups",
        "ri_pageins","ri_wired_size","ri_resident_size","ri_phys_footprint","ri_proc_start_abstime","ri_proc_exit_abstime",
        "ri_child_user_time","ri_child_system_time","ri_child_pkg_idle_wkups","ri_child_interrupt_wkups","ri_child_pageins","ri_child_elapsed_abstime",
        "ri_diskio_bytesread","ri_diskio_byteswritten","ri_cpu_time_qos_default","ri_cpu_time_qos_maintenance","ri_cpu_time_qos_background",
        "ri_cpu_time_qos_utility","ri_cpu_time_qos_legacy","ri_cpu_time_qos_user_initiated","ri_cpu_time_qos_user_interactive",
        "ri_billed_system_time","ri_serviced_system_time","ri_logical_writes","ri_lifetime_max_phys_footprint",
        "ri_instructions","ri_cycles","ri_billed_energy","ri_serviced_energy","ri_interval_max_phys_footprint","ri_runnable_time")]
# The layout query is only used by the harmless SDK ABI fixture.
if len(sys.argv)==2 and sys.argv[1]=="--layout":
    print(json.dumps({"size":ctypes.sizeof(RusageV4),"footprintOffset":RusageV4.ri_phys_footprint.offset,"peakOffset":RusageV4.ri_lifetime_max_phys_footprint.offset,"startOffset":RusageV4.ri_proc_start_abstime.offset,"exitOffset":RusageV4.ri_proc_exit_abstime.offset}))
    sys.exit(0)
def failed(reason):
    print(json.dumps({"status":"failed","reason":reason}))
    sys.exit(0)
try:
    lib=ctypes.CDLL("/usr/lib/libproc.dylib",use_errno=True)
    f=lib.proc_pid_rusage
except (OSError, AttributeError):
    failed("unsupported")
try:
    f.argtypes=[c_int,c_int,c_void_p]; f.restype=c_int
    r=RusageV4()
    ctypes.set_errno(0)
    if f(int(sys.argv[1]),4,ctypes.byref(r))!=0:
        e=ctypes.get_errno()
        if e in (errno.EACCES, errno.EPERM): failed("permission")
        if e in (errno.ESRCH, errno.ENOENT): failed("not-found")
        if e in (errno.ENOSYS, errno.ENOTSUP): failed("unsupported")
        if e==errno.EINVAL: failed("invalid-data")
        failed("unavailable")
    if r.ri_proc_exit_abstime: failed("exited")
    if not r.ri_phys_footprint or r.ri_lifetime_max_phys_footprint<r.ri_phys_footprint: failed("invalid-data")
    print(json.dumps({"status":"ok","physicalFootprintBytes":r.ri_phys_footprint,"peakPhysicalFootprintBytes":r.ri_lifetime_max_phys_footprint}))
except Exception:
    failed("unavailable")
`;
const TELEMETRY_SOURCES=new Set(['linux-host-memory','linux-host-swap','linux-process-memory','darwin-host-memory','darwin-memory-pressure','darwin-process-footprint','nvidia-global-memory','nvidia-process-memory','runtime-status']);
const DARWIN_FAILURE_CODES=new Set(['permission','not-found','unsupported','invalid-data','exited','unavailable']);
const PROBE_CODES=new Set(['timeout','cancelled',...DARWIN_FAILURE_CODES]);
const ms=n=>Number.isFinite(n)&&n>=0?Math.round(n*100)/100:null;
function classifyProbeError(e){
 if(e?.probeReason&&PROBE_CODES.has(e.probeReason))return e.probeReason;
 if(e?.name==='AbortError'||e?.code==='ABORT_ERR')return 'cancelled';
 if(e?.name==='TimeoutError'||e?.code==='ETIMEDOUT'||e?.killed===true)return 'timeout';
 if(['EACCES','EPERM'].includes(e?.code))return 'permission';
 if(['ENOENT','ESRCH'].includes(e?.code))return 'not-found';
 return 'unavailable';
}
function invalidTelemetry(){const e=new Error('Invalid native telemetry');e.probeReason='invalid-data';return e;}
/** Native child response is a closed JSON envelope. No exception strings,
 * raw native code, process identity or arbitrary source labels escape it. */
export function parseDarwinFootprintResponse(stdout){
 let body;try{body=JSON.parse(stdout);}catch{throw invalidTelemetry();}
 if(!body||typeof body!=='object'||Array.isArray(body))throw invalidTelemetry();
 const keys=Object.keys(body).sort().join(',');
 if(keys==='reason,status'&&body.status==='failed'&&DARWIN_FAILURE_CODES.has(body.reason)){
  const e=new Error('Native footprint unavailable');e.probeReason=body.reason;throw e;
 }
 if(keys!=='peakPhysicalFootprintBytes,physicalFootprintBytes,status'||body.status!=='ok'||!finiteBytes(body.physicalFootprintBytes)||body.physicalFootprintBytes===0||!finiteBytes(body.peakPhysicalFootprintBytes)||body.peakPhysicalFootprintBytes<body.physicalFootprintBytes)throw invalidTelemetry();
 return {physicalFootprintBytes:body.physicalFootprintBytes,peakPhysicalFootprintBytes:body.peakPhysicalFootprintBytes,physicalSource:'darwin proc_pid_rusage V4'};
}
export async function readDarwinProcessFootprint({pid,signal,execImpl=exec,python='python3'}={}){
 if(!Number.isSafeInteger(pid)||pid<=0)throw invalidTelemetry();
 const opts={timeout:900,signal,maxBuffer:256*1024,windowsHide:true,env:childEnvironment()};
 try{return parseDarwinFootprintResponse((await execImpl(python,['-c',DARWIN_RUSAGE_V4_PROBE,String(pid)],opts)).stdout);}
 catch(e){const error=new Error('Native footprint unavailable');error.probeReason=classifyProbeError(e);throw error;}
}

/** Emit only fixed source names and bounded timing/categorical evidence. Raw
 * probe output and exception strings (paths, command lines) never enter trace. */
export async function timedTelemetryProbe(source,operation,{diagnostic,timeoutMs=null,now=()=>performance.now()}={}){
 if(!TELEMETRY_SOURCES.has(source))throw Error('Unknown telemetry source');
 const started=now();
 const emit=e=>{try{diagnostic?.({source,configuredTimeoutMs:timeoutMs,...e});}catch{}};
 emit({status:'started'});
 try{
  const value=await operation();
  if(Number.isSafeInteger(timeoutMs)&&now()-started>timeoutMs){const e=new Error('Native telemetry exceeded source deadline');e.probeReason='timeout';throw e;}
  emit({status:'completed',elapsedMs:ms(now()-started)});return value;
 }catch(e){
  const reason=classifyProbeError(e),elapsedMs=ms(now()-started);emit({status:'failed',elapsedMs,reason});
  const error=new Error('Native telemetry source failed');error.telemetrySource=source;error.probeReason=reason;throw error;
 }
}
export async function sampleMemoryTelemetry({kind,pid,signal,platform=process.platform,readImpl=readFile,execImpl=exec,python='python3',diagnostic}={}){
 const opts={timeout:900,signal,maxBuffer:256*1024,windowsHide:true,env:childEnvironment()};
 const probe=(source,fn,timeoutMs=null)=>timedTelemetryProbe(source,fn,{diagnostic,timeoutMs});
 let hostAvailableBytes=null,counters={},pressureFreePercent=null;
 if(platform==='linux'){
  hostAvailableBytes=await probe('linux-host-memory',async()=>{const n=linuxAvailable(await readImpl('/proc/meminfo',{encoding:'utf8',signal}));if(!finiteBytes(n))throw invalidTelemetry();return n;});
  counters=await probe('linux-host-swap',async()=>{const n=linuxSwapCounters(await readImpl('/proc/vmstat',{encoding:'utf8',signal}));if(!finiteBytes(n.swapouts))throw invalidTelemetry();return n;});
 }
 else if(platform==='darwin'){
  const [vm,pressure]=await Promise.all([
   probe('darwin-host-memory',async()=>{const x=await execImpl('vm_stat',[],opts),available=darwinAvailable(x.stdout),swap=darwinSwapCounters(x.stdout);if(!finiteBytes(available)||!finiteBytes(swap.swapouts)||!finiteBytes(swap.pageouts))throw invalidTelemetry();return {available,swap};},900),
   probe('darwin-memory-pressure',async()=>{const x=darwinPressureFree((await execImpl('memory_pressure',['-Q'],opts)).stdout);if(!Number.isInteger(x))throw invalidTelemetry();return x;},900)]);
  hostAvailableBytes=vm.available;counters=vm.swap;pressureFreePercent=pressure;
 }
 else throw Error('No verified host memory telemetry for this platform');
 const result={hostAvailableBytes,...counters,pressureFreePercent,hostSource:platform==='linux'?'/proc/meminfo MemAvailable':'vm_stat free+inactive+speculative'};
 if(platform==='darwin'){
  const p=pid??process.pid;
  const body=await probe('darwin-process-footprint',()=>readDarwinProcessFootprint({pid:p,signal,execImpl,python}),900);
  if(pid!==null&&pid!==undefined)Object.assign(result,body);
  else result.physicalProbeVerified=true;
 }else if(pid!==null&&pid!==undefined){
  const memory=await probe('linux-process-memory',async()=>{const x=linuxProcessMemory(await readImpl('/proc/'+pid+'/status',{encoding:'utf8',signal}));if(!finiteBytes(x.rssBytes)||!finiteBytes(x.peakRssBytes)||!finiteBytes(x.swapBytes)||x.peakRssBytes<x.rssBytes)throw invalidTelemetry();return x;});
  Object.assign(result,memory);
 }
 if(kind==='llama.cpp-cuda'){
  const [gpu,processes]=await Promise.all([
   probe('nvidia-global-memory',async()=>{const x=parseGpuMemory((await execImpl('nvidia-smi',['--query-gpu=memory.total,memory.used,memory.free','--format=csv,noheader,nounits'],opts)).stdout);if(!x)throw invalidTelemetry();return x;},900),
   probe('nvidia-process-memory',async()=>{const x=parseGpuProcesses((await execImpl('nvidia-smi',['--query-compute-apps=pid,used_gpu_memory','--format=csv,noheader,nounits'],opts)).stdout,pid);if(!x)throw invalidTelemetry();return x;},900)]);
  Object.assign(result,gpu,processes,{gpuSource:'nvidia-smi memory and process queries'});
 }
 return result;
}
const lower=(a,b)=>a===null?b:Math.min(a,b);
const higher=(a,b)=>a===null?b:Math.max(a,b);
export class MemoryGuardError extends Error{
 constructor(code,message){super(message);this.name='MemoryGuardError';this.code=code;}
}
function budgetNumber(n,name){if(!Number.isSafeInteger(n)||n<=0)throw new Error('Invalid '+name);return n;}
/** This watchdog is independent of the runtime's HTTP requests and thermal poller.
 * It is a reactive sampled stop, not a kernel hard allocation limit. Kernel lifetime
 * high-water accounting covers between-sample CPU/macOS spikes when available.
 * No detached PID is signalled: only the original live child object owned by Badgr.
 */
const pythonGuardChecks=new WeakMap();
// Runtime-only brand: an arbitrary signal, report or callback cannot stand in
// for the actual active independent owned CUDA watchdog.
export async function checkPythonNativeGuard(watchdog,child,stage){
 const check=pythonGuardChecks.get(watchdog);if(!check)throw Error('Exact active Python memory watchdog required');return check(child,stage);
}
export function createMemoryWatchdog({
 kind,limits={},getChild,sample=sampleMemoryTelemetry,signal,onBreach,optimization,
 platform=process.platform,intervalMs=200,sampleTimeoutMs=1400,now=()=>performance.now(),initialCounters=null
}={}){
 if(!['llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal'].includes(kind)&&!(kind==='mlx-lm'&&platform==='darwin'&&process.platform==='darwin'&&process.arch==='arm64'))throw new Error('Unsupported watchdog runtime');
 if(typeof getChild!=='function'||typeof sample!=='function')throw new Error('Watchdog requires child and telemetry providers');
 const cap=budgetNumber(limits.maxMemoryBytes??DEFAULT_MAX_MEMORY_BYTES,'maxMemoryBytes');
 const ramReserve=budgetNumber(limits.minRamBytes??2*GIB,'minRamBytes');
 const gpuReserve=budgetNumber(limits.minVramBytes??768*MIB,'minVramBytes');
 if(!Number.isInteger(intervalMs)||intervalMs<50||intervalMs>2000||!Number.isInteger(sampleTimeoutMs)||sampleTimeoutMs<100||sampleTimeoutMs>5000)throw new Error('Invalid watchdog sample bounds');
 if(initialCounters&&(!finiteBytes(initialCounters.swapouts)||(platform==='darwin'&&!finiteBytes(initialCounters.pageouts))))throw Error('Invalid prelaunch stabilization baseline');
 const controller=new AbortController();
 const combined=signal?AbortSignal.any([signal,controller.signal]):controller.signal;
 const stats={schema:1,kind,ceilingBytes:cap,hostReserveBytes:ramReserve,gpuReserveBytes:kind==='llama.cpp-cuda'?gpuReserve:null,
   sampleIntervalMs:intervalMs,sampleTimeoutMs,samples:0,processSamples:0,maxObservedSampleGapMs:null,maxObservedSampleDurationMs:null,maxObservedLoopDelayMs:null,maxObservedDeadlineOverrunMs:null,
   telemetryDiagnostics:{samplesStarted:0,samplesCompleted:0,lateCompletedSamples:0,maxSourceDurationMs:{},sourceFailures:{},lastFailedSample:null},
   minHostAvailableBytes:null,minGpuFreeBytes:null,peakGpuProcessBytes:null,peakGpuGlobalUsedBytes:null,
   peakRssBytes:null,peakPhysicalFootprintBytes:null,peakSwapBytes:null,devicePeakBytes:null,
   baselineSwapouts:initialCounters?.swapouts??null,swapoutDelta:0,baselinePageouts:initialCounters?.pageouts??null,pageoutDelta:0,minPressureFreePercent:null,pressureFreeFloorPercent:platform==='darwin'?10:null,
   sources:{},residency:null,strictCudaEvidence:null,optimization:null,breach:null,killRequested:false,killAccepted:null,cleanup:null,
   scope:'owned runtime process; GPU device or host physical footprint; independent host/GPU reserves; reactive sampled guard'};
 const started=now();
 let active=false,timer=null,inflight=null,phase='prelaunch',owned=null,closed=false,last=null,lastSampleStart=null,lastLoopDelay=null;
 function updateSource(k,v){if(typeof v==='string')stats.sources[k]=v;}
 function terminate(c){
  if(!live(c)||stats.killRequested)return;
  if(owned&&owned!==c)return; // never signal another process after identity changes
  owned??=c;
  stats.killRequested=true;
  try{stats.killAccepted=c.kill('SIGKILL')===true;}catch{stats.killAccepted=false;}
 }
 function breach(code,message,c=getChild()){
  if(!stats.breach){stats.breach={code,reason:message,phase,at:new Date().toISOString(),elapsedMs:now()-started};controller.abort(new MemoryGuardError(code,message));try{onBreach?.(stats.breach);}catch{}}
  terminate(c);
  clearTimeout(timer);
  return false;
 }
 function validate(x,c){
  if(!x||!finiteBytes(x.hostAvailableBytes))return breach('telemetry_unavailable','Host available memory telemetry missing',c);
  stats.samples++;last=x;stats.minHostAvailableBytes=lower(stats.minHostAvailableBytes,x.hostAvailableBytes);updateSource('host',x.hostSource);
  if(x.hostAvailableBytes<ramReserve)return breach('host_reserve','Host available memory below configured reserve',c);
  if(!finiteBytes(x.swapouts))return breach('telemetry_unavailable','Host swap-out counter missing',c);
  stats.baselineSwapouts??=x.swapouts;
  if(x.swapouts<stats.baselineSwapouts)return breach('telemetry_unavailable','Host swap-out counter reset or inconsistent',c);
  stats.swapoutDelta=Math.max(stats.swapoutDelta,x.swapouts-stats.baselineSwapouts);
  if(stats.swapoutDelta>0)return breach('host_swap_pressure','Host swap-outs increased during guarded workflow',c);
  if(platform==='darwin'){
   if(!finiteBytes(x.pageouts)||!Number.isInteger(x.pressureFreePercent)||x.pressureFreePercent<0||x.pressureFreePercent>100)return breach('telemetry_unavailable','macOS memory-pressure or page-out counters missing',c);
   stats.minPressureFreePercent=lower(stats.minPressureFreePercent,x.pressureFreePercent);
   stats.baselinePageouts??=x.pageouts;
   if(x.pageouts<stats.baselinePageouts)return breach('telemetry_unavailable','Host page-out counter reset or inconsistent',c);
   stats.pageoutDelta=Math.max(stats.pageoutDelta,x.pageouts-stats.baselinePageouts);
   if(x.pressureFreePercent<stats.pressureFreeFloorPercent||stats.pageoutDelta>0)return breach('host_memory_pressure','macOS memory-pressure free percentage below 10%, or host page-outs increased',c);
  }
  if(kind==='llama.cpp-cuda'){
   if(!finiteBytes(x.gpuFreeBytes)||!finiteBytes(x.gpuTotalBytes)||!finiteBytes(x.gpuGlobalUsedBytes)||typeof x.gpuProcessPresent!=='boolean'||!finiteBytes(x.gpuProcessBytes))return breach('telemetry_unavailable','NVIDIA global/per-process memory counters missing',c);
   stats.minGpuFreeBytes=lower(stats.minGpuFreeBytes,x.gpuFreeBytes);stats.peakGpuGlobalUsedBytes=higher(stats.peakGpuGlobalUsedBytes,x.gpuGlobalUsedBytes);updateSource('gpu',x.gpuSource);
   if(x.gpuFreeBytes<gpuReserve)return breach('gpu_reserve','Free GPU memory below configured reserve',c);
  }
  if(!c){
   if(platform==='darwin'&&x.physicalProbeVerified!==true)return breach('telemetry_unavailable','Cannot verify macOS physical-footprint accounting before launch',c);
   return true;
  }
  stats.processSamples++;
  const runtime=x.runtimeStatus;
  if(kind==='llama.cpp-cuda'&&runtime){
   const evidence=runtime.strictCudaEvidence;
   if(evidence){stats.strictCudaEvidence=evidence;if(evidence.state==='rejected')return breach('gpu_residency_unverified','Runtime reported unsafe CUDA fallback or host-resident buffers',c);}
   if(phase==='inference'&&(runtime.residency!=='gpu-reported-full'||runtime.strictGpu===false))return breach('gpu_residency_unverified','Runtime no longer reports full strict CUDA residency',c);
  }
  if(optimization?.mode==='ngram-cache'){
   const o=runtime?.optimization;
   if(!o||o.valid!==true||o.maxBytes!==optimization.maxBytes||!finiteBytes(o.bytes)||!finiteBytes(o.peakBytes))return breach('ssd_telemetry_unavailable','Opted-in SSD lookup cache telemetry unavailable or invalid',c);
   stats.optimization={mode:o.mode,bytes:o.bytes,peakBytes:o.peakBytes,maxBytes:o.maxBytes,sourceSha256:o.sourceSha256??null,ramResidentLookup:o.ramResidentLookup===true,valid:o.valid};
   if(o.bytes>o.maxBytes||o.peakBytes>o.maxBytes)return breach('ssd_cache_ceiling','SSD lookup cache exceeded its byte ceiling',c);
   if(optimization.staticSha256&&o.sourceSha256!==optimization.staticSha256.toLowerCase())return breach('ssd_identity_unverified','Static SSD lookup cache SHA-256 evidence missing or mismatched',c);
  }
  if(platform==='darwin'){
   if(!finiteBytes(x.physicalFootprintBytes)||!finiteBytes(x.peakPhysicalFootprintBytes)||x.physicalFootprintBytes===0||x.peakPhysicalFootprintBytes<x.physicalFootprintBytes)return breach('telemetry_unavailable','macOS process physical-footprint ledger missing; RSS substitution prohibited',c);
   stats.peakPhysicalFootprintBytes=higher(stats.peakPhysicalFootprintBytes,x.peakPhysicalFootprintBytes);stats.devicePeakBytes=stats.peakPhysicalFootprintBytes;updateSource('process',x.physicalSource);
   if(x.peakPhysicalFootprintBytes>cap)return breach('memory_ceiling','Owned process physical-footprint high water exceeds configured ceiling',c);
  }else{
   if(!finiteBytes(x.rssBytes)||!finiteBytes(x.peakRssBytes)||!finiteBytes(x.swapBytes)||x.peakRssBytes<x.rssBytes)return breach('telemetry_unavailable','Linux process RSS/high-water/swap counters missing',c);
   stats.peakRssBytes=higher(stats.peakRssBytes,x.peakRssBytes);stats.peakSwapBytes=higher(stats.peakSwapBytes,x.swapBytes);updateSource('process','/proc/PID/status VmRSS VmHWM VmSwap');
   if(x.swapBytes>0)return breach('host_swap','Owned inference process began swapping to host disk',c);
   if(kind==='llama.cpp-cuda'){
    // Successful query can show no CUDA context yet during early startup. Once the
    // load is verified the owned process must remain listed; N/A never means zero.
    if(phase==='inference'&&(!x.gpuProcessPresent||x.gpuProcessBytes<=0))return breach('gpu_residency_unverified','Owned CUDA process no longer has observable GPU memory',c);
    stats.peakGpuProcessBytes=higher(stats.peakGpuProcessBytes,x.gpuProcessBytes);stats.devicePeakBytes=stats.peakGpuProcessBytes;
    if(x.gpuProcessBytes>cap)return breach('memory_ceiling','Owned CUDA VRAM allocation exceeds configured ceiling',c);
    // Host RAM cap is independently enforced as well: no huge fallback allocations.
    if(x.peakRssBytes>cap)return breach('host_memory_ceiling','Owned CUDA host RSS high water exceeds configured ceiling',c);
   }else{
    stats.devicePeakBytes=stats.peakRssBytes;
    if(x.peakRssBytes>cap)return breach('memory_ceiling','Owned CPU RSS high water exceeds configured ceiling',c);
   }
  }
  return true;
 }
 async function check(){
  if(inflight)return inflight;
  if(closed||combined.aborted){if(stats.breach)terminate(getChild());return false;}
  const child=getChild(),c=live(child)?child:null;
  if(c&&owned&&c!==owned)return breach('process_identity_changed','Owned runtime child identity changed unexpectedly',owned);
  if(c)owned??=c;
  if(owned&&!c&&phase==='inference')return breach('process_disappeared','Owned runtime process exited during benchmark',owned);
  const t=now(),gap=lastSampleStart===null?null:t-lastSampleStart,loopDelay=lastLoopDelay;lastLoopDelay=null;
  const diag=stats.telemetryDiagnostics;
  if(gap!==null){
   stats.maxObservedSampleGapMs=higher(stats.maxObservedSampleGapMs,gap);
   if(c&&gap>sampleTimeoutMs+intervalMs+250){
    diag.lastFailedSample={sequence:diag.samplesStarted+1,phase,category:'sample-interval-overrun',sampleElapsedMs:0,sampleDeadlineMs:sampleTimeoutMs,previousSampleGapMs:ms(gap),loopDelayMs:ms(loopDelay),deadlineOverrunMs:null,alarmDelayMs:null,pendingSources:[],failedSources:[],sourceTimings:[]};
    return breach('telemetry_stale','Independent memory sampling missed its bounded interval',c);
   }
  }
  lastSampleStart=t;
  const sequence=++diag.samplesStarted,sourceRows=new Map();let traceClosed=false,alarmDelay=null,timedOut=false;
  const diagnostic=evt=>{
   if(traceClosed||!TELEMETRY_SOURCES.has(evt?.source))return;
   const existing=sourceRows.get(evt.source);
   if(evt.status==='started'){
    if(!existing)sourceRows.set(evt.source,{source:evt.source,status:'pending',startOffsetMs:ms(now()-t),configuredTimeoutMs:Number.isSafeInteger(evt.configuredTimeoutMs)?evt.configuredTimeoutMs:null});
   }else if(existing&&existing.status==='pending'&&['completed','failed'].includes(evt.status)){
    const elapsed=ms(evt.elapsedMs);Object.assign(existing,{status:evt.status,elapsedMs:elapsed,...(evt.status==='failed'?{reason:PROBE_CODES.has(evt.reason)?evt.reason:'unavailable'}:{})});
    if(elapsed!==null)diag.maxSourceDurationMs[evt.source]=higher(diag.maxSourceDurationMs[evt.source]??null,elapsed);
    if(evt.status==='failed')diag.sourceFailures[evt.source]=(diag.sourceFailures[evt.source]??0)+1;
   }
  };
  function recordFailure(category,e){
   const elapsed=now()-t,overrun=Math.max(0,elapsed-sampleTimeoutMs);
   stats.maxObservedDeadlineOverrunMs=higher(stats.maxObservedDeadlineOverrunMs,overrun);
   const rows=[...sourceRows.values()].map(r=>({...r,...(r.status==='pending'?{elapsedMs:ms(Math.max(0,elapsed-(r.startOffsetMs??0)))}:{})}));
   diag.lastFailedSample={sequence,phase,category,sampleElapsedMs:ms(elapsed),sampleDeadlineMs:sampleTimeoutMs,previousSampleGapMs:ms(gap),loopDelayMs:ms(loopDelay),deadlineOverrunMs:ms(overrun),alarmDelayMs:ms(alarmDelay),pendingSources:rows.filter(r=>r.status==='pending').map(r=>r.source),failedSources:rows.filter(r=>r.status==='failed').map(r=>r.source),sourceTimings:rows,
     source:TELEMETRY_SOURCES.has(e?.telemetrySource)?e.telemetrySource:null,reason:PROBE_CODES.has(e?.probeReason)?e.probeReason:null,
     ownedChildState:!c?'not-observed':live(c)?'live':c.signalCode!==null&&c.signalCode!==undefined?'signalled':c.exitCode!==null&&c.exitCode!==undefined?'exited':'unknown'};
  }
  const timeout=new AbortController();let alarm;
  const bounded=AbortSignal.any([combined,timeout.signal]);
  const task=Promise.resolve().then(()=>sample({kind,pid:c?.pid??null,phase,signal:bounded,platform,diagnostic}));
  inflight=Promise.race([task,new Promise((_,reject)=>{alarm=setTimeout(()=>{timedOut=true;alarmDelay=Math.max(0,now()-t-sampleTimeoutMs);timeout.abort();reject(new Error('Memory telemetry timed out'));},sampleTimeoutMs);})])
   .then(x=>{
    if(combined.aborted)return false;
    // setTimeout cannot fire while the main event loop is blocked. Never
    // accept a sample which returned after its original monotonic deadline.
    if(now()-t>sampleTimeoutMs){diag.lateCompletedSamples++;recordFailure('late-sample-completion');return breach('telemetry_unavailable','Required memory telemetry exceeded its monotonic sample deadline',c??getChild());}
    diag.samplesCompleted++;
    if(c&&!live(c)){if(phase==='inference')return breach('process_disappeared','Runtime exited while collecting memory telemetry',c);return true;}
    const result=validate(x,c);
    if(!result&&stats.breach?.code==='telemetry_unavailable')recordFailure('telemetry-validation-failed');
    return result;
   })
   .catch(e=>{
    if(combined.aborted&&!stats.breach)return false;
    const category=timedOut?'sample-deadline-exceeded':now()-t>sampleTimeoutMs?'late-probe-failure':'native-probe-failed';
    recordFailure(category,e);
    const labels=[...diag.lastFailedSample.pendingSources,...diag.lastFailedSample.failedSources];
    const suffix=labels.length?' ('+[...new Set(labels)].join(', ')+')':'';
    return breach('telemetry_unavailable','Required memory telemetry failed: '+category+suffix,c??getChild());
   })
   .finally(()=>{traceClosed=true;stats.maxObservedSampleDurationMs=higher(stats.maxObservedSampleDurationMs,now()-t);clearTimeout(alarm);inflight=null;});
  return inflight;
 }
 function scheduleLoop(){
  const due=now()+intervalMs;
  timer=setTimeout(()=>{lastLoopDelay=Math.max(0,now()-due);stats.maxObservedLoopDelayMs=higher(stats.maxObservedLoopDelayMs,lastLoopDelay);loop();},intervalMs);timer.unref?.();
 }
 function loop(){if(!active||closed||combined.aborted)return;void check().finally(()=>{if(active&&!closed&&!combined.aborted)scheduleLoop();});}
 async function arm(){
  if(active||closed)throw new Error('Memory watchdog already armed or closed');
  if(!await check())return false;
  active=true;phase='loading';scheduleLoop();return true;
 }
 /** Runtime may call after spawn to minimize the first sample latency. Polling remains independent. */
 function childStarted(c){
  if(!live(c)||stats.killRequested)return;
  if(owned&&owned!==c){breach('process_identity_changed','Owned process identity changed',owned);return;}
  owned=c;
  if(combined.aborted){terminate(c);return;}
  void check();
 }
 async function verifyLoaded(load){
  if(combined.aborted)return false;
  const c=getChild();
  if(!live(c)||!load?.managed)return breach('ownership_unverified','Managed load did not provide a live owned runtime child',c);
  owned??=c;
  stats.residency=load.residency??null;
  if(kind==='llama.cpp-cuda'&&load.residency!=='gpu-reported-full')return breach('gpu_residency_unverified','CUDA runtime did not prove full model-layer GPU residency; partial offload/fallback prohibited',c);
  if(kind==='mlx-lm'&&(load.kind!=='mlx-lm'||load.engineId!=='mlx-lm'||load.residency!=='unified-native'||load.nativeMetalVerified!==true||load.device!=='mlx.core.gpu'||load.format!=='mlx-safetensors'||!(/^[a-f0-9]{64}$/.test(load.artifactManifestDigest??''))))return breach('gpu_residency_unverified','MLX-LM requires exact owned native unified Metal evidence; no API or CPU fallback',c);
  if(inflight)await inflight;
  phase='inference';
  if(!await check())return false;
  // A fresh required PID sample after load, independent of startup telemetry.
  if(!stats.processSamples||!last)return breach('telemetry_unavailable','No owned process memory sample after load',c);
  return !combined.aborted;
 }
 async function close({sampleFinal=true}={}){
  active=false;clearTimeout(timer);
  if(inflight)await inflight;
  if(sampleFinal&&!combined.aborted&&live(getChild()))await check();
  closed=true;clearTimeout(timer);
  return stats;
 }
 function report(cleanup){
  if(cleanup!==undefined)stats.cleanup=cleanup;
  return JSON.parse(JSON.stringify(stats));
 }
 const guard={signal:combined,arm,childStarted,verifyLoaded,check,close,report,reason:()=>stats.breach?.reason??null};
 pythonGuardChecks.set(guard,async(c,stage)=>{const pre=stage==='prelaunch',valid=()=>active&&!closed&&!combined.aborted&&!stats.breach&&platform==='linux'&&kind==='llama.cpp-cuda'&&cap<=8*GIB&&ramReserve>=2*GIB&&gpuReserve>=768*MIB&&(pre?phase==='loading'&&!owned&&!getChild()&&!c:stage==='inference'&&phase==='inference'&&owned===c&&getChild()===c&&live(c)&&stats.residency==='gpu-reported-full'&&stats.strictCudaEvidence?.state==='verified'&&last?.runtimeStatus?.strictCudaEvidence?.state==='verified'&&last.runtimeStatus.residency==='gpu-reported-full'&&last.runtimeStatus.strictGpu===true);if(!valid()||!await check()||!valid())throw Error('Exact active Python owned CUDA guard checkpoint unavailable');return {schema:1,stage,samples:stats.samples,processSamples:stats.processSamples,ceilingBytes:cap,fullGpu:!pre};});
 return guard;
}
