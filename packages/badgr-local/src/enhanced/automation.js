import {effectiveStartupLaunchConfig,startupCooldown,activeStartupCooldown,sanitizeStartupFailureRecord} from './startup-diagnostics.js';
import {openNaturalDualRating,advanceNaturalDualRating,closedDualOrdinaryEvidence,hasDualAutomationEvidence} from './dual-rating-automation.js';
import {freshDualMutationVeto,freshManagedMutationVeto} from './dual-rating-retention.js';
import {pythonCrossWorkStatus} from './python-session-safety.js';
import {hasNaturalPythonEvidence,naturalPythonRetentionVeto,openNaturalPythonOpportunity,advanceNaturalPythonOpportunity,closedNaturalPythonOrdinaryEvidence} from './natural-python-opportunity.js';
import {nextHistoricalCadence,cadencePointer} from './domain-cadence.js';
import {planDomainReacquisition,proveDomainArtifactAbsent,prepareReacquisitionIntent,reacquisitionTransferContract,validateReacquisitionTransfer,unresolvedReacquisition,domainReacquisitionBlocks,domainReacquisitionFilter,verifyNewDomainArtifact} from './domain-reacquisition.js';
import {rotationEvidence,resourceRotationFor,rankResourceRotation} from './resource-rotation.js';
import {selectDomainBackfill} from './domain-backfill.js';
import {selectPracticalFollowup,reservePracticalFollowup,settlePracticalFollowup} from './practical-followup-dispatch.js';
import {PRACTICAL_PROTOCOL,practicalCaseHash} from './fixtures/practical-holdout.js';
import {practicalPlan} from './practical-quality.js';
import {diagnosticExplorationHint} from './failure-patterns.js';
import {selectCoverageReuse,reserveCoverageReuse,settleCoverageReuse} from './coverage-reuse-queue.js';
import {completionEnabled,completionKeyUnused,heldCoverageArtifact,holdOpenPayload,activateCompletionHold,validatedCompletionHold,validatedReleasedCompletion,coverageCompletionCleanupRisk,completionReleaseReason,releaseCompletionHold,inspectCompletionOrphan,restoreClosedCompletion} from './coverage-completion-hold.js';
import {verifyRunnerSource,validSourceProof,verifyFinalizationChain} from './coverage-finalization.js';
import {stagedEnabled,queueIdentity,stagedQueue,protectsArtifact,enqueuePromotion,finishPromotion,nextStageCell,reserveStageCell,settleStageCell} from './staged-study.js';
import {exactStat,metadataIdentity,sameMetadata,sameFullMetadata,canonicalPathEqual,normalWindowsPath} from './file-identity.js';
import {hostLoadEvidence,applyHostLoadRanking,preserveHostLoadOrder,verifyAdaptiveContentionRisk} from './host-load-ranking.js';
import {hostLoadingAdmission} from './host-loading-admission.js';
import {inspectResumableHeader,revalidateResumableHeaderSource,inspectResumablePrefixBytes,inspectOwnedGgufHeader,revalidateOwnedGgufHeaderSource} from './resumable-header.js';
import {pendingAcquisitions,prioritizeAcquisitions,acquisitionCheck,acquisitionSummary,OPERATIONAL_TRANSFER_HEADROOM_BYTES} from './acquisition-policy.js';
import {diskPressure,diskNoWork,diskBackoffAt} from './disk-no-work.js';
import {prepareAdaptivePolicy,applyAdaptivePolicy} from './adaptive-policy.js';
import {rankResearchCandidates} from './ai-research.js';
import {childEnvironment} from './child-environment.js';
// Local-first autonomous benchmark orchestration. Apache-2.0.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {acquireLock,atomicPrivateJson,envelope,stableHash} from './store.js';
import {detectHardware} from './hardware.js';
import {discoverModels} from './discovery.js';
import {planExploration,advanceExploration,rankCandidates,selectionEvidence} from './exploration.js';
export {selectionEvidence} from './exploration.js';
import {evaluateFitPolicy,FIT_POLICIES} from './fit-policy.js';
import {standaloneModelRole} from './compatibility.js';
import {observationFor,advanceAdmission,planCachePressure,ADMISSION_LIMIT,materialKeyFor} from './admission-evidence.js';
import {downloadHfGguf,isOrdinarySingleFileGguf} from './hf-download.js';
import {choosePressureEvictions,verifyCacheEvictionArtifact,guardedCompletionProof,CACHE_EVICTION_MARGIN} from './owned-cache-eviction.js';
import {runScheduledWorkflow} from './scheduled-workflow.js';
import {PodmanSandbox,redact} from './agent.js';
import {contextCapacity,taguchiSummary} from './context-sampling-research.js';
import {RESEARCH_MODES,RESEARCH_KNOBS,baseLaunchConfig,planConfigurations,selectConfiguration,configurationScope,researchArtifactKey,bestResearchResult,bestHeldoutResearchResult,assessTerminalResearchGroup} from './config-research.js';
const GIB=2**30, HOUR=3600000, HASH=/^[a-f0-9]{64}$/i, REV=/^[a-f0-9]{40,64}$/i, exec=promisify(execFile);
const RUNTIMES=['auto','llama.cpp-cpu','llama.cpp-cuda','llama.cpp-metal'];
const RETENTION=['keep-all','delete-after-test','keep-best'];
const defaults={schema:1,enabled:false,intervalHours:24,mode:'automatic',retention:'keep-all',ownedCachePolicy:'retain',fitPolicy:'safe-fit',runtime:'auto',binary:'llama-server',modelRoots:[],minModelGiB:0,maxModelGiB:8,maxMemoryGiB:8,cudaLoadMarginMiB:512,ssdMode:'off',maxSsdGiB:1,ssdCachePath:'',maxCandidates:1,maxRunMinutes:60,maxDownloadGiB:8,query:'',sandboxImage:'auto',allowDownloads:false,localOnly:false,allowMissingTemperature:false,benchmarkMode:'agent',contextTokens:4096,discoveryRepos:12,discoveryPages:1,researchMode:'off',researchKnobs:'all',maxResearchConfigs:4,maxContextTokens:16384,promotionMode:'off',promotionProtocol:'badgr.synthetic.v1',practicalFollowup:false,practicalFollowupCases:6,promotionCases:8,promotionMinStrict:.75,promotionMinCorrectPerMinute:1,maxJobMinutes:0,aiResearch:false,aiModel:'gpt-6.2-sol',aiDailyCallLimit:48,aiJudge:false,aiJudgeModel:'gpt-6.3-astra',aiJudgeCases:1,policyMode:'off',policyModel:'gpt-6.3-astra',policyDailyCallLimit:24,maxPendingDownloads:2,stabilizationSeconds:10,stabilizationWaitSeconds:60,deleteTerminalFailures:false,stagedStudy:false,stagedStudyHours:48,stagedStudyMinutes:15,domainStudy:false,domainStudyPolicy:'promoted',domainCases:27,domainMinutes:30,domainTier:"screen",professionalCases:24,domainResume:false,domainBackfill:false,domainBackfillReacquire:false,dualRatings:false,dualRatingHours:48,dualRatingCutoffAt:0,pythonCodingAuto:false,pythonCodingCutoffAt:0};
const stateFile=home=>path.join(home,'automation-state.json');
const configFile=home=>path.join(home,'automation-settings.json');
const emptyState=()=>({schema:1,lastStartedAt:null,lastFinishedAt:null,nextDueAt:null,failures:0,attempts:{},owned:{},best:null,lastCycleId:null});
function read(file,otherwise,max=64*1024*1024){
 try{const st=fs.lstatSync(file);if(!st.isFile()||st.isSymbolicLink()||st.size>max)throw Error('Invalid private automation file');return JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){if(e.code==='ENOENT')return otherwise;throw e;}
}
function check(p){
 if(!p||p.schema!==1||Object.keys(p).some(k=>!(k in defaults)))throw Error('Unsupported automation settings');
 for(const k of ['enabled','allowDownloads','localOnly','allowMissingTemperature','aiResearch','aiJudge','deleteTerminalFailures','stagedStudy','domainStudy','domainResume','domainBackfill','domainBackfillReacquire','practicalFollowup','dualRatings','pythonCodingAuto'])if(typeof p[k]!=='boolean')throw Error('Invalid '+k);
 for(const [k,min,max,int] of [['intervalHours',.01,720,false],['minModelGiB',0,128,false],['maxModelGiB',.125,128,false],['maxMemoryGiB',.25,1024,false],['cudaLoadMarginMiB',512,4096,true],['maxSsdGiB',.001,128,false],['maxDownloadGiB',0,128,false],['maxCandidates',1,10,true],['maxRunMinutes',1,720,true],['contextTokens',512,32768,true],['discoveryRepos',1,100,true],['discoveryPages',1,10,true],['maxResearchConfigs',1,12,true],['maxContextTokens',512,32768,true],['promotionCases',1,48,true],['promotionMinStrict',0,1,false],['promotionMinCorrectPerMinute',0,10000,false],['maxJobMinutes',0,120,true],['aiDailyCallLimit',0,10000,true],['aiJudgeCases',1,2,true],['policyDailyCallLimit',0,10000,true],['maxPendingDownloads',1,8,true],['stabilizationSeconds',1,30,true],['stabilizationWaitSeconds',2,180,true],['stagedStudyHours',1,168,true],['stagedStudyMinutes',2,60,true],['domainCases',9,27,true],['domainMinutes',1,60,true],['professionalCases',8,24,true],['dualRatingHours',1,48,true]])if(!Number.isFinite(p[k])||p[k]<min||p[k]>max||(int&&!Number.isInteger(p[k])))throw Error('Invalid '+k);
 if(!Number.isSafeInteger(p.dualRatingCutoffAt)||p.dualRatingCutoffAt<0||p.dualRatings&&p.dualRatingCutoffAt===0)throw Error('Explicit absolute dual rating cutoff required');
 if(!Number.isSafeInteger(p.pythonCodingCutoffAt)||p.pythonCodingCutoffAt<0||p.pythonCodingAuto&&p.pythonCodingCutoffAt===0)throw Error('Explicit absolute natural Python cutoff required');
 if(!['off','ngram-cache','ngram-dynamic'].includes(p.ssdMode)||typeof p.ssdCachePath!=='string'||p.ssdCachePath.length>4096||(p.ssdCachePath&&!path.isAbsolute(p.ssdCachePath)))throw Error('Invalid SSD cache settings');
 if(p.ssdMode==='ngram-cache'&&!p.ssdCachePath)throw Error('SSD cache requires an explicitly selected existing local cache file');
 if([p.aiModel,p.aiJudgeModel,p.policyModel].some(m=>typeof m!=='string'||!/^gpt-[A-Za-z0-9._-]{1,80}$/.test(m)))throw Error('Invalid OpenAI research model');
 if(p.stabilizationWaitSeconds<=p.stabilizationSeconds)throw Error('Prelaunch wait must exceed stable window');
 if(!['off','feedback','openai'].includes(p.policyMode))throw Error('Invalid adaptive policy mode');
 if(!RESEARCH_MODES.includes(p.researchMode)||!RESEARCH_KNOBS.includes(p.researchKnobs)||!['off','heldout'].includes(p.promotionMode))throw Error('Invalid research or promotion preference');
 if(!['badgr.synthetic.v1',PRACTICAL_PROTOCOL].includes(p.promotionProtocol)||(p.promotionProtocol===PRACTICAL_PROTOCOL&&![6,12].includes(p.promotionCases)))throw Error('Invalid promotion protocol or practical cap (6/12)');
 if(![6,12].includes(p.practicalFollowupCases)||(p.practicalFollowup&&(p.benchmarkMode!=='agent'||p.promotionProtocol!=='badgr.synthetic.v1'||p.ssdMode!=='off')))throw Error('Practical follow-up requires ordinary v1 agent workload, SSD off, and cap 6/12');
 if(p.researchMode==='balanced'&&p.ssdMode!=='off')throw Error('Configuration research requires SSD optimization off; benchmark each decoding strategy separately');
 if(!['promoted','all-completed'].includes(p.domainStudyPolicy))throw Error('Invalid domain study policy');
 if(p.domainBackfillReacquire&&(!p.domainBackfill||!p.allowDownloads||p.localOnly||p.ssdMode!=='off'))throw Error('Domain reacquisition requires explicit retained backfill, public downloads and SSD off');
 if(p.domainBackfill&&(!p.domainResume||p.domainStudyPolicy!=='all-completed'))throw Error('Domain backfill requires all-completed exact coverage');
 if(p.domainResume&&!p.domainStudy)throw Error('Resumable coverage requires domain study enabled');
 if(p.domainTier==='agentic'&&(!p.domainStudy||!p.domainResume||p.domainBackfill||p.domainBackfillReacquire||p.ssdMode!=='off'||(p.domainStudyPolicy==='promoted'&&p.promotionMode!=='heldout')))throw Error('Agentic rating requires exact resumable coverage, SSD off, no historical backfill, and heldout promotion or all-completed policy');
 if(p.domainCases%9)throw Error('Domain case cap must be 9,18,27');
 if(!['screen','professional','agentic'].includes(p.domainTier)||p.professionalCases%8)throw Error('Invalid professional work tier/case cap');
 if((p.promotionMode==='heldout'||p.aiJudge||p.domainStudy)&&p.benchmarkMode!=='agent')throw Error('Held-out promotion requires agent benchmark mode');
 if(!FIT_POLICIES.includes(p.fitPolicy))throw Error('Invalid fit policy');
 if(!['retain','evict-reacquirable'].includes(p.ownedCachePolicy))throw Error('Invalid ownedCachePolicy');
 if(p.minModelGiB>p.maxModelGiB)throw Error('Minimum model size exceeds maximum');
 if(!['agent','inference'].includes(p.benchmarkMode)||!['manual','automatic'].includes(p.mode)||!RETENTION.includes(p.retention)||!RUNTIMES.includes(p.runtime))throw Error('Invalid mode, retention or runtime');
 for(const k of ['binary','sandboxImage','query'])if(typeof p[k]!=='string'||p[k].length>(k==='query'?160:4096)||(!p[k]&&k!=='query'))throw Error('Invalid '+k);
 if(p.researchMode==='balanced'&&p.researchKnobs==='taguchi'&&p.maxResearchConfigs<11)throw Error('Taguchi L9 requires --max-research-configs 11 or greater');
 if(p.researchMode==='balanced'&&p.researchKnobs==='taguchi'&&p.benchmarkMode!=='agent')throw Error('Taguchi study requires agent benchmark mode');
 if(p.researchMode==='balanced'&&p.researchKnobs==='context'&&p.maxContextTokens<p.contextTokens)throw Error('Context study cap must not be below baseline context');
 if(p.stagedStudy&&!stagedEnabled(p))throw Error('Staged study requires ordinary balanced agent research');
 if(p.stagedStudy&&p.maxContextTokens<p.contextTokens)throw Error('Staged study context cap must be at least baseline context');
 if(!Array.isArray(p.modelRoots)||p.modelRoots.length>20||p.modelRoots.some(x=>typeof x!=='string'||!path.isAbsolute(x)))throw Error('Model roots must be absolute paths');
 return p;
}
export function readAutomationSettings(home){return check({...defaults,...read(configFile(home),{})});}
function stateAt(home){const s=read(stateFile(home),emptyState());if(s.schema!==1||!s.attempts||!s.owned||typeof s.failures!=='number')throw Error('Unsupported automation state');return s;}
export function configureAutomation({home,updates={}}){
 const release=acquireLock(home);
 try{const prior=readAutomationSettings(home),p=check({...prior,...updates});atomicPrivateJson(configFile(home),p);if(prior.intervalHours!==p.intervalHours){const s=stateAt(home);if(s.lastFinishedAt){s.nextDueAt=new Date(Date.parse(s.lastFinishedAt)+(s.failures?Math.min(p.intervalHours,2**Math.min(s.failures,6)):p.intervalHours)*HOUR).toISOString();atomicPrivateJson(stateFile(home),s);}}return p;}finally{release();}
}
const nowISO=now=>new Date(now()).toISOString();
const hardwareIdentity=h=>({platform:h.platform,architecture:h.architecture,cpu:h.cpu?.model,ram:h.memory?.totalBytes,unified:h.memory?.unified,gpus:(h.gpus??[]).map(g=>({name:g.name,vendor:g.vendor,totalBytes:g.totalBytes}))});
export function scopeFor(h,r,p,ssdSha=null){return stableHash({schema:'automation-quick-v1',benchmarkMode:p.benchmarkMode??'agent',hardware:hardwareIdentity(h),runtime:r,version:h.runtimes?.[r]?.version??null,contextTokens:p.contextTokens,seed:42,...(p.promotionMode==='heldout'&&p.promotionProtocol===PRACTICAL_PROTOCOL?{promotionProtocol:PRACTICAL_PROTOCOL,promotionCases:p.promotionCases,practicalCasesDigest:practicalCaseHash(practicalPlan(p.promotionCases))}:{}),...(p.researchMode==='balanced'&&['context','taguchi'].includes(p.researchKnobs)?{study:p.researchKnobs,maxContextTokens:p.maxContextTokens}:{}),...(['ngram-cache','ngram-dynamic'].includes(p.ssdMode)?{optimization:p.ssdMode,staticCacheSha256:ssdSha,maxSsdGiB:p.maxSsdGiB}:{})});}
function runtimeFor(h,p){
 const eligible=RUNTIMES.slice(1).filter(r=>h.runtimes?.[r]?.available===true);
 if(p.runtime!=='auto')return eligible.includes(p.runtime)?p.runtime:null;
 return ['llama.cpp-cuda','llama.cpp-metal','llama.cpp-cpu'].find(r=>eligible.includes(r))??null;
}
async function rootsFor(p,home){
 const recommended=[...p.modelRoots,path.join(os.homedir(),'models'),path.join(os.homedir(),'.cache','huggingface','hub'),path.join(os.homedir(),'.badgr-local','models'),path.join(home,'managed-models')];
 // Use the same native realpath implementation as the selected file, not
 // the legacy synchronous JS path resolver (Windows volume prefixes differ).
 const valid=await Promise.all(recommended.map(async x=>{try{const r=await fsp.realpath(x);return (await fsp.stat(r)).isDirectory()?r:null;}catch{return null;}}));
 return [...new Set(valid.filter(Boolean))];
}
function add(store,kind,payload){const row=envelope(kind,redact(payload));store.add(row);return row.id;}
function latestAutomationCatalog(store){
 // Do not deserialize the entire recent catalog history on every no-work wake.
 for(let offset=0;offset<100;offset++){const row=store.list({kind:'catalog',limit:1,offset})[0];if(!row)return null;if(row.payload.automationCatalog===true)return row;}
 return null;
}
const artifactKey=(scope,sha)=>stableHash({scope,sha:sha.toLowerCase()});
function candidateView(v,h,r,p,scope,state,ssdBytes=0,ssdBlocker=null,research=null,acquired=null,adaptiveRisk=null){
 const f=v.files?.[0],installed=v.installed===true&&v.source==='local',bytes=v.weightBytes;
 const sha=HASH.test(f?.sha256??'')?f.sha256.toLowerCase():null;
 const unsupportedFilename=!installed&&v.source==='huggingface'&&v.format==='gguf'&&v.complete===true&&v.files?.length===1&&!isOrdinarySingleFileGguf(f?.path);
 const filenameRejection=unsupportedFilename&&sha&&REV.test(v.revision??'')&&v.private!==true&&v.gated!==true&&typeof f?.path==='string'&&f.path.length<=1000&&Number.isSafeInteger(bytes)&&bytes>=4&&bytes===f.sizeBytes?{schema:1,category:'static-ordinary-gguf-filename-unsupported',policy:'ordinary-single-file-gguf-v1',artifactId:'sha256:'+sha,revision:v.revision,filename:f.path,measured:false,runtimeStarted:false}:null;
 let reason='';
 const baselineFit=evaluateFitPolicy(v,h,{runtime:r,contextTokens:p.contextTokens,fitPolicy:p.fitPolicy,maxMemoryBytes:Math.floor(p.maxMemoryGiB*GIB)});
 let configurations=null,researchChoice=null;
 if(research&&r){
   configurations=research.planConfigurations({model:v,hardware:h,runtime:r,help:research.help,settings:{...p,studyHistory:Object.values(state.attempts).filter(a=>a.sha256===sha&&a.workloadScope===scope).map(a=>({...a,studyIdentity:a.configuration?.studyIdentity})),studyBaseScope:scope},baseConfig:research.baseLaunchConfig(r,p)});
   researchChoice=research.selectConfiguration({configurations,baseScope:scope,artifactSha:sha,settings:p,hardware:h,runtime:r,attempts:state.attempts,store:research.store,manual:acquired?.manual===true,force:acquired?.force===true,verifiedResume:acquired?.resumeBytes>0,verifiedOwned:acquired?.owned===true,now:acquired?.now});
 }
 const chosen=researchChoice?.configuration??researchChoice;
 const fit=chosen?.fit??baselineFit;
 const estimate=fit.estimate;
 const selection=selectionEvidence(v,fit);
 const hostLoading=hostLoadingAdmission({hardware:h,runtime:r,weightBytes:bytes,hostReserveBytes:fit.hostReserveBytes,cacheBytes:ssdBytes,loaderMarginBytes:p.cudaLoadMarginMiB*2**20,adaptiveRisk});
 const declared=v.totalParameters??v.shape?.totalParameters;
 const modelRole=standaloneModelRole(v);
 if(modelRole.standaloneEligible===false)reason=modelRole.reason;
 else if(v.format!=='gguf'||v.complete!==true||v.files?.length!==1||!f?.path?.endsWith('.gguf'))reason='Requires a complete single-file GGUF';
 else if(unsupportedFilename)reason='Immutable GGUF filename unsupported by ordinary single-file acquisition policy';
 else if(/(?:^|[-_.\/])(?:imatrix|mmproj|projector|tokenizer|vocab|adapter|lora)(?:[-_.\/]|$)/i.test(f.path))reason='Auxiliary file, not language-model weights';
 else if(!installed&&Number.isFinite(declared)&&declared>0&&bytes/declared<.10)reason='Artifact is too small for declared model parameter count';
 else if(!Number.isSafeInteger(bytes)||bytes>Math.floor(p.maxModelGiB*GIB)||bytes<Math.max(4,p.minModelGiB*GIB))reason='Outside model size budget';
 else if(!r)reason='No supported installed llama-server runtime detected';
 else if(ssdBlocker)reason=ssdBlocker;
 else if(v.pipeline&&!['text-generation','text2text-generation','conversational'].includes(v.pipeline))reason='Not a declared text-generation language model';
 else if(p.ssdMode!=='off'&&((r==='llama.cpp-cuda'&&h.memory?.availableBytes<fit.hostReserveBytes+ssdBytes)||(r!=='llama.cpp-cuda'&&fit.requiredBytes+ssdBytes>fit.usableBytes)))reason='Insufficient headroom for opted-in n-gram cache';
 else if(!fit.allowed)reason=fit.reason??'Insufficient verified memory/architecture information or fit';
 else if(hostLoading.allowed===false)reason=hostLoading.reason;
 else if(research&&!chosen)reason='No untested compatible configuration available in bounded research mode';
 else if(!installed&&(v.source!=='huggingface'||v.gated===true||!REV.test(v.revision??'')||!sha))reason='Public immutable revision and publisher SHA-256 required';
 else if(!installed&&!p.allowDownloads)reason='Automatic downloads disabled; enable bounded verified downloads';
 else if(!installed&&bytes>p.maxDownloadGiB*GIB)reason='Outside download budget';
 else if(!installed&&(!Number.isFinite(h.disk?.freeBytes)||h.disk.freeBytes<(acquired?.owned?0:Math.max(0,bytes-(acquired?.resumeBytes??0))+2*GIB)))reason='Outside guarded disk headroom (2 GiB reserve; downloader rechecks actual disk and resumable bytes)';
 const known=sha&&!installed?state.attempts[artifactKey(scope,sha)]:null;
 if(!reason&&!research&&known?.status==='completed')reason='Already tested for this hardware/runtime/benchmark identity';
 // Only annotate an already planner-admitted exact alternate configuration.
 // Never change ranks, retry prior configuration or claim a root cause.
 const diagnosticPrior=sha&&chosen?.eligible===true&&!reason?Object.values(state.attempts).find(a=>a.sha256===sha&&a.workloadScope===scope&&a.status==='completed'&&a.configuration?.id&&a.configuration.id!==chosen.id&&diagnosticExplorationHint(a.failurePatterns,{admittedAlternative:true})):null;
 const diagnosticHint=diagnosticPrior?{...diagnosticExplorationHint(diagnosticPrior.failurePatterns,{admittedAlternative:true}),priorConfiguration:diagnosticPrior.configuration.id,admittedConfiguration:chosen.id}:null;
 return {selection,modelRole,hostLoading,...(filenameRejection?{filenameRejection}:{}),id:v.id,model:installed?path.basename(f?.path??v.id):v.repo??v.id,quantization:v.quantization??null,bytes,source:v.source,installed,sha256:sha,estimate,fit,eligible:!reason,reason:reason||null,variant:v,...(diagnosticHint?{diagnosticHint}:{}),...(acquired?{acquired}:{}),...(research?{configurations,researchChoice,baselineFit,configurationPlanVerified:typeof research.help==='string'&&/--(?:ctx-size|n-gpu-layers|gpu-layers)\b/.test(research.help)&&typeof h.runtimes?.[r]?.version==='string'&&h.runtimes[r].version.trim().length>0}:{})};
}
async function managedFreeBytes(home,deps,observed){
 try{
  if(deps.diskFree){const bytes=await deps.diskFree(home);return Number.isSafeInteger(bytes)&&bytes>=0?bytes:null;}
  const dir=path.join(home,'managed-models');let root=home;
  try{const st=await fsp.lstat(dir);if(!st.isDirectory()||st.isSymbolicLink())return null;root=dir;}catch(e){if(e.code!=='ENOENT')return null;}
  const st=await fsp.statfs(root),free=Number(st.bavail)*Number(st.bsize);
  if(!Number.isSafeInteger(free)||free<0)return null;
  return Number.isSafeInteger(observed)&&observed>=0?Math.min(free,observed):free;
 }catch{return null;}
}
const reservationKey=v=>stableHash({repo:v.repo,revision:v.revision,filename:v.files?.[0]?.path,sha256:v.files?.[0]?.sha256});
function inspectAdmissionPrior(state,store,sha){
 const prior=state.admissionEvidence?.[sha];
 if(!prior)return null;
 // Interrupted state publication retains the blocker and discards all
 // favorable samples. It cannot authorize a launch, even if an orphan
 // archive was appended before the crash.
 if(prior.pending===true)return {...prior,state:'blocked',positive:null,archiveId:null,pending:undefined};
 let row;try{row=typeof prior.archiveId==='string'?store?.get?.(prior.archiveId):null;}catch{return {};}
 if(row?.kind!=='plan'||row.payload?.kind!=='owned-admission-evidence'||row.payload?.artifactId!=='sha256:'+sha||!row.payload.evidence||typeof row.payload.evidence!=='object'||stableHash(row.payload.evidence)!==stableHash({...prior,archiveId:undefined}))return {}; // invalid prior fails closed
 return prior;
}
function admissionReview(c,state,store,{at,cycleId,commit=false,settings,persistState}){
 const o=c.admissionEvidence;
 if(!o)return null;
 const prior=inspectAdmissionPrior(state,store,o.sha256);
 const decision=advanceAdmission(prior,o,{at,cycleId:commit?cycleId:(prior?.positive?.cycleId??cycleId),minimumIntervalMs:Math.max(10000,settings.stabilizationSeconds*1000)});
 if(commit&&decision.next&&decision.reason!=='invalid-prior-admission-evidence'){
  state.admissionEvidence??={};
  if(prior||Object.keys(state.admissionEvidence).length<ADMISSION_LIMIT){
   const next={...decision.next,archiveId:undefined};
   // Archive before atomic state publication. An orphan archive cannot grant
   // readmission; only state referencing the exact archived evidence can.
   const unchanged=prior&&typeof prior.archiveId==='string'&&prior.state===next.state&&stableHash(prior.blocked)===stableHash(next.blocked)&&stableHash(prior.last)===stableHash(next.last)&&stableHash(prior.positive)===stableHash(next.positive);
   if(!unchanged){
    // Write fail-closed intent before appending the archive. After a crash,
    // reconstruction never counts the interrupted observation as favorable.
    state.admissionEvidence[o.sha256]={...next,state:'blocked',positive:null,pending:true,archiveId:null};persistState();
    const archiveId=add(store,'plan',{kind:'owned-admission-evidence',artifactId:'sha256:'+o.sha256,measured:false,runtimeStarted:false,reason:decision.reason,evidence:next});
   state.admissionEvidence[o.sha256]={...next,pending:undefined,archiveId};persistState();}
  }else if(!prior)decision.reason='admission-ledger-full-retain';
 }
 if(o.eligible===true&&!decision.allow){c.eligible=false;c.reason='Admission held: '+decision.reason;}
 return {artifactId:'sha256:'+o.sha256,allow:decision.allow,reason:decision.reason,state:decision.next?.state??null,measured:false,runtimeStarted:false};
}
async function preview({home,store,refresh,signal,persist=true,deps={},settings=readAutomationSettings(home),state=stateAt(home),now=Date.now,manualModelId=null,manualForce=false,lowDiskDiscovery=false,operationalHeadroomBytes=0}){
 const detect=deps.detect??detectHardware,discover=deps.discover??discoverModels;
 let ssdCache=null;
 if(settings.ssdMode==='ngram-cache'){
  const st=await fsp.lstat(settings.ssdCachePath);
  if(!st.isFile()||st.isSymbolicLink()||st.size<=0||st.size>Math.floor(settings.maxSsdGiB*GIB))throw Error('Selected SSD n-gram cache must be a regular file within the SSD ceiling');
  ssdCache=await fingerprint(settings.ssdCachePath,signal);
 }
 const detected=await detect({diskPath:home,llamaBinary:settings.binary}),freeBytes=await managedFreeBytes(home,deps,detected.disk?.freeBytes),h={...detected,disk:{...detected.disk,freeBytes}},runtime=runtimeFor(h,settings),scope=scopeFor(h,runtime,settings,ssdCache?.sha256);
 let ssdBlocker=null;
 if(settings.ssdMode!=='off'&&runtime){
  try{
   const probe=deps.engineCapabilities??(async()=>{
    const {inspectExecutable}=await import('./runtime.js');
    const {installedEngineCapabilities,engineRegistry}=await import('./engine-profile.js');
    return installedEngineCapabilities({id:'llama.cpp',...engineRegistry().registered['llama.cpp'],version:h.runtimes?.[runtime]?.version??null},await inspectExecutable(settings.binary)).optimizations.ngramCache;
   });
   const cap=await probe();
   if(settings.ssdMode==='ngram-cache'?!cap?.static:!cap?.dynamic)ssdBlocker=cap?.dynamicBlocker??'Selected engine does not support the requested n-gram optimization';
  }catch{ssdBlocker='Selected engine optimization capability could not be verified';}
 }
 let row=latestAutomationCatalog(store);
 let catalogId=row?.id??null;
 let reusedCatalog=false,missingCatalog=false;
 let research=null;
 if(settings.researchMode==='balanced'&&runtime){
   const module=deps.configResearch??await import('./config-research.js');
   const help=deps.researchHelp?await deps.researchHelp(settings.binary):await (await import('./runtime.js')).inspectExecutable(settings.binary);
   research={...module,help,store};
 }
 if(refresh||lowDiskDiscovery){
  if(signal?.aborted)throw Error('Discovery cancelled');
  const prior=row?.payload.exploration??null,plan=planExploration(settings,prior);
  const gpuFree=Math.max(0,...(h.gpus??[]).filter(g=>g.vendor==='nvidia').map(g=>Number(g.freeBytes)||0));
  const memoryCeiling=Math.min(settings.maxMemoryGiB*GIB,runtime==='llama.cpp-cuda'?Math.max(0,gpuFree-256*2**20):h.memory?.availableBytes??0);
  const headerCeilingBytes=Math.max(1,Math.min(settings.maxModelGiB*GIB,memoryCeiling));
  const headerTargetBytes=Math.max(1,headerCeilingBytes*.86); // leave rough context/runtime overhead; not an admission gate
  const useLocalOnly=lowDiskDiscovery&&!settings.localOnly;
  const data=await discover({huggingFace:!settings.localOnly&&!useLocalOnly,query:settings.query,sort:'auto',pipelineTag:'text-generation',formats:['gguf'],maxPages:settings.discoveryPages,pageSize:plan.budget.pageSize,maxRepos:settings.discoveryRepos,
    searchLanes:plan.selected,maxRetries:1,enrichBaseConfig:true,enrichGgufHeaders:true,maxHeaderProbes:2,qualityAwareHeaders:settings.mode==='automatic'&&settings.benchmarkMode==='agent'&&!manualModelId,
    ...(settings.mode==='automatic'&&!manualModelId&&!settings.localOnly&&!useLocalOnly?{rotateHeaders:{previous:row?.payload.headerRotation??null,previousVariants:row?.payload.discoveryQuery===settings.query?row.payload.variants??[]:[],now:now(),excludeShas:[...new Set([...Object.values(state.attempts).filter(a=>a.status==='completed'&&(a.workloadScope===scope||a.scope===scope)).map(a=>a.sha256),...Object.entries(state.owned).filter(([,e])=>e.deletedAt&&e.ownerWeightReleaseCompletedId).map(([sha])=>sha)])]}}:{}),
    // Bound all range reads to at most 128 MiB across repo detail requests. Larger tokenizer
    // tables may still be incomplete; don't relax complete metadata/launch guards.
    maxHeaderBytes:Math.min(8*2**20,Math.floor(128*2**20/(2*settings.discoveryRepos))),headerTargetBytes,headerCeilingBytes,localRoots:await rootsFor(settings,home),maxFiles:2000,signal});
  const pagination=data.sources?.find(x=>x.source==='huggingface')?.pagination??data.pagination??[];
  data.exploration=settings.localOnly||useLocalOnly?prior:advanceExploration(plan,{pagination});
  if(useLocalOnly){
   // Existing immutable public descriptors are not fresh discovery. Recheck
   // their fit against current hardware/disk and independently rescan local
   // roots; never reuse stale local entries or advance remote lane cursors.
   const cached=Array.isArray(row?.payload?.variants)&&(!settings.query||row.payload.discoveryQuery===settings.query)?row.payload.variants.filter(v=>v?.source==='huggingface'):[];
   reusedCatalog=cached.length>0;missingCatalog=!reusedCatalog;
   data.variants=[...(data.variants??[]).filter(v=>v?.source==='local'),...cached].slice(0,2000);data.incomplete=true;
   row={id:catalogId,payload:data};
  }else{
   if(persist){add(store,'hardware',h);catalogId=add(store,'catalog',{...data,automationCatalog:true,discoveryQuery:settings.query});}else catalogId=null;row={id:catalogId,payload:data};
  }
 }
 // Rotating discovery lanes must not strand an already-owned artifact or
 // interrupted exact immutable transfer. Recover only descriptors already
 // recorded in this private catalog, and reapply all current admission gates.
 const variants=[...(row?.payload.variants??[])].slice(0,1500),knownIds=new Set(variants.map(v=>v.id)),nowMs=now(),reacqBlocks=domainReacquisitionBlocks(state,store);
 const pending=new Map(),resourceBackoff=new Map();
 for(const a of Object.values(state.attempts))if(a.status==='failed'&&HASH.test(a.sha256??'')&&(a.partialPreserved===true||a.pendingVariant||/cancel|timeout|interrupt|network|stream|transient/i.test(a.reason??'')))pending.set(a.sha256,a);
 for(const a of Object.values(state.attempts))if(a.status==='failed'&&a.resourceDeferred===true&&a.workloadScope===scope&&HASH.test(a.sha256??'')&&(!resourceBackoff.has(a.sha256)||Date.parse(a.retryAt)>Date.parse(resourceBackoff.get(a.sha256).retryAt)))resourceBackoff.set(a.sha256,a);
 if(!settings.localOnly&&settings.allowDownloads&&(pending.size||Object.keys(state.owned).length)){
  for(const [sha,attempt] of pending){const v=attempt.pendingVariant;if(v?.source==='huggingface'&&v.files?.[0]?.sha256===sha&&!knownIds.has(v.id)&&variants.length<2000){variants.push(v);knownIds.add(v.id);}}
  for(const [sha,entry] of Object.entries(state.owned)){const v=entry.sourceVariant;if((!entry.deletedAt||process.platform==='linux'&&settings.domainBackfillReacquire&&entry.deletedAt&&!['gguf-owned-header','gguf-resumable-prefix'].includes(v?.shape?.metadataSource))&&v?.source==='huggingface'&&v.files?.[0]?.sha256===sha&&!knownIds.has(v.id)&&variants.length<2000){variants.push(v);knownIds.add(v.id);}}
  for(const catalog of store.list({kind:'catalog',limit:12}).filter(r=>r.payload.automationCatalog===true))for(const v of catalog.payload.variants??[]){
   const sha=v.files?.[0]?.sha256;
   if(v.source==='huggingface'&&HASH.test(sha??'')&&(pending.has(sha)||state.owned[sha]&&!state.owned[sha].deletedAt)&&!knownIds.has(v.id)&&variants.length<2000){variants.push(v);knownIds.add(v.id);}
  }
 }
 const hostLoad=hostLoadEvidence({state,store,hardware:h,runtime,scope,settings,scopeFor:archived=>scopeFor(archived,runtime,settings,ssdCache?.sha256),now:nowMs});
 const adaptiveRisk=verifyAdaptiveContentionRisk(hostLoad.adaptiveContentionRisk,{store,hardware:h,runtime,binary:settings.binary,benchmarkMode:settings.benchmarkMode,fitPolicy:settings.fitPolicy,contextTokens:settings.contextTokens,maxMemoryBytes:Math.floor(settings.maxMemoryGiB*GIB),scope,ssdMode:settings.ssdMode,now:nowMs});
 const managed=path.join(home,'managed-models'),views=[];
 for(const v of variants){
  const sha=v.files?.[0]?.sha256,entry=HASH.test(sha??'')?pending.get(sha):null,own=HASH.test(sha??'')?state.owned[sha]:null;
  let acquired=null,admissionVariant=v;
  if(v.source==='huggingface'&&(entry||own)&&settings.allowDownloads&&!settings.localOnly){
   const partial=entry?await resumePrefixBytes({variant:v,bytes:v.weightBytes,sha256:sha},managed):0;
   let owned=false;
   if(own&&!own.deletedAt)owned=await exactOwnedArtifact(v,own,managed);
   if(partial||owned){const resource=owned?resourceBackoff.get(sha):null;const retryAt=resource?.retryAt??(owned?null:entry?.retryAt)??null;acquired={reservationKey:reservationKey(v),resumeBytes:partial,owned,retryAt,resourceBackoff:!!(resource&&Date.parse(resource.retryAt)>nowMs),backoff:!!(retryAt&&Date.parse(retryAt)>nowMs),now:nowMs,manual:manualModelId===v.id,force:manualForce===true};}
  }
  // When a rotated Hub Range probe did not provide complete metadata,
  // recover only the bounded header of this exact managed partial. The prefix
  // itself is still unverified; the later full checksum/preflight gates remain.
  let prefixHeader=null,ownedHeader=null;
  if((settings.fitPolicy==='maximum-capacity'||state.admissionEvidence?.[sha])&&acquired?.owned&&(v.shape?.metadataComplete!==true||['gguf-resumable-prefix','gguf-owned-header'].includes(v.shape?.metadataSource))){
   ownedHeader=await inspectOwnedGgufHeader(v,managed,own);
   if(ownedHeader.status==='complete'){
    admissionVariant={...v,shape:ownedHeader.shape};
    acquired.ownedHeader={status:'complete',bytesRead:ownedHeader.bytesRead,previousPublisherShaVerified:true,publisherRevalidationRequired:true,identity:ownedHeader.identity};
   }else acquired.ownedHeader={status:ownedHeader.status,reason:ownedHeader.reason,bytesRead:ownedHeader.bytesRead??null,conflicts:ownedHeader.conflicts??[]};
  }else if(settings.fitPolicy==='maximum-capacity'&&acquired?.resumeBytes>=4&&(v.shape?.metadataComplete!==true||v.shape?.metadataSource==='gguf-resumable-prefix')){
   prefixHeader=await inspectResumableHeader(v,managed);
   if(prefixHeader.status==='complete'){
    admissionVariant={...v,shape:prefixHeader.shape};
    acquired.prefixHeader={status:'complete',bytesRead:prefixHeader.bytesRead,publisherShaVerified:false,provisional:true,identity:prefixHeader.identity};
   }else acquired.prefixHeader={status:prefixHeader.status,reason:prefixHeader.reason,bytesRead:prefixHeader.bytesRead??null,publisherShaVerified:false,provisional:true};
  }
  const view=candidateView(admissionVariant,h,runtime,settings,scope,state,settings.ssdMode==='ngram-dynamic'?Math.floor(settings.maxSsdGiB*GIB):ssdCache?.size??0,ssdBlocker,research,acquired,adaptiveRisk);
  if(v.headerProbe?.status==='conflict'||v.metadataCarry===true&&v.headerProbe?.status!=='complete'){view.eligible=false;view.reason='Exact immutable publisher/GGUF metadata not admitted: '+(v.headerProbe?.reason??'pending-header-proof');}
  if(own?.cacheEviction?.phase==='intent'||own?.cacheEviction?.phase==='uncertain'){view.eligible=false;view.reason='Owned cache eviction intent requires identity reconciliation; no reacquisition';}
  if(own?.deletedAt&&own.cacheEviction?.phase==='completed'){
   const e=own.cacheEviction;
   let intent,completion;try{intent=store.get(e.intentId);completion=store.get(e.completedId);}catch{}
   const archiveVerified=intent?.payload?.kind==='owned-cache-eviction-intent'&&completion?.payload?.kind==='owned-cache-eviction-completed'&&intent.payload.artifactId==='sha256:'+sha&&completion.payload.artifactId==='sha256:'+sha&&completion.payload.intentId===e.intentId&&completion.payload.status==='path-absent-verified'&&intent.payload.category===e.category&&intent.payload.revision===v.revision&&intent.payload.bytes===v.weightBytes;
   if(!archiveVerified){view.eligible=false;view.reason='Cache eviction archive identity unverified; no reacquisition';}

   if(e.category==='static-standalone-role-incompatible'){view.eligible=false;view.reason='Exact immutable artifact previously verified as standalone-ineligible speculative draft';}
   else if(e.category==='static-memory-policy'){
    // Archived exact prior identity is sufficient for *review only*, not
    // for publisher verification of a file not present. The same two-cycle
    // evidence gate governs any future download of this evicted descriptor.
    if(archiveVerified&&inspectAdmissionPrior(state,store,sha)?.archiveId)view.evictedReacquisitionReview=true;
    else{view.eligible=false;view.reason='Evicted static-cap artifact has no intact prior admission proof';}
    const key=materialKeyFor(view,{runtime,version:h.runtimes?.[runtime]?.version,settings});
    const margin=(view.fit?.usableBytes??0)-(view.fit?.requiredBytes??Infinity);
    if(e.materialKey===key||view.variant.shape?.metadataComplete!==true||!['gguf-header','gguf-owned-header'].includes(view.variant.shape?.metadataSource)||margin<Math.max(CACHE_EVICTION_MARGIN,Math.ceil((view.fit?.requiredBytes??Infinity)*.02))){view.eligible=false;view.reason='Previously evicted immutable artifact awaiting materially changed complete fit evidence and headroom';}
   }
  }
  if(acquired?.owned&&own?.staticModelRole?.standaloneEligible===false&&own.staticModelRole.architecture==='eagle3'){view.modelRole=own.staticModelRole;view.eligible=false;view.reason=own.staticModelRole.reason;}
  if(ownedHeader&&ownedHeader.status!=='complete'){
   view.eligible=false;view.reason='Exact owned GGUF header not complete: '+ownedHeader.reason;
  }
  if(['gguf-resumable-prefix','gguf-owned-header'].includes(v.shape?.metadataSource)&&!acquired?.owned&&!acquired?.resumeBytes){
   view.eligible=false;view.reason='Provisional GGUF metadata source no longer present';
  }
  if(prefixHeader&&prefixHeader.status!=='complete'){
   view.eligible=false;view.reason='Exact resumable GGUF header not provisionally complete: '+prefixHeader.reason;
  }
  if(acquired?.resumeBytes>=4)acquired.reserve=!!(prefixHeader?.status==='incomplete'||view.eligible||/^Outside guarded disk headroom/.test(view.reason??'')||/^No untested compatible configuration/.test(view.reason??'')&&view.configurations?.some(x=>x.eligible));
  if(acquired?.backoff&&!(acquired.manual&&acquired.force&&acquired.resumeBytes>0&&!acquired.resourceBackoff)){view.eligible=false;view.reason=acquired.resourceBackoff?'Owned artifact waiting for resource stabilization backoff':'Exact partial transfer waiting for normal backoff';}
  const config=view.researchChoice?.configuration??(!research?{launchConfig:baseLaunchConfig(runtime,settings)}:null);
  const rotationConfigs=config?[config]:(view.configurations??[]);
  const rotation=rotationConfigs.map(configuration=>resourceRotationFor({candidate:view,state,store,hardware:h,runtime,settings,scope,now:nowMs,configuration})).filter(Boolean).sort((a,b)=>b.at-a.at)[0];
  if(rotation){view.resourceRotation=rotation;if(rotation.active&&view.eligible){view.eligible=false;view.reason='Verified no-child resource deferral: temporary rotation cooldown';}}
  const isHistoricalOnly=process.platform==='linux'&&settings.domainBackfillReacquire&&own?.deletedAt&&Object.values(state.attempts).some(a=>a.sha256===sha&&a.status==='completed');
  if(isHistoricalOnly&&(view.eligible||['Already tested for this hardware/runtime/benchmark identity','No untested compatible configuration available in bounded research mode'].includes(view.reason))){view.eligible=false;view.reason='Historical domain-only candidate (ordinary acquisition prohibited)';view.domainReacquisitionOnly=true;}
  if(reacqBlocks.unknown||reacqBlocks.retirementUnsettled||reacqBlocks.blocked.has(sha)||view.installed&&Object.entries(state.owned).some(([id,e])=>reacqBlocks.blocked.has(id)&&e.file&&canonicalPathEqual(e.file,v.files?.[0]?.path))){view.eligible=false;view.reason='Unresolved historical domain reacquisition; no ordinary benchmark or download';view.domainReacquisitionBlocked=true;}
  views.push(view);
 }
 // A restored verified public-owned descriptor is the sole identity of a
 // managed download. Avoid scheduling a second local alias for the exact
 // same regular file; never suppress unrelated/imported copies by name.
 const suppressedManagedAliases=[],verifiedOwned=new Map();
 for(const v of views)if(!v.installed&&v.acquired?.owned===true&&v.sha256){
   const own=state.owned[v.sha256];if(own&&!own.deletedAt&&await exactOwnedArtifact(v.variant,own,managed))verifiedOwned.set(own.file,{view:v,own});
 }
 const filtered=[];
 for(const v of views){
   const local=v.installed&&v.variant?.source==='local'&&v.variant?.files?.length===1?v.variant.files[0]?.path:null;
   let suppressed=false;
   if(typeof local==='string'&&path.isAbsolute(local)){
    try{const actual=await fsp.realpath(local),match=verifiedOwned.get(actual)??[...verifiedOwned.values()].find(x=>canonicalPathEqual(x.own.file,actual)),st=await exactStat(o=>fsp.lstat(local,o));
      if(Object.entries(state.owned).some(([sha,e])=>reacqBlocks.blocked.has(sha)&&e.file&&canonicalPathEqual(e.file,actual))){v.eligible=false;v.reason='Unresolved historical domain reacquisition; no ordinary benchmark or download';v.domainReacquisitionBlocked=true;}

      if(match&&canonicalPathEqual(local,actual)&&st.isFile()&&!st.isSymbolicLink()&&sameMetadata(st,match.own)&&v.variant.weightBytes===match.own.size){
       suppressedManagedAliases.push({localId:v.id,publicId:match.view.id,sha256:match.view.sha256,revision:match.view.variant.revision,bytes:match.own.size,identity:'exact-canonical-owned-file',ino:match.own.ino,dev:match.own.dev,mtimeMs:match.own.mtimeMs,...(match.own.mtimeNs!==undefined?{mtimeNs:match.own.mtimeNs}:{})});suppressed=true;
      }
    }catch{/* Unverified or missing aliases retain ordinary review. */}
   }
   if(!suppressed)filtered.push(v);
 }
 const candidates=rankCandidates(filtered,{attempts:state.attempts,scope,benchmarkMode:settings.benchmarkMode,now:nowMs});
 const pendingTransfers=pendingAcquisitions(filtered);
 prioritizeAcquisitions(candidates,freeBytes,pendingTransfers,settings.maxPendingDownloads,operationalHeadroomBytes);
 const ranked=rankResourceRotation(applyHostLoadRanking(candidates,hostLoad,settings.fitPolicy));
 const observed=new Set();
 for(const c of ranked){
  const o=observationFor(c,{scope,runtime,version:h.runtimes?.[runtime]?.version,settings,evictedVerified:c.evictedReacquisitionReview===true});
  if(!o||observed.has(o.sha256))continue;observed.add(o.sha256);
  // Preview does not count as a separate stable interval or persist evidence.
  c.admissionEvidence=o;c.eligibilityBeforeAdmission=c.eligible;c.reasonBeforeAdmission=c.reason;
  c.admissionReview=admissionReview(c,state,store,{at:nowMs,cycleId:'preview',settings});
 }
 const acquisition=acquisitionSummary(pendingTransfers,freeBytes,settings.maxPendingDownloads);
 const cachePressure=planCachePressure({candidates:ranked,attempts:state.attempts,owned:state.owned,freeBytes,pending:acquisition,protectedShas:[state.best?.sha256,stagedQueue(state.stagedStudy).active?.sha256].filter(Boolean)});

 return {schema:1,settings,hardware:h,runtime,scope,catalogId,catalogReuse:{reusedCatalog,missingCatalog,lowDiskDiscovery},candidates:ranked,suppressedManagedAliases,hostLoad,adaptiveRisk,acquisition,cachePressure,exploration:row?.payload.exploration??null,ssdCacheSha256:ssdCache?.sha256??null,errors:row?.payload.errors??[],incomplete:row?.payload.incomplete??false};
}
export async function previewAutomation({home,store,refresh=false,signal,deps={}}){
 if(!refresh)return preview({home,store,refresh,signal,deps});
 const release=acquireLock(home);
 try{return await preview({home,store,refresh,signal,deps});}finally{release();}
}
function lockStatus(home){
 try{
  const row=read(path.join(home,'run.lock'),null,4096);
  if(!row)return {locked:false,owner:'none'};
  if(row.host!==os.hostname()||!Number.isInteger(row.pid)||row.pid<1)return {locked:true,owner:'unknown'};
  try{process.kill(row.pid,0);return {locked:true,owner:'running-local',pid:row.pid,at:row.at??null};}
  catch(e){return {locked:true,owner:e.code==='ESRCH'?'stale-local':'unknown',pid:row.pid,at:row.at??null};}
 }catch{return {locked:true,owner:'unknown'};}
}
export function getAutomationStatus({home,store,now=Date.now}){
 const settings=readAutomationSettings(home),s=stateAt(home),lock=lockStatus(home);
 const archives=store?.list({kind:'plan',payloadKind:'automation-cycle',limit:30}).map(r=>{
  const p=r.payload;
  return {id:r.id,at:r.at,kind:p.kind,status:p.status,reason:p.reason??null,runtime:p.runtime,benchmarkMode:p.benchmarkMode??'agent',catalogId:p.catalogId,startedAt:p.startedAt,finishedAt:p.finishedAt,nextDueAt:p.nextDueAt,downloadedBytes:p.downloadedBytes,best:p.best,bestHeldout:p.bestHeldout??[],aiDecision:p.aiDecision??null,policyDecision:p.policyDecision??null,retentionActions:p.retentionActions??[],acquisition:p.acquisition??null,acquisitionAfter:p.acquisitionAfter??null,admissionDecisions:p.admissionDecisions??[],cachePressure:p.cachePressure??null,hostLoadingDeferrals:p.hostLoadingDeferrals??[],hostLoadingSummary:p.hostLoadingSummary??null,adaptiveHostContention:p.adaptiveHostContention??null,cacheEvictionActions:p.cacheEvictionActions??[],domainReacquisition:p.domainReacquisition??null,historicalDomainCadence:p.historicalDomainCadence??null,results:p.results,discoveryErrors:p.discoveryErrors,catalogIncomplete:p.catalogIncomplete,diskBlocked:p.diskBlocked??null,diskDispatchDeferral:p.diskDispatchDeferral??null,coverageCompletion:p.coverageCompletion??null,dualRating:p.dualRating??null,naturalPython:p.naturalPython??null,catalogReuse:p.catalogReuse??null};
 })??[];
 return {schema:1,settings,lock,running:lock.owner==='running-local',lastStartedAt:s.lastStartedAt,lastFinishedAt:s.lastFinishedAt,nextDueAt:s.nextDueAt,due:!s.nextDueAt||Date.parse(s.nextDueAt)<=now(),failures:s.failures,completed:Object.values(s.attempts).filter(x=>x.status==='completed').length,ownedArtifacts:Object.values(s.owned).filter(x=>!x.deletedAt).length,best:s.best,stagedStudy:stagedQueue(s.stagedStudy),coverageCompletion:s.coverageCompletion?.active?{artifactId:'sha256:'+s.coverageCompletion.active.artifactSha,cohortId:s.coverageCompletion.active.cohortId,initialKnown:s.coverageCompletion.active.known,expected:s.coverageCompletion.active.expected,expires:s.coverageCompletion.active.expires,status:s.coverageReuse?.[s.coverageCompletion.active.cohortId]?.status??'held'}:null,studies:studySummaries(s.attempts),aiDaily:s.aiDaily??null,policyDaily:s.policyDaily??null,archives};
}
async function sandboxChoice(p){
 if(p.sandboxImage!=='auto')return p.sandboxImage;
 try{
  const {stdout}=await exec('podman',['images','--format','json'],{timeout:5000,maxBuffer:2*1024*1024,env:childEnvironment()});
  const rows=JSON.parse(stdout);for(const image of rows)for(const tag of image.Names??image.RepoTags??[])if(/^(?:docker\.io\/library\/)?python:3\.(?:11|12|13)(?:-slim(?:-[a-z]+)?)?$/.test(tag))return tag;
 }catch{}
 return null;
}
/** An explicit manual retry may bypass failed-attempt backoff only if its exact
 * immutable artifact has a regular, recognizable resumable prefix. No completed ID is retried. */
