import {freshDualMutationVeto} from './dual-rating-retention.js';
// SPDX-License-Identifier: Apache-2.0
// Explicitly reviewed exception to one immutable allowDeletion=false quarantine.
// Never called by automation; no retry/download/score or deletion of other paths.
import fs from 'node:fs/promises';
import path from 'node:path';
import {constants,lstatSync,realpathSync,readdirSync,fstatSync} from 'node:fs';
import {acquireLock,atomicPrivateJson,envelope,stableHash} from './store.js';
import {downloadHfGguf} from './hf-download.js';
import {domainReacquisitionBlocks,verifyNewDomainArtifact} from './domain-reacquisition.js';
import {validRetainedQuarantine,quarantineIdleState} from './domain-quarantine-evidence.js';
import {canonicalPathEqual,metadataIdentity,exactStat,sameFullMetadata} from './file-identity.js';
import {guardedCompletionProof} from './owned-cache-eviction.js';
import {DOMAINS,DOMAIN_PROTOCOL} from './domain-scorecard.js';
import {buildCases} from './fixtures/suites.js';
const HEX=/^[a-f0-9]{64}$/,exactHex=x=>typeof x==='string'&&HEX.test(x),RESERVE=2*2**30,MAX_METADATA=8*2**20;
const eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const requireProof=(v,m)=>{if(!v)throw Error(m);};
const safeDir=s=>s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o022)===0;
const safeFile=s=>s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&s.nlink===1&&(s.mode&0o022)===0;
const diskFree=async dir=>{const s=await fs.statfs(dir);return Number(s.bavail)*Number(s.bsize);};

