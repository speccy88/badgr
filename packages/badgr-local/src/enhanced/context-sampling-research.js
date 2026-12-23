/** Bounded one-factor study planner; each trial still requires normal preflight,
 * full-residency guards, timed execution and verified cleanup. */
import {stableHash} from './store.js';
import {evaluateFitPolicy} from './fit-policy.js';
const BASE=Object.freeze({temperature:.2,topP:.95,topK:20,thinking:false});
const MAX=12,GIB=2**30;
const exact=x=>x&&typeof x==='object'&&!Array.isArray(x);
const number=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
export const SAMPLING_BASELINE=BASE;
export function normalizeSampling(input={}){
 if(!exact(input)||Object.keys(input).some(k=>!['temperature','topP','topK','thinking'].includes(k)))throw Error('Invalid sampling settings');
 const v={...BASE,...input};
 if(!number(v.temperature,0,1.5)||!number(v.topP,.05,1)||!Number.isInteger(v.topK)||v.topK<0||v.topK>100||typeof v.thinking!=='boolean')throw Error('Sampling settings outside validated bounds');
 return v;
}
export function samplingRequest(input){const s=normalizeSampling(input);return {temperature:s.temperature,top_p:s.topP,top_k:s.topK,thinking:s.thinking};}
export function studyIdentity({baseScope,contextTokens,contextStudy=null,sampling=BASE,seed=42,repetitions=1,workload='scheduled-quick-v1'}){
 return stableHash({schema:'context-sampling-study-v1',baseScope,contextTokens,contextStudy,sampling:normalizeSampling(sampling),seed,repetitions,workload});
}
/** Context size is not measured capacity. Context trials must be scheduled with
 * a separate synthetic retrieval load and verify actual measured prompt length. */
