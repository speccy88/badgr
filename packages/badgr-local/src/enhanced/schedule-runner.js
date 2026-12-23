// Opt-in, bounded local scheduled execution. SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync, statSync, mkdirSync } from 'node:fs';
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
function loadState(file){
 if(!existsSync(file))return {schema:1,jobs:{}};
 if(statSync(file).size>4*1024*1024)throw Error('Schedule history too large');
 const data=JSON.parse(readFileSync(file,'utf8'));
 if(data.schema!==1||!data.jobs||typeof data.jobs!=='object'||Array.isArray(data.jobs)||Object.keys(data.jobs).length>MAX_HISTORY)throw Error('Unsupported schedule state');
 for(const [key,row] of Object.entries(data.jobs)){
  if(!/^[a-f0-9]{64}$/.test(key)||!row||!['running','interrupted','completed','failed','cancelled','timed_out'].includes(row.status))throw Error('Invalid schedule state record');
 }
 return data;
}
function jobKey(row,profile){return stableHash([row.id,profile])}
/** Dry-run is read-only; never downloads models, installs a permanent task, starts a remote worker,
 * or runs a command from a plan. Real runs require explicit enabled=true, a trusted executor that
 * honors AbortSignal, and a pre-job safety guard. Jobs persist an idempotency key before dispatch.
 * A failed/interrupted job is never silently replayed under the same profile. */
export async function runScheduled({plan,profile,home,dryRun=true,enabled=false,executor,guard,limits={},signal,now=Date.now}={}){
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
 mkdirSync(home,{recursive:true,mode:0o700});const release=acquireLock(home);
 const results=[],start=now();const deadline=AbortSignal.any([AbortSignal.timeout(maxRuntimeMs),...(signal?[signal]:[])]);
 let stopped=null;
 try{
  const state=loadState(file);if(Object.keys(state.jobs).length+maxCandidates>MAX_HISTORY)throw Error('Schedule state is full; archive it explicitly before adding jobs');
  let interrupted=0;for(const row of Object.values(state.jobs))if(row.status==='running'){row.status='interrupted';row.finishedAt=new Date(now()).toISOString();interrupted++}
  if(interrupted)atomicPrivateJson(file,state);
  derive(state);
  for(const decision of decisions.filter(d=>d.action==='benchmark-local')){
   if(deadline.aborted||now()-start>=maxRuntimeMs){stopped='runtime budget or cancellation';break}
   const preflight=await guard({id:decision.id,profile,signal:deadline});
   if(preflight?.allowed!==true){stopped='safety guard denied or unavailable';break}
   if(deadline.aborted){stopped='runtime budget or cancellation';break}
   const remaining=Math.min(maxJobMs,maxRuntimeMs-(now()-start));
   if(remaining<1){stopped='runtime budget';break}
   const jobSignal=AbortSignal.any([deadline,AbortSignal.timeout(remaining)]);
   const entry={id:decision.id,profileId:profile.id,status:'running',startedAt:new Date(now()).toISOString()};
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
  return {schema:1,dryRun:false,executed:results.length,stopped,decisions,results,interrupted,limits:{maxCandidates,maxRuntimeMs,maxJobMs},permanentScheduleInstalled:false};
 } finally {release()}
}
