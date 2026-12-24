// SPDX-License-Identifier: Apache-2.0
import {stableHash} from './store.js';
import {quarantineIdleState} from './domain-quarantine-evidence.js';
import {validQuickGuard} from './quick-baseline-proof.js';
import {guardedCompletionProof} from './owned-cache-eviction.js';
const HEX=/^[a-f0-9]{64}$/,requireProof=(v,m)=>{if(!v)throw Error(m);},safeDate=x=>Number.isFinite(Date.parse(x));
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
function matchesDescriptor(v,own,sha){
 const f=v?.files?.[0];
 return v?.source==='huggingface'&&v?.format==='gguf'&&v?.complete===true&&v.gated!==true&&v.private!==true&&/^[a-f0-9]{40}$/.test(v.revision??'')&&v.files?.length===1&&f.sha256===sha&&f.sizeBytes===own.size&&v.weightBytes===own.size&&typeof v.id==='string'&&typeof v.repo==='string'&&typeof f.path==='string';
}
export function ownerWeightReleaseProof({state,store,sha}){
 const own=state.owned?.[sha],v=own?.sourceVariant,artifact='sha256:'+sha;
 requireProof(state.schema===1&&HEX.test(sha)&&own?.sha256===sha&&!own.deletedAt&&!own.cacheEviction&&!own.domainReacquisitionId&&!own.ownerWeightReleaseCompletedId&&Number.isSafeInteger(own.size)&&own.size>0&&safeDate(own.createdAt)&&matchesDescriptor(v,own,sha),'Exact original managed public acquisition unavailable');
 requireProof(quarantineIdleState(state)&&!state.stagedStudy?.active&&!state.coverageCompletion?.active,'Active, pending or uncertain job/coverage hold prevents owner release');
 const attempts=Object.entries(state.attempts??{}).filter(([,a])=>a.sha256===sha);
 requireProof(attempts.length>0&&attempts.length<1000&&attempts.every(([k,a])=>HEX.test(k)&&['completed','failed'].includes(a.status)&&!a.partialPreserved&&!a.pendingVariant),'Target has unknown, active or partial acquisition attempt');
 const index=store.retirementHistoryEvidence(sha);requireProof(index.length<10000&&index.every(x=>typeof x.id==='string'),'Complete bounded target archive unavailable');
 const target=new Map(index.filter(x=>x.target).map(x=>[x.id,store.get(x.id)]));
 requireProof(target.size>0&&target.size<1000&&[...target.values()].every(Boolean),'Exact target archive records unavailable');
 const life=[...target.values()].filter(x=>x.kind==='plan'&&x.payload.kind==='scheduled-result');
 requireProof(life.length>0&&life.length<1000,'Target lifecycle archive missing');
 const byKey=new Map(),records=new Map(target),counts={guardedCompleted:0,failedCleanupConfirmed:0,prelaunchNoChild:0};
 for(const row of life){
  const p=row.payload,k=p.automationIdentity,g=p.memorySafety;
  requireProof(p.artifactId===artifact&&typeof p.scheduleRunId==='string'&&HEX.test(k??'')&&Array.isArray(p.reportIds)&&p.reportIds.length<=100&&new Set(p.reportIds).size===p.reportIds.length,'Malformed target lifecycle');
  const linked=byKey.get(k)??[];linked.push(row);byKey.set(k,linked);
  for(const id of p.reportIds){const r=store.get(id);requireProof(r&&r.payload.artifactId===artifact&&r.payload.scheduleRunId===p.scheduleRunId&&r.payload.automationIdentity===k,'Target lifecycle report linkage unavailable');records.set(id,r);}
  if(p.completed===true){
   const proof=guardedCompletionProof(row,store,{artifactSha:sha,automationIdentity:k,benchmarkMode:p.benchmarkMode??'agent'});
   requireProof(proof&&validQuickGuard(row)&&(g.kind!=='llama.cpp-cuda'||g.peakSwapBytes===0),'Completed lifecycle lacks guarded measured archive');counts.guardedCompleted++;
  }else if(p.completed===false&&p.resourceDeferral?.runtimeStarted===false&&p.reportIds.length===0&&(!g||g.processSamples===0&&!g.killRequested)){
   counts.prelaunchNoChild++;
  }else{
   requireProof(p.completed===false&&typeof p.failure==='string'&&p.failure.length>0&&g?.cleanup?.attempted===true&&g.cleanup.confirmed===true,'Failed runtime cleanup or no-child proof unavailable');counts.failedCleanupConfirmed++;
  }
 }
 for(const [key,a] of attempts){
  requireProof(Array.isArray(a.archiveIds)&&a.archiveIds.length>0&&a.archiveIds.length<=101&&a.archiveIds.every(id=>!!store.get(id)),'Attempt archive unavailable');
  const rows=byKey.get(key)??[];
  requireProof(rows.some(r=>a.archiveIds.includes(r.id)&&r.payload.completed===(a.status==='completed')),'Attempt not linked to exact terminal lifecycle');
  for(const id of a.archiveIds)records.set(id,store.get(id));
 }
 // Original acquisition cycle proves this was downloaded solely by Badgr,
 // not an imported/local alias; exact variant pin and total transfer bytes.
 const cycles=store.list({kind:'plan',payloadKind:'automation-cycle',limit:1000});requireProof(cycles.length<1000,'Bounded acquisition cycle history unavailable');
 const acquisition=[];
 for(const row of cycles){
  const p=row.payload;if(p.kind!=='automation-cycle'||!Array.isArray(p.results)||!safeDate(p.startedAt)||!safeDate(p.finishedAt)||Date.parse(own.createdAt)<Date.parse(p.startedAt)||Date.parse(own.createdAt)>Date.parse(p.finishedAt))continue;
  for(const r of p.results){
   if(r.id!==v.id||r.sha256!=null&&r.sha256!==sha||!Number.isSafeInteger(r.downloadedBytes)||r.downloadedBytes<=0||!Number.isSafeInteger(r.resumedBytes??0)||r.downloadedBytes+(r.resumedBytes??0)!==own.size||r.acquisition?.allowed!==true||r.acquisition.transferBytes!==r.downloadedBytes||!Array.isArray(r.archiveIds)||!r.archiveIds.some(id=>life.some(x=>x.id===id)))continue;
   const catalog=store.get(p.catalogId),matches=catalog?.kind==='catalog'&&Array.isArray(catalog.payload?.variants)?catalog.payload.variants.filter(x=>x.id===v.id&&matchesDescriptor(x,own,sha)&&x.repo===v.repo&&x.revision===v.revision&&x.files[0].path===v.files[0].path):[];
   if(matches.length!==1)continue;
   acquisition.push({cycleId:row.id,catalogId:catalog.id,downloadedBytes:r.downloadedBytes,resumedBytes:r.resumedBytes??0});records.set(row.id,row);records.set(catalog.id,catalog);
  }
 }
 requireProof(acquisition.length===1,'Original exact acquisition cycle/publisher catalog proof unavailable or ambiguous');
 requireProof(records.size<2000,'Target archive proof exceeds bound');
 return {kind:'owner-weight-release-proof-v1',artifactSha:sha,ownedDigest:stableHash(own),bestAtReview:state.best?.sha256===sha,bestDigest:stableHash(state.best??null),acquisition:acquisition[0],attempts:attempts.map(([key,a])=>({key,digest:stableHash(a)})).sort((a,b)=>a.key.localeCompare(b.key)),records:[...records].map(([id,r])=>({id,digest:stableHash(r)})).sort((a,b)=>a.id.localeCompare(b.id)),...counts,rawRecordsPreserved:true,allowAutomaticReacquisition:false};
}
