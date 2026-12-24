// SPDX-License-Identifier: Apache-2.0
// Source-only admission planner for a future opt-in domain reacquisition lane.
// No network acquisition, scheduler invocation, cache mutation or publication.
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {stableHash,boundedDomainHistory} from './store.js';
import {ownerWeightReleaseBlocks} from './owner-weight-release-journal.js';
import {failedCohortRetirementBlocks} from './failed-cohort-retirement-journal.js';
import {validRetainedQuarantine,validRetiredQuarantine} from './domain-quarantine-evidence.js';
import {guardedDomainBaseline,verifyDomainBackfillLink} from './domain-backfill.js';
import {hardwareProfile} from './coverage-resume.js';
import {validSourceProof,verifyFinalizationChain} from './coverage-finalization.js';
import {downloadHfGguf} from './hf-download.js';
import {acquisitionCheck} from './acquisition-policy.js';
import {canonicalPathEqual,exactStat,sameFullMetadata,metadataIdentity} from './file-identity.js';
const HEX=/^[a-f0-9]{64}$/,REV=/^[a-f0-9]{40}$/,GIB=2**30,MIB=2**20;
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const noDomainHistory=(rows,sha,protocol)=>!rows.some(r=>r.payload?.artifactId==='sha256:'+sha&&(r.payload.level===protocol||r.payload.fixtureProtocol===protocol||r.payload.manifest?.fixtureProtocol===protocol||r.payload.domainBackfill?.fixtureProtocol===protocol||r.payload.kind==='domain-reacquisition-intent-v1'&&r.payload.fixtureProtocol===protocol));
const noop=reason=>({status:'deferred',reason,measured:false,runtimeStarted:false,plan:null});
function descriptor(v){
 const f=v?.files?.[0];
 if(v?.source!=='huggingface'||v.gated===true||v.private===true||v.installed===true||v.format!=='gguf'||v.complete!==true||v.files?.length!==1||!REV.test(v.revision??'')||!HEX.test(f?.sha256??'')||!Number.isSafeInteger(v.weightBytes)||v.weightBytes<4||f.sizeBytes!==v.weightBytes||typeof v.repo!=='string'||typeof f.path!=='string')throw Error('Exact public publisher descriptor unavailable');
 return {repo:v.repo,revision:v.revision,filename:f.path,sizeBytes:f.sizeBytes,sha256:f.sha256};
}
function launchConfig(cfg,runtime,p){
 return {...cfg.launchConfig,contextTokens:p.contextTokens,...(p.fitPolicy==='maximum-capacity'?{gpuLayers:runtime==='llama.cpp-cpu'?0:10000,microbatchSize:cfg.launchConfig.microbatchSize??512,cacheTypeK:cfg.launchConfig.cacheTypeK??'f16',cacheTypeV:cfg.launchConfig.cacheTypeV??'f16'}:{})};
}
// Dry-run canonical path calculation only. Prove absence of destination, any
// partial in that exact artifact directory, download lock and symlink ancestry.
export async function proveDomainArtifactAbsent({managed,owned,descriptor:d,maxDownloadBytes,minDiskBytes,maxTransferBytes}){
 if(process.platform==='win32'||typeof process.getuid!=='function')throw Error('Private UID directory evidence unavailable');
 const privateDir=st=>st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o022)===0;
 // Prove the root itself before even calculating an absent descendant. Never
 // let an early ENOENT skip privacy checks on an existing writable ancestor.
 const managedStat=await fs.lstat(managed);
 if(!privateDir(managedStat))throw Error('Nonprivate managed root');
 const root=await fs.realpath(managed);
 if(!privateDir(await fs.lstat(root))||!canonicalPathEqual(await fs.realpath(root),root))throw Error('Noncanonical private managed root');
 const p=await downloadHfGguf({...d,destinationRoot:root,maxDownloadBytes,maxTransferBytes,minDiskBytes,resume:false,dryRun:true});
 const relative=path.relative(root,path.dirname(p.output));
 if(!canonicalPathEqual(owned.file,p.output)||!relative||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw Error('Prior owned path differs from canonical publisher path');
 let current=root;const parts=relative.split(path.sep);
 for(const segment of parts){current=path.join(current,segment);let stat;
  try{stat=await fs.lstat(current)}catch(e){if(e.code==='ENOENT')return {status:'verified-absent',output:p.output,freeBytes:p.availableBytes};throw e;}
  if(!privateDir(stat)||!canonicalPathEqual(await fs.realpath(current),current))throw Error('Nonprivate or noncanonical artifact directory');
 }
 // Reject every file in the artifact directory, not just our expected suffix.
 // An unfamiliar file could be a prior interrupted transfer or user material.
 if((await fs.readdir(current)).length)throw Error('Artifact directory not empty; no fresh reacquisition');
 return {status:'verified-absent',output:p.output,freeBytes:p.availableBytes};
}
/** Return at most one reviewed plan, never acquisition authority. A future
 * executor needs both active private locks, durable intent, fresh independent
 * preflight, fresh absence/space verification and exact lifecycle settlement. */
