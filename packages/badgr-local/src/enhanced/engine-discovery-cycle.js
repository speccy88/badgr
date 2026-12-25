// SPDX-License-Identifier: Apache-2.0
// One explicit metadata-only cycle, under existing automation lock. No timers,
// installation, model download, executable launch or scheduler authority.
import fs from 'node:fs/promises';
import path from 'node:path';
import {acquireLock} from './store.js';
import {collectEngineDiscovery,engineDiscoveryDue,normalizeEngineDiscoveryOptions,readEngineDiscoveryCache,writeEngineDiscoveryCache} from './engine-discovery.js';
async function cache(home){
 if(typeof home!=='string'||!path.isAbsolute(home))throw Error('Absolute private home required for engine discovery');
 try{await fs.lstat(home);}catch(e){if(e.code==='ENOENT')return null;throw e;}
 return readEngineDiscoveryCache(home);
}
export async function engineDiscoveryStatus({home,now=Date.now()}={}){
 const state=await cache(home);return {schemaVersion:1,status:state?.status??'not-observed',due:engineDiscoveryDue(state,now),checkedAt:state?.checkedAt??null,lastSuccessfulAt:state?.lastSuccessfulAt??null,nextDueAt:state?.nextDueAt??null,candidateCount:state?.candidates.length??0,versionCount:state?.versionHistory.length??0,candidates:state?.candidates??[],notice:'Metadata only. No installation, runtime launch, compatibility or benchmark is implied.'};
}
export async function runEngineDiscoveryCycle({home,enabled=false,dryRun=true,options={},hardware={},signal,now=Date.now(),fetchImpl=globalThis.fetch}={}){
 const status=await engineDiscoveryStatus({home,now});
 const policy=normalizeEngineDiscoveryOptions({...options,enabled:enabled===true,force:false});
 if(!policy.enabled||dryRun||!status.due){return {...status,executed:false,reason:!policy.enabled?'explicit-opt-in-required':dryRun?'dry-run':'cadence-not-due',policy:{intervalMinutes:policy.intervalMinutes,maxRequests:policy.maxRequests,maxDurationMs:policy.maxDurationMs}};}
 let release;
 try{
  signal?.throwIfAborted();release=acquireLock(home);const prior=await cache(home);
  if(!engineDiscoveryDue(prior,now))return {...await engineDiscoveryStatus({home,now}),executed:false,reason:'cadence-not-due'};
  const state=await collectEngineDiscovery({prior,hardware,options:policy,signal,now,fetchImpl});
  if(signal?.aborted||state.status==='aborted')return {...status,executed:false,reason:'cancelled'};
  if(['completed','partial','offline'].includes(state.status))await writeEngineDiscoveryCache(home,state);
  return {...await engineDiscoveryStatus({home,now}),executed:true,requestStats:state.stats??null};
 }finally{release?.();}
}
