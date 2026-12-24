// Bounded local reuse selection. No acquisition, retention or baseline mutation.
import {stableHash} from './store.js';
import {recoverCoverage,hardwareProfile} from './coverage-resume.js';
import {validSourceProof,verifyFinalizationChain} from './coverage-finalization.js';
const HOUR=3600000,MAX_ATTEMPTS=6,MAX_COHORTS=1000,HEX=/^[a-f0-9]{64}$/;
const fullyMeasured=(r,n)=>r?.kind==='agent'&&r.payload?.kind==='run'&&r.payload.requestedCases===n&&r.payload.completedCases===n&&r.payload.summary?.measured===n&&r.payload.summary?.infrastructureFailures===0&&r.payload.summary?.disabled===0&&r.payload.summary?.cancelled===0&&r.payload.summary?.timeouts===0&&Number.isFinite(r.payload.summary.strictSuccessRate)&&Number.isFinite(r.payload.summary.correctTasksPerMinute);
const qualifying=(r,p)=>r.payload.summary.strictSuccessRate>=p.promotionMinStrict&&r.payload.summary.correctTasksPerMinute>=p.promotionMinCorrectPerMinute;
export async function selectCoverageReuse({settings:p,state,store,candidates,scope,hardware,runtime,sourceProof,configurations,retained,verifyOwned,now=Date.now(),remainingMs,recover=recoverCoverage,verifyChain=verifyFinalizationChain,preferredCohort=null,rankChoices=false,allowBackoff=false}){
 if(!p.domainStudy||!p.domainResume||p.benchmarkMode!=='agent'||p.ssdMode!=='off'||!validSourceProof(sourceProof)||!Number.isFinite(remainingMs)||remainingMs<45000)return null;
 const ledger=state.coverageReuse??={};
 if(Object.keys(ledger).length>=MAX_COHORTS)return null;
 const choices=[];const pairs=Object.entries(state.attempts);
 if(pairs.length>10000)return null;
 let hw;try{hw=hardwareProfile(hardware,runtime)}catch{return null}
 for(const candidate of candidates){
  const retentionUntil=retained(candidate.sha256);
  const alreadyTested=['Already tested for this hardware/runtime/benchmark identity','No untested compatible configuration available in bounded research mode','Automatic downloads disabled; enable bounded verified downloads'].includes(candidate.reason);
  if(candidate.installed||(!candidate.eligible&&!(alreadyTested&&candidate.fit?.allowed===true))||!HEX.test(candidate.sha256??'')||!retentionUntil||state.owned[candidate.sha256]?.deletedAt)continue;
  for(const [key,a] of pairs){
   if(a.status!=='completed'||a.sha256!==candidate.sha256||a.workloadScope!==scope||a.configuration?.studyKind||!a.configuration?.launchConfig)continue;
   const original=store.findCompletedAutomation(key),life=original?.payload;
   if(life?.completed!==true||life.artifactId!=='sha256:'+a.sha256||life.memorySafety?.breach!==null||life.memorySafety?.cleanup?.confirmed!==true||life.memorySafety?.swapoutDelta!==0||life.memorySafety?.killRequested!==false||!Array.isArray(life.reportIds)||life.reportIds.length>100)continue;
   const records=life.reportIds.map(id=>store.get(id)),quick=records.find(r=>r?.payload?.kind==='run'&&r.payload.level==='quick');
   const all=p.domainStudyPolicy==='all-completed';
   if(all){const q=quick?.payload,s=q?.summary;if(quick?.kind!=='agent'||q?.kind!=='run'||q.requestedCases!==4||q.completedCases!==4||s?.attempted!==4||s.measured!==4||s.infrastructureFailures!==0||s.disabled!==0||s.cancelled!==0||!Number.isFinite(s.strictSuccessRate)||!Number.isFinite(s.correctTasksPerMinute))continue;}
   else if(!fullyMeasured(quick,4)||!qualifying(quick,p))continue;
   if(!all){
    const heldout=records.find(r=>r?.payload?.kind==='run'&&(p.promotionProtocol==='practical-heldout-v2'?r.payload.level==='practical-heldout-v2'&&r.payload.practicalScorecard?.complete===true:['standard-heldout','standard-heldout-screening'].includes(r.payload.level)));
    if(!heldout||(!Number.isInteger(heldout.payload.requestedCases)||heldout.payload.requestedCases<1||heldout.payload.requestedCases>48||(p.promotionMode==='heldout'&&heldout.payload.requestedCases!==p.promotionCases))||!fullyMeasured(heldout,heldout.payload.requestedCases)||!qualifying(heldout,p))continue;
   }
   const baseline=records.find(r=>r?.payload?.kind==='coverage-batch'),m=baseline?.payload?.manifest,cohortId=baseline?.payload?.cohortId;
   if((preferredCohort&&cohortId!==preferredCohort)||!m||!HEX.test(cohortId??'')||m.artifactSha256!==a.sha256||m.revision!==candidate.variant?.revision||stableHash(m)!==cohortId||stableHash(m.runnerSourceProof??null)!==stableHash(sourceProof)||stableHash(m.hardware)!==stableHash(hw)||m.adapter.kind!==runtime||m.fixtureProtocol!==(p.domainTier==='professional'?'professional-work-v1':p.domainTier==='agentic'?'agentic-rating-v1':'domain-scorecard-v1')||m.budget.context!==p.contextTokens||!configurations(candidate).some(c=>(c.eligible||(alreadyTested&&candidate.fit?.allowed===true&&p.researchMode!=='balanced'))&&stableHash(c.launchConfig)===stableHash(a.configuration.launchConfig)))continue;
   // No cross-cohort substitution. Finalized initial and follow-up history required.
   let history,chain;
   try{history=recover({store,identity:{cohortId,manifest:m}});chain=verifyChain(store,cohortId)}catch{continue}
   if(!history.known.size||history.known.size!==chain.known.size||!chain.ordered.some(r=>r.payload.batchId===baseline.id)||history.known.size>=history.cases.length)continue;
   const entry=ledger[cohortId],expires=Math.min(Date.parse(original.at)+p.stagedStudyHours*HOUR,retentionUntil===true?Infinity:retentionUntil,entry?.expires??Infinity);
   if(!Number.isFinite(expires)||now>=expires||entry?.terminal||entry?.pending||entry?.calls>=MAX_ATTEMPTS||!allowBackoff&&entry?.nextRetryAt>now)continue;
   if(!await verifyOwned(candidate,state.owned[a.sha256]))continue;
   const choice={cohortId,manifest:m,artifactSha:a.sha256,baselineKey:key,candidate,entry:state.owned[a.sha256],known:history.known.size,expected:history.cases.length,expires,launchConfig:a.configuration.launchConfig,budgetMs:Math.min(remainingMs,p.domainMinutes*60000,p.maxJobMinutes?p.maxJobMinutes*60000:Infinity,expires-now),quality:{quickStrict:quick.payload.summary.strictSuccessRate,quickCorrectPerMinute:quick.payload.summary.correctTasksPerMinute,domainObservedSuccesses:[...history.known.values()].filter(v=>v.trial?.strictSuccess===true).length,domainObserved:history.known.size}};
   if(!rankChoices)return choice;
   if(choice.budgetMs>=45000)choices.push(choice);
  }
 }
 // Ranking is an exploration heuristic only; partial domain subsets are not
 // promoted as comparable full scores. Prefer matched quick quality, then
 // number of observed domain successes/progress, throughput as final tie.
 choices.sort((a,b)=>b.quality.quickStrict-a.quality.quickStrict||b.quality.domainObservedSuccesses-a.quality.domainObservedSuccesses||b.known-a.known||b.quality.quickCorrectPerMinute-a.quality.quickCorrectPerMinute||a.cohortId.localeCompare(b.cohortId));
 return choices[0]??null;
}
export function reserveCoverageReuse(state,choice,now){
 const ledger=state.coverageReuse??={},prior=ledger[choice.cohortId]??{};
 if(prior.pending||prior.terminal||prior.nextRetryAt>now||prior.calls>=MAX_ATTEMPTS||choice.expires<=now||choice.budgetMs<45000)throw Error('Coverage reuse reservation unavailable');
 const calls=(prior.calls??0)+1,key=stableHash({protocol:'coverage-reuse-job-v1',cohort:choice.cohortId,call:calls});
 ledger[choice.cohortId]={...prior,calls,expires:choice.expires,artifactSha:choice.artifactSha,baselineKey:choice.baselineKey,pending:key,startedAt:now,...(choice.backfill?{backfill:choice.backfill,backfillProtocol:choice.backfill.fixtureProtocol}:{})};
 return key;
}
export function settleCoverageReuse(state,cohortId,{now,lifecycle,store,executed,partialRetryMs=HOUR}){
 const row=state.coverageReuse?.[cohortId];if(!row?.pending)return null;
 const life=lifecycle?.payload,base={...row,pending:null,finishedAt:now,lifecycleId:lifecycle?.id??null};
 let status='backoff',terminal=false;
 if(!life){if(executed!==0){status='unknown-cleanup';terminal=true;}}
 else if(life.memorySafety?.cleanup?.confirmed!==true&&life.resourceDeferral?.runtimeStarted!==false){status='unknown-cleanup';terminal=true;}
 else if(life.completed===true){
  const batch=(life.reportIds??[]).map(id=>store.get(id)).find(r=>r?.payload?.kind==='coverage-batch');
  if(!batch||(row.backfill?stableHash(batch.payload.domainBackfill??null)!==stableHash(row.backfill):batch.payload.cohortId!==cohortId)){status='unmatched';terminal=true;}
  else{
   try{const chain=verifyFinalizationChain(store,batch.payload.cohortId);if(!chain.ordered.some(r=>r.payload.batchId===batch.id))throw Error('Unfinalized');if(batch.payload.coverageReport.complete){status='completed';terminal=true;}else status=batch.payload.newMeasured>0?'partial':'backoff';if(row.backfill)terminal=true;}
   catch{status='unfinalized';terminal=true;}
  }
 }else if(/exact-cohort|coverage-only reuse requires|coverage cohort/i.test(life.failure??'')){status='unmatched';terminal=true;}
 if(row.calls>=MAX_ATTEMPTS||now>=row.expires){terminal=true;if(!['completed','unknown-cleanup','unmatched','unfinalized'].includes(status))status='expired-or-capped';}
 state.coverageReuse[cohortId]={...base,status,terminal,nextRetryAt:terminal?null:Math.min(row.expires,now+(status==='partial'&&Number.isFinite(partialRetryMs)?Math.max(5*60000,Math.min(HOUR,partialRetryMs)):HOUR))};
 return state.coverageReuse[cohortId];
}