export async function planDomainReacquisition({settings:p,state,store,candidates,scope,hardware,runtime,sourceProof,configurations,managed,freeBytes,pending,remainingTransferBytes,remainingMs,remainingCandidates,retainedChoice=null,operationalHeadroomBytes=0,now=Date.now(),proveAbsent=proveDomainArtifactAbsent}){
 if(p.domainBackfillReacquire!==true||p.domainBackfill!==true||p.domainResume!==true||p.domainStudyPolicy!=='all-completed'||p.domainStudy!==true||p.benchmarkMode!=='agent'||p.ssdMode!=='off'||p.allowDownloads!==true||p.localOnly||!HEX.test(scope??'')||!validSourceProof(sourceProof))return noop('explicit-domain-reacquisition-opt-in-required');
 if(retainedChoice)return noop('retained-domain-work-preferred');
 if(!Number.isInteger(remainingCandidates)||remainingCandidates<1||!Number.isSafeInteger(remainingTransferBytes)||remainingTransferBytes<4||!Number.isFinite(remainingMs)||remainingMs<60000||remainingMs>12*3600000||!Number.isSafeInteger(freeBytes)||!(pending instanceof Map))return noop('cycle-budget-unavailable');
 // Unknown or unfinished transfer records block the entire lane; no replay even
 // after a process crash. Ordinary acquisition must also consult this ledger.
 const ledger=state.domainReacquisitions??{},priorBlocks=domainReacquisitionBlocks(state,store);
 if(priorBlocks.unknown||priorBlocks.globalUnsettled||Object.keys(ledger).length>=1000||Object.values(ledger).some(x=>['reserved','acquiring','acquired','unresolved'].includes(x.phase)))return noop('unresolved-or-bounded-reacquisition-ledger');
 const attempts=Object.entries(state.attempts??{}),rows=boundedDomainHistory(store);
 if(attempts.length>10000||rows.length>=10000||candidates.length>2000)return noop('complete-bounded-history-unavailable');
 const protocol=p.domainTier==='professional'?'professional-work-v1':'domain-scorecard-v1',width=p.domainTier==='professional'?8:9,plans=[];
 for(const [key,a] of attempts)try{
  if(a.status!=='completed'||a.workloadScope!==scope||!HEX.test(a.sha256??'')||a.configuration?.studyKind||!Array.isArray(a.archiveIds)||a.archiveIds.length>100||!noDomainHistory(rows,a.sha256,protocol))continue;
  const sha=a.sha256,own=state.owned?.[sha];
  if(priorBlocks.blocked.has(sha)||state.stagedStudy?.active?.sha256===sha||!own?.deletedAt||own.sha256!==sha||!Number.isFinite(Date.parse(own.deletedAt))||['intent','uncertain'].includes(own.cacheEviction?.phase)||attempts.some(([_,other])=>other.sha256===sha&&['running','acquiring','failed'].includes(other.status))||Object.values(ledger).some(r=>r.artifactSha===sha&&r.fixtureProtocol===protocol)||Object.values(state.coverageReuse??{}).some(r=>r.artifactSha===sha&&r.backfillProtocol===protocol))continue;
  const oldDescriptor=descriptor(own.sourceVariant);
  if(own.cacheEviction){const e=store.get(own.cacheEviction.completedId),intent=store.get(own.cacheEviction.intentId),i=intent?.payload;if(own.cacheEviction.phase!=='completed'||e?.payload?.kind!=='owned-cache-eviction-completed'||e.payload.status!=='path-absent-verified'||e.payload.artifactId!=='sha256:'+sha||e.payload.intentId!==intent?.id||i?.kind!=='owned-cache-eviction-intent'||i.artifactId!=='sha256:'+sha||i.publisherShaVerified!==true||i.category!==own.cacheEviction.category||i.repo!==oldDescriptor.repo||i.revision!==oldDescriptor.revision||i.filename!==oldDescriptor.filename||i.bytes!==oldDescriptor.sizeBytes)continue;}
  const life=store.findCompletedAutomation(key);
  if(!life||!a.archiveIds.includes(life.id))continue;
  const {execution:m,quick}=guardedDomainBaseline(store,life.id);
  if(m.artifactSha256!==sha||m.adapter.kind!==runtime||m.budget.context!==p.contextTokens||life.payload.memorySafety.ceilingBytes!==Math.floor(p.maxMemoryGiB*GIB)||!eq(m.hardware,hardwareProfile(hardware,runtime)))continue;
  const candidate=candidates.find(c=>c.sha256===sha&&!c.installed&&(!c.acquired?.owned&&!c.acquired?.resumeBytes&&!c.acquired?.backoff)&&c.fit?.allowed===true&&c.hostLoading?.allowed===true&&!c.resourceRotation?.active&&c.modelRole?.standaloneEligible!==false&&(c.eligible||['Already tested for this hardware/runtime/benchmark identity','No untested compatible configuration available in bounded research mode','Historical domain-only candidate (ordinary acquisition prohibited)'].includes(c.reason)));
  if(!candidate||!eq(descriptor(candidate.variant),oldDescriptor)||own.size!==oldDescriptor.sizeBytes||candidate.bytes!==oldDescriptor.sizeBytes||candidate.bytes>Math.floor(Math.min(p.maxModelGiB,p.maxDownloadGiB)*GIB)||candidate.bytes>remainingTransferBytes||['gguf-resumable-prefix','gguf-owned-header'].includes(candidate.variant.shape?.metadataSource))continue;
  const d=oldDescriptor;
  // The historical config must still be among supported and safe native plans,
  // rather than blindly using fit evidence for some other launch configuration.
  const cfg=configurations(candidate).find(c=>c.eligible===true&&c.fit?.allowed===true&&c.fit.policy===p.fitPolicy&&c.fit.maxMemoryBytes===Math.floor(p.maxMemoryGiB*GIB)&&eq(c.launchConfig,a.configuration?.launchConfig)&&eq(launchConfig(c,runtime,p),m.launchConfig));
  if(!cfg)continue;
  const disk=acquisitionCheck({candidate,freeBytes,pending,maxPendingDownloads:p.maxPendingDownloads,owned:false,prefixBytes:0,operationalHeadroomBytes});
  if(!disk.allowed||disk.transferBytes!==d.sizeBytes)continue;
  const domainMs=Math.min(p.domainMinutes*60000,p.maxJobMinutes?p.maxJobMinutes*60000:Infinity),requiredDomainMs=width*Math.max(30000,m.budget.timeoutMs)+60000;
  // Conservative planning allowance, not measured link throughput. The future
  // downloader must still have an independent timeout before the domain job.
  const transferAllowanceMs=Math.ceil(d.sizeBytes/(2*MIB)*1000)+30000;
  if(domainMs<requiredDomainMs||transferAllowanceMs>6*3600000||remainingMs<requiredDomainMs+transferAllowanceMs)continue;
  const absence=await proveAbsent({managed,owned:own,descriptor:d,maxDownloadBytes:Math.floor(p.maxDownloadGiB*GIB),maxTransferBytes:remainingTransferBytes,minDiskBytes:disk.diskReserveBytes});
  if(absence?.status!=='verified-absent'||!canonicalPathEqual(absence.output,own.file)||!Number.isSafeInteger(absence.freeBytes)||absence.freeBytes<d.sizeBytes+disk.diskReserveBytes)continue;
  const retention=p.retention==='keep-all'||p.retention==='keep-best'&&state.best?.sha256===sha?'retain-under-current-policy':'finalized-domain-success-requires-existing-owned-retention-cleanup';
  if(retention!=='retain-under-current-policy'&&p.ownedCachePolicy!=='evict-reacquirable')continue;
  if(!['keep-all','keep-best','delete-after-test'].includes(p.retention))continue;
  const id=stableHash({protocol:'domain-reacquisition-v1',sha,revision:d.revision,fixtureProtocol:protocol,baseline:life.id,scope,launch:m.launchConfig});
  const summary=quick.payload.summary;
  plans.push({schema:1,kind:'domain-reacquisition-plan-v1',id,artifactSha:sha,fixtureProtocol:protocol,descriptor:d,expectedOutput:absence.output,priorOwnedDigest:stableHash(own),baselineKey:key,baselineLifecycleId:life.id,baselineLifecycleDigest:stableHash(life),baselineQuickDigest:stableHash(quick),backfill:{kind:'retained-domain-backfill-v1',baselineLifecycleId:life.id,baselineQuickDigest:stableHash(quick),baselineLifecycleDigest:stableHash(life),revision:d.revision,newRunnerSourceDigest:stableHash(sourceProof),fixtureProtocol:protocol},hardware:m.hardware,scope,launchConfig:m.launchConfig,budget:m.budget,diskReserveBytes:disk.diskReserveBytes,transferBytes:d.sizeBytes,transferAllowanceMs,requiredDomainMs,domainBudgetMs:Math.min(domainMs,remainingMs-transferAllowanceMs),expiresAt:now+remainingMs,retention,priorQuality:Number.isFinite(summary.strictSuccessRate)&&summary.strictSuccessRate>=0&&summary.strictSuccessRate<=1?summary.strictSuccessRate:null,priorThroughput:Number.isFinite(summary.correctTasksPerMinute)&&summary.correctTasksPerMinute>=0?summary.correctTasksPerMinute:null,measured:false,runtimeStarted:false});
 }catch{/* Malformed or unverifiable history is not an admissible plan. */}
 plans.sort((a,b)=>(b.priorQuality??-1)-(a.priorQuality??-1)||(b.priorThroughput??-1)-(a.priorThroughput??-1)||a.transferBytes-b.transferBytes||a.id.localeCompare(b.id));
 return plans.length?{status:'reviewable-plan',reason:'independently-admitted-historical-missing-domain',plan:plans[0],eligiblePlans:plans.length,measured:false,runtimeStarted:false}:noop('no-exact-safe-unmeasured-historical-artifact');
}

