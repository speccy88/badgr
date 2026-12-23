/** One-artifact staged research queue. No direct I/O, download or execution. */
import {stableHash} from './store.js';
import {planContextSampling,contextCapacity,taguchiSummary} from './context-sampling-research.js';
const HASH=/^[a-f0-9]{64}$/i;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const maxHistory=32;
export function stagedEnabled(p){return p.stagedStudy===true&&p.researchMode==='balanced'&&!['context','taguchi'].includes(p.researchKnobs)&&p.benchmarkMode==='agent';}
export function queueIdentity({scope,runtime,version,binary,settings}){return stableHash({scope,runtime,version,binary,fitPolicy:settings.fitPolicy,maxMemoryGiB:settings.maxMemoryGiB,maxContextTokens:settings.maxContextTokens,ssdMode:settings.ssdMode,promotionMode:settings.promotionMode,...(settings.promotionProtocol==='practical-heldout-v2'?{promotionProtocol:settings.promotionProtocol}:{}),promotionMinStrict:settings.promotionMinStrict,promotionMinCorrectPerMinute:settings.promotionMinCorrectPerMinute,promotionCases:settings.promotionCases});}
export function stagedQueue(value){return value?.schema===1&&Array.isArray(value.history)?value:{schema:1,active:null,history:[]};}
export function protectsArtifact(queue,sha){return queue?.active?.sha256===sha;}
/** Promotion uses ordinary exact, guarded quality archive, not advisory rank or speed. */
export function promotionEvidence({attempt,key,scope,settings,store}){
 if(!attempt||attempt.status!=='completed'||attempt.workloadScope!==scope||attempt.configuration?.studyKind||!HASH.test(attempt.sha256??'')||!finite(attempt.strictSuccessRate)||attempt.strictSuccessRate<settings.promotionMinStrict||!finite(attempt.correctTasksPerMinute)||attempt.correctTasksPerMinute<settings.promotionMinCorrectPerMinute)return null;
 const row=store.findCompletedAutomation(key),p=row?.payload;
 if(!p||p.automationIdentity!==key||p.artifactId!=='sha256:'+attempt.sha256||p.completed!==true||p.memorySafety?.breach!==null||p.memorySafety?.cleanup?.attempted!==true||p.memorySafety?.cleanup?.confirmed!==true||!Array.isArray(p.reportIds))return null;
 const reports=p.reportIds.map(id=>store.get(id)).filter(r=>r?.payload?.artifactId===p.artifactId&&r.payload.scheduleRunId===p.scheduleRunId&&r.payload.automationIdentity===key);
 const quick=reports.find(r=>r.kind==='agent'&&r.payload.kind==='run'&&r.payload.level==='quick');
 const q=quick?.payload?.summary;
 if(q?.measured!==4||q.attempted!==4||q.infrastructureFailures||q.disabled||q.cancelled||q.strictSuccessRate!==attempt.strictSuccessRate||q.correctTasksPerMinute!==attempt.correctTasksPerMinute)return null;
 if(settings.promotionMode==='heldout'){
   const a=attempt.heldout,held=reports.find(r=>r.id===a?.archiveId);
   const s=held?.payload?.summary;
   if(!a?.comparable||!held||!(settings.promotionProtocol==='practical-heldout-v2'?held.payload.level==='practical-heldout-v2'&&held.payload.practicalScorecard?.complete===true:['standard-heldout','standard-heldout-screening'].includes(held.payload.level))||s?.measured!==settings.promotionCases||s.attempted!==settings.promotionCases||s.strictSuccessRate<settings.promotionMinStrict||s.correctTasksPerMinute<settings.promotionMinCorrectPerMinute||s.infrastructureFailures||s.disabled||s.cancelled)return null;
 }
 return {lifecycleId:row.id,quickArchiveId:quick.id,heldoutArchiveId:settings.promotionMode==='heldout'?attempt.heldout.archiveId:null,strictSuccessRate:q.strictSuccessRate,correctTasksPerMinute:q.correctTasksPerMinute};
}
export function enqueuePromotion(queue,{choices,scope,identity,settings,store,now=Date.now()}){
 if(queue.active||!Array.isArray(choices))return null;
 const seen=new Set(queue.history.filter(r=>r.identity===identity).map(r=>r.sha256));
 const eligible=choices.filter(c=>c.ownedVerified===true&&!seen.has(c.attempt?.sha256)).flatMap(c=>{const proof=promotionEvidence({...c,scope,settings,store});return proof?[{...c,proof}]:[];});
 eligible.sort((a,b)=>b.proof.strictSuccessRate-a.proof.strictSuccessRate||b.proof.correctTasksPerMinute-a.proof.correctTasksPerMinute||a.key.localeCompare(b.key));
 const c=eligible[0];if(!c)return null;
 queue.active={schema:1,sha256:c.attempt.sha256,baselineKey:c.key,baselineConfiguration:c.attempt.configuration?.launchConfig??{},identity,scope,promotion:c.proof,stage:'context',createdAt:now,expiresAt:now+settings.stagedStudyHours*3600000,jobs:0,maxJobs:15,results:[],pending:null};
 return queue.active;
}
export function finishPromotion(queue,reason,{now=Date.now(),cleanupVerified=true}={}){
 const item=queue.active;if(!item)return;
 if(!cleanupVerified){item.stage='blocked-cleanup';item.reason=reason;return;}
 if(item.stage==='sampling'&&!item.samplingRecommendation)item.samplingRecommendation=taguchiSummary(item.results);
 queue.history.push({...item,results:item.results.map(r=>({configuration:r.configuration,status:r.status,archiveIds:r.archiveIds,strictSuccessRate:r.strictSuccessRate,correctTasksPerMinute:r.correctTasksPerMinute})),stage:'terminal',finishedAt:now,reason,pending:null});
 queue.history=queue.history.slice(-maxHistory);queue.active=null;
}
/** Planner never re-admits failed/missing cells or invents context capacity. */
export function nextStageCell(queue,{identity,model,hardware,runtime,settings,now=Date.now()}){
 const a=queue.active;if(!a)return null;
 if(a.stage==='blocked-cleanup'||a.pending)return null;
 if(a.identity!==identity){finishPromotion(queue,'runtime-or-policy-changed',{now});return null;}
 if(now>=a.expiresAt ){finishPromotion(queue,'study-budget-exhausted',{now});return null;}
 const common={model,hardware,runtime,baseLaunchConfig:a.baselineConfiguration,baseScope:a.baselineKey,prior:a.results};
 if(a.stage==='context'){
   const plan=planContextSampling({...common,kind:'context',settings:{...settings,maxStudyTrials:4}}).filter(c=>c.eligible);
   if(plan.length){if(a.jobs>=a.maxJobs){finishPromotion(queue,'study-budget-exhausted',{now});return null;}return plan[0];}
   const result=contextCapacity(a.results);
   const reliable=result.measurements.filter(r=>r.validatedThreshold?.actualPromptTokenRange?.min>0).sort((a,b)=>b.validatedThreshold.actualPromptTokenRange.min-a.validatedThreshold.actualPromptTokenRange.min||a.contextTokens-b.contextTokens)[0];
   if(!reliable){finishPromotion(queue,'no-verified-reliable-context',{now});return null;}
   a.contextRecommendation={launchContextTokens:reliable.contextTokens,reliablePromptTokens:reliable.validatedThreshold.actualPromptTokenRange.min,capacity:result};
   a.stage='sampling';
 }
 if(a.stage==='sampling'){
   const plan=planContextSampling({...common,kind:'sampling',settings:{...settings,contextTokens:a.contextRecommendation.launchContextTokens,maxStudyTrials:11}}).filter(c=>c.eligible);
   if(plan.length){if(a.jobs>=a.maxJobs){finishPromotion(queue,'study-budget-exhausted',{now});return null;}return plan[0];}
   a.samplingRecommendation=taguchiSummary(a.results);
   finishPromotion(queue,['supported','inconclusive-or-poorer','same-settings'].includes(a.samplingRecommendation.pairedRecommendation?.status)?'completed-paired-confirmation':'incomplete-sampling-design',{now});return null;
 }
 return null;
}
export function reserveStageCell(queue,cell,key){const a=queue.active;if(!a||a.pending||a.jobs>=a.maxJobs)throw Error('Staged cell cannot be reserved');a.jobs++;a.pending={key,configuration:cell};}
export function settleStageCell(queue,{status,metrics,lifecycleId,cleanupVerified,reason,now=Date.now()}){
 const a=queue.active;if(!a?.pending)throw Error('No staged cell reservation');
 if(!cleanupVerified){finishPromotion(queue,reason??'owned-cleanup-unverified',{now,cleanupVerified:false});return;}
 const c=a.pending.configuration;
 a.results.push({configuration:c,studyIdentity:c.studyIdentity,status,archiveIds:lifecycleId?[lifecycleId,...(metrics?.archiveIds??[])]:[],...metrics});
 a.pending=null;
 if(status!=='completed')finishPromotion(queue,reason??'study-cell-incomplete',{now});
}
