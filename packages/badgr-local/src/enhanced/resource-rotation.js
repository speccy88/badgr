// SPDX-License-Identifier: Apache-2.0
// A verified no-child resource deferral is not a measured failure. Short bounded
// rotation gives independent admissible artifacts an opportunity before retry.
import {stableHash} from './store.js';
import {configurationScope,researchArtifactKey} from './config-research.js';
import {hostEngineSafetyKey} from './host-load-ranking.js';
const HOUR=3600000,HEX=/^[a-f0-9]{64}$/;
export function resourceDeferralProof({attempt,key,row,hardware,runtime,settings,scope,now}){
 try{
 const p=row?.payload,d=p?.resourceDeferral,fit=attempt?.configuration?.fit;
 if(!attempt||attempt.status!=='failed'||attempt.resourceDeferred!==true||attempt.workloadScope!==scope||!HEX.test(attempt.sha256??'')||row?.kind!=='plan'||p?.kind!=='scheduled-result'||p.scheduled!==true||p.completed!==false||p.stage!=='memory-stabilization'||p.automationIdentity!==key||p.artifactId!=='sha256:'+attempt.sha256||!attempt.archiveIds?.includes(row.id)||!Array.isArray(p.reportIds)||p.reportIds.length!==0||p.memorySafety!==null||d?.runtimeStarted!==false||!['prelaunch-host-loading-headroom','prelaunch-resource-stabilization'].includes(d.category)||p.stabilization?.status!=='deferred'||!attempt.configuration?.launchConfig||fit?.maxMemoryBytes!==Math.floor(settings.maxMemoryGiB*2**30)||fit.policy!==settings.fitPolicy||settings.ssdMode!=='off')return null;
 const expectedScope=settings.researchMode==='balanced'?configurationScope(scope,{binary:settings.binary,version:hardware.runtimes?.[runtime]?.version,fitPolicy:settings.fitPolicy,configuration:attempt.configuration}):scope;
 if(expectedScope!==attempt.scope||researchArtifactKey(expectedScope,attempt.sha256)!==key||hostEngineSafetyKey(p.hardware,runtime,settings.binary)!==hostEngineSafetyKey(hardware,runtime,settings.binary))return null;
 if(d.category==='prelaunch-host-loading-headroom'&&(p.hostLoading?.cacheBytes!==0||p.hostLoading?.loaderMarginBytes!==settings.cudaLoadMarginMiB*2**20||p.hostLoading?.hostReserveBytes!==fit.hostReserveBytes))return null;
 const at=Date.parse(row.at),finished=Date.parse(attempt.finishedAt);
 if(!Number.isFinite(at)||!Number.isFinite(finished)||Math.abs(finished-at)>10*60000||at>now)return null;
 // At least one full scheduled cycle plus a margin. Never postpone forever;
 // once the bounded window ends this exact configuration ranks normally.
 const cooldownMs=Math.min(48*HOUR,Math.max(.5*HOUR,settings.intervalHours*1.5*HOUR));
 const rotateUntil=at+Math.min(72*HOUR,cooldownMs+Math.max(.5*HOUR,settings.intervalHours*HOUR));
 return {schema:1,category:d.category,archiveId:row.id,artifactSha:attempt.sha256,key,scope:expectedScope,configurationDigest:stableHash(attempt.configuration.launchConfig),safetyKey:stableHash({host:hostEngineSafetyKey(hardware,runtime,settings.binary),maxMemoryBytes:fit.maxMemoryBytes,fitPolicy:fit.policy,hostReserveBytes:fit.hostReserveBytes,loaderMarginMiB:settings.cudaLoadMarginMiB}),at,cooldownUntil:at+cooldownMs,rotateUntil,active:now<at+cooldownMs,measured:false,runtimeStarted:false};
 }catch{return null}
}
export function rotationEvidence(args){
 const proof=resourceDeferralProof(args);
 return proof&&args.now<proof.rotateUntil?proof:null;
}
export function verifiedResourceDeferral({attempt,key,store,...context}){
 if(!Array.isArray(attempt?.archiveIds)||attempt.archiveIds.length>100)return null;
 // The latest exact scheduled lifecycle must be the linked no-child proof.
 // Never prefer a stale older deferral if a subsequent attempt ran or failed.
 try{
  const row=store.findLatestScheduledAutomation(key);
  if(!row||!attempt.archiveIds.includes(row.id))return null;
  return resourceDeferralProof({attempt,key,row,...context});
 }catch{return null;}
}
export function resourceRotationFor({candidate,state,store,hardware,runtime,settings,scope,now,configuration}){
 if(!candidate.sha256||!candidate.acquired?.owned||!configuration?.launchConfig)return null;
 const entries=Object.entries(state.attempts);if(entries.length>10000)return null;
 const expected=stableHash(configuration.launchConfig);
 const candidates=entries.flatMap(([key,a])=>{
  if(a.sha256!==candidate.sha256||a.workloadScope!==scope||a.resourceDeferred!==true||stableHash(a.configuration?.launchConfig??null)!==expected)return [];
  return Array.isArray(a.archiveIds)?a.archiveIds.slice(0,100).flatMap(id=>{try{const x=rotationEvidence({attempt:a,key,row:store.get(id),hardware,runtime,settings,scope,now});return x?[x]:[]}catch{return []}}):[];
 });
 return candidates.sort((a,b)=>b.at-a.at)[0]??null;
}
// Preserve independent deterministic/AI order among alternatives. Rotation is
// a bounded scheduling preference, never an admission override.
export function rankResourceRotation(candidates){
 return candidates.slice().sort((a,b)=>Number(!!a.resourceRotation)-Number(!!b.resourceRotation));
}