/** Prepare immutable intent + ledger entry, no writes. Future executor must
 * atomically persist both under verified automation/schedule lock ownership
 * (archive intent first, fail closed on interruption), then re-plan before I/O.
 * This contract deliberately provides no downloader/runner invocation. */
export function prepareReacquisitionIntent({plan,state,store,now=Date.now()}){
 const sha=plan?.artifactSha,ledger=state.domainReacquisitions??{},old=state.owned?.[sha],priorBlocks=domainReacquisitionBlocks(state,store);
 if(priorBlocks.unknown||priorBlocks.globalUnsettled||priorBlocks.blocked.has(sha)||plan?.kind!=='domain-reacquisition-plan-v1'||!HEX.test(plan.id??'')||!HEX.test(sha??'')||plan.measured!==false||plan.runtimeStarted!==false||plan.descriptor?.sha256!==sha||!Number.isFinite(plan.expiresAt)||plan.expiresAt<=now||!old?.deletedAt||stableHash(old)!==plan.priorOwnedDigest||Object.keys(ledger).length>=1000||ledger[plan.id]||Object.values(ledger).some(x=>['reserved','acquiring','acquired','unresolved'].includes(x.phase)||x.artifactSha===sha&&x.fixtureProtocol===plan.fixtureProtocol))throw Error('Exact unused reacquisition intent unavailable');
 const prior=store.get(plan.baselineLifecycleId),q=prior?.payload?.reportIds?.map(id=>store.get(id)).find(r=>r?.payload?.level==='quick'&&r.payload.kind==='run'),a=state.attempts?.[plan.baselineKey],rows=boundedDomainHistory(store);
 if(!prior||!q||stableHash(prior)!==plan.baselineLifecycleDigest||stableHash(q)!==plan.baselineQuickDigest||a?.status!=='completed'||a.sha256!==sha||!a.archiveIds?.includes(prior.id)||rows.length>=10000||!noDomainHistory(rows,sha,plan.fixtureProtocol)||Object.values(state.coverageReuse??{}).some(r=>r.artifactSha===sha&&r.backfillProtocol===plan.fixtureProtocol))throw Error('Historical proof or missing-domain evidence changed');
 const payload={kind:'domain-reacquisition-intent-v1',planId:plan.id,artifactId:'sha256:'+sha,descriptor:plan.descriptor,planDigest:stableHash(plan),priorOwnedDigest:plan.priorOwnedDigest,baselineLifecycleId:plan.baselineLifecycleId,fixtureProtocol:plan.fixtureProtocol,expiresAt:plan.expiresAt,measured:false,runtimeStarted:false};
 const entry={schema:1,phase:'reserved',planId:plan.id,artifactSha:sha,fixtureProtocol:plan.fixtureProtocol,planDigest:payload.planDigest,intentDigest:stableHash(payload),createdAt:now,expiresAt:plan.expiresAt,measured:false,runtimeStarted:false};
 return {payload,entry};
}
/** Exact immutable intent must exist before authorizing an adapter call. The
 * caller must supply fresh re-planned admission and prove both live locks;
 * returned data is a bounded adapter contract, not actual authorization. */