export function planContextSampling({model,hardware,runtime,settings,baseLaunchConfig={},kind='context',prior=[],baseScope=null,includeTerminal=false}={}){
 if(!settings||!['context','sampling'].includes(kind))throw Error('Invalid context/sampling study kind');
 const requested=settings.contextTokens??4096,max=settings.maxContextTokens??16384,maxTrials=settings.maxStudyTrials??(kind==='sampling'?10:4);
 if(kind==='sampling'&&maxTrials<10)throw Error('Taguchi L9 requires budget for nine cells and one independent confirmation');
 if(!Number.isInteger(requested)||requested<512||requested>131072||!Number.isInteger(max)||(kind==='context'&&max<requested)||max>131072||!Number.isInteger(maxTrials)||maxTrials<1||maxTrials>MAX)throw Error('Invalid bounded study settings');
 const trained=model?.shape?.contextLength;
 if(!Number.isSafeInteger(trained)||trained<requested||model?.shape?.metadataComplete===false)return [];
 if(!runtime?.startsWith('llama.cpp-')||hardware?.runtimes?.[runtime]?.available!==true)return [];
 const fit=contextTokens=>evaluateFitPolicy(model,hardware,{runtime,contextTokens,fitPolicy:settings.fitPolicy,maxMemoryBytes:Math.floor((settings.maxMemoryGiB??8)*GIB),cacheTypeK:baseLaunchConfig.cacheTypeK??'f16',cacheTypeV:baseLaunchConfig.cacheTypeV??'f16',microbatch:baseLaunchConfig.microbatchSize??512});
 const plans=[];
 const add=(id,contextTokens,sampling,contextStudy,confirm=false)=>{
   const f=fit(contextTokens),repetitions=kind==='sampling'?2:1;
   const workload=kind==='context'?'long-context-retrieval-v1':confirm?'sampling-confirmation-v1':'sampling-quick-repeat-v1';
   const identity=studyIdentity({baseScope,contextTokens,contextStudy,sampling,seed:confirm?223344:42,repetitions,workload});
   plans.push({id,studyKind:kind,studyIdentity:identity,contextTokens,sampling:normalizeSampling(sampling),contextStudy,workload,repetitions,seeds:repetitions===2?(confirm?[223344,557799]:[42,100045]):[42],launchConfig:{...baseLaunchConfig,contextTokens},fit:f,eligible:f.allowed,reason:f.allowed?null:f.reason});
 };
 if(kind==='context'){
   const cap=Math.min(max,trained);
   const sizes=[requested,...[2048,4096,8192,16384,32768,65536,131072].filter(x=>x>requested&&x<=cap)];
   for(const ctx of sizes.slice(0,maxTrials))add('context-'+ctx,ctx,BASE,{protocol:'long-context-retrieval-v1',targetContextTokens:ctx,promptTargetFraction:.7,cases:2,seed:42});
 }else {
   // L9(3^4) first three columns, using nonzero temperature so the
   // greedy sampler cannot silently disable top-k/top-p main effects.
   const levels=[[.2,.1,.7],[.95,.8,1],[20,10,40]];
   for(let a=0;a<3;a++)for(let b=0;b<3;b++){
     if(plans.length>=Math.min(9,maxTrials))break;
     const c=(a+b)%3;
     add('taguchi-l9-'+(a*3+b+1),requested,{temperature:levels[0][a],topP:levels[1][b],topK:levels[2][c],thinking:false},null);
   }
   // Independent confirmation of the observed best row only after all nine
   // complete and have same matched workload. Partial arrays are screening.
   if(maxTrials>=10&&plans.length===9){
     const matched=plans.map(p=>prior.find(r=>r.studyIdentity===p.studyIdentity&&r.status==='completed'&&r.matched===true&&number(r.strictSuccessRate,0,1)&&number(r.correctTasksPerMinute,0,1e6)&&r.repetitions===2));
     if(matched.every(Boolean)){
       const winner=[...matched].sort((a,b)=>b.strictSuccessRate-a.strictSuccessRate||b.correctTasksPerMinute-a.correctTasksPerMinute)[0];
       const row=plans.find(p=>p.studyIdentity===winner.studyIdentity);
       add('taguchi-confirm-'+row.id,requested,row.sampling,null,true);
     }
   }
 }
 const done=new Set(prior.filter(x=>x?.status==='completed'||x?.status==='failed').map(x=>x.studyIdentity));
 return includeTerminal?plans:plans.filter(x=>!done.has(x.studyIdentity));
}
export function contextCapacity(rows){
 const validated=rows.filter(r=>r?.status==='completed'&&r.studyMatched===true&&r.studyReport?.contextEvidence?.verified===true&&r.memorySafety?.breach===null&&r.memorySafety?.cleanup?.confirmed===true&&r.configuration?.studyKind==='context');
 return {maximumReliableContext:Math.max(0,...validated.map(r=>Number.isFinite(r.studyReport.validatedThreshold?.actualPromptTokenRange?.min)?Math.floor(r.studyReport.validatedThreshold.actualPromptTokenRange.min):0))||null,
 measurements:validated.map(r=>({contextTokens:r.configuration.contextTokens,measuredPromptTokens:r.studyReport.measuredPromptTokens,correctRate:r.studyReport.correctRate,validatedThreshold:r.studyReport.validatedThreshold,lengths:r.studyReport.lengths??[],elapsedMs:r.studyReport.elapsedMs??null,peakMemoryBytes:r.memorySafety?.devicePeakBytes??null}))};
}
/** Main effects from a complete matched L9 only. Confirmation remains separate;
 * these estimates cannot resolve factor interactions or guarantee global optimum. */
export function taguchiSummary(rows){
 const cells=rows.filter(r=>r?.status==='completed'&&r.studyMatched===true&&r.configuration?.workload==='sampling-quick-repeat-v1'&&r.repetitions===2&&number(r.strictSuccessRate,0,1)&&number(r.correctTasksPerMinute,0,1e6));
 const confirmation=rows.filter(r=>r?.status==='completed'&&r.studyMatched===true&&r.configuration?.workload==='sampling-confirmation-v1');
 const complete=cells.length===9&&new Set(cells.map(r=>r.configuration.id)).size===9;
 const mainEffects={};
 if(complete)for(const factor of ['temperature','topP','topK']){
  mainEffects[factor]=[];
  const levels=[...new Set(cells.map(r=>r.configuration.sampling[factor]))];
  for(const level of levels){const group=cells.filter(r=>r.configuration.sampling[factor]===level);if(group.length!==3)return {complete:false,cells:cells.length,mainEffects:{},confirmation:[]};mainEffects[factor].push({level,meanStrictSuccess:group.reduce((n,r)=>n+r.strictSuccessRate,0)/3,meanCorrectTasksPerMinute:group.reduce((n,r)=>n+r.correctTasksPerMinute,0)/3});}
 }
 return {complete,cells:cells.length,mainEffects,confirmation:confirmation.map(r=>({sampling:r.configuration.sampling,strictSuccessRate:r.strictSuccessRate,correctTasksPerMinute:r.correctTasksPerMinute,uncertainty:r.studyReport?.summary?.wilson95??null}))};
}
