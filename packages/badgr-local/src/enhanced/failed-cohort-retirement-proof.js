// SPDX-License-Identifier: Apache-2.0
// An operator's explicit retirement of a failed research cohort preserves all
// raw observations. A failed lifecycle never becomes evidence of no trials.
import {stableHash} from './store.js';
import {assessTerminalResearchGroup,configurationScope,researchArtifactKey} from './config-research.js';
import {inspectCompletionOrphan,heldCoverageArtifact} from './coverage-completion-hold.js';
import {quarantineIdleState} from './domain-quarantine-evidence.js';
import {canonicalPathEqual} from './file-identity.js';
const HEX=/^[a-f0-9]{64}$/,requireProof=(v,m)=>{if(!v)throw Error(m);};
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const safeCount=(v,max=100)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const exactArray=(a,max=100)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length;
const linked=(p,l)=>p?.scheduled===true&&p.benchmarkMode==='agent'&&p.artifactId===l.artifactId&&p.scheduleRunId===l.scheduleRunId&&p.automationIdentity===l.automationIdentity&&p.model===l.model&&eq(p.hardware,l.hardware);
const knownFailures=new Set(['telemetry_unavailable','telemetry_stale','host_swap_pressure']);
const knownStages=new Set(['load','performance','quick','domain-scorecard','coverage-resume']);
const flags=['scheduled-promotion','scheduled-domain-promotion','scheduled-coverage-promotion'];
const shaId=sha=>'sha256:'+sha;