export function reacquisitionTransferContract({plan,entry,intent,now=Date.now()}){
 const p=intent?.payload;
 if(entry?.phase!=='reserved'||entry.planId!==plan?.id||entry.planDigest!==stableHash(plan)||intent?.kind!=='plan'||p?.kind!=='domain-reacquisition-intent-v1'||p.planDigest!==entry.planDigest||p.artifactId!=='sha256:'+entry.artifactSha||p.measured!==false||p.runtimeStarted!==false||p.expiresAt!==entry.expiresAt||entry.expiresAt-now<plan.transferAllowanceMs+plan.requiredDomainMs||stableHash(p)!==entry.intentDigest||!eq(p.descriptor,plan.descriptor))throw Error('Durable exact reacquisition intent unavailable');
 return {entry:{...entry,phase:'acquiring',intentId:intent.id,startedAt:now},download:{...plan.descriptor,maxDownloadBytes:plan.transferBytes,maxTransferBytes:plan.transferBytes,minDiskBytes:plan.diskReserveBytes,timeoutMs:Math.min(plan.transferAllowanceMs,entry.expiresAt-now),resume:false,enabled:true,dryRun:false},expectedOutput:plan.expectedOutput};
}
/** Independent fingerprint/canonical file proof from a future owned downloader.
 * This never reinterprets a reused or resumed prior file as new ownership. */
