// SPDX-License-Identifier: Apache-2.0
// Dormant, non-admitting owned Metal observation witness. Does not start,
// install, download, select, benchmark or publish any native runtime.
import {ChildProcess} from 'node:child_process';
import {ManagedServerBackend} from './runtime.js';
import {createMemoryWatchdog,sampleMemoryTelemetry,timedTelemetryProbe} from './memory-watchdog.js';
import {inspectManagedDarwinEngineProvenance,isManagedDarwinMetalAdapter} from './darwin-runtime-proof.js';
import {claimDarwinHelperBuildWitness,resolveDarwinHelperBuildWitness,sameDarwinHelperLeaseCheckpoints} from './darwin-helper-build.js';
import {stableHash} from './store.js';
const G=2**30,M=2**20;
const issued=new WeakMap();
const req=(v,m)=>{if(!v)throw Error(m)};
const native=()=>process.platform==='darwin'&&process.arch==='arm64'&&typeof process.getuid==='function'&&process.getuid()>0;
const live=c=>c instanceof ChildProcess&&Number.isSafeInteger(c.pid)&&c.pid>0&&c.exitCode===null&&c.signalCode===null&&!c.killed;
const integer=x=>Number.isSafeInteger(x)&&x>0;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const metalBackend=b=>isManagedDarwinMetalAdapter(b)&&b.strictGpu===false&&b.optimization?.mode==='none'&&!b.closedBook&&!b.dualAgenticReference;
export function validateDarwinReviewLimits(limits={}){
 req(integer(limits.maxMemoryBytes)&&integer(limits.minRamBytes)&&limits.minRamBytes>=2*G&&integer(limits.minVramBytes)&&limits.minVramBytes>=768*M,'Exact selected memory ceiling and conservative bridge reserves required');
 return Object.freeze({maxMemoryBytes:limits.maxMemoryBytes,minRamBytes:limits.minRamBytes,minVramBytes:limits.minVramBytes});
}
/** Compare private snapshots from the exact same live process. Dynamic
 * mapping changes fail closed; unrelated/dyld mappings remain outside proof. */
export function equalDarwinReviewMappings(a,b){
 return !!a&&!!b&&a.status==='observed-engine-file-scope-only'&&b.status===a.status&&a.approvedNative===false&&b.approvedNative===false&&a.comparisonEligible===false&&b.comparisonEligible===false&&a.completeNativeAttestation===false&&b.completeNativeAttestation===false&&hex(a.processIdentityDigest)&&a.processIdentityDigest===b.processIdentityDigest&&hex(a.mappingDigest)&&hex(a.engineMappingDigest)&&hex(a.helperSha256)&&hex(a.engineBuildDigest)&&typeof a.runtimeVersion==='string'&&Array.isArray(a.engineFiles)&&a.runtimeVersion===b.runtimeVersion&&a.mappingDigest===b.mappingDigest&&a.engineMappingDigest===b.engineMappingDigest&&a.helperSha256===b.helperSha256&&a.engineBuildDigest===b.engineBuildDigest&&stableHash(a.engineFiles)===stableHash(b.engineFiles);
}
/**
 * Native-only, no injected sampler, clock, watchdog factory, or probe callback.
 * Still not admission: a future source-bound executor must own exact external
 * helper receipt, model, runtime closure and locks. This witness never launches
 * a child or publishes a measurement. Caller cannot supply a guard report.
 */