export function failedCohortProof({state,store,preview,sha,scopeFor,now=Date.now()}){
 requireProof(HEX.test(sha??'')&&typeof scopeFor==='function','Exact retirement SHA and native scope verifier required');
 const own=state.owned?.[sha],settings=preview?.settings,scope=preview?.scope,runtime=preview?.runtime,h=preview?.hardware;
 requireProof(own?.sha256===sha&&own.cacheEvictionEligible===true&&!own.deletedAt&&!own.cacheEviction&&!own.domainReacquisitionId&&!own.failedCohortRetirementCompletedId&&own.sourceVariant?.source==='huggingface'&&!own.sourceVariant.gated&&!own.sourceVariant.private&&own.sourceVariant.complete===true&&own.sourceVariant.format==='gguf'&&own.sourceVariant.files?.length===1&&own.sourceVariant.files[0].sha256===sha&&own.sourceVariant.files[0].sizeBytes===own.size&&own.sourceVariant.weightBytes===own.size&&/^[a-f0-9]{40}$/.test(own.sourceVariant.revision),'Exact ordinary sole-owner pinned cache unavailable');
 requireProof(quarantineIdleState(state)&&state.best?.sha256!==sha&&state.stagedStudy?.active?.sha256!==sha&&!heldCoverageArtifact(state,sha)&&['none','active'].includes(inspectCompletionOrphan(state,store).status),'Best/active/ambiguous hold protected');
 requireProof(!Object.entries(state.owned).some(([id,o])=>id!==sha&&!o.deletedAt&&(canonicalPathEqual(o.file,own.file)||o.dev===own.dev&&o.ino===own.ino)),'Ambiguous owned path or inode');
 requireProof(settings?.researchMode==='balanced'&&settings.researchKnobs==='all'&&settings.ssdMode==='off'&&settings.benchmarkMode==='agent'&&runtime==='llama.cpp-cuda'&&h?.platform==='linux'&&HEX.test(scope??'')&&scopeFor(h)===scope&&typeof h.runtimes?.[runtime]?.version==='string','Exact native balanced research scope unavailable');
 const candidates=preview.candidates.filter(c=>!c.installed&&c.sha256===sha&&c.acquired?.owned===true);
 requireProof(candidates.length===1,'Exact unique owned native plan unavailable');
 const c=candidates[0],cfgs=c.configurations;
 requireProof(c.configurationPlanVerified===true&&!c.acquired.backoff&&!c.acquired.resumeBytes&&Array.isArray(cfgs)&&cfgs.length===settings.maxResearchConfigs&&cfgs.length>=1&&cfgs.length<=12&&new Set(cfgs.map(x=>x.id)).size===cfgs.length&&cfgs.every(x=>x.eligible===true&&x.fit?.allowed===true&&!x.studyKind),'Exact supported native configuration roster unavailable');
 const terminal=assessTerminalResearchGroup({configurations:cfgs,planVerified:true,baseScope:scope,artifactSha:sha,settings:{...settings,retention:'delete-after-test'},hardware:h,runtime,attempts:state.attempts,store,now,allowTerminalFailures:true,ownedDescriptor:own.sourceVariant});
 requireProof(terminal.terminal===true&&terminal.guardedCompleted===0&&terminal.reason==='all-supported-configurations-terminal-no-score'&&terminal.configurations.length===cfgs.length&&terminal.configurations.every(x=>x.status==='terminal-failure'),'Cohort has pending/unknown/guarded or nonterminal configurations');
 const entries=Object.entries(state.attempts??{}).filter(([,a])=>a.sha256===sha);
 requireProof(entries.length<=100&&terminal.supersededTransfers.length===0&&entries.length===cfgs.length,'Unexpected separate configuration, pending or historical attempt');
 const lives=new Map(),attemptProofs=[];
 for(const cfg of cfgs){
  const configScope=configurationScope(scope,{binary:settings.binary,version:h.runtimes[runtime].version,fitPolicy:settings.fitPolicy,configuration:cfg}),key=researchArtifactKey(configScope,sha),a=state.attempts[key];
  requireProof(a?.status==='failed'&&a.scope===configScope&&a.workloadScope===scope&&eq(a.configuration.launchConfig,cfg.launchConfig)&&!a.pendingVariant&&!a.partialPreserved&&!a.resourceDeferred&&!a.heldout?.comparable&&(!a.retryAt||Number.isFinite(Date.parse(a.retryAt))&&Date.parse(a.retryAt)<=now)&&safeCount(a.attempt,2)&&a.attempt>0,'Exact failed attempt or pending retry unverified');
  const all=store.listScheduledAutomation(key);
  requireProof(all.length===a.attempt&&all.length<=2&&exactArray(all.map(r=>r.id))&&a.archiveIds?.includes(all[0]?.id)&&store.findLatestScheduledAutomation(key)?.id===all[0]?.id,'Exact attempt history count/link unavailable');
  for(const row of all){
   const l=row.payload,g=l?.memorySafety;
   requireProof(row.kind==='plan'&&l.kind==='scheduled-result'&&l.scheduled===true&&l.completed===false&&l.benchmarkMode==='agent'&&l.artifactId===shaId(sha)&&l.automationIdentity===key&&l.runId===l.scheduleRunId&&scopeFor(l.hardware)===scope&&store.findCoverageLifecycle(l.scheduleRunId)?.id===row.id&&knownStages.has(l.stage)&&(l.failure===null||typeof l.failure==='string'&&l.failure.length>0)&&exactArray(l.reportIds)&&g?.kind===runtime&&g.cleanup?.attempted===true&&g.cleanup.confirmed===true&&g.killRequested===true&&g.killAccepted===true&&g.peakSwapBytes===0&&safeCount(g.processSamples,100000)&&g.processSamples>0&&g.ceilingBytes===Math.floor(settings.maxMemoryGiB*2**30)&&knownFailures.has(g.breach?.code),'Failed guarded lifecycle identity/cleanup unavailable');
   requireProof((l.stage==='load'&&l.reportIds.length===0)||(g.residency==='gpu-reported-full'&&g.strictCudaEvidence?.state==='verified'),'Unexpected partial observation outside verified residency');
   requireProof(!lives.has(l.scheduleRunId),'Duplicate lifecycle schedule');lives.set(l.scheduleRunId,row);
  }
  attemptProofs.push({key,configurationId:cfg.id,configurationScope:configScope,launchConfig:cfg.launchConfig,attemptDigest:stableHash(a),lifecycles:all.map(r=>({id:r.id,digest:stableHash(r),stage:r.payload.stage,guardCategory:r.payload.memorySafety.breach.code}))});
 }
 // All artifact target records must either be linked to one failed schedule
 // or be a narrowly allowed non-observation. Any independent finalized row,
 // unknown trial, study, or actual guarded report blocks retirement.
 const index=store.retirementHistoryEvidence(sha);
 requireProof(Array.isArray(index)&&index.length<9998,'Complete bounded archive plus retirement records unavailable');
 const rows=index.filter(r=>r.target||r.finalization).map(r=>{const row=store.get(r.id);requireProof(row,'Selected archive row unavailable');return row;});
 const selected=rows.filter(r=>r.payload?.artifactId===shaId(sha)||r.payload?.artifactSha===sha||r.payload?.manifest?.artifactSha256===sha||r.payload?.execution?.artifactSha256===sha);
 const byId=new Map(selected.map(r=>[r.id,r]));
 const linkedReports=new Map(),batchRefs=new Map(),unavailable=new Set(),evidence=[];
 for(const life of lives.values())for(const id of life.payload.reportIds){
  const r=byId.get(id),p=r?.payload;
  requireProof(r&&linked(p,life.payload)&&!linkedReports.has(id),'Failed lifecycle report missing or ambiguous');
  requireProof((r.kind==='performance'&&p.kind==='run'&&p.comparable!==true)||(r.kind==='agent'&&p.kind==='run'&&['quick','domain-scorecard-v1'].includes(p.level))||(r.kind==='plan'&&(p.kind==='coverage-batch'||flags.includes(p.kind))),'Independent or unknown scored report protected');
  if(r.kind==='agent'&&p.level==='domain-scorecard-v1')requireProof(p.domainScorecard?.protocol==='domain-scorecard-v1'&&p.domainScorecard.scope==='dedicated'&&p.domainScorecard.complete===false&&safeCount(p.summary?.measured,27)&&p.summary.measured<27,'Direct domain observation is not incomplete');
  if(p.kind==='coverage-batch'){
   requireProof(p.status==='partial'&&HEX.test(p.cohortId??'')&&stableHash(p.manifest)===p.cohortId&&p.manifest?.artifactSha256===sha&&p.manifest.protocol==='coverage-resume-v1'&&p.manifest.fixtureProtocol==='domain-scorecard-v1'&&p.coverageReport?.complete===false&&p.coverageReport.expected===27&&p.coverageReport.measured===p.newMeasured&&p.priorMeasured===0&&safeCount(p.newMeasured)&&p.newMeasured>0&&Array.isArray(p.trialRefs)&&p.trialRefs.length===p.newMeasured&&store.listCoverageFinalizations(p.cohortId).length===0,'Coverage batch is not purely unfinalized failed partial evidence');
   for(const ref of p.trialRefs){requireProof(ref&&typeof ref.trialId==='string'&&typeof ref.caseId==='string'&&HEX.test(ref.caseFingerprint??'')&&!batchRefs.has(ref.trialId),'Ambiguous partial trial ref');batchRefs.set(ref.trialId,{ref,batch:r,life});}
  }
  linkedReports.set(id,{r,life});
 }
 for(const row of rows){
  const p=row.payload;
  if(p.kind==='coverage-finalization'||p.kind==='practical-followup-finalization'){
   const b=store.get(p.batchId??p.runId);requireProof(b&&!byId.has(b.id)&&!byId.has(row.id),'Independent finalized target or ambiguous linkage protected');
  }
 }
 for(const row of selected){
  const p=row.payload,l=lives.get(p.scheduleRunId);
  if(p.kind==='scheduled-result'){requireProof(l?.id===row.id,'Unrecognized separate lifecycle');}
  else if(linkedReports.has(row.id)){}
  else if(p.kind==='coverage-trial'){
   const b=batchRefs.get(row.id);requireProof(b&&l===b.life&&linked(p,l.payload)&&p.cohortId===b.batch.payload.cohortId&&p.fixtureProtocol===b.batch.payload.manifest.fixtureProtocol&&p.trial?.id===b.ref.caseId,'Unlinked independent coverage trial protected');
  }else if(p.kind==='coverage-finalization-unavailable'){
   const b=linkedReports.get(p.batchId);requireProof(b?.r.payload.kind==='coverage-batch'&&l===b.life&&linked(p,l.payload)&&p.lifecycleId===l.id&&!unavailable.has(p.batchId)&&['source-or-guard-proof-unavailable','chain-proof-unavailable'].includes(p.reason),'Missing/ambiguous finalization-unavailable evidence');unavailable.add(p.batchId);
  }else if(p.kind==='trial'&&['agent','performance'].includes(row.kind)){
   const linkedRun=[...linkedReports.values()].filter(x=>x.life===l&&x.r.kind===row.kind&&x.r.payload.kind==='run'&&x.r.payload.runId===p.runId&&(row.kind==='performance'||x.r.payload.level===p.level));
   requireProof(l&&linked(p,l.payload)&&linkedRun.length===1,'Unlinked or ambiguous raw observation protected');
  }else requireProof(false,'Unknown independent artifact archive protected: '+String(p.kind).slice(0,64));
  evidence.push({id:row.id,digest:stableHash(row),kind:p.kind});
 }
 for(const [id,x] of linkedReports)if(x.r.payload.kind==='coverage-batch')requireProof(unavailable.has(id),'Explicit failed finalization receipt unavailable');
 for(const id of batchRefs.keys())requireProof(byId.has(id),'Referenced partial trial unavailable');
 requireProof(evidence.length>0&&evidence.length<1000,'Bounded exact artifact evidence unavailable');
 return {schema:1,kind:'failed-cohort-retirement-proof-v1',artifactSha:sha,scope,ownedDigest:stableHash(own),attempts:attemptProofs.sort((a,b)=>a.key.localeCompare(b.key)),supersededTransfers:terminal.supersededTransfers,records:evidence.sort((a,b)=>a.id.localeCompare(b.id)),rawRecordsPreserved:true,guardedMeasurementCount:0,partialCoverageTrialCount:batchRefs.size,directDomainMeasuredCount:[...linkedReports.values()].filter(x=>x.r.payload.level==='domain-scorecard-v1').reduce((n,x)=>n+x.r.payload.summary.measured,0),measured:false,allowRetry:false};
}