export function validateReacquisitionTransfer({plan,entry,download,fileProof,now=Date.now()}){
 const d=plan?.descriptor;
 if(entry?.phase!=='acquiring'||entry.planId!==plan?.id||entry.planDigest!==stableHash(plan)||entry.expiresAt<=now||!entry.intentId||download?.sourceChecksumVerified!==true||download.reused!==false||download.resumedBytes!==0||download.downloadedBytes!==d?.sizeBytes||download.calculatedSha256!==d.sha256||!canonicalPathEqual(download.output,plan.expectedOutput)||fileProof?.sha256!==d.sha256||fileProof.size!==d.sizeBytes||fileProof.regular!==true||fileProof.symlink!==false||fileProof.singleLink!==true||!canonicalPathEqual(fileProof.path,plan.expectedOutput))throw Error('Reacquired bytes or ownership not independently verified');
 return {...entry,phase:'acquired',acquiredAt:now,fileProofDigest:stableHash(fileProof),measured:false,runtimeStarted:false};
}
export function unresolvedReacquisition(entry,reason,now=Date.now()){
 if(!entry||!['reserved','acquiring','acquired'].includes(entry.phase)||typeof reason!=='string'||!reason||reason.length>200)throw Error('Invalid unresolved reacquisition transition');
 return {...entry,phase:'unresolved',finishedAt:now,reason,measured:null,runtimeStarted:null};
}