async function exactOwnedArtifact(v,own,managed){
 if(!own||own.deletedAt||v.source!=='huggingface'||v.gated===true||v.private===true||v.files?.length!==1||own.sha256!==v.files[0]?.sha256||own.size!==v.weightBytes)return false;
 try{
  const expected=await downloadHfGguf({repo:v.repo,revision:v.revision,filename:v.files[0].path,sizeBytes:v.weightBytes,sha256:v.files[0].sha256,destinationRoot:managed,maxDownloadBytes:v.weightBytes,minDiskBytes:0,resume:true,dryRun:true});
  const st=await exactStat(o=>fsp.lstat(own.file,o));
  return st.isFile()&&!st.isSymbolicLink()&&sameMetadata(st,own)&&canonicalPathEqual(await fsp.realpath(own.file),expected.output)&&within(await fsp.realpath(managed),expected.output);
 }catch{return false;}
}
async function resumePrefixBytes(candidate,managed){return inspectResumablePrefixBytes(candidate.variant,managed);}
async function hasResumePrefix(candidate,managed){return (await resumePrefixBytes(candidate,managed))>0;}
async function fingerprint(file,signal,{strict=false}={}){
 const st=await exactStat(o=>fsp.lstat(file,o));if(!st.isFile()||st.isSymbolicLink()||strict&&(st.nlink!==1||st.uid!==process.getuid()||(st.mode&0o022)!==0))throw Error('Model is not a regular local file');
 const hash=createHash('sha256');let n=0;
 for await(const b of fs.createReadStream(file,{signal,highWaterMark:1024*1024,...(strict?{flags:fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW}:{})})){hash.update(b);n+=b.length;if(n>st.size)throw Error('Model changed during hash');}
 const after=await exactStat(o=>fsp.lstat(file,o));
 if(n!==st.size||!sameMetadata(after,st))throw Error('Model changed during hash');
 return {sha256:hash.digest('hex'),...metadataIdentity(st)};
}
const within=(root,file)=>{if(process.platform==='win32'){root=normalWindowsPath(root);file=normalWindowsPath(file);if(!root||!file)return false;}const rel=path.relative(root,file);return rel&&rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel);};
async function deleteOwned(entry,managed,signal,{strictProof=null,assertDual}={}){
 if(typeof assertDual!=='function')throw Error('Fresh dual retention gate required');
 if(entry.deletedAt)return false;
 const root=await fsp.realpath(managed),actual=await fsp.realpath(entry.file);
 if(!canonicalPathEqual(actual,entry.file)||!within(root,actual))throw Error('Owned artifact path no longer safe');
 const fp=await fingerprint(actual,signal,{strict:!!strictProof});
 if(fp.sha256!==entry.sha256||!sameMetadata(fp,entry))throw Error('Owned artifact changed; refusing deletion');
 const st=await exactStat(o=>fsp.lstat(actual,o));if(st.isSymbolicLink()||!sameMetadata(st,fp))throw Error('Owned artifact changed before deletion');
 if(strictProof&&(!st.isFile()||st.nlink!==1||st.uid!==process.getuid()||(st.mode&0o022)!==0||!sameFullMetadata(st,strictProof.metadata)||!canonicalPathEqual(await fsp.realpath(actual),entry.file)))throw Error('Strict cache eviction identity changed before unlink');
 if(signal?.aborted)throw Error('Owned artifact deletion cancelled');
 assertDual();await fsp.unlink(actual);if(strictProof){const dir=await fsp.open(path.dirname(actual),fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{await dir.sync();}finally{await dir.close();}}return true;
}
function studySummaries(attempts,scope){
 const groups=new Map();
 for(const row of Object.values(attempts)){if(!row.configuration?.studyKind||!row.sha256||(scope&&row.workloadScope!==scope))continue;const key=row.sha256+':'+row.workloadScope+':'+(row.configuration.studyGroupIdentity??'legacy-unverified');const group=groups.get(key)??[];group.push(row);groups.set(key,group);}
 return [...groups.values()].map(rows=>({artifact:rows[0].sha256,workloadScope:rows[0].workloadScope,kind:rows[0].configuration.studyKind,attempted:rows.length,completed:rows.filter(r=>r.status==='completed').length,failed:rows.filter(r=>r.status==='failed').length,...(rows[0].configuration.studyKind==='context'?contextCapacity(rows):taguchiSummary(rows))}));
}
function resultSummary(store,result){
 const row=result?.resultId?store.get(result.resultId):null;
 const ids=row?.payload.reportIds??[];
 const study=ids.map(id=>store.get(id)).find(r=>r?.kind==='plan'&&r.payload.kind==='scheduled-study');
 if(study){const p=study.payload;return {benchmarkMode:'study',studyMatched:p.matched===true,matched:p.matched===true,studyIdentity:p.studyIdentity,repetitions:p.repetitions,strictSuccessRate:p.strictSuccessRate??null,correctTasksPerMinute:p.correctTasksPerMinute??null,studyReport:p.report??null,memorySafety:row.payload.memorySafety??null,archiveIds:[row.id,...ids]};}
 const agent=ids.map(id=>store.get(id)).find(r=>r?.kind==='agent'&&r.payload.level==='quick'&&r.payload.kind==='run');
 const perf=ids.map(id=>store.get(id)).find(r=>r?.kind==='performance'&&r.payload.kind==='run');
 const summary=agent?.payload.summary,mode=row?.payload.benchmarkMode??'agent';
 const held=ids.map(id=>store.get(id)).find(r=>r?.kind==='agent'&&r.payload.kind==='run'&&['standard-heldout','standard-heldout-screening',PRACTICAL_PROTOCOL].includes(r.payload.level));
 const hp=held?.payload,hs=hp?.summary,practical=hp?.level===PRACTICAL_PROTOCOL,ps=hp?.practicalScorecard;
 const heldout=hp?{level:hp.level,requestedCases:hp.requestedCases,measured:hs?.measured??null,strictSuccessRate:hs?.strictSuccessRate??null,correctTasksPerMinute:hs?.correctTasksPerMinute??null,comparable:Boolean((!practical||(ps?.protocol===PRACTICAL_PROTOCOL&&ps.complete===true&&ps.measured===hp.requestedCases&&ps.requested===hp.requestedCases&&ps.strictSuccessRate===hs?.strictSuccessRate&&Math.abs(ps.correctTasksPerMinute-hs?.correctTasksPerMinute)<1e-9&&HASH.test(ps.fingerprint??'')))&&hp.requestedCases>0&&hp.completedCases===hp.requestedCases&&hs?.measured===hp.requestedCases&&hs?.attempted===hp.requestedCases&&!hs.infrastructureFailures&&!hs.disabled&&!hs.cancelled&&Array.isArray(hp.caseIds)&&hp.caseIds.length===hp.requestedCases),workloadId:stableHash({...(practical?{suite:PRACTICAL_PROTOCOL,fixtureFingerprint:ps?.fingerprint??null}:{suite:'badgr.synthetic.v1'}),level:hp.level,caseIds:hp.caseIds,budget:hp.profileConfig?.budget,seed:hp.profileConfig?.seed,framework:hp.framework??'reference',frameworkVersion:hp.frameworkVersion??null}),archiveId:held.id}:null;
 const domain=ids.map(id=>store.get(id)).find(r=>r?.kind==='agent'&&r.payload.kind==='run'&&r.payload.level==='domain-scorecard-v1');
 const professional=ids.map(id=>store.get(id)).find(r=>r?.kind==='agent'&&r.payload.kind==='run'&&r.payload.level==='professional-work-v1');
 const coverage=ids.map(id=>store.get(id)).find(r=>r?.kind==='plan'&&r.payload.kind==='coverage-batch');
 const judge=ids.map(id=>store.get(id)).find(r=>r?.kind==='plan'&&r.payload.kind==='scheduled-ai-judge');
 return {benchmarkMode:mode,heldout,...(practical&&ps?{practicalScorecard:ps}:{}),...(domain?{domainScorecard:domain.payload.domainScorecard}:{}),...(professional?{professionalScorecard:professional.payload.professionalScorecard}:{}),...(coverage&&row?.payload.completed===true&&row.payload.memorySafety?.breach===null&&row.payload.memorySafety?.cleanup?.confirmed===true?{coverageReport:coverage.payload.coverageReport}:{}),aiJudge:judge?.payload.records??[],...(row?.payload.stabilization?{stabilization:row.payload.stabilization}:{}),...(row?.payload.memorySafety?{memorySafety:row.payload.memorySafety}:{}),...(row?.payload.optimizationEvidence?{optimizationEvidence:row.payload.optimizationEvidence}:{}),generationTokensPerSecond:perf?.payload.summary?.generationTokensPerSecond?.median??null,comparable:mode==='inference'?perf?.payload.comparable===true:null,qualityEvaluated:mode==='agent',...(summary?.failurePatterns?{failurePatterns:summary.failurePatterns}:{}),archiveIds:[...(row?[row.id]:[]),...ids],strictSuccessRate:summary?.strictSuccessRate??null,correctTasksPerMinute:summary?.correctTasksPerMinute??null,measured:mode==='inference'?perf?.payload.summary?.completed??null:summary?.measured??null};
}
function bestFor(s,scope){
 const candidates=Object.values(s.attempts).filter(a=>a.status==='completed'&&a.scope===scope);
 return candidates.filter(a=>a.benchmarkMode==='inference'?a.comparable===true&&Number.isFinite(a.generationTokensPerSecond):Number.isFinite(a.strictSuccessRate)&&Number.isFinite(a.correctTasksPerMinute))
  .sort((a,b)=>a.benchmarkMode==='inference'?b.generationTokensPerSecond-a.generationTokensPerSecond||a.id.localeCompare(b.id):b.strictSuccessRate-a.strictSuccessRate||b.correctTasksPerMinute-a.correctTasksPerMinute||a.id.localeCompare(b.id))[0]??null;
}
function previousComparable(store,scope,sha,runtime,context){
 const guarded=new Set(store.list({kind:'plan',payloadKind:'scheduled-result',limit:10000}).filter(r=>r.payload.completed===true&&r.payload.memorySafety?.breach===null&&r.payload.memorySafety?.cleanup?.confirmed===true).map(r=>r.payload.scheduleRunId));
 let offset=0;while(true){const rows=store.list({kind:'agent',runsOnly:true,limit:1000,offset});const found=rows.find(r=>{
  const p=r.payload;
  if(p.kind!=='run'||p.level!=='quick'||p.artifactId!=='sha256:'+sha||p.summary?.measured!==4||p.summary?.attempted!==4||p.summary?.infrastructureFailures||p.summary?.disabled||p.summary?.cancelled||!Number.isFinite(p.summary?.strictSuccessRate)||!Number.isFinite(p.summary?.correctTasksPerMinute)||p.runtimeKind!==runtime||!p.hardware?.runtimes?.[runtime]?.version)return false;
  const cfg=p.profileConfig;
  if(p.scheduled&&Number.isFinite(cfg?.maxMemoryBytes)&&!guarded.has(p.scheduleRunId))return false;
  if(cfg?.optimization)return false;
  return cfg?.budget?.context===context&&cfg.budget.maxTokens===256&&cfg.budget.timeoutMs===60000&&cfg.budget.requestTimeoutMs===30000&&cfg.seed===42&&cfg.launchConfig?.gpuLayers===(runtime==='llama.cpp-cpu'?0:99)&&cfg.launchConfig?.contextTokens===context&&p.summary?.timeouts===0&&scopeFor(p.hardware,runtime,{contextTokens:context})===scope;
 });if(found)return found;if(rows.length<1000)return null;offset+=1000;}
}
function archiveCompletion(store,key){return store.findCompletedAutomation(key);}
export async function runAutomation({home,store,force=false,modelId,dryRun=false,signal,now=Date.now,deps={}}){
 const release=acquireLock(home);
 try{
  const p=readAutomationSettings(home),s=stateAt(home),manual=typeof modelId==='string'&&modelId.length>0;
  const base={schema:1,settings:p,startedAt:nowISO(now),results:[],catalogId:null,best:s.best,nextDueAt:s.nextDueAt};
  if(!dryRun&&!manual&&(!p.enabled||p.mode!=='automatic'))return {...base,status:'disabled',reason:'Enable automatic mode in preferences, or select one model manually.'};
  if(!dryRun&&!manual&&!force&&s.nextDueAt&&Date.parse(s.nextDueAt)>now())return {...base,status:'not-due'};
  if(!dryRun){const pythonCleanup=pythonCrossWorkStatus(store);if(pythonCleanup.blocked)return {...base,status:'blocked',reason:'Previous Python session cleanup is not verified; no benchmark or managed mutation started',pythonCleanup,archiveId:null};}
  const unattended=!dryRun&&!manual&&!force&&p.allowDownloads&&!p.localOnly;
  const stateBytes=()=>{try{return fs.statSync(stateFile(home)).size}catch{return 0}};
  const operationalHeadroomBytes=unattended?OPERATIONAL_TRANSFER_HEADROOM_BYTES:0;
  const diskBefore=unattended?diskPressure(await managedFreeBytes(home,deps),stateBytes()):null;
  const freshDispatchHeadroom=async()=>{
   if(!unattended)return true;
   const evidence=diskPressure(await managedFreeBytes(home,deps),stateBytes());
   if(evidence&&!evidence.critical)return true;
   // A verified transfer must not imply that archive/dispatch space is still
   // present. Preserve ownership, no runtime start or invented score.
   base.diskDispatchDeferral={kind:'pre-dispatch-disk-write-headroom',evidence,measured:false,runtimeStarted:false};
   return false;
  };
  if(diskBefore?.critical)return {...base,status:'blocked',reason:'Managed filesystem too close to reserve for safe archive writes; no work started',diskBlocked:{kind:'disk-write-headroom',...diskBefore,measured:false,runtimeStarted:false},nextDueAt:diskBackoffAt(now(),p.intervalHours),archiveId:null};
  const deadline=AbortSignal.any([AbortSignal.timeout(p.maxRunMinutes*60000),...(signal?[signal]:[])]);
  const started=now(),save=()=>atomicPrivateJson(stateFile(home),s),priorReacqBlocks=domainReacquisitionBlocks(s,store),domainReacqBlocked=sha=>priorReacqBlocks.unknown||priorReacqBlocks.retirementUnsettled||priorReacqBlocks.blocked.has(sha);
  if(priorReacqBlocks.retirementUnsettled&&!dryRun)return {...base,status:'blocked',reason:'Previous quarantine retirement is unresolved; explicit reconciliation required before any benchmark or acquisition'};
  // Ordinary unlink boundaries must consult current ledger/intent evidence, not
  // the cycle-start view: a historical transfer can create ownership mid-cycle.
  const liveDomainReacqBlocked=sha=>domainReacquisitionFilter(s,store)(sha);
  // Fresh archive plus durable state under automation then schedule locks.
  // Existing per-operation legacy proof remains mandatory, including its own
  // intent replay; the dual gate is an additional veto, never authorization.
  const dualVeto=(sha,operation)=>{const d=freshDualMutationVeto({store,state:stateAt(home),artifactSha:sha,operation});if(d.veto||operation==='ordinary-acquisition'||operation==='historical-reacquisition-transfer')return d;const reason=naturalPythonRetentionVeto({store,artifactSha:sha,operation});return reason?{veto:true,reason,mutationAuthorized:false}:d;};
  const assertDual=(sha,operation)=>{const v=freshManagedMutationVeto({store,state:stateAt(home),artifactSha:sha,operation});if(v.veto)throw Object.assign(Error((v.reason.startsWith('python-session-')?'Python session cleanup veto: ':v.reason.startsWith('natural-python-')?'Natural Python opportunity retention veto: ':'Dual rating retention veto: ')+v.reason),{retryable:operation.endsWith('acquisition')||operation==='historical-reacquisition-transfer'});};
  const deleteWithDual=async(entry,managed,operation,strictProof=null,verifySupplemental=null)=>{
   const gate=()=>{assertDual(entry.sha256,operation);if(verifySupplemental&&!verifySupplemental())throw Error('Closed dual ordinary proof changed before unlink');};gate();
   return (deps.deleteOwned??deleteOwned)(entry,managed,deadline,{strictProof,assertDual:gate});
  };
  if(!dryRun)for(const a of Object.values(s.attempts))if(a.status==='acquiring'){a.status='failed';a.reason='Interrupted acquisition before publication';a.finishedAt=nowISO(now);a.partialPreserved=true;}
  if(!dryRun){s.lastStartedAt=base.startedAt;s.nextDueAt=new Date(started+Math.min(p.intervalHours,1)*HOUR).toISOString();save();}
  let failed=false,previewed=null,downloaded=0,dispatched=0,acquisitions=0,researchHelp=null,domainReacqDispatched=false;
  try{
   if(!dryRun){
    for(const [identity,row] of Object.entries(s.practicalFollowups??{}))if(['reserved','unknown-cleanup'].includes(row.status)){
     const previous=store.findLatestScheduledAutomation(identity);
     if(row.status==='reserved'||previous){settlePracticalFollowup(s,identity,{store,lifecycle:previous,now:now(),executed:previous?1:undefined});save();}
    }
    if(Object.values(s.practicalFollowups??{}).some(r=>r.status==='unknown-cleanup'))throw Error('Previous practical follow-up cleanup is unverified; new runtime work blocked');
   }
   previewed=await preview({home,store,refresh:!manual||!latestAutomationCatalog(store),signal:deadline,persist:!dryRun,deps,settings:p,state:s,now,manualModelId:manual?modelId:null,manualForce:force,lowDiskDiscovery:diskBefore?.low===true,operationalHeadroomBytes});
   base.catalogReuse=previewed.catalogReuse;base.catalogId=previewed.catalogId;base.suppressedManagedAliases=previewed.suppressedManagedAliases;base.acquisition=previewed.acquisition;base.hostLoad=previewed.hostLoad;base.adaptiveHostContention=previewed.adaptiveRisk;
   let pendingTransfers=pendingAcquisitions(previewed.candidates);
   if(dryRun)return {...base,status:'preview',runtime:previewed.runtime,candidates:previewed.candidates,errors:previewed.errors};
   ordinaryWork:{
   const dualRemaining=()=>Math.max(0,p.maxRunMinutes*60000-(now()-started));
   // Existing durable holds are reconciled even after opt-out; no new
   // dispatch on manual/forced cycles or disabled rating preference.
   if((!manual&&p.dualRatings)||hasDualAutomationEvidence(s,store)){
    save(); // durable state before exact dual replay; no new legacy queue yet
    const dualSettings=force||manual||now()>=p.dualRatingCutoffAt?{...p,dualRatings:false}:p;
    base.dualRating=await advanceNaturalDualRating({home,state:s,store,settings:dualSettings,hardware:previewed.hardware,now,remainingMs:dualRemaining,signal:deadline,execute:deps.execute??runScheduledWorkflow,verifySource:deps.verifyRunnerSource??verifyRunnerSource,...(deps.dualCollectLocal?{collectLocal:deps.dualCollectLocal}:{}),canDispatch:freshDispatchHeadroom});
    if(base.dualRating.attempted||base.dualRating.active&&!base.dualRating.ordinaryMayContinue&&(dualSettings.dualRatings||base.dualRating.reason==='awaiting-exact-lifecycle'||base.dualRating.reason==='unverified-evidence')){
     if(base.dualRating.attempted)dispatched++;
     base.reason='Independent dual rating opportunity: '+base.dualRating.reason;break ordinaryWork;
    }
   }
   if(p.pythonCodingAuto||hasNaturalPythonEvidence(store)){
    save();
    base.naturalPython=await advanceNaturalPythonOpportunity({home,state:s,store,settings:p,hardware:previewed.hardware,selectSandbox:()=> (deps.sandboxChoice??sandboxChoice)(p),now,remainingMs:dualRemaining,signal:deadline,verifySource:deps.verifyRunnerSource??verifyRunnerSource,canDispatch:freshDispatchHeadroom,allowDispatch:!manual&&!force});
    if(base.naturalPython.attempted||base.naturalPython.action==='hold'){if(base.naturalPython.attempted)dispatched++;base.reason='Independent natural Python opportunity: '+base.naturalPython.reason;break ordinaryWork;}
   }
   let candidates=manual?previewed.candidates.filter(c=>c.id===modelId):previewed.candidates;
   const admissionCycle=randomUUID();
   const commitAdmissions=rows=>rows.flatMap(c=>{
    if(!c.admissionEvidence)return [];
    c.eligible=c.eligibilityBeforeAdmission;c.reason=c.reasonBeforeAdmission;
    const review=admissionReview(c,s,store,{at:now(),cycleId:admissionCycle,commit:true,settings:p,persistState:save});
    return review?[review]:[];
   });
   base.admissionDecisions=commitAdmissions(candidates);base.cachePressure=previewed.cachePressure;save();

   if(manual&&!candidates.length)throw Error('Model is not in the current discovered catalog; refresh discovery');
   // A pinned metadata conflict is a static admission rejection, not a
   // measured runtime failure. Record evidence in this private cycle; retain
   // the owned bytes for reconciliation rather than deleting on a guess.
   base.hostLoadingDeferrals=candidates.filter(c=>c.hostLoading?.applicable&&c.hostLoading.allowed===false&&c.reason===c.hostLoading.reason).map(c=>({artifactId:c.sha256?'sha256:'+c.sha256:null,model:c.model,revision:c.variant.revision??null,retention:c.acquired?.owned?'retained-owned':'not-acquired',measured:false,runtimeStarted:false,evidence:c.hostLoading}));
   base.hostLoadingSummary={eligibleCandidates:previewed.candidates.filter(c=>c.eligible).length,eligibleExamples:previewed.candidates.filter(c=>c.eligible).slice(0,8).map(c=>({id:c.id,model:c.model,bytes:c.bytes})),loadingDeferrals:base.hostLoadingDeferrals.length,retryCondition:'Rediscover with fresh host telemetry; adaptive caution expires after bounded evidence age.',adaptiveRiskExpiresAt:previewed.adaptiveRisk?.expiresAt??null};
   base.staticFilenameRejections=candidates.filter(c=>c.filenameRejection).slice(0,128).map(c=>({...c.filenameRejection,model:c.model}));
   base.staticModelRoleRejections=candidates.filter(c=>c.modelRole?.standaloneEligible===false).map(c=>({schema:1,artifactId:c.sha256?'sha256:'+c.sha256:null,revision:c.variant.revision??null,model:c.model,category:'static-standalone-role-incompatible',measured:false,runtimeStarted:false,role:c.modelRole,retention:c.acquired?.owned?'retained-existing-policy':'not-acquired'}));
   base.staticMetadataRejections=candidates.filter(c=>c.acquired?.owned&&c.acquired.ownedHeader?.reason==='pinned-header-shape-conflict').map(c=>({
    schema:1,artifactId:'sha256:'+c.sha256,revision:c.variant.revision,model:c.model,category:'static-metadata-conflict',
    measured:false,runtimeStarted:false,retention:'retained-unreconciled-metadata',publisherRevalidationRequired:true,
    bytesRead:c.acquired.ownedHeader.bytesRead,conflicts:c.acquired.ownedHeader.conflicts
   }));

   if(!previewed.runtime&&candidates.length)throw Error('No installed supported llama-server runtime detected');
   if(previewed.errors.length)failed=true;
   const research=p.researchMode==='balanced',study=research&&['context','taguchi'].includes(p.researchKnobs);
   const queue=s.stagedStudy=stagedQueue(s.stagedStudy);
   const staged=stagedEnabled(p)&&!manual;
   const stagedIdentity=queueIdentity({scope:previewed.scope,runtime:previewed.runtime,version:previewed.hardware.runtimes?.[previewed.runtime]?.version??null,binary:p.binary,settings:p});
   const promoteOwned=async()=>{
    if(!staged||queue.active||deadline.aborted)return;
    const choices=[],previouslyPromoted=new Set(Object.values(s.attempts).filter(a=>a.stagedPromotionIdentity===stagedIdentity).map(a=>a.sha256));
    for(const [key,attempt] of Object.entries(s.attempts)){
     if(attempt.status!=='completed'||attempt.workloadScope!==previewed.scope||attempt.strictSuccessRate<p.promotionMinStrict||attempt.configuration?.studyKind||previouslyPromoted.has(attempt.sha256))continue;
     const c=previewed.candidates.find(c=>!c.installed&&c.sha256===attempt.sha256&&!c.domainReacquisitionBlocked&&!c.domainReacquisitionOnly);
     if(c&&await exactOwnedArtifact(c.variant,s.owned[c.sha256],path.join(home,'managed-models')))choices.push({key,attempt,ownedVerified:true});
    }
    const enqueued=enqueuePromotion(queue,{choices,scope:previewed.scope,identity:stagedIdentity,settings:p,store,now:now()});if(enqueued){s.attempts[enqueued.baselineKey].stagedPromotionIdentity=stagedIdentity;save();}
   };
   const reconcilePending=()=>{
    if(!queue.active?.pending)return;
    const row=store.findLatestScheduledAutomation(queue.active.pending.key),l=row?.payload;
    const cleanup=Boolean(l?.memorySafety?.cleanup?.confirmed===true||l?.resourceDeferral?.runtimeStarted===false);
    if(l?.completed===true&&cleanup&&l.memorySafety?.breach===null){
     const metrics=resultSummary(store,{resultId:row.id});
     settleStageCell(queue,{status:metrics.studyMatched?'completed':'failed',metrics,lifecycleId:row.id,cleanupVerified:true,reason:'incomplete-study-archive',now:now()});
    }else settleStageCell(queue,{status:'failed',lifecycleId:row?.id,cleanupVerified:cleanup,reason:l?'study-lifecycle-incomplete':'study-reservation-interrupted-unknown-cleanup',now:now()});
    save();
   };
   if(!manual){reconcilePending();if(queue.active&&!queue.active.pending&&queue.active.stage!=='blocked-cleanup'&&(!staged||queue.active.identity!==stagedIdentity||now()>=queue.active.expiresAt)){finishPromotion(queue,!staged?'disabled':queue.active.identity!==stagedIdentity?'runtime-or-policy-changed':'study-expired',{now:now()});save();}await promoteOwned();}

   // Preview integration supplies configurations using one installed-help probe;
   // fallback here keeps low-level callers safe and independently testable.
   if(research&&candidates.some(c=>c.eligible&&!Array.isArray(c.configurations))){
    try{const probe=deps.researchHelp??(async()=>{const {inspectExecutable}=await import('./runtime.js');return inspectExecutable(p.binary);});researchHelp=await probe();}catch{researchHelp='';}
   }
   const configFor=c=>!study&&Array.isArray(c.configurations)&&c.configurations.length?c.configurations:research?planConfigurations({model:c.variant,hardware:previewed.hardware,runtime:previewed.runtime,help:researchHelp??'',settings:{...p,studyHistory:Object.values(s.attempts).filter(a=>a.sha256===c.sha256&&a.workloadScope===previewed.scope).map(a=>({...a,studyIdentity:a.configuration?.studyIdentity})),studyBaseScope:previewed.scope}}):[{id:'baseline',label:'Baseline',baseline:true,launchConfig:baseLaunchConfig(previewed.runtime,p),eligible:c.eligible,fit:c.fit}];
   const choose=(c,sha,{allowManual=true}={})=>{
    const configurations=configFor(c);
    if(research&&sha){
     for(const cfg of configurations.filter(x=>x.eligible)){
      const scope=configurationScope(previewed.scope,{binary:p.binary,version:previewed.hardware.runtimes?.[previewed.runtime]?.version,fitPolicy:p.fitPolicy,configuration:cfg});
      const key=researchArtifactKey(scope,sha),archived=archiveCompletion(store,key);
      if(archived&&s.attempts[key]?.status!=='completed'){s.attempts[key]={id:c.id,model:c.model,scope,workloadScope:previewed.scope,configuration:cfg,sha256:sha,status:'completed',...resultSummary(store,{resultId:archived.id})};save();}
     }
    }
    if(!research){const configuration=configurations[0];return {configuration,scope:previewed.scope,key:sha?artifactKey(previewed.scope,sha):null};}
    return selectConfiguration({configurations,baseScope:previewed.scope,artifactSha:sha,settings:p,hardware:previewed.hardware,runtime:previewed.runtime,attempts:s.attempts,store,manual:allowManual&&manual,force:allowManual&&force,verifiedResume:c.acquired?.resumeBytes>0,verifiedOwned:c.acquired?.owned===true,now:now()});
   };
   const cooldownForChoice=(choice,sha)=>{
    if(!choice?.key||!sha||p.ssdMode!=='off'||manual)return null;
    const hint=s.attempts[choice.key]?.startupCooldown;
    if(!hint?.archiveIds?.length)return null;
    const engineVersion=previewed.hardware.runtimes?.[previewed.runtime]?.version??null,nowMs=now();
    const proof=startupCooldown({store,key:choice.key,lifecycleId:hint.archiveIds[0],artifactSha:sha,runtime:previewed.runtime,engineVersion,now:nowMs});
    const launchConfig=effectiveStartupLaunchConfig(choice.configuration.launchConfig,{runtime:previewed.runtime,contextTokens:choice.configuration.contextTokens??p.contextTokens,fitPolicy:p.fitPolicy});
    return activeStartupCooldown(proof,{artifactSha:sha,runtime:previewed.runtime,engineVersion,launchConfig,now:nowMs})?proof:null;
   };
   const bestCurrent=()=>research?bestResearchResult(s.attempts,previewed.scope,p.benchmarkMode):bestFor(s,previewed.scope);
   const managed=path.join(home,'managed-models');
   await fsp.mkdir(managed,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e});
   if((await fsp.lstat(managed)).isSymbolicLink())throw Error('Managed artifact directory cannot be a symlink');
   let historicalSlotUsed=false,cadencePreselected=false,preselected=null;
   const retained=sha=>p.retention==='keep-all'||(p.retention==='keep-best'&&bestCurrent()?.sha256===sha)?true:
    protectsArtifact(queue,sha)&&queue.active?.stage!=='blocked-cleanup'&&!queue.active?.pending&&queue.active.expiresAt>now()?queue.active.expiresAt:false;
   const reconcileCoverage=()=>{
    for(const [cohort,r] of Object.entries(s.coverageReuse??{}))if(r.pending){
     const previous=store.findLatestScheduledAutomation(r.pending);
     settleCoverageReuse(s,cohort,{now:now(),lifecycle:previous,store,executed:previous?1:undefined});save();
    }
   };
   const coverageAvailable=()=>!Object.values(s.coverageReuse??{}).some(r=>r.status==='unknown-cleanup')&&Object.keys(s.coverageReuse??{}).length<1000&&Math.max(0,p.maxRunMinutes*60000-(now()-started))>=45000&&!deadline.aborted;
   let holdSource=null,holdSourceChecked=false,completionRecoveryBlocked=false;
   const coverageProtected=sha=>completionRecoveryBlocked||heldCoverageArtifact(s,sha);
   const liveCoverageProtected=sha=>{
    if(coverageProtected(sha))return true;
    const current=inspectCompletionOrphan(s,store);
    if(!['active','none'].includes(current.status)){completionRecoveryBlocked=true;base.coverageCompletion={status:'retained-ambiguous-or-unpublished-hold',measured:false,runtimeStarted:false};return true;}
    return false;
   };
   const currentHoldSource=async()=>{
    if(!holdSourceChecked){holdSourceChecked=true;try{const source=await (deps.verifyRunnerSource??verifyRunnerSource)({signal:deadline});if(validSourceProof(source))holdSource=source;}catch{}}
    return holdSource;
   };
   const refreshCompletionHold=async()=>{
    if(!s.coverageCompletion?.active||completionRecoveryBlocked)return;
    const active=validatedCompletionHold(s,store);
    if(!active){completionRecoveryBlocked=true;base.coverageCompletion={status:'retained-invalid-hold-proof',measured:false,runtimeStarted:false};return;}
    const source=await currentHoldSource();let reason=completionReleaseReason(active,s,{enabled:completionEnabled(p),scope:previewed.runtime&&typeof previewed.hardware.runtimes?.[previewed.runtime]?.version==='string'?previewed.scope:active.scope,sourceDigest:source?stableHash(source):null,now:now(),protocol:p.domainTier==='professional'?'professional-work-v1':p.domainTier==='agentic'?'agentic-rating-v1':'domain-scorecard-v1',studyPolicy:p.domainStudyPolicy});
    // A crash or a separately finalized exact cohort can leave no terminal
    // scheduler marker. Release only on complete immutable chain evidence,
    // and never while a runtime/cleanup reservation remains unresolved.
    if(!reason&&!coverageCompletionCleanupRisk(s,active))try{if(verifyFinalizationChain(store,active.cohortId).known.size===active.expected)reason='cohort-completed';}catch{}
    if(reason){
     const release=envelope('plan',{kind:'coverage-completion-release-v1',schema:1,holdId:active.archiveId,holdDigest:active.archiveDigest,cohortId:active.cohortId,artifactId:'sha256:'+active.artifactSha,reason,releasedAt:now(),measured:false,runtimeStarted:false});store.add(release);
     releaseCompletionHold(s,store.get(active.archiveId),release);save();const archiveId=release.id;
     base.coverageCompletion={status:'released',cohortId:active.cohortId,artifactId:'sha256:'+active.artifactSha,reason,archiveId,measured:false,runtimeStarted:false};return;
    }
    base.coverageCompletion={status:'held',cohortId:active.cohortId,artifactId:'sha256:'+active.artifactSha,initialKnown:active.known,expected:active.expected,expires:active.expires,archiveId:active.archiveId,measured:false,runtimeStarted:false};
   };
   const reuseArgs=(sourceProof,remainingMs)=>({settings:p,state:s,store,candidates:previewed.candidates.filter(c=>!c.domainReacquisitionBlocked&&!c.domainReacquisitionOnly),scope:previewed.scope,hardware:previewed.hardware,runtime:previewed.runtime,sourceProof,configurations:configFor,retained,verifyOwned:(c,entry)=>exactOwnedArtifact(c.variant,entry,managed),now:now(),remainingMs});
   const ensureCompletionHold=async(candidates)=>{
    if(manual||study||completionRecoveryBlocked||!completionEnabled(p)||s.coverageCompletion?.active||deadline.aborted||Object.values(s.coverageReuse??{}).some(r=>r.status==='unknown-cleanup'||r.pending))return;
    const eligible=candidates.filter(c=>c&&!c.installed&&!c.domainReacquisitionBlocked&&!c.domainReacquisitionOnly&&completionKeyUnused(s,c.sha256,previewed.scope));
    if(!eligible.length)return;
    const source=await currentHoldSource();if(!source)return;
    const choice=await selectCoverageReuse({...reuseArgs(source,p.maxRunMinutes*60000),candidates:eligible,retained:()=>true,rankChoices:true,allowBackoff:true});
    if(!choice||choice.budgetMs<45000||deadline.aborted||liveDomainReacqBlocked(choice.artifactSha))return;
    const row=envelope('plan',holdOpenPayload(choice,{scope:previewed.scope,sourceDigest:stableHash(source),now:now(),studyPolicy:p.domainStudyPolicy}));store.add(row);
    activateCompletionHold(s,row);save();base.coverageCompletion={status:'opened',cohortId:choice.cohortId,artifactId:'sha256:'+choice.artifactSha,initialKnown:choice.known,expected:choice.expected,expires:choice.expires,quality:choice.quality,archiveId:row.id,measured:false,runtimeStarted:false};
   };
   const chooseRetainedCoverage=async()=>{
    if(!coverageAvailable())return null;
    const sourceProof=await (deps.verifyRunnerSource??verifyRunnerSource)({signal:deadline});
    const args=reuseArgs(sourceProof,Math.max(0,p.maxRunMinutes*60000-(now()-started)));
    const hold=validatedCompletionHold(s,store);
    if(hold&&!completionRecoveryBlocked&&completionEnabled(p)&&hold.scope===previewed.scope&&validSourceProof(sourceProof)&&hold.sourceDigest===stableHash(sourceProof)&&hold.expires>now()){
     const selected=await selectCoverageReuse({...args,candidates:args.candidates.filter(c=>c.sha256===hold.artifactSha),retained:sha=>sha===hold.artifactSha?hold.expires:false,preferredCohort:hold.cohortId});
     if(selected)return {...selected,completionHold:true};
    }
    // One hold never authorizes other cohorts on the same artifact.
    const ordinary={...args,candidates:args.candidates.filter(c=>!heldCoverageArtifact(s,c.sha256))};
    return await selectCoverageReuse(ordinary)??await selectDomainBackfill(ordinary);
   };
   {
    const recovery=inspectCompletionOrphan(s,store);
    if(recovery.status==='ambiguous'){completionRecoveryBlocked=true;base.coverageCompletion={status:'retained-ambiguous-hold-archive',measured:false,runtimeStarted:false};}
    else if(recovery.status==='recoverable'){if(recovery.releasePending)releaseCompletionHold(s,recovery.releasePending.open,recovery.releasePending.release);restoreClosedCompletion(s,recovery.closed??[]);if(recovery.row)activateCompletionHold(s,recovery.row);save();}
   }
   await refreshCompletionHold();
   const prepareHistoricalReacquisition=async(image=null)=>{
    let choice=null,reacquisition=null;
     if(!choice&&p.domainBackfillReacquire&&process.platform!=='linux')base.domainReacquisition={status:'deferred',reason:'Independent guarded domain reacquisition currently requires Linux',measured:false};
     if(!choice&&p.domainBackfillReacquire&&process.platform==='linux'&&!deadline.aborted){
      let releaseTransfer=null,plan=null,entry=null,transferred=0;
      try{
       // Both process-private automation and independent scheduler locks are
       // held throughout the fresh plan, intent, transfer, and ownership commit.
       releaseTransfer=acquireLock(path.join(home,'schedule'));
       const live=await preview({home,store,refresh:false,signal:deadline,persist:false,deps,settings:p,state:s,now,lowDiskDiscovery:diskBefore?.low===true,operationalHeadroomBytes});
       if(live.scope!==previewed.scope||live.runtime!==previewed.runtime)throw Error('Current hardware/runtime scope changed before domain acquisition');
       const currentSource=await (deps.verifyRunnerSource??verifyRunnerSource)({signal:deadline});
       const planResult=await planDomainReacquisition({settings:p,state:{...s,best:bestCurrent()},store,candidates:live.candidates,scope:live.scope,hardware:live.hardware,runtime:live.runtime,sourceProof:currentSource,configurations:c=>c.configurations??[{id:'baseline',launchConfig:baseLaunchConfig(live.runtime,p),eligible:c.fit?.allowed===true,fit:c.fit}],managed,freeBytes:await managedFreeBytes(home,deps),pending:pendingAcquisitions(live.candidates),remainingTransferBytes:Math.max(0,Math.floor(p.maxDownloadGiB*GIB-downloaded)),remainingMs:Math.max(0,p.maxRunMinutes*60000-(now()-started)),remainingCandidates:p.maxCandidates-Math.max(acquisitions,dispatched),operationalHeadroomBytes,now:now()});
       base.domainReacquisition={status:planResult.status,reason:planResult.reason,measured:false};
       if(planResult.plan){
        plan=planResult.plan;
        const selected=live.candidates.find(c=>c.sha256===plan.artifactSha&&c.variant.revision===plan.descriptor.revision);
        if(!selected)throw Error('Historical candidate changed');
        const approved=image??await (deps.sandboxChoice??sandboxChoice)(p);
        if(!approved)throw Error('No approved sandbox for historical domain work');
        await (deps.verifySandbox??(async image=>new PodmanSandbox({image}).verify()))(approved);
        // Recheck the projected allowance before durable historical intent.
        // After intent, existing exact absence/ownership reconciliation applies.
        const liveFree=await managedFreeBytes(home,deps);
        if(!Number.isSafeInteger(liveFree)||liveFree<plan.transferBytes+plan.diskReserveBytes)throw Error('Current projected transfer headroom insufficient before historical intent');
        // Archive first: orphan intents block future ordinary/coverage acquisition.
        assertDual(plan.artifactSha,'historical-reacquisition-transfer');
        const prepared=prepareReacquisitionIntent({plan,state:s,store,now:now()}),intent=envelope('plan',prepared.payload);store.add(intent);domainReacqDispatched=true;
        entry={...prepared.entry,intentId:intent.id};s.domainReacquisitions??={};s.domainReacquisitions[plan.id]=entry;save();
        const contract=reacquisitionTransferContract({plan,entry,intent,now:now()});
        entry=contract.entry;s.domainReacquisitions[plan.id]=entry;save();
        // Re-prove absence and live free space immediately before transfer. A
        // sandbox verification or intent write may have consumed time/space.
        const absence=await proveDomainArtifactAbsent({managed,owned:s.owned[plan.artifactSha],descriptor:plan.descriptor,maxDownloadBytes:contract.download.maxDownloadBytes,maxTransferBytes:contract.download.maxTransferBytes,minDiskBytes:plan.diskReserveBytes});
        if(absence.status!=='verified-absent'||!canonicalPathEqual(absence.output,plan.expectedOutput)||absence.freeBytes<plan.transferBytes+plan.diskReserveBytes||deadline.aborted||plan.expiresAt-now()<plan.transferAllowanceMs+plan.requiredDomainMs)throw Error('Current transfer absence, disk or deadline changed');
        assertDual(plan.artifactSha,'historical-reacquisition-transfer');
        acquisitions++;
        const d=await (deps.download??downloadHfGguf)({...contract.download,destinationRoot:managed,signal:deadline,assertManagedMutation:()=>assertDual(plan.artifactSha,'historical-reacquisition-transfer')});
        transferred=d.downloadedBytes??0;downloaded+=transferred;
        // No reuse or resume; prove new exact canonical single-link ownership.
        const fileProof=await verifyNewDomainArtifact({managed,plan,download:d,signal:deadline}),file=fileProof.path,fp={sha256:fileProof.sha256,...metadataIdentity(fileProof)};
        entry=validateReacquisitionTransfer({plan,entry,download:d,fileProof,now:now()});
        // Preserve old owned descriptor in immutable acquisition archive before replacing it.
        const old=s.owned[plan.artifactSha];
        if(stableHash(old)!==plan.priorOwnedDigest)throw Error('Prior ownership changed during reacquisition');
        const newOwned={file,...fp,createdAt:nowISO(now),sourceVariant:selected.variant,cacheEvictionEligible:p.ownedCachePolicy==='evict-reacquirable',domainReacquisitionId:plan.id};
        const acquisitionId=add(store,'plan',{kind:'domain-reacquisition-verified',artifactId:'sha256:'+plan.artifactSha,intentId:intent.id,planId:plan.id,priorOwnedDigest:plan.priorOwnedDigest,previousDeletionAt:old.deletedAt,priorRetentionDecisionId:old.retentionDecisionId??null,priorCacheEviction:old.cacheEviction??null,bytes:fp.size,publisherShaVerified:true,measured:false,runtimeStarted:false});
        assertDual(plan.artifactSha,'historical-reacquisition-transfer');
        s.owned[plan.artifactSha]=newOwned;s.domainReacquisitions[plan.id]={...entry,acquisitionId,retention:plan.retention};save();
        if(plan.retention!=='retain-under-current-policy')await verifyCacheEvictionArtifact(selected.variant,newOwned,managed,{signal:deadline});
        const budgetMs=Math.min(plan.domainBudgetMs,plan.expiresAt-now(),Math.max(0,p.maxRunMinutes*60000-(now()-started)));
        if(budgetMs<plan.requiredDomainMs)throw Error('Insufficient guarded domain time after transfer');
        if(!await freshDispatchHeadroom())throw Error('Insufficient current disk headroom after exact historical transfer; artifact retained');
        reacquisition={plan,selected,approved};
        choice={cohortId:plan.id,backfill:{...plan.backfill,artifactOrigin:'reacquired-exact-publisher',reacquisitionIntentId:intent.id,reacquisitionIntentDigest:stableHash(intent),reacquisitionVerifiedId:acquisitionId,reacquisitionVerifiedDigest:stableHash(store.get(acquisitionId))},manifest:{budget:plan.budget},artifactSha:plan.artifactSha,baselineKey:plan.baselineKey,candidate:selected,entry:newOwned,known:0,expected:p.domainTier==='professional'?24:27,expires:plan.expiresAt,launchConfig:plan.launchConfig,budgetMs};
        base.domainReacquisition={status:'artifact-verified',artifactId:'sha256:'+plan.artifactSha,acquisitionId,transferredBytes:transferred,measured:false};
       }
      }catch(e){
       if(!transferred&&Number.isSafeInteger(e.downloadedBytes)&&e.downloadedBytes>=0){downloaded+=e.downloadedBytes;transferred=e.downloadedBytes;}
       if(plan&&entry){
        const current=s.domainReacquisitions?.[plan.id]??entry;
        s.domainReacquisitions[plan.id]=unresolvedReacquisition(current,String(e.message).slice(0,200),now());save();
       }
       if(entry)failed=true;
       base.domainReacquisition={status:entry?'unresolved':'deferred',reason:String(e.message).slice(0,200),transferredBytes:transferred,artifactId:plan?'sha256:'+plan.artifactSha:null,planId:plan?.id??null,measured:false};choice=null;reacquisition=null;
      }finally{releaseTransfer?.();}
     }
    return {choice,reacquisition};
   };

   const retentionReports=new Map(),dualTerminalAttempted=new Set();
   const cleanTerminalOwned=async()=>{
    if(historicalSlotUsed||domainReacqDispatched)return 0;
    if(study&&p.retention==='keep-best')return false;
    if(p.retention==='keep-all'||deadline.aborted)return 0;
    const released=Object.keys(s.coverageCompletion?.used??{}).map(key=>validatedReleasedCompletion(s,store,key)).filter(h=>h&&h.scope===previewed.scope);
    if(!research&&!released.length&&!Object.hasOwn(s,'dualRatingHeads')&&!hasNaturalPythonEvidence(store))return 0;
    if(!study)s.best=bestCurrent();
    if(p.retention==='keep-best'&&!s.best)return 0;
    // Coordinate with the scheduler's owned-runtime lock as well as the
    // automation lock we already hold. Never remove a model while another job
    // can be starting/running; a stale or unknown lock is not bypassed.
    let releaseSchedule,removed=0;
    try{releaseSchedule=acquireLock(path.join(home,'schedule'));}
    catch{return 0;}
    try{
     const managed=path.join(home,'managed-models');
     let phaseBlocked=null;const terminal=[];
     for(const [sha,entry] of Object.entries(s.owned)){
      if(deadline.aborted)break;
      if(entry.deletedAt||['intent','uncertain'].includes(entry.cacheEviction?.phase)||protectsArtifact(queue,sha)||coverageProtected(sha)||p.retention==='keep-best'&&sha===s.best?.sha256)continue;
      phaseBlocked??=domainReacquisitionFilter(s,store);if(phaseBlocked(sha))continue;
      // Manual cycles may clean only their own selected exact artifact.
      const c=previewed.candidates.find(x=>!x.installed&&x.sha256===sha&&(!manual||x.id===modelId));
      if(!c)continue;
      let report;
      if(research)report=assessTerminalResearchGroup({configurations:configFor(c),planVerified:c.configurationPlanVerified===true,baseScope:previewed.scope,artifactSha:sha,settings:p,hardware:previewed.hardware,runtime:previewed.runtime,attempts:s.attempts,store,now:now(),allowTerminalFailures:p.deleteTerminalFailures===true,ownedDescriptor:entry.sourceVariant});
      else{
       const prior=released.find(h=>h.artifactSha===sha),legacyGuarded=prior&&guardedCompletionProof(store.findCompletedAutomation(prior.baselineKey),store,{artifactSha:sha,automationIdentity:prior.baselineKey,benchmarkMode:p.benchmarkMode}),dualGuarded=p.benchmarkMode==='agent'?closedDualOrdinaryEvidence({store,state:s,artifactSha:sha,scope:previewed.scope}):null,pythonGuarded=p.benchmarkMode==='agent'?closedNaturalPythonOrdinaryEvidence({store,state:s,artifactSha:sha,scope:previewed.scope}):null,guarded=legacyGuarded??dualGuarded??pythonGuarded;
       if(!guarded)continue;
       report={terminal:true,reason:legacyGuarded?'released-completion-hold-guarded-ordinary-baseline':dualGuarded?'closed-dual-obligation-guarded-ordinary-baseline':'closed-natural-python-guarded-ordinary-baseline',...(!legacyGuarded?(dualGuarded?{dualBaseline:dualGuarded}:{pythonBaseline:pythonGuarded}):{}),guardedCompleted:1,configurations:[],archiveIds:guarded.archiveIds,failureEvidence:[],supersededTransfers:[]};
      }
      if(!report.terminal){retentionReports.set(sha,{sha256:sha,status:'retained',reason:report.reason});continue;}
      terminal.push({sha,entry,c,report});
     }
     await ensureCompletionHold(terminal.map(x=>x.c));
     for(const {sha,entry,report} of terminal){
      if(deadline.aborted)break;
      if(liveCoverageProtected(sha)){retentionReports.set(sha,{sha256:sha,status:'retained',reason:'bounded-exact-partial-domain-completion-hold'});continue;}
      try{
       // Persist the exact archive-backed categorical decision first. This
       // record is an intent, not a claim that the file was actually deleted.
       if(liveDomainReacqBlocked(sha)){retentionReports.set(sha,{sha256:sha,status:'retained',reason:'historical-domain-intent-unresolved'});continue;}
       if(report.dualBaseline&&dualTerminalAttempted.has(sha))continue;
       const verifySupplemental=report.dualBaseline?()=>stableHash(closedDualOrdinaryEvidence({store,state:s,artifactSha:sha,scope:previewed.scope}))===stableHash(report.dualBaseline):report.pythonBaseline?()=>stableHash(closedNaturalPythonOrdinaryEvidence({store,state:s,artifactSha:sha,scope:previewed.scope}))===stableHash(report.pythonBaseline):null;
       if(verifySupplemental&&!verifySupplemental()){retentionReports.set(sha,{sha256:sha,status:'retained',reason:'closed-dual-ordinary-proof-changed'});continue;}
       if(dualVeto(sha,'terminal-research-retention').veto){retentionReports.set(sha,{sha256:sha,status:'retained',reason:'dual-rating-retention-veto'});continue;}
       if(report.dualBaseline)dualTerminalAttempted.add(sha);
       const decisionId=add(store,'plan',{kind:'owned-retention-decision',status:'verified-terminal-pending-unlink',artifactId:'sha256:'+sha,reason:report.reason,bytes:entry.size,guardedCompleted:report.guardedCompleted,noScore:report.guardedCompleted===0,configurations:report.configurations,archiveIds:report.archiveIds,failureEvidence:report.failureEvidence,supersededTransfers:report.supersededTransfers});
       phaseBlocked=null;
       phaseBlocked=domainReacquisitionFilter(s,store);
       if(phaseBlocked(sha)){retentionReports.set(sha,{sha256:sha,status:'retained',reason:'historical-domain-intent-unresolved'});continue;}
       if(liveCoverageProtected(sha)){retentionReports.set(sha,{sha256:sha,status:'retained',reason:'bounded-exact-partial-domain-completion-hold'});continue;}
       if(await deleteWithDual(entry,managed,'terminal-research-retention',null,verifySupplemental)){
        entry.deletedAt=nowISO(now);entry.retentionReason=report.reason;entry.retentionArchiveIds=report.archiveIds;entry.retentionDecisionId=decisionId;removed++;
        retentionReports.set(sha,{sha256:sha,status:'deleted',reason:report.reason,bytes:entry.size,guardedCompleted:report.guardedCompleted,configurations:report.configurations,archiveIds:report.archiveIds,failureEvidence:report.failureEvidence,supersededTransfers:report.supersededTransfers,decisionId});
        save();phaseBlocked=null;
       }
      }catch(e){retentionReports.set(sha,{sha256:sha,status:'retained',reason:'owned-identity-or-delete-unconfirmed'});failed=true;}
     }
    }finally{releaseSchedule();}
    return removed;
   };
   // Offer one exclusive historical opportunity every third opted-in natural
   // cycle. Selection is not authorization: the retained/transfer planner
   // independently verifies current fit, archive, source, disk, time and locks.
   // If no exact admissible plan exists, run ordinary work as usual.
   if(!manual&&!study&&p.domainStudy&&p.domainResume&&(p.domainBackfill||validatedCompletionHold(s,store))&&!deadline.aborted){
    const cadence=nextHistoricalCadence({state:s,store,now:now()});
    if(cadence.allowed){
     const row=envelope('plan',cadence.payload);store.add(row);s.historicalDomainCadence=cadencePointer(row);save();
     let decision='ordinary-slot',reason='periodic-ordinary-opportunity';
     if(cadence.payload.historicalSlot){
      cadencePreselected=true;
      try{
       reconcileCoverage();await refreshCompletionHold();
       if(coverageAvailable()){
        const choice=await chooseRetainedCoverage();
        if(choice&&choice.budgetMs>=45000&&!deadline.aborted&&await freshDispatchHeadroom()&&!deadline.aborted){preselected={choice,reacquisition:null};historicalSlotUsed=true;decision='historical-retained-slot';reason='exact-retained-coverage-admitted';}
        else if(p.domainBackfillReacquire&&!deadline.aborted){
         const prepared=await prepareHistoricalReacquisition();
         if(prepared.choice||domainReacqDispatched){preselected=prepared;historicalSlotUsed=true;decision=prepared.choice?'historical-reacquisition-slot':'historical-unresolved-slot';reason=base.domainReacquisition?.reason??base.domainReacquisition?.status??'historical-transfer-intent';}
         else{decision='ordinary-fallback';reason=base.domainReacquisition?.reason??'no-exact-historical-plan';}
        }else{decision='ordinary-fallback';reason='no-exact-retained-plan';}
       }else{decision='ordinary-fallback';reason='coverage-cleanup-or-time-budget-unavailable';}
      }catch(e){if(domainReacqDispatched){historicalSlotUsed=true;decision='historical-unresolved-slot';}else decision='ordinary-fallback';reason=String(e.message).slice(0,200);}
     }
     const resultId=add(store,'plan',{kind:'historical-domain-cadence-result-v1',cadenceId:row.id,ordinal:cadence.payload.ordinal,historicalSlot:cadence.payload.historicalSlot,decision,reason,artifactId:preselected?.choice?'sha256:'+preselected.choice.artifactSha:base.domainReacquisition?.artifactId??null,cohortOrPlanId:preselected?.choice?.cohortId??base.domainReacquisition?.planId??null,measured:false,runtimeStarted:false});
     base.historicalDomainCadence={ordinal:cadence.payload.ordinal,historicalSlot:cadence.payload.historicalSlot,decision,reason,archiveId:row.id,decisionId:resultId,artifactId:preselected?.choice?'sha256:'+preselected.choice.artifactSha:base.domainReacquisition?.artifactId??null};
    }else{base.historicalDomainCadence={decision:'ordinary-fallback',reason:cadence.reason};cadencePreselected=true;}
   }
   // A terminal failure's ordinary cooldown may have expired between cycles.
   // Reclaim eligible owned weights before evaluating the next disk-fit queue.
   if(!historicalSlotUsed&&await cleanTerminalOwned()){
    previewed=await preview({home,store,refresh:false,signal:deadline,persist:false,deps,settings:p,state:s,now,manualModelId:manual?modelId:null,manualForce:force,lowDiskDiscovery:diskBefore?.low===true,operationalHeadroomBytes});
    base.catalogId=previewed.catalogId;base.catalogReuse=previewed.catalogReuse;base.suppressedManagedAliases=previewed.suppressedManagedAliases;base.acquisition=previewed.acquisition;base.hostLoad=previewed.hostLoad;base.adaptiveHostContention=previewed.adaptiveRisk;pendingTransfers=pendingAcquisitions(previewed.candidates);
    // Local catalog entries were captured before the deletion. Do not
    // fingerprint a stale local alias of a just-deleted owned artifact.
    const deletedPaths=new Set(Object.values(s.owned).filter(x=>x.deletedAt).map(x=>x.file));
    for(const c of previewed.candidates)if(c.installed&&c.variant.files?.some(f=>deletedPaths.has(f.path))){c.eligible=false;c.reason='Owned artifact cleaned under retention';}
    candidates=manual?previewed.candidates.filter(c=>c.id===modelId):previewed.candidates;
    // Same cycle is never an independent re-admission observation.
    base.cachePressure=previewed.cachePressure;
   }
   // This follows (and does not broaden) existing benchmark retention.
   // Only actual disk-only blocked acquisitions may trigger optional reclaim.
   const reclaimOwnedCache=async()=>{
    base.cacheEvictionActions=[];
    if(p.ownedCachePolicy!=='evict-reacquirable'||deadline.aborted||!p.allowDownloads||p.localOnly)return false;
    const managed=path.join(home,'managed-models');
    let releaseSchedule;try{releaseSchedule=acquireLock(path.join(home,'schedule'));}catch{return false;}
    let removed=0;
    const report=(action)=>base.cacheEvictionActions.push(action);
    try{
     // Interrupted transactions are retained and block automatic reclaim.
     // No retry of an unconfirmed unlink or assumed free-space credit.
     for(const [sha,e] of Object.entries(s.owned)){
      if(e.cacheEviction?.phase==='intent'){
       e.cacheEviction.phase='uncertain';e.cacheEviction.recoveryAt=nowISO(now);
       const archiveId=add(store,'plan',{kind:'owned-cache-eviction-recovery',artifactId:'sha256:'+sha,priorIntentId:e.cacheEviction.intentId,status:'uncertain',measured:false,reason:'interrupted-unlink-proof-requires-review'});
       e.cacheEviction.recoveryId=archiveId;save();
      }
      if(e.cacheEviction?.phase==='uncertain'){report({artifactId:'sha256:'+sha,status:'retained-uncertain',reason:'prior-cache-eviction-unconfirmed'});return false;}
     }
     const targets=candidates.filter(c=>!c.installed&&!c.acquired?.owned&&!c.eligible&&
      (/^Outside guarded disk headroom/.test(c.reason??'')||c.acquisition?.allowed===false&&/disk|reserved for existing partial/i.test(c.acquisition.reason??'')));
     let target=null;
     for(const t of targets){
      if(!t.sha256||t.selection?.backoffActive||t.acquired?.backoff||!HASH.test(t.sha256)||dualVeto(t.sha256,'ordinary-acquisition').veto)continue;
      const choice=choose(t,t.sha256,{allowManual:false});if(!choice)continue;
      const prior=s.attempts[choice.key];
      if(prior?.status==='completed'||archiveCompletion(store,choice.key)||!research&&previousComparable(store,choice.scope,t.sha256,previewed.runtime,p.contextTokens))continue;
      target=t;break;
     }
     if(!target)return false;
     // Only a real fit/selection candidate blocked solely by the existing
     // disk gate can demand pressure reclamation.
     const free=await managedFreeBytes(home,deps);
     const victimRows=[],protectedBest=new Set([s.best?.sha256,bestCurrent()?.sha256].filter(Boolean));
     // Candidate enumeration is read-only. Prove historical ownership once
     // here, not once for every irrelevant catalog row. The unlink loop below
     // independently re-proves after verification and after each intent.
     let phaseBlocked=null;
     for(const c of previewed.candidates){
      const sha=c.sha256,entry=s.owned[sha];
      if(!entry||entry.deletedAt||entry.cacheEvictionEligible!==true||entry.cacheEviction||!c.acquired?.owned||c.installed||sha===target.sha256||protectedBest.has(sha)||protectsArtifact(queue,sha)||coverageProtected(sha)||c.acquired?.backoff||c.acquired?.resumeBytes>0||deadline.aborted)continue;
      phaseBlocked??=domainReacquisitionFilter(s,store);if(phaseBlocked(sha))continue;
      const attempts=Object.values(s.attempts).filter(a=>a.sha256===sha);
      if(attempts.some(a=>['running','acquiring','failed'].includes(a.status)||a.partialPreserved===true||a.resourceDeferred===true||a.retryAt&&Date.parse(a.retryAt)>now()))continue;
      if(!await exactOwnedArtifact(c.variant,entry,managed))continue;
      let category=null,archiveIds=[];
      if(c.modelRole?.standaloneEligible===false&&c.modelRole.architecture==='eagle3'&&!attempts.some(a=>a.status==='completed'))category='static-standalone-role-incompatible';
      else if(!c.eligible&&!attempts.some(a=>a.status==='completed')&&c.admissionEvidence?.category==='static-memory-policy'&&inspectAdmissionPrior(s,store,sha)?.archiveId){
       const cfgs=configFor(c);
       if((!research||c.configurationPlanVerified===true)&&cfgs.length&&cfgs.every(x=>!x.eligible&&x.fit?.staticMemoryCeiling?.schema===1&&x.fit.staticMemoryCeiling.maxMemoryBytes===Math.floor(p.maxMemoryGiB*GIB)&&x.fit.staticMemoryCeiling.requiredBytes>Math.floor(p.maxMemoryGiB*GIB)))category='static-memory-policy';
      }else if(!c.eligible&&attempts.some(a=>a.status==='completed')){
       if(research){
        const terminal=assessTerminalResearchGroup({configurations:configFor(c),planVerified:c.configurationPlanVerified===true,baseScope:previewed.scope,artifactSha:sha,settings:p,hardware:previewed.hardware,runtime:previewed.runtime,attempts:s.attempts,store,now:now(),allowTerminalFailures:false,ownedDescriptor:entry.sourceVariant});
        if(terminal.terminal&&terminal.guardedCompleted>0&&!terminal.failureEvidence.length&&terminal.configurations.every(x=>['guarded-completed','outside-explicit-memory-ceiling'].includes(x.status))){category='guarded-completed';archiveIds=terminal.archiveIds;}
       }else{
        const key=artifactKey(previewed.scope,sha),row=archiveCompletion(store,key);
        const guarded=guardedCompletionProof(row,store,{artifactSha:sha,automationIdentity:key,benchmarkMode:p.benchmarkMode});
        if(guarded){category='guarded-completed';archiveIds=guarded.archiveIds;}
       }
      }
      if(category)victimRows.push({eligible:true,sha256:sha,bytes:entry.size,category,archiveIds,c,entry});
     }
     const plan=choosePressureEvictions({policy:p.ownedCachePolicy,candidate:{...target,diskOnlyBlocked:true},freeBytes:free,pending:pendingTransfers,maxPendingDownloads:p.maxPendingDownloads,victims:victimRows});
     if(!plan.allowed){report({status:'no-reclaim',reason:plan.reason});return false;}
     base.cacheReclaimTarget={artifactId:'sha256:'+target.sha256,goalBytes:plan.goalBytes};
     // Verify every selected victim before ANY unlink; if the upper bound
     // of actual allocated blocks is inadequate, do nothing.
     const verified=[];
     for(const v of plan.victims){
      try{
       const proof=await verifyCacheEvictionArtifact(v.entry.sourceVariant,v.entry,managed,{signal:deadline});
       if(v.category==='static-standalone-role-incompatible'&&proof.role!=='eagle3')throw Error('Draft role differs from verified actual header');
       if(v.category==='static-memory-policy'){
        // Proven exact header must agree with actual admitted shape fields.
        const staticObservation=observationFor({...v.c,variant:{...v.c.variant,shape:proof.shape}},{scope:previewed.scope,runtime:previewed.runtime,version:previewed.hardware.runtimes?.[previewed.runtime]?.version,settings:p});
        if(!staticObservation||staticObservation.shapeKey!==v.c.admissionEvidence.shapeKey)throw Error('Static cap shape differs from verified actual header');
       }
       if(!Number.isSafeInteger(proof.allocatedBytes)||proof.allocatedBytes<=0)throw Error('Allocated disk bytes unavailable');
       verified.push({...v,proof});
      }catch{report({artifactId:'sha256:'+v.sha256,status:'retained',reason:'strict-identity-or-checksum-verification-failed'});return false;}
     }
     if(verified.reduce((n,v)=>n+v.proof.allocatedBytes,0)<plan.needBytes){report({status:'no-reclaim',reason:'allocated-bytes-insufficient'});return false;}
     let priorFree=await managedFreeBytes(home,deps);if(!Number.isSafeInteger(priorFree)||priorFree>=plan.goalBytes)return false;
     // If free space deteriorated during verification, don't partially
     // evict a set that cannot meet the newly observed shortage.
     if(verified.reduce((n,v)=>n+v.proof.allocatedBytes,0)<plan.goalBytes-priorFree)return false;
     for(const v of verified){
      if(deadline.aborted||priorFree>=plan.goalBytes)break;
      const e=v.entry,artifactId='sha256:'+v.sha256;
      try{
       if(!await exactOwnedArtifact(v.c.variant,e,managed))throw Error('Owned artifact changed after verification');
       if(liveDomainReacqBlocked(v.sha256)||liveCoverageProtected(v.sha256))continue;
       const materialKey=materialKeyFor(v.c,{runtime:previewed.runtime,version:previewed.hardware.runtimes?.[previewed.runtime]?.version,settings:p});
       if(dualVeto(target.sha256,'ordinary-acquisition').veto)break;
       if(dualVeto(v.sha256,'cache-eviction').veto)continue;
       const intentId=add(store,'plan',{kind:'owned-cache-eviction-intent',artifactId,repo:e.sourceVariant.repo,revision:e.sourceVariant.revision,filename:e.sourceVariant.files[0].path,bytes:e.size,category:v.category,publisherShaVerified:true,materialKey,archiveIds:v.archiveIds,reason:'explicit-cache-pressure',measured:false,runtimeStarted:false,freeBytesBefore:priorFree,goalBytes:plan.goalBytes});
       e.cacheEviction={phase:'intent',intentId,category:v.category,materialKey,revision:e.sourceVariant.revision};save();
       if(liveDomainReacqBlocked(v.sha256))throw Error('Historical domain ownership unresolved before unlink');
       if(liveCoverageProtected(v.sha256))throw Error('Exact coverage hold or ambiguous receipt prevents cache unlink');
       if(!await deleteOwned(e,managed,deadline,{strictProof:v.proof,assertDual:()=>{assertDual(target.sha256,'ordinary-acquisition');assertDual(v.sha256,'cache-eviction');}}))throw Error('Unlink not performed');
       try{await fsp.lstat(e.file);throw Error('Owned cache path still exists after unlink');}catch(err){if(err.code!=='ENOENT')throw err;}
       const freeAfter=await managedFreeBytes(home,deps);
       const completedId=add(store,'plan',{kind:'owned-cache-eviction-completed',artifactId,intentId,category:v.category,archiveIds:v.archiveIds,measured:false,runtimeStarted:false,status:'path-absent-verified',freeBytesBefore:priorFree,freeBytesAfter:freeAfter,observedFreeBytesDelta:Number.isSafeInteger(freeAfter)?freeAfter-priorFree:null});
       e.deletedAt=nowISO(now);e.cacheEviction={...e.cacheEviction,phase:'completed',completedId};save();removed++;
       report({artifactId,status:'deleted',category:v.category,intentId,completedId,freeBytesAfter:freeAfter});
       if(!Number.isSafeInteger(freeAfter)||freeAfter<=priorFree)break;
       priorFree=freeAfter;
      }catch{
       if(e.cacheEviction?.phase==='intent'){e.cacheEviction.phase='uncertain';save();}
       report({artifactId,status:'retained-or-uncertain',reason:'unlink-or-identity-unconfirmed'});break;
      }
     }
    }finally{releaseSchedule();}
    return removed>0;
   };
   if(!historicalSlotUsed&&await reclaimOwnedCache()){
    previewed=await preview({home,store,refresh:false,signal:deadline,persist:false,deps,settings:p,state:s,now,manualModelId:manual?modelId:null,manualForce:force,lowDiskDiscovery:diskBefore?.low===true,operationalHeadroomBytes});
    base.catalogId=previewed.catalogId;base.catalogReuse=previewed.catalogReuse;base.acquisition=previewed.acquisition;base.cachePressure=previewed.cachePressure;pendingTransfers=pendingAcquisitions(previewed.candidates);
    const deletedPaths=new Set(Object.values(s.owned).filter(x=>x.deletedAt).map(x=>x.file));
    for(const c of previewed.candidates)if(c.installed&&c.variant.files?.some(f=>deletedPaths.has(f.path))){c.eligible=false;c.reason='Owned artifact cleaned under cache policy';}
    candidates=manual?previewed.candidates.filter(c=>c.id===modelId):previewed.candidates;
    if(base.cacheReclaimTarget&&(!Number.isSafeInteger(previewed.acquisition.freeBytes)||previewed.acquisition.freeBytes<base.cacheReclaimTarget.goalBytes))for(const c of candidates)if('sha256:'+c.sha256===base.cacheReclaimTarget.artifactId){c.eligible=false;c.reason='Cache reclaim did not verify sufficient conservative disk headroom';}
   }
   let selected=historicalSlotUsed?[]:candidates.filter(c=>c.eligible&&(manual||!c.selection?.backoffActive||research));
   // Never ask the adviser to choose ineligible, previously completed or backed-off
   // artifacts. It only reorders already admitted objects and cannot alter config.
   if(p.aiResearch&&!study&&!manual&&selected.length&& !deadline.aborted){
    const eligible=selected.filter(c=>!c.installed&&!c.acquired?.owned&&!c.acquired?.resumeBytes&&c.sha256&&!c.selection?.backoffActive&&(()=>{
      const x=choose(c,c.sha256,{allowManual:false});if(!x)return false;
      const a=s.attempts[x.key];return !cooldownForChoice(x,c.sha256)&&a?.status!=='completed'&&!archiveCompletion(store,x.key)&&!(a?.retryAt&&Date.parse(a.retryAt)>now())&&(research||!previousComparable(store,x.scope,c.sha256,previewed.runtime,p.contextTokens));
    })());
    const day=new Date(now()).toISOString().slice(0,10);
    const calls=s.aiDaily?.day===day?s.aiDaily.calls:0;
    if(eligible.length<2)base.aiDecision={source:'deterministic-fallback',model:p.aiModel,reason:'insufficient-eligible-candidates',usage:{},selected:[]};
    else if(p.aiDailyCallLimit&&calls>=p.aiDailyCallLimit)base.aiDecision={source:'deterministic-fallback',model:p.aiModel,reason:'daily-adviser-call-limit',usage:{},selected:[]};
    else try{
     // Reserve the attempt before network I/O; crash/restart does not reset cap.
     s.aiDaily={day,calls:calls+1};save();
     // Only current public immutable catalog objects can contribute matched
     // synthetic numeric observations. No prompts, generated text or paths.
     const observations=Object.values(s.attempts).filter(a=>a.status==='completed'&&!a.configuration?.studyKind&&a.archiveIds?.length&&a.memorySafety?.breach===null&&a.memorySafety?.cleanup?.confirmed===true&&(a.workloadScope===previewed.scope||a.scope===previewed.scope)&&((p.benchmarkMode==='agent'&&a.measured===4&&Number.isFinite(a.strictSuccessRate)&&Number.isFinite(a.correctTasksPerMinute))||(p.benchmarkMode==='inference'&&a.measured===3&&a.comparable===true&&Number.isFinite(a.generationTokensPerSecond)))).flatMap(a=>{
      const c=candidates.find(x=>!x.installed&&x.sha256===a.sha256&&x.variant?.source==='huggingface');
      if(!c)return [];
      return [{synthetic:true,matched:true,completed:true,repo:c.variant.repo,generationTokensPerSecond:a.generationTokensPerSecond,strictSuccessRate:a.strictSuccessRate,correctTasksPerMinute:a.correctTasksPerMinute}];
     }).slice(-32);
     const advise=deps.rankResearch??rankResearchCandidates;
     const response=await advise({candidates:eligible,observations,enabled:true,enrichPublicEvaluations:true,model:p.aiModel,strategy:p.fitPolicy,signal:deadline,timeoutMs:15000,maxOutputTokens:768});
     const order=response?.candidates,decision=response?.decision;
     const exact=Array.isArray(order)&&order.length===eligible.length&&new Set(order).size===eligible.length&&order.every(c=>eligible.includes(c));
     if(!exact||!decision||!['openai-responses','deterministic-fallback'].includes(decision.source))throw Error('Invalid adviser result');
     if(decision.source==='openai-responses'){const slots=new Set(eligible);let i=0;selected=selected.map(c=>slots.has(c)?order[i++]:c);}
     // The actual provider returns a strict enum/opaque-ID decision; archive
     // only its validated labels, numeric API usage and selected public IDs.
     base.aiDecision=decision;
    }catch{base.aiDecision={source:'deterministic-fallback',model:p.aiModel,reason:'adviser-unavailable-or-invalid',usage:{},selected:[]};}
   }

   let policyLanes=new Map();
   if(p.policyMode!=='off'&&!study&&!manual&&!deadline.aborted&&selected.length){
    const choices=new Map();
    for(const c of selected){
     // Exact public immutable identity only. No local names or files, no acquired
     // priority overrides, no arbitrary changes to the configuration planner.
     if(c.installed||c.acquired?.owned||c.acquired?.resumeBytes>0||!c.sha256||c.selection?.backoffActive)continue;
     const x=choose(c,c.sha256,{allowManual:false});if(!x)continue;
     const a=s.attempts[x.key];
     if(cooldownForChoice(x,c.sha256)||a?.status==='completed'||archiveCompletion(store,x.key)||(a?.retryAt&&Date.parse(a.retryAt)>now())||!research&&previousComparable(store,x.scope,c.sha256,previewed.runtime,p.contextTokens))continue;
     choices.set(c,x);
    }
    const prepared=prepareAdaptivePolicy(selected,{choices,attempts:s.attempts,scope:previewed.scope,benchmarkMode:p.benchmarkMode,discoveredCount:candidates.length});
    if(prepared.lanes.length){
     const day=new Date(now()).toISOString().slice(0,10),calls=s.policyDaily?.day===day?s.policyDaily.calls:0;
     const permitted=p.policyMode==='openai'&&prepared.lanes.length>=2&&(!p.policyDailyCallLimit||calls<p.policyDailyCallLimit);
     if(permitted){s.policyDaily={day,calls:calls+1};save();}
     const result=await applyAdaptivePolicy(selected,{prepared,enabled:permitted,model:p.policyModel,signal:deadline,planner:permitted?deps.planPolicy:undefined});
     selected=result.candidates;policyLanes=result.byCandidate;base.policyDecision=result.decision;
     if(p.policyMode==='openai'&&!permitted&&prepared.lanes.length>=2)base.policyDecision.reason='daily-policy-call-limit';
    }
   }
   if(!manual)selected=rankResourceRotation(preserveHostLoadOrder(selected));
   base.resourceRotation=candidates.filter(c=>c.resourceRotation).map(c=>({id:c.id,model:c.model,...c.resourceRotation,retryAt:new Date(c.resourceRotation.cooldownUntil).toISOString()}));
   if(!selected.length){base.reason=historicalSlotUsed?'Exclusive historical domain-only cadence opportunity':manual?candidates[0]?.reason:pendingTransfers.size?'Waiting for an incomplete download: current backoff or guarded disk reserve blocks new work':'No new compatible candidates';}
   const needsSandbox=selected.length&&p.benchmarkMode==='agent';
   const image=needsSandbox?await (deps.sandboxChoice??sandboxChoice)(p):null;
   if(needsSandbox&&!image)throw Error('No approved local Python sandbox image found. Install rootless Podman/cgroup v2 and preload a trusted Python image; no images are pulled automatically.');
   if(needsSandbox)await (deps.verifySandbox??(async image=>new PodmanSandbox({image}).verify()))(image);
   const linkLowDiskDescriptor=async(c,result,verifiedSha256=null)=>{
    if(!await freshDispatchHeadroom()){result.reason='Insufficient current disk headroom for exact dispatch provenance';return false;}
    if(!diskBefore?.low)return true;
    if(deadline.aborted){result.reason='Cancelled before exact dispatch provenance';return false;}
    if(result.catalogDescriptorId)return true;
    const variant=redact(c.variant);
    // Bound both metadata and per-cycle admissions, without allowing a
    // pre-ranking cap to choose which candidate can be archived.
    if(Buffer.byteLength(JSON.stringify(variant))>64*1024){result.reason='Exact dispatch descriptor exceeds bounded archive size';return false;}
    result.catalogDescriptorId=add(store,'catalog',{automationCatalog:false,lowDiskDispatchDescriptor:true,sourceCatalogId:previewed.catalogId,scope:previewed.scope,descriptorDigest:stableHash(variant),verifiedSha256,variants:[variant],incomplete:true});
    return true;
   };
   for(const c of selected){
    if(deadline.aborted||dispatched>=p.maxCandidates)break;
    if(c.domainReacquisitionOnly||c.domainReacquisitionBlocked||domainReacqBlocked(c.sha256))continue;
    let key=null,fp,file,resumeOverride=false,choice=null,attemptScope=previewed.scope;
    const result={id:c.id,model:c.model,selection:c.selection,...(c.diagnosticHint?{diagnosticHint:c.diagnosticHint}:{}),fitPolicy:p.fitPolicy,...(c.acquired?.prefixHeader?{provisionalHeader:{source:'managed-resumable-prefix',status:c.acquired.prefixHeader.status,bytesRead:c.acquired.prefixHeader.bytesRead,publisherShaVerified:false}}:{}),...(policyLanes.has(c)?{policyLane:policyLanes.get(c)}:{}),status:'skipped'};
    try{
     if(c.installed){
      file=await fsp.realpath(c.variant.files[0].path);if(!(await rootsFor(p,home)).some(root=>within(root,file)))throw Error('Installed model is outside discovered roots');
      fp=await fingerprint(file,deadline);
     }else{
      choice=choose(c,c.sha256);
      if(!choice){result.reason='No untested eligible configuration';base.results.push(result);continue;}
      key=choice.key;attemptScope=choice.scope;result.configuration=choice.configuration;if(choice.retryKind)result.retryKind=choice.retryKind;result.workloadScope=previewed.scope;
      const existing=s.attempts[key];
      const archived=archiveCompletion(store,key),historical=research?null:previousComparable(store,attemptScope,c.sha256,previewed.runtime,p.contextTokens);
      if(existing?.status==='completed'||archived||historical){
       if(existing?.status!=='completed')s.attempts[key]={id:c.id,model:c.model,scope:attemptScope,workloadScope:previewed.scope,configuration:choice?.configuration,sha256:c.sha256,status:'completed',...(archived?resultSummary(store,{resultId:archived.id}):{archiveIds:[historical.id],strictSuccessRate:historical.payload.summary.strictSuccessRate,correctTasksPerMinute:historical.payload.summary.correctTasksPerMinute})};
       result.reason='Already tested';base.results.push(result);save();continue;
      }
      const startupHold=cooldownForChoice(choice,c.sha256);if(startupHold){Object.assign(result,{reason:'Exact repeated startup diagnostic cooldown active',startupCooldown:startupHold,measured:false,runtimeStarted:false});base.results.push(result);continue;}
      if(existing?.retryAt&&Date.parse(existing.retryAt)>now()){
       resumeOverride=manual&&force&&existing.status==='failed'&&(/cancel|timeout|interrupt|network|stream|transient/i.test(existing.reason??''))&&await hasResumePrefix(c,managed);
       if(!resumeOverride){result.reason='Backoff after incomplete attempt';base.results.push(result);continue;}
      }
      if(existing?.status==='failed'&&research&&!(await hasResumePrefix(c,managed))&&!((existing.resourceDeferred===true||choice.retryKind==='global-swap-only-second-attempt')&&await exactOwnedArtifact(c.variant,s.owned[c.sha256],managed))){
       result.reason='Verified resumable prefix no longer available';base.results.push(result);continue;
      }
      if(acquisitions>=p.maxCandidates){result.reason='Cycle acquisition budget exhausted';base.results.push(result);continue;}
      const ownedEntry=s.owned[c.sha256],ownedNow=c.acquired?.owned===true&&await exactOwnedArtifact(c.variant,ownedEntry,managed);
      if(c.variant.shape?.metadataSource==='gguf-resumable-prefix'&&!ownedNow&&!await revalidateResumableHeaderSource(c.variant,managed,c.acquired?.prefixHeader?.identity)){
       result.reason='Provisional resumable header source changed; rediscover before transfer';base.results.push(result);continue;
      }
      if(c.variant.shape?.metadataSource==='gguf-owned-header'&&(!ownedNow||!await revalidateOwnedGgufHeaderSource(c.variant,managed,ownedEntry,c.acquired?.ownedHeader?.identity))){
       result.reason='Exact owned header source changed; rediscover before acquisition';base.results.push(result);continue;
      }
      // A prior complete exact owned artifact supersedes its removed .resume.
      // If ownership vanished, never silently use stale provisional metadata.
      const livePrefix=ownedNow?0:await resumePrefixBytes(c,managed)||0;
      const diskFree=await managedFreeBytes(home,deps,previewed.hardware.disk?.freeBytes);
      const disk=acquisitionCheck({candidate:c,freeBytes:diskFree,pending:pendingTransfers,maxPendingDownloads:p.maxPendingDownloads,prefixBytes:livePrefix,owned:ownedNow,operationalHeadroomBytes});
      result.acquisition=disk;
      if(!disk.allowed){result.reason=disk.reason;base.results.push(result);continue;}
      const available=Math.max(0,Math.floor(p.maxDownloadGiB*GIB-downloaded));
      if(disk.transferBytes>available){result.reason='Cycle transfer budget exhausted';base.results.push(result);continue;}
      if(deadline.aborted||liveDomainReacqBlocked(c.sha256)){result.reason='Historical domain ownership unresolved before acquisition or cancelled';base.results.push(result);continue;}
      let releaseOrdinaryAcquisition;
      try{releaseOrdinaryAcquisition=acquireLock(path.join(home,'schedule'));}
      catch{result.reason='Schedule lock unavailable; no acquisition';base.results.push(result);continue;}
      try{
      if(dualVeto(c.sha256,'ordinary-acquisition').veto){result.reason='Dual rating obligation protects artifact; no ordinary acquisition';base.results.push(result);continue;}
      if(!await linkLowDiskDescriptor(c,result)){base.results.push(result);continue;}
      if(deadline.aborted||liveDomainReacqBlocked(c.sha256)){result.reason='Historical domain ownership unresolved after dispatch provenance or cancelled';base.results.push(result);continue;}
      if(dualVeto(c.sha256,'ordinary-acquisition').veto){result.reason='Dual rating obligation protects artifact; no ordinary acquisition';base.results.push(result);continue;}
      // Persist exact immutable acquisition descriptor before network I/O,
      // so a process interruption cannot strand an unknown partial.
      s.attempts[key]={...existing,id:c.id,model:c.model,scope:attemptScope,workloadScope:previewed.scope,configuration:choice.configuration,policyLane:result.policyLane,sha256:c.sha256,...(result.catalogDescriptorId?{catalogDescriptorId:result.catalogDescriptorId}:{}),status:'acquiring',attempt:(existing?.attempt??0)+1,pendingVariant:c.variant,startedAt:nowISO(now),retryAt:new Date(now()+Math.max(.25,Math.min(p.intervalHours,2))*HOUR).toISOString()};save();
      if(!ownedNow&&unattended){
       const latestPrefix=await resumePrefixBytes(c,managed)||0;
       const freshDisk=acquisitionCheck({candidate:c,freeBytes:await managedFreeBytes(home,deps),pending:pendingTransfers,maxPendingDownloads:p.maxPendingDownloads,prefixBytes:latestPrefix,owned:false,operationalHeadroomBytes});
       result.acquisition=freshDisk;
       if(!freshDisk.allowed||latestPrefix!==livePrefix||deadline.aborted||liveDomainReacqBlocked(c.sha256)){
        // No network I/O occurred. Restore previous attempt, including an exact
        // partial reservation if one existed; never invent an interrupted transfer.
        if(existing)s.attempts[key]=existing;else delete s.attempts[key];save();
        result.reason=freshDisk.reason??'Prefix changed, ownership unresolved or cancelled before transfer';base.results.push(result);continue;
       }
       disk.diskReserveBytes=freshDisk.diskReserveBytes;
      }
      if(dualVeto(c.sha256,'ordinary-acquisition').veto){if(existing)s.attempts[key]=existing;else delete s.attempts[key];save();result.reason='Dual rating evidence changed before transfer';base.results.push(result);continue;}
      acquisitions++;const d=ownedNow?{output:ownedEntry.file,reused:true,downloadedBytes:0,resumedBytes:0}:await (deps.download??downloadHfGguf)({repo:c.variant.repo,revision:c.variant.revision,filename:c.variant.files[0].path,sizeBytes:c.bytes,sha256:c.sha256,destinationRoot:managed,maxDownloadBytes:Math.floor(p.maxDownloadGiB*GIB),maxTransferBytes:available,minDiskBytes:disk.diskReserveBytes,resume:true,enabled:true,dryRun:false,signal:deadline,assertManagedMutation:()=>assertDual(c.sha256,'ordinary-acquisition')});
      pendingTransfers.delete(reservationKey(c.variant));
      downloaded+=d.downloadedBytes;result.downloadedBytes=d.downloadedBytes;result.resumedBytes=d.resumedBytes??0;
      // Canonicalize the acquired regular file, not an arbitrary returned path.
      // macOS temporary homes commonly have /var -> /private/var aliases.
      fp=await fingerprint(d.output,deadline);file=await fsp.realpath(d.output);
      if(!within(await fsp.realpath(managed),file))throw Error('Acquired artifact outside managed model root');
      const canonical=await exactStat(o=>fsp.lstat(file,o));
      if(!canonical.isFile()||canonical.isSymbolicLink()||!sameMetadata(canonical,fp))throw Error('Acquired artifact changed during canonicalization');
      if(fp.sha256!==c.sha256)throw Error('Downloaded checksum mismatch');
      if(ownedNow&&(!canonicalPathEqual(file,ownedEntry.file)||!sameMetadata(fp,ownedEntry)||fp.sha256!==ownedEntry.sha256))throw Error('Owned artifact identity or full publisher checksum changed');
      if(c.acquired?.ownedHeader)result.ownedHeader={source:'exact-owned-gguf',bytesRead:c.acquired.ownedHeader.bytesRead,publisherShaVerified:true};
      if(!d.reused){assertDual(fp.sha256,'ordinary-acquisition');s.owned[fp.sha256]={file,...fp,createdAt:nowISO(now),sourceVariant:c.variant,cacheEvictionEligible:p.ownedCachePolicy==='evict-reacquirable'};save();}
      }finally{releaseOrdinaryAcquisition();}
     }
     if(fp.size!==c.bytes||c.sha256&&fp.sha256!==c.sha256)throw Error('Catalog file size or SHA changed');
     // A local/imported alias can advertise no checksum (or a different path).
     // Check the independently observed SHA before choosing or recording any
     // attempt. This applies even to an explicit manual force.
     if(liveDomainReacqBlocked(fp.sha256)){result.reason='Unresolved historical domain reacquisition for verified artifact SHA; no ordinary benchmark';base.results.push(result);continue;}
     if(dualVeto(fp.sha256,'ordinary-acquisition').veto){result.reason='Exact dual obligation protects verified artifact; no ordinary benchmark';base.results.push(result);continue;}
     choice=choice??choose(c,fp.sha256);
     if(!choice){result.reason='No untested eligible configuration';base.results.push(result);continue;}
     key=choice.key??artifactKey(choice.scope,fp.sha256);attemptScope=choice.scope;result.configuration=choice.configuration;if(choice.retryKind)result.retryKind=choice.retryKind;result.workloadScope=previewed.scope;
     const existing=s.attempts[key],archived=archiveCompletion(store,key),historical=research?null:previousComparable(store,attemptScope,fp.sha256,previewed.runtime,p.contextTokens);
     if(existing?.status==='completed'||archived||historical){
      if(archived&&existing?.status!=='completed')s.attempts[key]={id:c.id,model:c.model,scope:attemptScope,workloadScope:previewed.scope,configuration:choice?.configuration,sha256:fp.sha256,status:'completed',...resultSummary(store,{resultId:archived.id})};
      if(historical&&!archived&&existing?.status!=='completed')s.attempts[key]={id:c.id,model:c.model,scope:attemptScope,workloadScope:previewed.scope,configuration:choice?.configuration,sha256:fp.sha256,status:'completed',archiveIds:[historical.id],strictSuccessRate:historical.payload.summary.strictSuccessRate,correctTasksPerMinute:historical.payload.summary.correctTasksPerMinute};
      result.reason='Already tested';base.results.push(result);save();continue;
     }
     const startupHold=cooldownForChoice(choice,fp.sha256);if(startupHold){Object.assign(result,{reason:'Exact repeated startup diagnostic cooldown active',startupCooldown:startupHold,measured:false,runtimeStarted:false});base.results.push(result);continue;}
     if(existing?.status!=='acquiring'&&existing?.retryAt&&Date.parse(existing.retryAt)>now()&&!resumeOverride){result.reason='Backoff after incomplete attempt';base.results.push(result);continue;}
     const dispatchRoots=await rootsFor(p,home);
     if(!await linkLowDiskDescriptor(c,result,fp.sha256)){
      const prior=s.attempts[key],owned=s.owned[fp.sha256];
      if(base.diskDispatchDeferral&&result.reason==='Insufficient current disk headroom for exact dispatch provenance'&&prior?.status==='acquiring'&&!c.installed&&owned&&!owned.deletedAt&&owned.sha256===fp.sha256&&fp.sha256===c.sha256&&canonicalPathEqual(file,owned.file)&&sameMetadata(fp,owned)){
       // The complete file was already checksum-verified and published. This
       // is NOT an interrupted partial or a benchmark failure. Durable exact
       // ownership stays intact; use existing no-runtime resource-deferred
       // scheduling semantics and remove the stale acquisition descriptor.
       const retryAt=diskBackoffAt(now(),p.intervalHours);
       const resourceDeferral={category:'prelaunch-disk-write-headroom',reason:'verified-artifact-retained-no-runtime',evidence:base.diskDispatchDeferral.evidence,measured:false,runtimeStarted:false};
       result.resourceDeferral=resourceDeferral;result.measured=false;result.runtimeStarted=false;result.retainedOwned=true;result.retryAt=retryAt;
       s.attempts[key]={id:c.id,model:c.model,scope:attemptScope,workloadScope:previewed.scope,configuration:choice.configuration,policyLane:result.policyLane,retryKind:choice.retryKind,sha256:fp.sha256,...(result.catalogDescriptorId?{catalogDescriptorId:result.catalogDescriptorId}:{}),status:'failed',attempt:prior.attempt,startedAt:prior.startedAt,finishedAt:nowISO(now),retryAt,reason:result.reason,resourceDeferred:true,resourceDeferral,partialPreserved:false,measured:false,runtimeStarted:false};
       save();
      }
      base.results.push(result);continue;
     }
     if(deadline.aborted||liveDomainReacqBlocked(fp.sha256)){result.reason='Historical domain ownership unresolved after dispatch provenance or cancelled';base.results.push(result);continue;}
     const attempt=existing?.status==='acquiring'?existing.attempt:(existing?.attempt??0)+1;
     s.attempts[key]={id:c.id,model:c.model,scope:attemptScope,workloadScope:previewed.scope,configuration:choice.configuration,policyLane:result.policyLane,retryKind:result.retryKind,sha256:fp.sha256,...(result.catalogDescriptorId?{catalogDescriptorId:result.catalogDescriptorId}:{}),status:'running',attempt,startedAt:nowISO(now),retryAt:new Date(now()+HOUR).toISOString()};save();
     dispatched++;
     const remaining=Math.max(1000,p.maxRunMinutes*60000-(now()-started)),jobBudget=p.maxJobMinutes?Math.min(remaining,p.maxJobMinutes*60000):remaining;
     const workflowConfig={enabled:true,captureQuickBaselineProof:!manual&&!study&&!c.installed&&p.practicalFollowup&&p.retention!=='delete-after-test',automationIdentity:key,profile:{id:'auto-'+key+'-'+attempt},benchmarkMode:p.benchmarkMode,fitPolicy:p.fitPolicy,hostLoadingRisk:previewed.hostLoad?.adaptiveContentionRisk??null,hostLoadingScope:previewed.scope,modelRoots:dispatchRoots,sandboxImage:image,allowMissingTemperature:p.allowMissingTemperature,candidates:[{id:c.id,sha256:fp.sha256,revision:c.variant?.revision,modelPath:file,modelName:c.model.slice(0,200),backend:{kind:previewed.runtime,binary:p.binary,engineProfile:{id:'llama.cpp',variantLabel:p.binary},...(p.ssdMode!=='off'?{optimization:{mode:'ngram-cache',directory:home,maxBytes:Math.floor(p.maxSsdGiB*GIB),...(p.ssdMode==='ngram-cache'?{staticCachePath:p.ssdCachePath,staticSha256:previewed.ssdCacheSha256}:{})}}:{}),config:choice.configuration.launchConfig}}],benchmark:{contextTokens:choice.configuration.contextTokens??p.contextTokens,...(choice.configuration.studyKind?{study:{kind:choice.configuration.studyKind,identity:choice.configuration.studyIdentity,contextStudy:choice.configuration.contextStudy??null,seeds:choice.configuration.seeds,workload:choice.configuration.workload},sampling:choice.configuration.sampling}:{})},stabilization:{stableMs:p.stabilizationSeconds*1000,maxWaitMs:p.stabilizationWaitSeconds*1000,intervalMs:1000},domainStudy:{enabled:p.domainStudy&&!study,policy:p.domainStudyPolicy,resume:p.domainResume,tier:p.domainTier,maxCases:p.domainTier==='professional'?p.professionalCases:p.domainCases,maxDurationMs:p.domainMinutes*60000},aiJudge:{enabled:p.aiJudge&&!study,model:p.aiJudgeModel,cases:p.aiJudgeCases},promotion:{enabled:p.promotionMode==='heldout'&&!study,protocol:p.promotionProtocol,maxStandardCases:p.promotionCases,minQuickSuccess:p.promotionMinStrict,minQuickCorrectPerMinute:p.promotionMinCorrectPerMinute,minRemainingMs:Math.min(3600000,Math.max(60000,p.promotionCases*60000+15000))},limits:{maxCandidates:1,maxRuntimeMs:remaining,maxJobMs:jobBudget,maxModelBytes:Math.floor(p.maxModelGiB*GIB),maxMemoryBytes:Math.floor(p.maxMemoryGiB*GIB),cudaLoadMarginBytes:p.cudaLoadMarginMiB*2**20}};
     const w=await (deps.execute??runScheduledWorkflow)({config:workflowConfig,home,store,signal:deadline,dryRun:false});
     const run=w.results?.find(x=>x.status==='completed');
     if(!run){
      const roleStop=w.guardStops?.find(x=>x.category==='static-standalone-role-incompatible'&&x.runtimeStarted===false&&x.measured===false&&x.modelRole?.standaloneEligible===false);
      if(roleStop){
       // Actual local header discovered the role after acquisition. This is
       // a static, non-measured rejection, not a failed model benchmark.
       Object.assign(result,{status:'skipped',reason:roleStop.reason,modelRole:roleStop.modelRole,measured:false,runtimeStarted:false});
       const archiveId=add(store,'plan',{kind:'static-model-role-rejection',category:roleStop.category,artifactId:'sha256:'+fp.sha256,model:c.model,automationIdentity:key,role:roleStop.modelRole,measured:false,runtimeStarted:false});
       result.archiveIds=[archiveId];
       const own=s.owned[fp.sha256];if(own&&!own.deletedAt)own.staticModelRole=roleStop.modelRole;
       s.attempts[key]={...s.attempts[key],...result,status:'static-rejected',finishedAt:nowISO(now),retryAt:null};
       save();base.results.push(result);continue;
      }
      const interrupted=w.results?.find(x=>x.resultId);
      const lifecycle=interrupted?store.get(interrupted.resultId)?.payload:null;
      if(lifecycle){result.archiveIds=[interrupted.resultId,...(lifecycle.reportIds??[])];if(lifecycle.memorySafety)result.memorySafety=lifecycle.memorySafety;if(lifecycle.stabilization)result.stabilization=lifecycle.stabilization;if(lifecycle.hostLoading)result.hostLoading=lifecycle.hostLoading;if(lifecycle.resourceDeferral?.runtimeStarted===false){result.resourceDeferral=lifecycle.resourceDeferral;}if(lifecycle.optimizationEvidence)result.optimizationEvidence=lifecycle.optimizationEvidence;if(sanitizeStartupFailureRecord(lifecycle.startupFailure)){result.startupFailure=sanitizeStartupFailureRecord(lifecycle.startupFailure);if(!manual&&p.ssdMode==='off')result.startupCooldown=startupCooldown({store,key,lifecycleId:interrupted.resultId,artifactSha:fp.sha256,runtime:previewed.runtime,engineVersion:previewed.hardware.runtimes?.[previewed.runtime]?.version,now:now()})??undefined;}}
      throw Error(w.guardStops?.[0]?.reason??lifecycle?.failure??w.stopped??'Benchmark incomplete');
     }
     const metrics=resultSummary(store,run);
     if(!metrics.archiveIds.length||(study?!metrics.studyMatched:(p.benchmarkMode==='agent'?(!Number.isFinite(metrics.strictSuccessRate)||metrics.measured!==4):metrics.measured!==3)))throw Error('Missing complete benchmark archive');
     Object.assign(result,{status:'completed',sha256:fp.sha256,...metrics});
     s.attempts[key]={...s.attempts[key],...result,scope:attemptScope,workloadScope:previewed.scope,finishedAt:nowISO(now),retryAt:null};
     if(!study)s.best=bestCurrent();save();
     if(p.pythonCodingAuto&&!manual&&!force&&!study&&!c.installed&&guardedCompletionProof(store.get(run.resultId),store,{artifactSha:fp.sha256,automationIdentity:key,benchmarkMode:p.benchmarkMode})){
      const opened=await openNaturalPythonOpportunity({home,state:s,store,settings:p,preview:previewed,ordered:selected,candidate:c,choice,ordinaryLifecycleId:run.resultId,now,signal:deadline,verifySource:deps.verifyRunnerSource??verifyRunnerSource});
      if(opened.action==='opened'||!base.naturalPython||base.naturalPython.action==='idle')base.naturalPython=opened;
     }
     if(p.dualRatings&&!manual&&!force&&!study&&!c.installed&&guardedCompletionProof(store.get(run.resultId),store,{artifactSha:fp.sha256,automationIdentity:key,benchmarkMode:p.benchmarkMode})){
      const opened=await openNaturalDualRating({home,state:s,store,settings:p,preview:previewed,ordered:selected,candidate:c,choice,ordinaryLifecycleId:run.resultId,sandboxImage:image,now,remainingMs:dualRemaining,signal:deadline,verifySource:deps.verifyRunnerSource??verifyRunnerSource,...(deps.dualCollectNative?{collectNative:deps.dualCollectNative}:{}),...(deps.dualCollectLocal?{collectLocal:deps.dualCollectLocal}:{})});
      if(opened.action==='opened'||!base.dualRating||base.dualRating.action==='idle')base.dualRating=opened;
     }
     if(base.dualRating?.action!=='opened'&&base.naturalPython?.action!=='opened')await promoteOwned();
     if(!research&&(p.retention==='delete-after-test'||p.retention==='keep-best'&&s.best)){
      const completeGroup=()=>true;
      const remove=p.retention==='delete-after-test'?(completeGroup(fp.sha256)?[fp.sha256]:[]):Object.keys(s.owned).filter(sha=>sha!==s.best?.sha256&&completeGroup(sha)&&Object.values(s.attempts).some(a=>a.sha256===sha&&(a.scope===previewed.scope||a.workloadScope===previewed.scope)&&a.status==='completed'));
      await ensureCompletionHold(previewed.candidates.filter(c=>remove.includes(c.sha256)));
      let releaseOrdinaryRetention;
      try{releaseOrdinaryRetention=acquireLock(path.join(home,'schedule'));}
      catch{result.retentionWarning='Schedule lock unavailable; owned artifacts retained';}
      if(releaseOrdinaryRetention)try{
       for(const sha of remove){const entry=s.owned[sha];if(!entry||entry.deletedAt||['intent','uncertain'].includes(entry.cacheEviction?.phase)||liveCoverageProtected(sha)||liveDomainReacqBlocked(sha)||dualVeto(sha,'ordinary-retention').veto)continue;try{if(await deleteWithDual(entry,managed,'ordinary-retention')){entry.deletedAt=nowISO(now);save();}}catch(e){result.retentionWarning=e.message;failed=true;}}
      }finally{releaseOrdinaryRetention();}
     }
    }catch(e){failed=true;result.status='failed';result.reason=e.message;
     if(Number.isSafeInteger(e.downloadedBytes)&&e.downloadedBytes>=0){downloaded+=e.downloadedBytes;result.downloadedBytes=e.downloadedBytes;result.resumedBytes=e.resumedBytes??0;result.partialPreserved=e.partialPreserved===true;
      if(result.partialPreserved&&!c.installed){const prefix=await resumePrefixBytes(c,managed)||0;if(prefix>=4)pendingTransfers.set(reservationKey(c.variant),{key:reservationKey(c.variant),prefixBytes:prefix,remainingBytes:c.bytes-prefix,backoff:true,retryAt:null});}}
     if(key){const prior=s.attempts[key];if(prior?.status!=='completed'){const attempt=prior?.attempt??1;s.attempts[key]={...prior,id:c.id,model:c.model,scope:attemptScope,workloadScope:previewed.scope,configuration:choice?.configuration,policyLane:result.policyLane,selection:c.selection,sha256:fp?.sha256??c.sha256,status:'failed',attempt,reason:e.message,resourceDeferred:result.resourceDeferral?.runtimeStarted===false,archiveIds:result.archiveIds??prior?.archiveIds,...(result.startupFailure?{startupFailure:result.startupFailure}:{}),...(result.startupCooldown?{startupCooldown:result.startupCooldown}:{}),...(result.resourceDeferral?{resourceDeferral:result.resourceDeferral}:{}),partialPreserved:result.partialPreserved===true,...(result.partialPreserved===true&&!c.installed?{pendingVariant:c.variant}:{}),finishedAt:nowISO(now),retryAt:new Date(now()+(result.resourceDeferral?Math.max(.25,Math.min(p.intervalHours,2**Math.min(attempt,5))):Math.min(p.intervalHours,2**Math.min(attempt,5)))*HOUR).toISOString()};
       const savedAttempt=s.attempts[key];if(savedAttempt.resourceDeferred){const proof=(savedAttempt.archiveIds??[]).slice(0,100).map(id=>rotationEvidence({attempt:savedAttempt,key,row:store.get(id),hardware:previewed.hardware,runtime:previewed.runtime,settings:p,scope:previewed.scope,now:now()})).find(Boolean);if(proof){savedAttempt.resourceRotation=proof;result.resourceRotation=proof;}}
       save();}}
    }
    base.results.push(result);
    if(base.dualRating?.action==='opened'||base.naturalPython?.action==='opened'){base.reason=base.dualRating?.action==='opened'?'Exact natural dual rating obligation opened':'Exact natural Python opportunity opened';break ordinaryWork;}
   }
   // Historical slot reserves the sole domain opportunity before ordinary
   // admission; normal cycles retain existing post-ordinary reuse behavior.
   if(preselected?.reacquisition&&deadline.aborted){const id=preselected.reacquisition.plan.id;s.domainReacquisitions[id]=unresolvedReacquisition(s.domainReacquisitions[id],'Cancelled before guarded domain reservation',now());save();base.domainReacquisition={status:'unresolved',reason:'Cancelled before guarded domain reservation',measured:null};failed=true;preselected=null;}
   if(!manual&&!study&&p.domainStudy&&p.domainResume&&!deadline.aborted){
    reconcileCoverage();await refreshCompletionHold();
    if(preselected?.choice||!historicalSlotUsed&&coverageAvailable()){
     let choice=preselected?.choice??await chooseRetainedCoverage(),reacquisition=preselected?.reacquisition??null;
     if(!choice&&!historicalSlotUsed&&!cadencePreselected){const prepared=await prepareHistoricalReacquisition(image);choice=prepared.choice;reacquisition=prepared.reacquisition;}
     if(reacquisition&&(!choice||choice.budgetMs<45000||deadline.aborted||!await freshDispatchHeadroom())){
      const id=reacquisition.plan.id,reason=base.diskDispatchDeferral?'Insufficient disk headroom before guarded domain reservation':'Cancelled before guarded domain reservation';s.domainReacquisitions[id]=unresolvedReacquisition(s.domainReacquisitions[id],reason,now());save();
      failed=true;base.domainReacquisition={status:'unresolved',reason,measured:null};choice=null;reacquisition=null;
     }
     if(choice&&choice.budgetMs>=45000&&!deadline.aborted&&(reacquisition||await freshDispatchHeadroom())&&!deadline.aborted){
      let key;try{key=reserveCoverageReuse(s,choice,now());save();}catch(e){if(reacquisition){const id=reacquisition.plan.id;s.domainReacquisitions[id]=unresolvedReacquisition(s.domainReacquisitions[id],'Guarded domain reservation unavailable',now());save();base.domainReacquisition={status:'unresolved',reason:'Guarded domain reservation unavailable',measured:null};}throw e;}

      let lifecycle=null,executed,reuseExecutionFailure=null;
      try{
       const approvedImage=reacquisition?.approved??image??await (deps.sandboxChoice??sandboxChoice)(p);
       if(!approvedImage)executed=0;
       else{
        // Use only the retained canonical managed file; no downloader invocation.
        const c=choice.candidate,budgetMs=Math.min(choice.budgetMs,Math.max(0,p.maxRunMinutes*60000-(now()-started)),choice.expires-now());
        const dispatchRoots=await rootsFor(p,home);
        if(budgetMs<45000||deadline.aborted||!await exactOwnedArtifact(c.variant,choice.entry,managed)||!await freshDispatchHeadroom()||deadline.aborted)executed=0;
        else{
         const w=await (deps.execute??runScheduledWorkflow)({config:{enabled:true,automationIdentity:key,profile:{id:'coverage-'+key},coverageOnly:true,...(choice.backfill?{domainBackfill:true}:{coverageExpectedCohort:choice.cohortId}),benchmarkMode:'agent',fitPolicy:p.fitPolicy,hostLoadingRisk:previewed.hostLoad?.adaptiveContentionRisk??null,hostLoadingScope:previewed.scope,modelRoots:dispatchRoots,sandboxImage:approvedImage,allowMissingTemperature:p.allowMissingTemperature,candidates:[{id:c.id,sha256:c.sha256,revision:c.variant.revision,modelPath:choice.entry.file,modelName:c.model.slice(0,200),backend:{kind:previewed.runtime,binary:p.binary,engineProfile:{id:'llama.cpp',variantLabel:p.binary},config:choice.launchConfig}}],benchmark:{contextTokens:choice.manifest.budget.context,maxTokens:choice.manifest.budget.maxTokens,taskTimeoutMs:choice.manifest.budget.timeoutMs,requestTimeoutMs:choice.manifest.budget.requestTimeoutMs},stabilization:{stableMs:p.stabilizationSeconds*1000,maxWaitMs:p.stabilizationWaitSeconds*1000,intervalMs:1000},domainStudy:{enabled:true,policy:p.domainStudyPolicy,resume:true,tier:p.domainTier,maxCases:p.domainTier==='professional'?p.professionalCases:p.domainCases,maxDurationMs:p.domainMinutes*60000},limits:{maxCandidates:1,maxRuntimeMs:budgetMs,maxJobMs:budgetMs,maxModelBytes:Math.floor(p.maxModelGiB*GIB),maxMemoryBytes:Math.floor(p.maxMemoryGiB*GIB),cudaLoadMarginBytes:p.cudaLoadMarginMiB*2**20}},home,store,signal:deadline,dryRun:false});
         executed=w.executed;const id=w.results?.find(r=>r.resultId)?.resultId;lifecycle=id?store.get(id):null;
        }
       }
      }catch(e){reuseExecutionFailure=String(e.message).slice(0,200);lifecycle=store.findLatestScheduledAutomation(key);}
      const settled=settleCoverageReuse(s,choice.cohortId,{now:now(),lifecycle,store,executed,...(choice.completionHold?{partialRetryMs:p.intervalHours*HOUR}:{})});save();await refreshCompletionHold();
      base.coverageReuse={status:settled?.status??'blocked',priorMeasured:choice.known,expected:choice.expected,lifecycleId:lifecycle?.id??null};
      if(reacquisition){
       const {plan,selected}=reacquisition,current=s.domainReacquisitions[plan.id];let cleanupLock=null;
       try{
        if(!['completed','partial'].includes(settled?.status)||lifecycle?.payload?.memorySafety?.cleanup?.confirmed!==true)throw Error(reuseExecutionFailure??'Independent domain finalization or cleanup unavailable');
        const batch=lifecycle.payload.reportIds.map(id=>store.get(id)).find(r=>r?.payload?.kind==='coverage-batch');
        if(!batch||batch.payload.newMeasured<1)throw Error('No verified dedicated domain observations');
        let retained=true,retentionCompletedId=null;
        if(plan.retention!=='retain-under-current-policy'){
         cleanupLock=acquireLock(path.join(home,'schedule'));
         if(p.retention==='keep-best'&&bestCurrent()?.sha256===plan.artifactSha)throw Error('Best artifact cannot be removed');
         const own=s.owned[plan.artifactSha],proof=await verifyCacheEvictionArtifact(selected.variant,own,managed,{signal:deadline});
         assertDual(plan.artifactSha,'historical-reacquisition-retention');
         const cleanupId=add(store,'plan',{kind:'domain-reacquisition-retention-intent',planId:plan.id,artifactId:'sha256:'+plan.artifactSha,acquisitionId:current.acquisitionId,lifecycleId:lifecycle.id,bytes:own.size,publisherShaVerified:true,status:'verified-finalized-domain-pending-unlink'});
         s.domainReacquisitions[plan.id]={...current,cleanupIntentId:cleanupId};save();
         if(!await deleteOwned(own,managed,deadline,{strictProof:proof,assertDual:()=>assertDual(plan.artifactSha,'historical-reacquisition-retention')}))throw Error('Owned domain artifact unlink did not confirm');
         try{await fsp.lstat(own.file);throw Error('Owned path still exists after retention cleanup');}catch(e){if(e.code!=='ENOENT')throw e;}
         const completedId=add(store,'plan',{kind:'domain-reacquisition-retention-completed',planId:plan.id,artifactId:'sha256:'+plan.artifactSha,cleanupIntentId:cleanupId,status:'path-absent-verified'});
         own.deletedAt=nowISO(now);own.domainRetentionCompletedId=completedId;retentionCompletedId=completedId;retained=false;
        }
        const settlementId=add(store,'plan',{kind:'domain-reacquisition-settled',planId:plan.id,intentId:current.intentId,artifactId:'sha256:'+plan.artifactSha,lifecycleId:lifecycle.id,lifecycleDigest:stableHash(lifecycle),batchId:batch.id,batchDigest:stableHash(batch),retained,retentionCompletedId});
        s.domainReacquisitions[plan.id]={...s.domainReacquisitions[plan.id],phase:'completed',finishedAt:now(),lifecycleId:lifecycle.id,domainMeasured:batch.payload.newMeasured,retained,settlementId,measured:true,runtimeStarted:true};save();
        base.reason='Completed independent historical domain-only measurement';
        base.domainReacquisition={status:'completed-domain-only',artifactId:'sha256:'+plan.artifactSha,lifecycleId:lifecycle.id,domainMeasured:batch.payload.newMeasured,retained};
       }catch(e){failed=true;s.domainReacquisitions[plan.id]=unresolvedReacquisition(s.domainReacquisitions[plan.id],String(e.message).slice(0,200),now());save();base.domainReacquisition={status:'unresolved',reason:String(e.message).slice(0,200),lifecycleId:lifecycle?.id??null,measured:null};}
       finally{cleanupLock?.();}
      }

     }
    }
   }
   // Separate one-shot retained-only practical follow-up; never modify ordinary
   // attempts, rank, retention, acquisition or cache state.
   if(!manual&&!study&&p.practicalFollowup&&!deadline.aborted&&!domainReacqDispatched&&!historicalSlotUsed){
    const remaining=Math.max(0,p.maxRunMinutes*60000-(now()-started)),budget=Math.min(remaining,p.maxJobMinutes?p.maxJobMinutes*60000:Infinity);
    const retained=sha=>p.retention==='keep-all'||p.retention==='keep-best'&&bestCurrent()?.sha256===sha;
    if(budget>=120000){
     const sourceProof=await (deps.verifyRunnerSource??verifyRunnerSource)({signal:deadline});
     const choice=await selectPracticalFollowup({settings:p,state:s,store,candidates:previewed.candidates.filter(c=>!c.domainReacquisitionBlocked&&!c.domainReacquisitionOnly),hardware:previewed.hardware,runtime:previewed.runtime,sourceProof,retained,verifyOwned:(c,e)=>exactOwnedArtifact(c.variant,e,managed),now:now(),remainingMs:budget});
     if(choice?.candidate.hostLoading?.allowed===false)base.practicalFollowup={status:'deferred-host-loading',measured:null,hostLoading:choice.candidate.hostLoading};
     if(choice&&choice.candidate.hostLoading?.allowed!==false&&choice.plan.budgetMs>=choice.plan.cap*choice.plan.budget.timeoutMs+90000&&!deadline.aborted&&await freshDispatchHeadroom()){
      const r=reservePracticalFollowup(s,choice,{now:now()});save();
      let lifecycle=null,executed;
      try{
       const approvedImage=image??await (deps.sandboxChoice??sandboxChoice)(p),c=choice.candidate,budgetMs=Math.floor(Math.min(choice.plan.budgetMs,r.deadline-now(),p.maxRunMinutes*60000-(now()-started)));
       const dispatchRoots=await rootsFor(p,home);
       if(!approvedImage||!retained(c.sha256)||deadline.aborted||budgetMs<choice.plan.cap*choice.plan.budget.timeoutMs+60000||!await exactOwnedArtifact(c.variant,choice.owned,managed)||!await freshDispatchHeadroom()||deadline.aborted)executed=0;
       else{
        const b=choice.plan.execution.budget;
        const w=await (deps.execute??runScheduledWorkflow)({config:{enabled:true,automationIdentity:r.identity,profile:{id:'practical-'+r.identity},practicalFollowup:r.identity,benchmarkMode:'agent',fitPolicy:p.fitPolicy,hostLoadingRisk:previewed.hostLoad?.adaptiveContentionRisk??null,hostLoadingScope:previewed.scope,modelRoots:dispatchRoots,sandboxImage:approvedImage,allowMissingTemperature:p.allowMissingTemperature,candidates:[{id:c.id,sha256:c.sha256,revision:c.variant.revision,modelPath:choice.owned.file,modelName:c.model.slice(0,200),backend:{kind:previewed.runtime,binary:p.binary,engineProfile:{id:'llama.cpp',variantLabel:p.binary},config:choice.plan.execution.launchConfig}}],benchmark:{seed:choice.plan.seed,contextTokens:b.context,maxTokens:b.maxTokens,taskTimeoutMs:b.timeoutMs,requestTimeoutMs:b.requestTimeoutMs,sampling:{temperature:b.temperature,topP:b.topP,topK:b.topK,thinking:b.thinking}},stabilization:{stableMs:p.stabilizationSeconds*1000,maxWaitMs:p.stabilizationWaitSeconds*1000,intervalMs:1000},limits:{maxCandidates:1,maxRuntimeMs:budgetMs,maxJobMs:budgetMs,maxModelBytes:Math.floor(p.maxModelGiB*GIB),maxMemoryBytes:Math.floor(p.maxMemoryGiB*GIB),cudaLoadMarginBytes:p.cudaLoadMarginMiB*2**20}},home,store,signal:deadline,dryRun:false});
        executed=w.executed;const id=w.results?.find(x=>x.resultId)?.resultId;lifecycle=id?store.get(id):null;
       }
      }catch{lifecycle=store.findLatestScheduledAutomation(r.identity);}
      const settled=settlePracticalFollowup(s,r.identity,{store,lifecycle,executed,now:now()});save();
      base.practicalFollowup={status:settled?.status??'blocked',requested:r.cap,measured:settled?.measured??null,lifecycleId:lifecycle?.id??null};
      if(settled?.status==='unknown-cleanup')throw Error('Practical follow-up cleanup is unverified; retaining artifacts and blocking further runtime work');
     }
    }
   }
   if(staged&&queue.active&&!queue.active.pending&&!deadline.aborted&&!domainReacqDispatched&&!historicalSlotUsed&&!liveDomainReacqBlocked(queue.active.sha256)&&await freshDispatchHeadroom()){
    const a=queue.active,remaining=Math.max(0,p.maxRunMinutes*60000-(now()-started));
    const budget=Math.min(remaining,p.stagedStudyMinutes*60000,p.maxJobMinutes?p.maxJobMinutes*60000:Infinity);
    if(budget>=60000){
     const c=previewed.candidates.find(c=>!c.installed&&c.sha256===a.sha256),entry=s.owned[a.sha256];
     if(!c||!await exactOwnedArtifact(c.variant,entry,managed)){finishPromotion(queue,'exact-owned-artifact-unavailable',{now:now()});save();}
     else {
      const cell=nextStageCell(queue,{identity:stagedIdentity,model:c.variant,hardware:previewed.hardware,runtime:previewed.runtime,settings:p,now:now()});save();
      if(cell){
       const key=stableHash({schema:'staged-study-cell-v1',group:a.identity,artifact:a.sha256,baseline:a.baselineKey,study:cell.studyIdentity});
       const existing=store.findCompletedAutomation(key);
       reserveStageCell(queue,cell,key);save();
       if(existing)reconcilePending();
       else try{
        // No discovery/acquisition here. Owned runtime verifies checksum again;
        // independent guarded preflight and watchdog enforce the exact fit.
        const stagedImage=cell.studyKind==='sampling'?(image??await (deps.sandboxChoice??sandboxChoice)(p)):undefined;
        const dispatchRoots=await rootsFor(p,home);
        if(!await freshDispatchHeadroom()||deadline.aborted){settleStageCell(queue,{status:'failed',cleanupVerified:true,reason:'disk-headroom-prelaunch-unavailable',now:now()});save();}
        else if(cell.studyKind==='sampling'&&!stagedImage){settleStageCell(queue,{status:'failed',cleanupVerified:true,reason:'approved-sandbox-unavailable',now:now()});save();}
        else {
        const w=await (deps.execute??runScheduledWorkflow)({config:{enabled:true,automationIdentity:key,profile:{id:'staged-'+key},benchmarkMode:cell.studyKind==='context'?'inference':'agent',fitPolicy:p.fitPolicy,hostLoadingRisk:previewed.hostLoad?.adaptiveContentionRisk??null,hostLoadingScope:previewed.scope,modelRoots:dispatchRoots,sandboxImage:stagedImage,allowMissingTemperature:p.allowMissingTemperature,candidates:[{id:c.id,sha256:a.sha256,modelPath:entry.file,modelName:c.model.slice(0,200),backend:{kind:previewed.runtime,binary:p.binary,engineProfile:{id:'llama.cpp',variantLabel:p.binary},...(p.ssdMode!=='off'?{optimization:{mode:'ngram-cache',directory:home,maxBytes:Math.floor(p.maxSsdGiB*GIB),...(p.ssdMode==='ngram-cache'?{staticCachePath:p.ssdCachePath,staticSha256:previewed.ssdCacheSha256}:{})}}:{}),config:cell.launchConfig}}],benchmark:{contextTokens:cell.contextTokens,study:{kind:cell.studyKind,identity:cell.studyIdentity,contextStudy:cell.contextStudy??null,seeds:cell.seeds,workload:cell.workload},sampling:cell.sampling},stabilization:{stableMs:p.stabilizationSeconds*1000,maxWaitMs:p.stabilizationWaitSeconds*1000,intervalMs:1000},limits:{maxCandidates:1,maxRuntimeMs:budget,maxJobMs:budget,maxModelBytes:Math.floor(p.maxModelGiB*GIB),maxMemoryBytes:Math.floor(p.maxMemoryGiB*GIB),cudaLoadMarginBytes:p.cudaLoadMarginMiB*2**20}},home,store,signal:deadline,dryRun:false});
        const lifecycle=w.results?.find(r=>r.resultId)?.resultId;
        if(lifecycle)reconcilePending();
        else if(w.executed===0){settleStageCell(queue,{status:'failed',cleanupVerified:true,reason:'study-preflight-not-admitted',now:now()});save();}
        else {settleStageCell(queue,{status:'failed',cleanupVerified:false,reason:'study-lifecycle-missing',now:now()});save();}
        }
       }catch{reconcilePending();}
      }
     }
    }
   }
   base.stagedStudy=queue;
   if(!historicalSlotUsed&&!domainReacqDispatched)await cleanTerminalOwned();if(retentionReports.size)base.retentionActions=[...retentionReports.values()];
   if(dispatched===0&&acquisitions===0&&pendingTransfers.size&&!base.reason)base.reason='Waiting for an incomplete download: current backoff or guarded disk reserve blocks new work';
   base.acquisitionAfter=acquisitionSummary(pendingTransfers,await managedFreeBytes(home,deps),p.maxPendingDownloads);
   } // ordinaryWork
   if(deadline.aborted)failed=true;
  }catch(e){failed=true;base.reason=e.message;}
  if(previewed&&!(p.researchMode==='balanced'&&['context','taguchi'].includes(p.researchKnobs)))s.best=p.researchMode==='balanced'?bestResearchResult(s.attempts,previewed.scope,p.benchmarkMode):bestFor(s,previewed.scope);
  s.failures=failed?Math.min(10,s.failures+1):0;s.lastFinishedAt=nowISO(now);s.nextDueAt=new Date(now()+(failed?Math.max(.25,Math.min(p.intervalHours,2**Math.min(s.failures,6))):p.intervalHours)*HOUR).toISOString();
  if(!failed&&!manual&&!force&&p.dualRatings&&(base.dualRating?.action==='opened'||base.dualRating?.attempted&&base.dualRating.details?.some(x=>x.action==='settle'))){
   s.nextDueAt=new Date(Math.min(Date.parse(s.nextDueAt),now()+15*60000)).toISOString();
  }
  if(!failed&&!manual&&!force&&p.pythonCodingAuto&&(base.naturalPython?.action==='opened'||base.naturalPython?.attempted||base.naturalPython?.action==='deferred'))s.nextDueAt=new Date(Math.min(Date.parse(s.nextDueAt),now()+15*60000)).toISOString();
  if(!failed&&!manual&&dispatched===0&&base.diskDispatchDeferral)s.nextDueAt=new Date(Math.max(Date.parse(s.nextDueAt),Date.parse(diskBackoffAt(now(),p.intervalHours)))).toISOString();
  if(!failed&&!manual&&dispatched===0&&base.reason?.startsWith('Waiting for an incomplete download')&&base.acquisition?.nextRetryAt&&Date.parse(base.acquisition.nextRetryAt)>Date.parse(s.nextDueAt))s.nextDueAt=base.acquisition.nextRetryAt;
  let diskBlocked=null;
  if(unattended&&!failed&&previewed&&dispatched===0&&acquisitions===0&&!domainReacqDispatched&&!base.dualRating?.attempted&&!base.dualRating?.active&&base.dualRating?.action!=='opened'&&!base.coverageReuse&&!base.practicalFollowup&&!base.stagedStudy?.active){
   const evidence=diskPressure(await managedFreeBytes(home,deps),stateBytes());
   if(evidence?.critical&&base.results.every(r=>r.status==='skipped'&&!r.catalogDescriptorId)&&!base.admissionDecisions?.length&&!base.retentionActions?.length&&!base.cacheEvictionActions?.some(x=>x.status!=='no-reclaim')&&!base.domainReacquisition&&!base.aiDecision&&!base.policyDecision)return {...base,status:'blocked',reason:'Managed filesystem too close to reserve for safe final archive writes; no work started',diskBlocked:{kind:'disk-write-headroom',...evidence,measured:false,runtimeStarted:false},nextDueAt:diskBackoffAt(now(),p.intervalHours),archiveId:null};
   diskBlocked=diskNoWork(previewed.candidates,evidence);
   const projectedRows=[...previewed.candidates,...base.results].filter(x=>x.acquisition?.category==='operational-transfer-headroom');
   const projectedDenied=new Set(projectedRows.map(x=>x.id));
   if(!diskBlocked&&evidence&&projectedDenied.size&&!previewed.candidates.some(c=>c.eligible&&!projectedDenied.has(c.id)))diskBlocked={kind:'operational-transfer-headroom-no-work',freeBytes:evidence.freeBytes,reserveBytes:evidence.reserveBytes,marginBytes:evidence.marginBytes,operationalHeadroomBytes,maximumProjectedUnreservedBytes:Math.max(...projectedRows.map(x=>x.acquisition.projectedUnreservedBytes)),blockedCandidates:projectedDenied.size,measured:false,runtimeStarted:false};
   if(!diskBlocked&&evidence?.low&&previewed.catalogReuse?.missingCatalog&&!previewed.candidates.some(c=>c.eligible))diskBlocked={kind:'disk-low-no-cached-public-catalog',freeBytes:evidence.freeBytes,reserveBytes:evidence.reserveBytes,marginBytes:evidence.marginBytes,blockedCandidates:null,measured:false,runtimeStarted:false};
   if(diskBlocked){s.nextDueAt=new Date(Math.max(Date.parse(s.nextDueAt),Date.parse(diskBackoffAt(now(),p.intervalHours)))).toISOString();base.diskBlocked=diskBlocked;base.reason=diskBlocked.kind==='disk-reserve-no-work'?'No eligible compatible work: current managed disk reserve blocks acquisition':diskBlocked.kind==='operational-transfer-headroom-no-work'?'No work started: projected operational transfer headroom insufficient':'No cached public catalog; rediscovery deferred near managed disk reserve';}
  }
  const result={...base,status:failed?'partial-or-blocked':'completed',runtime:previewed?.runtime??null,benchmarkMode:p.benchmarkMode,finishedAt:s.lastFinishedAt,nextDueAt:s.nextDueAt,downloadedBytes:downloaded,best:s.best,studies:previewed?studySummaries(s.attempts,previewed.scope):[],bestHeldout:previewed?bestHeldoutResearchResult(s.attempts,previewed.scope):[],discoveryErrors:previewed?.errors??[],catalogIncomplete:previewed?.incomplete??false};
  // No measured result is synthesized. Keep a bounded receipt rather than
  // re-embedding a large rejected catalog on every storage-blocked cycle.
  const compact=diskBlocked&&!base.results.length&&!base.admissionDecisions?.length&&!base.retentionActions?.length&&!base.cacheEvictionActions?.some(x=>x.status!=='no-reclaim')&&!base.domainReacquisition&&!base.aiDecision&&!base.policyDecision;
  const receipt=compact?{schema:1,status:result.status,reason:result.reason,measured:false,runtimeStarted:false,startedAt:result.startedAt,finishedAt:result.finishedAt,nextDueAt:result.nextDueAt,runtime:result.runtime,benchmarkMode:result.benchmarkMode,catalogId:result.catalogId,catalogReuse:base.catalogReuse,coverageCompletion:base.coverageCompletion??null,diskBlocked,diskDispatchDeferral:base.diskDispatchDeferral??null,downloadedBytes:0,results:[],historicalDomainCadence:base.historicalDomainCadence??null,acquisition:base.acquisition,acquisitionAfter:base.acquisitionAfter,hostLoadingSummary:base.hostLoadingSummary,best:result.best}:result;
  const cycleId=add(store,'plan',{kind:'automation-cycle',...receipt});s.lastCycleId=cycleId;save();
  return {...result,archiveId:cycleId};
 }finally{release();}
}

