// Opt-in, bounded local scheduled execution. SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync, statSync, mkdirSync, openSync, closeSync, readSync, fstatSync, lstatSync, constants } from 'node:fs';
import { join } from 'node:path';
import { acquireLock, atomicPrivateJson, stableHash } from './store.js';

const MAX_HISTORY=10000;
function limit(value, fallback, min,max,name){const n=value??fallback;if(!Number.isFinite(n)||!Number.isInteger(n)||n<min||n>max)throw Error('Invalid '+name);return n}
function validatePlan(plan){
 if(!plan||plan.schema!==1||plan.source!=='planned-not-executed'||!Array.isArray(plan.decisions)||plan.decisions.length>10000)throw Error('Expected a versioned dry-run candidate plan');
 for(const row of plan.decisions){
  if(!row||typeof row.id!=='string'||row.id.length<1||row.id.length>1024||typeof row.decision!=='string'||!['skip','review','benchmark-local','defer','download-review'].includes(row.decision))throw Error('Invalid candidate decision');
 }
}
function loadState(file,strict=false){
 let raw;
 if(strict){
  // Exclusive dual dispatch must not interpret an unsafe/symlink history as
  // missing or allow corrupted profile IDs to evade deterministic replay denial.
  let fd;try{fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);}catch(e){if(e.code==='ENOENT'&&!existsSync(file)){try{lstatSync(file);}catch(x){if(x.code==='ENOENT')return {schema:1,jobs:{}};} }throw e;}
  try{const safe=s=>s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size>0&&s.size<=4*1024*1024;
   const equal=(a,b)=>['dev','ino','size','mtimeMs','ctimeMs'].every(k=>a[k]===b[k]);const before=fstatSync(fd);if(!safe(before)||!equal(before,lstatSync(file)))throw Error('Unsafe private dual schedule history');const buf=Buffer.alloc(before.size+1);let count=0;while(count<buf.length){const n=readSync(fd,buf,count,buf.length-count,count);if(!n)break;count+=n;}const after=fstatSync(fd),named=lstatSync(file);if(count!==before.size||!safe(after)||!safe(named)||!equal(before,after)||!equal(before,named))throw Error('Dual schedule history changed while reading');raw=buf.subarray(0,count).toString('utf8');
  }finally{closeSync(fd);}
 }else{if(!existsSync(file))return {schema:1,jobs:{}};if(statSync(file).size>4*1024*1024)throw Error('Schedule history too large');raw=readFileSync(file,'utf8');}
 const data=JSON.parse(raw);
 if(data.schema!==1||!data.jobs||typeof data.jobs!=='object'||Array.isArray(data.jobs)||Object.keys(data.jobs).length>MAX_HISTORY)throw Error('Unsupported schedule state');
 for(const [key,row] of Object.entries(data.jobs)){
  if(!/^[a-f0-9]{64}$/.test(key)||!row||!['running','interrupted','completed','failed','cancelled','timed_out'].includes(row.status))throw Error('Invalid schedule state record');
  if(strict&&(typeof row.profileId!=='string'||row.profileId.length<1||row.profileId.length>256||typeof row.id!=='string'||row.id.length<1||row.id.length>1024))throw Error('Unknown exact dual schedule job identity');
 }
 return data;
}
function jobKey(row,profile){return stableHash([row.id,profile])}
/** Dry-run is read-only; never downloads models, installs a permanent task, starts a remote worker,
 * or runs a command from a plan. Real runs require explicit enabled=true, a trusted executor that
 * honors AbortSignal, and a pre-job safety guard. Jobs persist an idempotency key before dispatch.
 * A failed/interrupted job is never silently replayed under the same profile. */