// Always applied, even if the opt-in is later disabled: an interrupted intent
// must never be mistaken for a normal local model or reusable partial.
export function domainReacquisitionBlocks(state,store){
 const ledger=state.domainReacquisitions??{},failedRetire=failedCohortRetirementBlocks(state,store),ownerRelease=ownerWeightReleaseBlocks(state,store),blocked=new Set([...failedRetire.blocked,...ownerRelease.blocked]);
 const validComplete=r=>{try{
  if(r.phase!=='completed'||!r.settlementId)return false;
  const settled=store.get(r.settlementId)?.payload,life=store.get(r.lifecycleId),batch=store.get(settled?.batchId);
  if(settled?.kind!=='domain-reacquisition-settled'||settled.planId!==r.planId||settled.intentId!==r.intentId||settled.artifactId!=='sha256:'+r.artifactSha||settled.lifecycleId!==r.lifecycleId||settled.lifecycleDigest!==stableHash(life)||settled.batchDigest!==stableHash(batch)||!life.payload.reportIds.includes(batch.id)||batch.payload.newMeasured!==r.domainMeasured||r.domainMeasured<1||settled.retained!==r.retained)return false;
  if(!verifyDomainBackfillLink(store,batch.payload.domainBackfill,batch.payload.manifest))return false;
  const history=verifyFinalizationChain(store,batch.payload.cohortId);
  if(!history.ordered.some(f=>f.payload.batchId===batch.id&&f.payload.lifecycleId===life.id))return false;
  if(!r.retained){const cleanup=store.get(settled.retentionCompletedId)?.payload;if(cleanup?.kind!=='domain-reacquisition-retention-completed'||cleanup.planId!==r.planId||cleanup.artifactId!==settled.artifactId||cleanup.status!=='path-absent-verified')return false;}
  return true;
 }catch{return false}};
 const completed=new Set(Object.values(ledger).filter(validComplete).map(r=>r.planId));
 const quarantined=new Set(Object.values(ledger).filter(r=>validRetainedQuarantine(state,store,r)||validRetiredQuarantine(state,store,r)).map(r=>r.planId));
 let globalUnsettled=false,retirementUnsettled=failedRetire.unsettled||ownerRelease.unsettled||Object.values(ledger).some(r=>r.phase==='quarantine-retirement-intent'||r.phase==='quarantined-retired'&&!quarantined.has(r.planId));
 for(const r of Object.values(ledger))if(!completed.has(r.planId)){blocked.add(r.artifactSha);if(!quarantined.has(r.planId))globalUnsettled=true;}
 const rows=store.list({kind:'plan',payloadKind:'domain-reacquisition-intent-v1',limit:1001});
 if(rows.length>1000)return {blocked,unknown:true,retirementUnsettled};
 for(const r of rows){const p=r.payload;if(p?.kind!=='domain-reacquisition-intent-v1')continue;const sha=p.artifactId?.slice(7),entry=ledger[p.planId];if(!HEX.test(sha??''))return {blocked,unknown:true,retirementUnsettled};if(!entry||entry.intentId!==r.id||!completed.has(entry.planId)){blocked.add(sha);if(!entry||entry.intentId!==r.id||!quarantined.has(entry.planId))globalUnsettled=true;}}
 // An interrupted retirement intent must block even if the ledger write
 // never happened. Only one exact finalized retirement per plan is valid.
 const retirementRows=store.list({kind:'plan',payloadKind:'domain-quarantine-retirement-intent-v1',limit:1001});
 if(retirementRows.length>1000)return {blocked,unknown:true,globalUnsettled:true,retirementUnsettled:true};
 const seenRetirement=new Set();
 for(const row of retirementRows){const p=row.payload;if(p?.kind!=='domain-quarantine-retirement-intent-v1')continue;const sha=p.artifactId?.slice(7),entry=ledger[p.planId];if(!HEX.test(sha??'')||!HEX.test(p.planId??''))return {blocked,unknown:true,globalUnsettled:true,retirementUnsettled:true};blocked.add(sha);
  if(seenRetirement.has(p.planId)||entry?.phase!=='quarantined-retired'||entry.retirementIntentId!==row.id||entry.artifactSha!==sha||!quarantined.has(p.planId))retirementUnsettled=true;
  seenRetirement.add(p.planId);
 }
 const retirementCompletions=store.list({kind:'plan',payloadKind:'domain-quarantine-retirement-completed-v1',limit:1001});
 if(retirementCompletions.length>1000)return {blocked,unknown:true,globalUnsettled:true,retirementUnsettled:true};
 const seenCompletion=new Set();
 for(const row of retirementCompletions){const p=row.payload;if(p?.kind!=='domain-quarantine-retirement-completed-v1')continue;const sha=p.artifactId?.slice(7),entry=ledger[p.planId];if(!HEX.test(sha??'')||!HEX.test(p.planId??''))return {blocked,unknown:true,globalUnsettled:true,retirementUnsettled:true};blocked.add(sha);
  if(seenCompletion.has(p.planId)||!seenRetirement.has(p.planId)||entry?.phase!=='quarantined-retired'||entry.retirementCompletionId!==row.id||entry.artifactSha!==sha||!quarantined.has(p.planId))retirementUnsettled=true;
  seenCompletion.add(p.planId);
 }
 return {blocked,unknown:false,globalUnsettled:globalUnsettled||retirementUnsettled,retirementUnsettled};
}