/** Foreground, opt-in cadence loop. No daemon or OS scheduler is installed. */
export async function watchAutomation({home,store,signal,onCycle=()=>{},pollMs=30000,run=runAutomation,wait}={}){
 if(!Number.isInteger(pollMs)||pollMs<1000||pollMs>60000)throw Error('Invalid automation poll interval');
 const sleep=wait??(()=>new Promise(resolve=>{const timer=setTimeout(done,pollMs);function done(){clearTimeout(timer);signal?.removeEventListener('abort',done);resolve();}signal?.addEventListener('abort',done,{once:true});if(signal?.aborted)done();}));
 let deferredUntil=0;
 while(!signal?.aborted){
  try{
   // Cadence needs only private settings, state timestamps and lock. Avoid
   // deserializing the 30 latest detailed archive rows every poll.
   const settings=readAutomationSettings(home),s=stateAt(home),due=!s.nextDueAt||Date.parse(s.nextDueAt)<=Date.now();
   if(settings.enabled&&settings.mode==='automatic'&&due&&!lockStatus(home).locked&&Date.now()>=deferredUntil){
    const result=await run({home,store,signal});if(result.diskBlocked?.kind==='disk-write-headroom'&&result.archiveId===null&&Number.isFinite(Date.parse(result.nextDueAt)))deferredUntil=Date.parse(result.nextDueAt);if(result.status!=='not-due'&&result.status!=='disabled')await onCycle(result);
   }
  }catch(e){await onCycle({schema:1,status:'blocked',reason:e.message});}
  if(!signal?.aborted)await sleep();
 }
}