export async function runScheduled({plan,profile,home,dryRun=true,enabled=false,executor,guard,limits={},signal,now=Date.now,onLocked,afterLocked,onPreExecutorCancelled}={}){
 validatePlan(plan);
 if(!profile||typeof profile!=='object'||Array.isArray(profile)||typeof profile.id!=='string'||profile.id.length<1||profile.id.length>256)throw Error('A versioned benchmark profile ID is required');
 const maxCandidates=limit(limits.maxCandidates,3,1,100,'maxCandidates'),maxRuntimeMs=limit(limits.maxRuntimeMs,600000,1000,24*60*60*1000,'maxRuntimeMs'),maxJobMs=limit(limits.maxJobMs,Math.min(120000,maxRuntimeMs),1000,maxRuntimeMs,'maxJobMs');
 if(typeof home!=='string'||!home)throw Error('Private schedule state directory required');
 const file=join(home,'schedule-state.json');
 const decisions=[],seen=new Set();
 const derive=state=>{
  let scheduled=0;decisions.length=0;seen.clear();
  for(const candidate of plan.decisions){
   const key=jobKey(candidate,profile);
   if(candidate.decision!=='benchmark-local'){decisions.push({id:candidate.id,key,action:'skip',reason:candidate.decision==='download-review'?'Downloads not executed by schedule runner':candidate.decision});continue}
   if(seen.has(key)){decisions.push({id:candidate.id,key,action:'skip',reason:'duplicate in plan'});continue}
   seen.add(key);
   if(state.jobs[key]){decisions.push({id:candidate.id,key,action:'skip',reason:'previous job '+state.jobs[key].status});continue}
   if(scheduled>=maxCandidates){decisions.push({id:candidate.id,key,action:'defer',reason:'candidate budget'});continue}
   decisions.push({id:candidate.id,key,action:'benchmark-local'});scheduled++;
  }
 };
 if(dryRun){derive(loadState(file));return {schema:1,dryRun:true,executed:0,limits:{maxCandidates,maxRuntimeMs,maxJobMs},decisions,permanentScheduleInstalled:false}}
 if(enabled!==true||typeof executor!=='function'||typeof guard!=='function')throw Error('Execution requires explicit enabled=true, a trusted local executor and safety guard');
 if((profile.id.startsWith('dual-')||profile.id.startsWith('python-')||profile.id.startsWith('engine-execution-'))&&(typeof onLocked!=='function'||typeof afterLocked!=='function'))throw Error(profile.id.startsWith('python-')?'Reserved Python profile requires trusted exact lock and outcome callbacks':profile.id.startsWith('dual-')?'Reserved dual profile requires trusted exact lock and outcome callbacks':'Reserved native profile requires trusted exact lock and outcome callbacks');
 mkdirSync(home,{recursive:true,mode:0o700});const release=acquireLock(home);
 const results=[],start=now();const deadline=AbortSignal.any([AbortSignal.timeout(maxRuntimeMs),...(signal?[signal]:[])]);
 let stopped=null;
 try{
  const state=loadState(file,profile.id.startsWith('dual-')||profile.id.startsWith('python-')||profile.id.startsWith('engine-execution-'));if(Object.keys(state.jobs).length+maxCandidates>MAX_HISTORY)throw Error('Schedule state is full; archive it explicitly before adding jobs');
  // Trusted local workflow callback only, never derived from plan/config.
  // Runs while the existing schedule lock is held, before any job mutation.
  if(onLocked)await onLocked({profile,plan,state:structuredClone(state),signal:deadline});
  let interrupted=0;for(const row of Object.values(state.jobs))if(row.status==='running'){row.status='interrupted';row.finishedAt=new Date(now()).toISOString();interrupted++}
  if(interrupted)atomicPrivateJson(file,state);
  derive(state);
  for(const decision of decisions.filter(d=>d.action==='benchmark-local')){
   // Code-owned exclusive dual workflow reserves its deterministic job before
   // any guard callback. A crash/unknown receipt cannot replay this dispatch.
   // Ordinary scheduling retains the existing post-guard reservation behavior.
   const early=typeof onLocked==='function'&&typeof afterLocked==='function';
   let entry=early?{id:decision.id,profileId:profile.id,status:'running',phase:'preflight',startedAt:new Date(now()).toISOString()}:null;
   if(entry){state.jobs[decision.key]=entry;atomicPrivateJson(file,state);}
   const finishEarly=status=>{if(entry){entry.status=status;entry.resultId=null;entry.finishedAt=new Date(now()).toISOString();atomicPrivateJson(file,state);}};
   if(deadline.aborted||now()-start>=maxRuntimeMs){stopped='runtime budget or cancellation';finishEarly(signal?.aborted?'cancelled':'timed_out');if(deadline.aborted&&onPreExecutorCancelled)await onPreExecutorCancelled(deadline);break}
   const preflight=await guard({id:decision.id,profile,signal:deadline});
   if(preflight?.allowed!==true){stopped='safety guard denied or unavailable';finishEarly('failed');break}
   if(deadline.aborted){stopped='runtime budget or cancellation';finishEarly(signal?.aborted?'cancelled':'timed_out');if(onPreExecutorCancelled)await onPreExecutorCancelled(deadline);break}
   const remaining=Math.min(maxJobMs,maxRuntimeMs-(now()-start));
   if(remaining<1){stopped='runtime budget';finishEarly('timed_out');break}
   const jobSignal=AbortSignal.any([deadline,AbortSignal.timeout(remaining)]);
   if(!entry)entry={id:decision.id,profileId:profile.id,status:'running',startedAt:new Date(now()).toISOString()};else entry.phase='executor';
   state.jobs[decision.key]=entry;atomicPrivateJson(file,state);
   try{
    // Controlled callback selected by local application only. No external commands from plan.
    const result=await executor({id:decision.id,profile,signal:jobSignal,maxRunMs:remaining});
    entry.status=jobSignal.aborted||now()-start>=maxRuntimeMs?signal?.aborted?'cancelled':'timed_out':result?.completed===true?'completed':'failed';
    entry.resultId=typeof result?.recordId==='string'&&result.recordId.length<=120?result.recordId:null;
   }catch{entry.status=jobSignal.aborted?signal?.aborted?'cancelled':'timed_out':'failed'}
   entry.finishedAt=new Date(now()).toISOString();atomicPrivateJson(file,state);results.push({...entry,key:decision.key});
   if(jobSignal.aborted){stopped='runtime budget or cancellation';break}
  }
  const result={schema:1,dryRun:false,executed:results.length,stopped,decisions,results,interrupted,limits:{maxCandidates,maxRuntimeMs,maxJobMs},permanentScheduleInstalled:false};
  // A code-owned outcome witness can archive under the same lock. It cannot
  // modify the returned scheduler result or authorize another execution.
  if(afterLocked)await afterLocked(structuredClone(result));return result;
 } finally {release()}
}