// For read-only filtering within a single candidate-planning phase, prove
// the archive once. Never carry this snapshot into a mutating action; callers
// must call again at each real transfer, benchmark or deletion boundary.
export function domainReacquisitionFilter(state,store){
 const current=domainReacquisitionBlocks(state,store);
 return sha=>current.unknown||current.retirementUnsettled||current.blocked.has(sha);
}

export async function verifyNewDomainArtifact({managed,plan,download,signal}){
 if(process.platform!=='linux'||!constants.O_NOFOLLOW||!canonicalPathEqual(download.output,plan.expectedOutput))throw Error('Native exact reacquisition file verification unavailable');
 const root=await fs.realpath(managed),rel=path.relative(root,path.dirname(plan.expectedOutput));
 if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw Error('Artifact outside managed tree');
 let current=root;const safeDir=st=>st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o022)===0;
 if(!safeDir(await fs.lstat(root)))throw Error('Nonprivate managed root');
 for(const part of rel.split(path.sep)){current=path.join(current,part);if(!safeDir(await fs.lstat(current))||!canonicalPathEqual(await fs.realpath(current),current))throw Error('Nonprivate managed directory');}
 const file=plan.expectedOutput,safe=st=>st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.uid===process.getuid()&&(st.mode&0o022)===0&&st.size===plan.transferBytes;
 const before=await exactStat(o=>fs.lstat(file,o));if(!safe(before)||!canonicalPathEqual(await fs.realpath(file),file))throw Error('Unsafe reacquired file');
 const fd=await fs.open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const opened=await exactStat(o=>fd.stat(o));if(!safe(opened)||!sameFullMetadata(opened,before))throw Error('Reacquired file changed before read');
  const hash=createHash('sha256'),buffer=Buffer.alloc(MIB);let n=0;
  while(n<opened.size){if(signal?.aborted)throw Error('Reacquisition fingerprint cancelled');const r=await fd.read(buffer,0,Math.min(MIB,opened.size-n),n);if(!r.bytesRead)throw Error('Reacquired file truncated');hash.update(buffer.subarray(0,r.bytesRead));n+=r.bytesRead;}
  const after=await exactStat(o=>fd.stat(o)),named=await exactStat(o=>fs.lstat(file,o)),sha=hash.digest('hex');
  if(!safe(after)||!safe(named)||!sameFullMetadata(opened,after)||!sameFullMetadata(opened,named)||sha!==plan.artifactSha||!canonicalPathEqual(await fs.realpath(file),file))throw Error('Reacquired file changed or checksum mismatch');
  return {path:file,sha256:sha,...metadataIdentity(opened),regular:true,symlink:false,singleLink:true};
 }finally{await fd.close();}
}