// Metadata-only anonymous pinned-revision query; never fetch model bytes or
// follow redirects to an unexpected origin. Exact LFS SHA and size required.
export async function verifyPinnedPublicPublisher(d,{fetchImpl=fetch,signal}={}){
 if(!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(d?.repo??'')||d.repo.includes('..')||!/^[a-f0-9]{40}$/.test(d.revision??'')||!HEX.test(d.sha256??''))throw Error('Exact public immutable publisher required');
 const stop=AbortSignal.any([AbortSignal.timeout(15000),...(signal?[signal]:[])]);
 const url='https://huggingface.co/api/models/'+d.repo+'/revision/'+d.revision+'?blobs=true';
 const response=await fetchImpl(url,{method:'GET',redirect:'error',signal:stop,headers:{accept:'application/json'}});
 if(!response.ok||!response.body||Number(response.headers.get('content-length'))>MAX_METADATA)throw Error('Current pinned public publisher metadata unavailable');
 const reader=response.body.getReader(),chunks=[];let bytes=0;
 try{while(true){stop.throwIfAborted();const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_METADATA)throw Error('Publisher metadata exceeds bound');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 const data=JSON.parse(Buffer.concat(chunks,bytes).toString('utf8'));
 if(data.id!==d.repo||data.sha!==d.revision||data.private!==false||data.gated!==false||!Array.isArray(data.siblings)||data.siblings.length>10000)throw Error('Publisher artifact inaccessible, gated, or revision changed');
 const files=data.siblings.filter(f=>f.rfilename===d.filename);
 const f=files[0],sha=f?.lfs?.sha256??f?.lfs?.oid;
 if(files.length!==1||sha!==d.sha256||f.lfs?.size!==d.sizeBytes||(f.size!==undefined&&f.size!==d.sizeBytes)||(f.lfs.oid!==undefined&&f.lfs.oid!==sha)||(f.lfs.sha256!==undefined&&f.lfs.sha256!==sha))throw Error('Current publisher SHA or size differs');
 stop.throwIfAborted();
 return {kind:'verified-public-pinned-metadata-v1',repo:d.repo,revision:d.revision,filename:d.filename,sha256:d.sha256,sizeBytes:d.sizeBytes,public:true,gated:false};
}

// Closed schema of the genuine ordinary Quick builder and its legacy
// domain projection. Unknown/malformed linkage is not an exemption.
const CARD_KEYS=['protocol','scope','fingerprint','seed','rows','requested','expected','complete','limitations'];
const ROW_KEYS=['domain','status','expected','requested','measured','strictSuccesses','elapsedSeconds','strictSuccessRate','correctTasksPerMinute','fingerprint','plannedFingerprint','observedFingerprint'];
const RUN_KEYS=new Set(['level','model','framework','frameworkVersion','summary','summaryByMode','isolation','domainScorecard','kind','runId','runtimeKind','profileConfig','requestedCases','completedCases','caseIds','scheduled','benchmarkMode','scheduleRunId','automationIdentity','artifactId','hardware','measured']);
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=4;
const noAdvancedLinkage=p=>{
 const stack=[{value:p,depth:0}];let n=0;
 while(stack.length){
  const {value,depth}=stack.pop();if(++n>100000||depth>32)return false;
  if(!value||typeof value!=='object')continue;
  for(const [key,v] of Object.entries(value)){
   const k=key.toLowerCase();
   if(/^(?:cohort(?:id|digest)?|manifest(?:digest)?|trial(?:id|ids|refs|digest|s)?|fixtureprotocol|coverage(?:report|batch|trial|finalization|expectedcohort)?|domainbackfill|domainscorecard|professionalscorecard|practicalscorecard)$/.test(k)||k==='scope'&&v==='dedicated'||k==='protocol')return false;
   if(v&&typeof v==='object')stack.push({value:v,depth:depth+1});
  }
 }
 return true;
};
function validOrdinaryLegacyProjection(p){
 if(!p||Object.keys(p).some(k=>!RUN_KEYS.has(k))||p.kind!=='run'||p.level!=='quick'||(Object.hasOwn(p,'measured')&&p.measured!==false)||p.profileConfig?.study||p.profileConfig?.optimization)return false;
 const seed=p.profileConfig?.seed;
 if(!Number.isInteger(seed)||!Array.isArray(p.caseIds)||!eq(p.caseIds,buildCases('quick',seed).map(c=>c.id)))return false;
 const {domainScorecard:d,...meta}=p;
 if(!noAdvancedLinkage(meta)||!exactKeys(d,CARD_KEYS)||d.protocol!==DOMAIN_PROTOCOL||d.scope!=='legacy-partial'||d.complete!==false||d.seed!==null||!exactHex(d.fingerprint)||!count(d.expected)||!count(d.requested)||d.requested>d.expected||!Array.isArray(d.limitations)||d.limitations.length<1||d.limitations.length>16||d.limitations.some(v=>typeof v!=='string'||v.length>1000)||!Array.isArray(d.rows)||d.rows.length!==DOMAINS.length)return false;
 for(let i=0;i<d.rows.length;i++){
  const r=d.rows[i];
  if(!exactKeys(r,ROW_KEYS)||r.domain!==DOMAINS[i]||!count(r.expected)||!count(r.requested)||!count(r.measured)||r.requested>r.expected||r.measured>r.requested||r.fingerprint!==null||(r.expected>0?!exactHex(r.plannedFingerprint):r.plannedFingerprint!==null))return false;
  if(r.measured===0){if(r.status!=='not_measured'||[r.strictSuccesses,r.elapsedSeconds,r.strictSuccessRate,r.correctTasksPerMinute,r.observedFingerprint].some(x=>x!==null))return false;}
  else if(r.status!=='partial'||!count(r.strictSuccesses)||r.strictSuccesses>r.measured||!Number.isFinite(r.elapsedSeconds)||r.elapsedSeconds<=0||r.strictSuccessRate!==r.strictSuccesses/r.measured||r.correctTasksPerMinute!==60*r.strictSuccesses/r.elapsedSeconds||!exactHex(r.observedFingerprint))return false;
 }
 return d.expected===d.rows.reduce((n,r)=>n+r.expected,0)&&d.requested===d.rows.reduce((n,r)=>n+r.requested,0);
}

// The scheduled workflow emits this exact supplemental placeholder only
// when the Quick-screening threshold was not met; no judge case ran. It
// cannot authorize retirement on its own, and any richer judge record
// (including unscored generations) remains protected.
const JUDGE_KEYS=['kind','runId','method','supplementary','judgeModel','requestedCases','records','scheduled','benchmarkMode','scheduleRunId','automationIdentity','artifactId','model','hardware'];
const boundedString=v=>typeof v==='string'&&v.length>0&&v.length<=256;
function validSkippedJudge(row,store,sha){
 try{
  const p=row.payload;
  if(row.kind!=='plan'||!exactKeys(p,JUDGE_KEYS)||p.kind!=='scheduled-ai-judge'||p.method!=='single-rubric'||p.supplementary!==true||p.requestedCases!==1||p.scheduled!==true||p.benchmarkMode!=='agent'||p.artifactId!=='sha256:'+sha||!boundedString(p.judgeModel)||!boundedString(p.model)||!p.hardware||typeof p.hardware!=='object'||Array.isArray(p.hardware)||!boundedString(p.runId)||p.runId!==p.scheduleRunId||!exactHex(p.automationIdentity)||!Array.isArray(p.records)||p.records.length!==1)return false;
  const j=p.records[0];
  if(!exactKeys(j,['status','reason'])||j.status!=='unscored'||j.reason!=='quick-screening-threshold-not-met')return false;
  const life=store.findCoverageLifecycle(p.scheduleRunId),l=life?.payload;
  if(!l||l.scheduled!==true||l.benchmarkMode!=='agent'||l.runId!==p.runId||l.model!==p.model||!eq(l.hardware,p.hardware)||!Array.isArray(l.reportIds)||new Set(l.reportIds).size!==l.reportIds.length||!l.reportIds.includes(row.id))return false;
  const proof=guardedCompletionProof(life,store,{artifactSha:sha,automationIdentity:p.automationIdentity,benchmarkMode:'agent'}),q=proof&&store.get(proof.reportId),qp=q?.payload;
  if(!qp||q.kind!=='agent'||!validOrdinaryLegacyProjection(qp)||qp.scheduled!==true||qp.benchmarkMode!=='agent'||qp.model!==p.model||!eq(qp.hardware,p.hardware)||!boundedString(qp.runId)||qp.runId===p.runId)return false;
  // Unique report links are mandatory. An additional Quick or judge report
  // in the same guarded lifecycle is ambiguous, not a canonical placeholder.
  const linked=l.reportIds.map(id=>store.get(id));
  return linked.every(Boolean)&&linked.filter(r=>r.kind==='agent'&&r.payload?.kind==='run'&&r.payload.level==='quick').length===1&&linked.filter(r=>r.kind==='plan'&&r.payload?.kind==='scheduled-ai-judge').length===1;
 }catch{return false;}
}

// Independent follow-up archives may never have been copied into attempts.
// No advanced report, trial or finalized cohort may be silently overlooked.
// The known no-score quarantine lifecycle has no such rows.
export function proveNoAdvancedTargetReports(store,sha,{reserveRows=0}={}){
 if(!Number.isInteger(reserveRows)||reserveRows<0||reserveRows>2)throw Error("Invalid retirement archive reserve");
 const projection=typeof store.retirementHistoryEvidence==='function'?store.retirementHistoryEvidence(sha):null;
 const bounded=projection??store.list({limit:10000});if(bounded.length>=10000-reserveRows)throw Error('Complete bounded advanced archive unavailable');
 const rows=projection?bounded.filter(r=>r.target||r.finalization).map(r=>{const exact=store.get(r.id);if(!exact)throw Error('Selected retirement evidence unavailable');return exact;}):bounded;
 const levels=new Set(['domain-scorecard-v1','professional-work-v1','practical-heldout-v2','standard-heldout','standard-heldout-screening','coverage-resume-v1']);
 const advancedKinds=new Set(['coverage-batch','coverage-trial','coverage-finalization','scheduled-study','scheduled-ai-judge','practical-followup','practical-followup-finalization','coverage-finalization-unavailable','practical-followup-finalization-unavailable']);
 const target=p=>p?.artifactId==='sha256:'+sha||p?.artifactSha===sha||p?.manifest?.artifactSha256===sha||p?.execution?.artifactSha256===sha;
 for(const r of rows){const p=r.payload;if(!p)continue;
  // Legacy Quick runs include a projection of those same four cases onto
  // domains; this is not a separate domain study. Exempt only a verified
  // ordinary Quick report with the exact legacy-partial scope and protocol.
  let ordinaryLegacyProjection=false;
  if(target(p)&&r.kind==='agent'&&validOrdinaryLegacyProjection(p)){
   const life=store.findCoverageLifecycle(p.scheduleRunId),proof=guardedCompletionProof(life,store,{artifactSha:sha,automationIdentity:p.automationIdentity,benchmarkMode:'agent'});
   ordinaryLegacyProjection=proof?.reportId===r.id;
  }
  const advanced=advancedKinds.has(p.kind)&&!(p.kind==='scheduled-ai-judge'&&target(p)&&validSkippedJudge(r,store,sha))||['run','trial'].includes(p.kind)&&(levels.has(p.level)||levels.has(p.fixtureProtocol)||levels.has(p.manifest?.fixtureProtocol))||p.domainScorecard&&!ordinaryLegacyProjection||p.professionalScorecard||p.practicalScorecard||p.coverageReport;
  if(advanced&&target(p))throw Error('Independent advanced target report or observation protected');
  if(p.kind==='coverage-finalization'||p.kind==='practical-followup-finalization'){
   const linked=p.batchId?store.get(p.batchId):p.runId?store.get(p.runId):null;
   if(!linked||target(linked.payload))throw Error('Independent finalized target or ambiguous advanced archive protected');
  }
 }
}

// Be conservative if an artifact may lead any archived comparable workload
// (including ties). Never discard a potentially unique advanced-study winner.
export function retirementBestProof(state,store,sha,options){
 if(state.best?.sha256===sha)throw Error('Current best artifact is protected');
 proveNoAdvancedTargetReports(store,sha,options);
 const rows=Object.entries(state.attempts??{});if(rows.length>10000)throw Error('Best-model history exceeds bound');
 const targets=rows.filter(([,a])=>a.sha256===sha&&a.status==='completed');
 if(!targets.length)throw Error('Cannot prove artifact is not a best model');
 const score=(key,a)=>{
  if(a.configuration?.studyKind||!(a.workloadScope??a.scope)||!HEX.test(a.sha256??'')||!Array.isArray(a.archiveIds))return null;
  const mode=a.benchmarkMode??'agent',life=store.findCompletedAutomation(key);
  if(!life||!a.archiveIds.includes(life.id))return null;
  const proof=guardedCompletionProof(life,store,{artifactSha:a.sha256,automationIdentity:key,benchmarkMode:mode}),report=proof&&store.get(proof.reportId);
  if(!report)return null;const s=report.payload.summary;
  return {scope:a.workloadScope??a.scope,mode,quality:mode==='agent'?s.strictSuccessRate:0,speed:mode==='agent'?s.correctTasksPerMinute:s.generationTokensPerSecond.median,lifeId:life.id,lifeDigest:stableHash(life),reportId:report.id,reportDigest:stableHash(report)};
 };
 const comparisons=[];
 for(const [key,a] of targets){
  if(a.configuration?.studyKind||a.heldout?.comparable||a.coverageReport||a.domainScorecard||a.professionalScorecard||a.practicalScorecard)throw Error('Artifact has potentially protected advanced-study results');
  const t=score(key,a);if(!t)throw Error('Target comparable benchmark evidence unavailable');
  const stronger=rows.filter(([,b])=>b.sha256!==sha&&b.status==='completed'&&(b.workloadScope??b.scope)===t.scope&&(b.benchmarkMode??'agent')===t.mode).map(([k,b])=>({key:k,score:score(k,b)})).filter(x=>x.score&&(x.score.quality>t.quality||x.score.quality===t.quality&&x.score.speed>t.speed)).sort((a,b)=>a.key.localeCompare(b.key))[0];
  if(!stronger)throw Error('Artifact may be a best model or tied winner');
  comparisons.push({targetKey:key,target:t,strictlyStronger:stronger});
 }
 return comparisons;
}
function reviewEvidence({state,store,planId,quarantineId,authorizationReceipt}){
 const entry=state.domainReacquisitions?.[planId],sha=entry?.artifactSha,own=state.owned?.[sha],blocks=domainReacquisitionBlocks(state,store);
 requireProof(HEX.test(sha??'')&&entry?.phase==='quarantined-retained'&&entry.quarantineId===quarantineId&&validRetainedQuarantine(state,store,entry)&&!blocks.unknown&&!blocks.globalUnsettled&&blocks.blocked.has(sha),'Exact settled retained quarantine required; unresolved or unknown history blocks retirement');
 requireProof(quarantineIdleState(state)&&state.stagedStudy?.active?.sha256!==sha&&state.best?.sha256!==sha,'Active, uncertain, staged or best artifact protected');
 requireProof(own?.cacheEvictionEligible===true&&own.domainReacquisitionId===planId&&!own.deletedAt&&!own.cacheEviction&&!own.domainRetentionCompletedId,'Only independently acquired Badgr cache ownership is eligible');
 requireProof(!Object.entries(state.owned).some(([id,o])=>id!==sha&&!o.deletedAt&&(canonicalPathEqual(o.file,own.file)||o.dev===own.dev&&o.ino===own.ino)),'Ambiguous owned path or inode');
 requireProof(!Object.values(state.attempts??{}).some(a=>a.sha256===sha&&(a.partialPreserved===true||a.pendingVariant||['running','acquiring'].includes(a.status))), 'Pending artifact acquisition protected');
 const q=store.get(quarantineId),v=own.sourceVariant,descriptor={repo:v.repo,revision:v.revision,filename:v.files[0].path,sha256:sha,sizeBytes:own.size};
 // Reserve both intent and completion so a completed retirement remains
 // below the inherited complete-history sentinel.
 const best=retirementBestProof(state,store,sha,{reserveRows:2});
 return {entry,own,descriptor,best,reviewBase:{kind:'retained-quarantine-retirement-review-v1',planId,artifactId:'sha256:'+sha,quarantineId,quarantineDigest:stableHash(q),priorEntryDigest:stableHash(entry),priorOwnedDigest:stableHash(own),fileProofDigest:entry.fileProofDigest,bestProtectionDigest:stableHash(best),authorizationReceipt,requiredDiskReserveBytes:RESERVE,measured:false,allowRetry:false,allowAutomaticDeletion:false}};
}

// Exclude only our own published intent during exact replay, never mask a
// saturated bounded scan. A full sentinel still fails closed, including
// when our intent occupies its last slot and a late row is outside the cap.
export function priorRetirementStore(store,intentId){
 const exclude=(rows,limit)=>rows.length>=limit?rows:rows.filter(r=>r.id!==intentId);
 return {...store,list:o=>exclude(store.list(o),o?.limit??1000),...(typeof store.retirementHistoryEvidence==='function'?{retirementHistoryEvidence:sha=>exclude(store.retirementHistoryEvidence(sha),10000)}:{})};
}

export async function reviewDomainRetirement({home,store,planId,quarantineId,authorizationReceipt=null,confirmDigest=null,signal,fetchImpl=fetch}){
 if(process.platform!=='linux'||typeof process.getuid!=='function'||!constants.O_NOFOLLOW||!exactHex(planId)||typeof quarantineId!=='string'||(authorizationReceipt!==null&&!exactHex(authorizationReceipt))||(confirmDigest!==null&&(!exactHex(confirmDigest)||!exactHex(authorizationReceipt))))throw Error('Exact Linux retirement review identifiers and separate authorization receipt required');
 const expires=performance.now()+180000,stop=AbortSignal.any([AbortSignal.timeout(180000),...(signal?[signal]:[])]);stop.throwIfAborted();
 requireProof(safeDir(await fs.lstat(home))&&canonicalPathEqual(await fs.realpath(home),home),'Private canonical automation home required');
 const unlock=acquireLock(home);let unlockSchedule;
 try{
  const schedule=path.join(home,'schedule');requireProof(safeDir(await fs.lstat(schedule))&&canonicalPathEqual(await fs.realpath(schedule),schedule),'Private canonical schedule required');
  unlockSchedule=acquireLock(schedule);
  const stateFile=path.join(home,'automation-state.json'),st=await exactStat(o=>fs.lstat(stateFile,o));
  requireProof(safeFile(st)&&(st.mode&0o077)===0&&st.size<=64*2**20,'Private exact automation state required');
  const state=JSON.parse(await fs.readFile(stateFile,'utf8'));requireProof(state.schema===1&&state.owned&&state.attempts,'Invalid automation state');
  const {entry,own,descriptor,best,reviewBase}=reviewEvidence({state,store,planId,quarantineId,authorizationReceipt});
  requireProof(!freshDualMutationVeto({store,state,artifactSha:entry.artifactSha,operation:'domain-quarantine-retirement'}).veto,'Dual rating retention veto');
  const managed=path.join(home,'managed-models');requireProof(safeDir(await fs.lstat(managed))&&canonicalPathEqual(await fs.realpath(managed),managed),'Private canonical managed root required');
  const expected=await downloadHfGguf({...descriptor,destinationRoot:managed,maxDownloadBytes:own.size,maxTransferBytes:own.size,minDiskBytes:0,dryRun:true,resume:false});
  requireProof(canonicalPathEqual(expected.output,own.file),'Retired path differs from pinned publisher path');
  const dir=path.dirname(own.file),dirBefore=await exactStat(o=>fs.lstat(dir,o)),before=await exactStat(o=>fs.lstat(own.file,o));
  requireProof(safeDir(dirBefore)&&canonicalPathEqual(await fs.realpath(dir),dir)&&safeFile(before)&&Number.isSafeInteger(before.blocks)&&before.blocks>0,'Exact private allocated owned file unavailable');
  const soleFile=async()=>{const names=await fs.readdir(dir);return names.length===1&&names[0]===path.basename(own.file);};
  requireProof(await soleFile(),'Pending transfer or unfamiliar file at retained path');
  const publisher=await verifyPinnedPublicPublisher(descriptor,{fetchImpl,signal:stop});
  const proof=await verifyNewDomainArtifact({managed,plan:{expectedOutput:expected.output,transferBytes:own.size,artifactSha:entry.artifactSha},download:{output:expected.output},signal:stop});
  requireProof(stableHash(proof)===entry.fileProofDigest&&eq(metadataIdentity(proof),metadataIdentity(own)),'Current full checksum/ownership differs from acquisition');
  const current=async()=>safeDir(await fs.lstat(dir))&&canonicalPathEqual(await fs.realpath(dir),dir)&&sameFullMetadata(dirBefore,await exactStat(o=>fs.lstat(dir,o)))&&sameFullMetadata(before,await exactStat(o=>fs.lstat(own.file,o)))&&safeFile(await fs.lstat(own.file))&&canonicalPathEqual(await fs.realpath(own.file),own.file)&&await soleFile();
  requireProof(await current()&&sameFullMetadata(st,await exactStat(o=>fs.lstat(stateFile,o))),'Retirement file or automation state changed during review');
  const live=reviewEvidence({state,store,planId,quarantineId,authorizationReceipt});
  requireProof(eq(live.reviewBase,reviewBase),'Archive or best protection changed during review');
  const freeBefore=await diskFree(managed);
  requireProof(Number.isSafeInteger(freeBefore)&&freeBefore>=RESERVE,'Existing two GiB disk reserve not verified');
  const review={...reviewBase,publisherProofDigest:stableHash(publisher),allocatedBytes:Math.min(own.size,before.blocks*512)},digest=stableHash(review);
  stop.throwIfAborted();requireProof(performance.now()<expires,'Retirement review deadline exceeded');
  if(confirmDigest===null)return {status:authorizationReceipt?'reviewable-quarantine-retirement':'authorization-required',digest:authorizationReceipt?digest:null,review,freeBytesBefore:freeBefore};
  requireProof(digest===confirmDigest,'Retirement confirmation digest changed');
  requireProof(!freshDualMutationVeto({store,state,artifactSha:entry.artifactSha,operation:'domain-quarantine-retirement'}).veto,'Dual rating retention veto');
  const intent=envelope('plan',{kind:'domain-quarantine-retirement-intent-v1',planId,artifactId:review.artifactId,confirmDigest,review,publisher,bestProof:best,priorEntry:entry,priorOwned:own});
  stop.throwIfAborted();requireProof(performance.now()<expires,'Retirement review deadline exceeded');store.add(intent);
  state.domainReacquisitions[planId]={...entry,phase:'quarantine-retirement-intent',retirementIntentId:intent.id};atomicPrivateJson(stateFile,state);
  // Persisted orphan intent blocks globally even if process dies before unlink
  // or before the final state write. Never retry an uncertain intent.
  try{
   requireProof(await current(),'Retirement identity changed after intent');
   requireProof(store.get(intent.id)&&eq(store.get(intent.id),intent),'Retirement intent evidence changed');
   const secondProof=await verifyNewDomainArtifact({managed,plan:{expectedOutput:own.file,transferBytes:own.size,artifactSha:entry.artifactSha},download:{output:own.file},signal:stop});
   requireProof(eq(secondProof,proof)&&await current(),'Retirement exact ownership changed before unlink');
   const publishedState=await exactStat(o=>fs.lstat(stateFile,o));
   requireProof(safeFile(publishedState)&&(publishedState.mode&0o077)===0&&publishedState.size<=64*2**20,'Private published retirement ledger changed');
   const latest=JSON.parse(await fs.readFile(stateFile,'utf8'));
   requireProof(eq(latest,state)&&sameFullMetadata(publishedState,await exactStat(o=>fs.lstat(stateFile,o))),'Retirement ledger changed before unlink');
   const freshFree=await diskFree(managed);requireProof(Number.isSafeInteger(freshFree)&&freshFree>=RESERVE,'Disk reserve changed before unlink');
   // Recheck original reviewed archive/best evidence through the exact sealed
   // pre-intent state; the only new record permitted is our own durable intent.
   const priorState={...state,domainReacquisitions:{...state.domainReacquisitions,[planId]:entry}};
   // Exclude only our exact, verified, own retirement intent while
   // checking the original retained snapshot. Any other new orphan or
   // uncertain record still blocks the operation.
   const priorStore=priorRetirementStore(store,intent.id);
   const replay=reviewEvidence({state:priorState,store:priorStore,planId,quarantineId,authorizationReceipt});
   requireProof(eq(replay.reviewBase,reviewBase),'Retirement archive/best evidence changed before unlink');
   const directory=await fs.open(dir,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
   try{
    requireProof(sameFullMetadata(dirBefore,await exactStat(o=>directory.stat(o)))&&await current()&&sameFullMetadata(publishedState,await exactStat(o=>fs.lstat(stateFile,o))),'Retirement directory/file/ledger changed at unlink boundary');
    // Re-read the exact archive once more after the final asynchronous
    // filesystem checks. Late orphan/advanced/best changes fail closed.
    const finalReplay=reviewEvidence({state:priorState,store:priorStore,planId,quarantineId,authorizationReceipt});
    requireProof(eq(finalReplay.reviewBase,reviewBase),'Retirement archive/best evidence changed at unlink boundary');
    const finalFile=lstatSync(own.file),finalDir=fstatSync(directory.fd),finalState=lstatSync(stateFile);
    requireProof(safeFile(finalFile)&&sameFullMetadata(before,finalFile)&&sameFullMetadata(dirBefore,finalDir)&&safeDir(finalDir)&&sameFullMetadata(publishedState,finalState)&&canonicalPathEqual(realpathSync(own.file),own.file)&&canonicalPathEqual(realpathSync(dir),dir)&&readdirSync(dir).length===1,'Retirement final synchronous identity changed');
    stop.throwIfAborted();requireProof(performance.now()<expires,'Retirement verification deadline exceeded');
    requireProof(!freshDualMutationVeto({store,state,artifactSha:entry.artifactSha,operation:'domain-quarantine-retirement'}).veto,'Dual rating retention veto');await fs.unlink(own.file);
    // Once unlink occurred, always record actual outcome even if cancelled.
    await directory.sync();
   }finally{await directory.close();}
   try{await fs.lstat(own.file);throw Error('Retired path still exists');}catch(e){if(e.code!=='ENOENT')throw e;}
   requireProof(canonicalPathEqual(await fs.realpath(dir),dir)&&(await fs.readdir(dir)).length===0,'Retirement directory absence not confirmed');
   const freeAfter=await diskFree(managed);requireProof(Number.isSafeInteger(freeAfter)&&freeAfter>=RESERVE&&freeAfter>freshFree,'Actual recovered disk space unconfirmed');
   const retiredAt=new Date().toISOString(),completion=envelope('plan',{kind:'domain-quarantine-retirement-completed-v1',planId,artifactId:review.artifactId,intentId:intent.id,intentDigest:stableHash(intent),status:'path-absent-verified',retiredAt,freeBytesBefore:freshFree,freeBytesAfter:freeAfter,observedFreeBytesDelta:freeAfter-freshFree,measured:false,allowRetry:false});store.add(completion);
   state.owned[entry.artifactSha]={...own,deletedAt:retiredAt,quarantineRetirementCompletedId:completion.id};
   state.domainReacquisitions[planId]={...entry,phase:'quarantined-retired',retirementIntentId:intent.id,retirementCompletionId:completion.id,retiredAt};atomicPrivateJson(stateFile,state);
   return {status:'quarantined-retired',intentId:intent.id,completionId:completion.id,review,freeBytesAfter:freeAfter,observedFreeBytesDelta:freeAfter-freshFree};
  }catch(error){
   // Intent remains unresolved regardless of whether the unlink occurred.
   // No automatic retry, no assertion that bytes are still present.
   throw Error('Retirement intent unresolved; explicit reconciliation required: '+String(error.message).slice(0,200));
  }
 }finally{unlockSchedule?.();unlock();}
}