export function createDarwinReviewWitness({backend,limits,signal}={}){
 req(native(),'Native unprivileged Darwin arm64 required');
 req(backend&&metalBackend(backend)&&backend.child===null&&backend.owner===null,'Fresh actual owned Metal adapter required');
 const selected=validateDarwinReviewLimits(limits);
 let child=null,phase='new',before=null,after=null,loadReceipt=null,helperBuild=null,manifest=null;
 const stop=new AbortController();const combined=AbortSignal.any([stop.signal,...(signal?[signal]:[])]);
 const fail=error=>{phase='failed';stop.abort(error);throw error;};
 const guard=createMemoryWatchdog({kind:'llama.cpp-metal',limits:selected,getChild:()=>backend.child,signal:combined,
  sample:async args=>{
   const [memory,status]=await Promise.all([sampleMemoryTelemetry(args),args.pid?timedTelemetryProbe('runtime-status',()=>ManagedServerBackend.prototype.stats.call(backend),{diagnostic:args.diagnostic}):null]);
   return {...memory,runtimeStatus:status};
  },intervalMs:200,sampleTimeoutMs:1400});
 const assertOwned=()=>{guard.signal.throwIfAborted();req(live(child)&&backend.child===child&&backend.owner===backend&&metalBackend(backend)&&backend.residency==='gpu-reported-full','Exact live owned full reported Metal child changed');};
 const checkpoint=async()=>{assertOwned();req(await guard.check(),'Native independent memory guard refused observation');assertOwned();const status=await ManagedServerBackend.prototype.stats.call(backend);assertOwned();req(status.pid===child.pid&&status.loaded===true&&status.residency==='gpu-reported-full'&&status.engine?.version===backend.engineVersion&&backend.engineVersion===loadReceipt?.engine?.version,'Actual managed runtime identity changed');const r=guard.report();
  req(r.kind==='llama.cpp-metal'&&r.breach===null&&r.killRequested===false&&r.residency==='gpu-reported-full'&&r.swapoutDelta===0&&r.pageoutDelta===0&&r.ceilingBytes===selected.maxMemoryBytes&&r.hostReserveBytes===selected.minRamBytes&&r.sampleIntervalMs===200&&r.sampleTimeoutMs===1400&&r.processSamples>0&&integer(r.devicePeakBytes)&&r.devicePeakBytes<=r.ceilingBytes&&integer(r.minHostAvailableBytes)&&r.minHostAvailableBytes>=r.hostReserveBytes,'Native independent Metal guard checkpoint unavailable');return {samples:r.samples,processSamples:r.processSamples,ceilingBytes:r.ceilingBytes,hostReserveBytes:r.hostReserveBytes};};
 const observe=async()=>{
  await checkpoint();const helper=await resolveDarwinHelperBuildWitness(helperBuild,{signal:guard.signal});assertOwned();
  const p=await inspectManagedDarwinEngineProvenance({backend,load:loadReceipt,...helper,expectedFiles:manifest,signal:guard.signal});
  await checkpoint();const late=await resolveDarwinHelperBuildWitness(helperBuild,{signal:guard.signal});req(sameDarwinHelperLeaseCheckpoints(helper,late),'Review helper lease changed during mapping observation');await checkpoint();assertOwned();return p;
 };
 const witness=Object.freeze({signal:guard.signal,
  async arm(){req(phase==='new'&&backend.child===null&&backend.owner===null,'Fresh review witness required');req(await guard.arm(),'Memory guard refused review');phase='armed';},
  childStarted(c){req(phase==='armed'&&live(c)&&backend.child===c&&!child,'Exact original managed child required');child=c;guard.childStarted(c);phase='loading';},
  async captureReady({load,buildReview,expectedFiles}={}){
   try{req(phase==='loading'&&load?.managed===true&&load.residency==='gpu-reported-full'&&typeof backend.engineVersion==='string'&&load.engine?.version===backend.engineVersion&&load.command?.binary===backend.binary&&buildReview&&Array.isArray(expectedFiles),'Exact managed readiness and pinned helper/manifest required');assertOwned();
   // Bind immutable copies; no later caller substitution of helper or runtime.
   loadReceipt=structuredClone(load);helperBuild=claimDarwinHelperBuildWitness(buildReview);manifest=structuredClone(expectedFiles);
   req(await guard.verifyLoaded(loadReceipt),'Native independent memory guard denied readiness');before=await observe();guard.signal.throwIfAborted();phase='ready';return {status:'ready-mapping-observed',approvedNative:false,comparisonEligible:false};}catch(e){return fail(e);}
  },
  async capturePost(){try{req(phase==='ready','Readiness mapping required before post observation');after=await observe();req(equalDarwinReviewMappings(before,after),'Mapped engine scope changed between ready and post');guard.signal.throwIfAborted();phase='post';return {status:'matching-post-mapping-observed',approvedNative:false,comparisonEligible:false};}catch(e){return fail(e);}},
  async close(){if(phase==='closed')throw Error('Review witness already closed');const was=phase;await guard.close();const report=guard.report();phase='closed';issued.set(witness,{was,before,after,report,aborted:guard.signal.aborted});}
 });
 return witness;
}
/** Only actual issued completed witnesses can produce a private categorical
 * receipt. Cleanup, source, volume, model and workload finalization remain
 * independently required; this cannot classify a benchmark as measured. */
export function summarizeDarwinReviewWitness(witness){
 const x=issued.get(witness);req(x?.was==='post'&&x.aborted===false&&equalDarwinReviewMappings(x.before,x.after)&&x.report?.breach===null&&x.report.killRequested===false,'Exact completed guarded mapping witness unavailable');
 return {schemaVersion:1,status:'owned-guarded-mapping-review-only',approvedNative:false,comparisonEligible:false,completeNativeAttestation:false,launchAuthorized:false,cleanupVerified:false,modelMeasurement:false,engineBuildDigest:x.before.engineBuildDigest,processIdentityDigest:x.before.processIdentityDigest,readyMappingDigest:x.before.mappingDigest,postMappingDigest:x.after.mappingDigest,guardCeilingBytes:x.report.ceilingBytes,guardHostReserveBytes:x.report.hostReserveBytes,processSamples:x.report.processSamples,limitations:['Ready/post engine file roster only; no full runtime closure','No model, workload, durable receipt or cleanup admission']};
}
