// Passive bounded prelaunch resource stabilization. No cache/swap modification,
// process signaling or inference launch. The independent watchdog remains armed
// from the final observed counter baseline.
import {performance} from 'node:perf_hooks';
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const delay=(ms,signal)=>new Promise(resolve=>{
 if(signal?.aborted)return resolve();
 const done=()=>{clearTimeout(timer);signal?.removeEventListener('abort',done);resolve();};
 const timer=setTimeout(done,ms);signal?.addEventListener('abort',done,{once:true});
});
async function bounded(fn,signal){
 if(signal.aborted)throw Error('cancelled');
 let listener;
 try{return await Promise.race([Promise.resolve().then(()=>fn(signal)),new Promise((_,reject)=>{listener=()=>reject(Error('cancelled'));signal.addEventListener('abort',listener,{once:true});if(signal.aborted)listener();})]);}
 finally{signal.removeEventListener('abort',listener);}
}
function sampleStatus(x,{kind,platform,limits,modelBytes,cacheBytes,hostLoadingRequiredBytes}){
 if(!x||!valid(x.hostAvailableBytes)||!valid(x.swapouts))return 'memory-telemetry-unavailable';
 const host=limits.minRamBytes+(kind==='llama.cpp-cuda'?cacheBytes:modelBytes);
 if(x.hostAvailableBytes<host)return 'host-memory-reserve';
 if(kind==='llama.cpp-cuda'&&x.hostAvailableBytes<hostLoadingRequiredBytes)return 'host-loading-headroom';
 if(platform==='darwin'){
  if(!valid(x.pageouts)||!valid(x.pressureFreePercent)||x.pressureFreePercent>100||x.physicalProbeVerified!==true)return 'memory-telemetry-unavailable';
  if(x.pressureFreePercent<10)return 'host-memory-pressure';
 }
 if(kind==='llama.cpp-cuda'){
  if(!valid(x.gpuFreeBytes)||!valid(x.gpuTotalBytes)||!valid(x.gpuGlobalUsedBytes)||typeof x.gpuProcessPresent!=='boolean'||!valid(x.gpuProcessBytes))return 'gpu-telemetry-unavailable';
  if(x.gpuFreeBytes<limits.minVramBytes+modelBytes)return 'gpu-memory-reserve';
 }
 return null;
}
export async function waitForStableResources({kind,limits,modelBytes=0,cacheBytes=0,hostLoadingRequiredBytes=0,sample,thermal,confirm,signal,platform=process.platform,stableMs=8000,maxWaitMs=60000,intervalMs=1000,now=()=>performance.now(),sleep=delay}={}){
 if(!valid(hostLoadingRequiredBytes))throw Error('Invalid host loading budget');
 if(!Number.isInteger(stableMs)||stableMs<1000||!Number.isInteger(maxWaitMs)||maxWaitMs<stableMs||!Number.isInteger(intervalMs)||intervalMs<100||intervalMs>stableMs)throw Error('Invalid stabilization duration');
 const t0=now(),deadline=AbortSignal.any([AbortSignal.timeout(maxWaitMs),...(signal?[signal]:[])]);
 const stats={schema:1,status:'deferred',stableWindowMs:stableMs,maxWaitMs,intervalMs,samples:0,unstableSamples:0,swapCounterChanges:0,pageoutCounterChanges:0,lastReason:null,elapsedMs:0,minHostAvailableBytes:null,minGpuFreeBytes:null,hostLoadingRequiredBytes};
 let last=null,stableSince=null,health='waiting-for-stable-counters',confirmed=null;
 const report=()=>({...stats,elapsedMs:Math.max(0,Math.round(now()-t0)),lastReason:health});
 const sampleOnce=async()=>{
  const sampleSignal=AbortSignal.any([deadline,AbortSignal.timeout(Math.min(8000,maxWaitMs))]);
  const [x,cool]=await bounded(sig=>Promise.all([sample({kind,pid:null,platform,signal:sig}),thermal(sig)]),sampleSignal);
  stats.samples++;
  if(valid(x?.hostAvailableBytes))stats.minHostAvailableBytes=Math.min(stats.minHostAvailableBytes??Infinity,x.hostAvailableBytes);
  if(valid(x?.gpuFreeBytes))stats.minGpuFreeBytes=Math.min(stats.minGpuFreeBytes??Infinity,x.gpuFreeBytes);
  let reason=sampleStatus(x,{kind,platform,limits,modelBytes,cacheBytes,hostLoadingRequiredBytes})??(cool===true?null:'thermal-or-idle-guard');
  if(last){
   if(valid(x?.swapouts)&&x.swapouts!==last.swapouts){stats.swapCounterChanges++;reason=x.swapouts<last.swapouts?'swap-counter-inconsistent':'host-swap-outs-changing';}
   if(platform==='darwin'&&valid(x?.pageouts)&&x.pageouts!==last.pageouts){stats.pageoutCounterChanges++;reason=x.pageouts<last.pageouts?'pageout-counter-inconsistent':'host-page-outs-changing';}
  }
  last=x;return reason;
 };
 try{
  while(!deadline.aborted&&now()-t0<maxWaitMs){
   const reason=await sampleOnce();
   if(reason){health=reason;stableSince=null;stats.unstableSamples++;if(/counter-inconsistent/.test(reason))return {allowed:false,report:report()};}
   else{
    stableSince??=now();health='waiting-for-stable-counters';
    if(now()-stableSince>=stableMs){
     confirmed=confirm?await bounded(confirm,deadline):{allowed:true};
     if(confirmed?.allowed===true){
      // Confirm may read metadata or call hardware probes; detect counter
      // changes during it before ever establishing a watchdog baseline.
      modelBytes=Math.max(modelBytes,valid(confirmed.estimatedSafetyBudgetBytes)?confirmed.estimatedSafetyBudgetBytes:0);
      const strongerWindow=confirmed.hostLoading?.minimumStableWindowMs??0;
      const extraHostBudget=confirmed.hostLoading?.requiredHostBytes??0;
      const raisedWindow=valid(strongerWindow)&&strongerWindow<=30000&&strongerWindow>stableMs;
      const raisedBudget=valid(extraHostBudget)&&extraHostBudget>hostLoadingRequiredBytes;
      if(raisedWindow||raisedBudget){
       // A newly confirmed tougher floor or stable interval never counts
       // earlier samples under the weaker condition as completed stability.
       if(raisedWindow){stableMs=strongerWindow;stats.stableWindowMs=stableMs;}
       if(raisedBudget){hostLoadingRequiredBytes=extraHostBudget;stats.hostLoadingRequiredBytes=hostLoadingRequiredBytes;}
       health=raisedWindow?'adaptive-stable-window-required':'host-loading-budget-updated';stableSince=null;
       await sleep(Math.min(intervalMs,Math.max(0,maxWaitMs-(now()-t0))),deadline);continue;
      }
      const finalReason=await sampleOnce();
      if(!finalReason&&!deadline.aborted)return {allowed:true,report:{...report(),status:'stable',lastReason:null,baselineSwapouts:last.swapouts,...(platform==='darwin'?{baselinePageouts:last.pageouts}:{})},confirmation:confirmed,initialCounters:{swapouts:last.swapouts,...(platform==='darwin'?{pageouts:last.pageouts}:{})}};
      health=finalReason??'cancelled';stats.unstableSamples++;
     }else{
      health='preflight-resource-denied';stats.unstableSamples++;
      if(!confirmed?.deferable)return {allowed:false,report:{...report(),status:'denied',lastReason:'preflight-denied'},confirmation:confirmed};
     }
     stableSince=null;
    }
   }
   await sleep(Math.min(intervalMs,Math.max(0,maxWaitMs-(now()-t0))),deadline);
  }
 }catch{health=deadline.aborted?'cancelled-or-time-budget':'required-telemetry-unavailable';}
 if(signal?.aborted)health='cancelled-or-time-budget';
 return {allowed:false,report:report(),confirmation:confirmed};
}
