/** Bounded one-factor study planner; each trial still requires normal preflight,
 * full-residency guards, timed execution and verified cleanup. */
import {stableHash} from './store.js';
import {evaluateFitPolicy} from './fit-policy.js';
import {reviewLongContextReport,reviewPartialLongContextReport} from './long-context.js';
import {cleanContextGuard} from './adaptive-context.js';
const FACTORS=['temperature','topP','topK'];
const LEVELS=[[.2,.1,.7],[.95,.8,1],[20,10,40]];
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
 const requested=settings.contextTokens??4096,max=settings.maxContextTokens??16384,maxTrials=settings.maxStudyTrials??(kind==='sampling'?11:4);
 if(kind==='sampling'&&maxTrials<11)throw Error('Taguchi L9 requires budget for nine cells and paired confirmation/control');
 if(!Number.isInteger(requested)||requested<512||requested>131072||!Number.isInteger(max)||(kind==='context'&&max<requested)||max>131072||!Number.isInteger(maxTrials)||maxTrials<1||maxTrials>MAX)throw Error('Invalid bounded study settings');
 const trained=model?.shape?.contextLength;
 if(!Number.isSafeInteger(trained)||trained<requested||model?.shape?.metadataComplete===false)return [];
 if(!runtime?.startsWith('llama.cpp-')||hardware?.runtimes?.[runtime]?.available!==true)return [];
 const fit=contextTokens=>evaluateFitPolicy(model,hardware,{runtime,contextTokens,fitPolicy:settings.fitPolicy,maxMemoryBytes:Math.floor((settings.maxMemoryGiB??8)*GIB),cacheTypeK:baseLaunchConfig.cacheTypeK??'f16',cacheTypeV:baseLaunchConfig.cacheTypeV??'f16',microbatch:baseLaunchConfig.microbatchSize??512});
 const plans=[];
 const studyGroupIdentity=stableHash({schema:'study-group-v1',baseScope,runtime,runtimeVersion:hardware.runtimes[runtime].version??null,binary:settings.binary??null,fitPolicy:settings.fitPolicy,maxMemoryGiB:settings.maxMemoryGiB??8,kind,baseLaunchConfig,contextTokens:requested});
 const add=(id,contextTokens,sampling,contextStudy,phase='array')=>{
   const f=fit(contextTokens),repetitions=kind==='sampling'?2:1;
   const workload=kind==='context'?'long-context-retrieval-v1':phase==='confirmation'?'sampling-confirmation-v1':phase==='control'?'sampling-control-v1':'sampling-quick-repeat-v1';
   const identity=studyIdentity({baseScope:studyGroupIdentity,contextTokens,contextStudy,sampling,seed:phase!=='array'?223344:42,repetitions,workload});
   plans.push({id,studyKind:kind,studyIdentity:identity,studyGroupIdentity,contextTokens,sampling:normalizeSampling(sampling),contextStudy,workload,repetitions,seeds:repetitions===2?(phase!=='array'?[223344,557799]:[42,100045]):[42],launchConfig:{...baseLaunchConfig,contextTokens},fit:f,eligible:f.allowed,reason:f.allowed?null:f.reason});
 };
 if(kind==='context'){
   const cap=Math.min(max,trained);
   const sizes=[requested,...[2048,4096,8192,16384,32768,65536,131072].filter(x=>x>requested&&x<=cap)];
   for(const ctx of sizes.slice(0,maxTrials))add('context-'+ctx,ctx,BASE,{protocol:'long-context-retrieval-v1',targetContextTokens:ctx,promptTargetFraction:.7,cases:2,seed:42});
 }else {
   // L9(3^4) first three columns, using nonzero temperature so the
   // greedy sampler cannot silently disable top-k/top-p main effects.
   const levels=LEVELS;
   for(let a=0;a<3;a++)for(let b=0;b<3;b++){
     if(plans.length>=Math.min(9,maxTrials))break;
     const c=(a+b)%3;
     add('taguchi-l9-'+(a*3+b+1),requested,{temperature:levels[0][a],topP:levels[1][b],topK:levels[2][c],thinking:false},null);
   }
   // Predict best marginal factor levels from the complete L9, then
   // independently confirm that combination (possibly outside the array).
   if(maxTrials>=11&&plans.length===9){
     const matches=plans.map(p=>prior.filter(r=>r.studyIdentity===p.studyIdentity&&r.status==='completed'&&r.matched===true&&number(r.strictSuccessRate,0,1)&&number(r.correctTasksPerMinute,0,1e6)&&r.repetitions===2));
     if(matches.every(r=>r.length===1)){
       // The immutable study identity binds the planned protocol; use the
       // authoritative plan, not any arbitrary sampled configuration in history.
       const matched=matches.map((r,i)=>({...r[0],configuration:plans[i],studyMatched:true}));
       const analysis=analyseL9(matched);
       if(analysis.complete){
         add('taguchi-confirm-predicted',requested,analysis.predictedCombination.sampling,null,'confirmation');
         plans.at(-1).taguchiPrediction={observedBest:analysis.observedBest,predictedCombination:analysis.predictedCombination,mainEffects:analysis.mainEffects};
         if(!sameSampling(analysis.predictedCombination.sampling,BASE))add('taguchi-confirm-default-control',requested,BASE,null,'control');
       }
     }
   }
 }
 const done=new Set(prior.filter(x=>x?.status==='completed'||x?.status==='failed').map(x=>x.studyIdentity));
 return includeTerminal?plans:plans.filter(x=>!done.has(x.studyIdentity));
}
export function contextCapacity(rows){
 const candidates=rows.filter(r=>r?.configuration?.studyKind==='context'),counts=new Map();for(const r of candidates){const c=r.configuration,key=c.studyGroupIdentity+':'+c.contextTokens;counts.set(key,(counts.get(key)??0)+1);}
 const measurements=[],unverified=[],partialObservations=[];
 for(const r of candidates){const c=r.configuration,g=r.memorySafety,contextTokens=c.contextTokens;
  let exactPlan=false;try{exactPlan=/^[a-f0-9]{64}$/.test(c.studyGroupIdentity??'')&&JSON.stringify(c.seeds)==='[42]'&&c.repetitions===1&&c.workload==='long-context-retrieval-v1'&&stableHash(c.contextStudy)===stableHash({protocol:'long-context-retrieval-v1',targetContextTokens:contextTokens,promptTargetFraction:.7,cases:2,seed:42})&&c.studyIdentity===studyIdentity({baseScope:c.studyGroupIdentity,contextTokens,contextStudy:c.contextStudy,sampling:c.sampling,seed:42,repetitions:1,workload:c.workload});}catch{}
  if(!exactPlan||r.studyIdentity!==c.studyIdentity||counts.get(c.studyGroupIdentity+':'+contextTokens)!==1||!Number.isSafeInteger(g?.ceilingBytes)||!cleanContextGuard(g,g.kind,g.ceilingBytes)){unverified.push({contextTokens,reason:'guard-or-study-identity-unverified'});continue;}
  const input={report:r.studyReport,contextStudy:c.contextStudy,contextTokens,requestSettings:c.sampling??{}};
  if(r.status!=='completed'||r.studyMatched!==true){
   const partial=r.status==='failed'&&r.studyMatched===false?reviewPartialLongContextReport(input):null;
   if(partial?.verified)partialObservations.push({contextTokens,peakMemoryBytes:g.devicePeakBytes,...partial});
   unverified.push({contextTokens,reason:'incomplete-study'});continue;
  }
  const replay=reviewLongContextReport(input);
  if(!replay.verified){unverified.push({contextTokens,reason:replay.reason});continue;}
  measurements.push({contextTokens,measuredPromptTokens:replay.measuredPromptTokens,correctRate:replay.correctRate,validatedThreshold:replay.validatedThreshold,lengths:replay.lengths,elapsedMs:r.studyReport.elapsedMs??null,peakMemoryBytes:g.devicePeakBytes});
 }
 return {maximumReliableContext:Math.max(0,...measurements.map(r=>r.validatedThreshold?.actualPromptTokenRange?.min??0))||null,measurements,unverified,partialObservations};
}
const metricsOrder=(a,b)=>b.strictSuccessRate-a.strictSuccessRate||b.correctTasksPerMinute-a.correctTasksPerMinute;
const observation=r=>({id:r.configuration.id,sampling:r.configuration.sampling,strictSuccessRate:r.strictSuccessRate,correctTasksPerMinute:r.correctTasksPerMinute,uncertainty:r.studyReport?.summary?.wilson95??null});
function validL9Cell(r){
 const c=r?.configuration;
 if(r?.status!=='completed'||r.studyMatched!==true||c?.workload!=='sampling-quick-repeat-v1'||r.repetitions!==2||!number(r.strictSuccessRate,0,1)||!number(r.correctTasksPerMinute,0,1e6))return false;
 const m=/^taguchi-l9-([1-9])$/.exec(c.id??'');
 if(!m)return false;
 const n=Number(m[1])-1,a=Math.floor(n/3),b=n%3;
 return c.sampling?.temperature===LEVELS[0][a]&&c.sampling?.topP===LEVELS[1][b]&&c.sampling?.topK===LEVELS[2][(a+b)%3]&&c.sampling?.thinking===false;
}
/** Main effects from a complete exactly matched L9 only. Quality-first and
 * useful throughput as tie-break are explicit; interactions remain unresolved. */
function analyseL9(cells){
 const partial={complete:false,cells:cells.length,mainEffects:{},observedBest:null,predictedCombination:null};
 if(cells.length!==9||!cells.every(validL9Cell)||new Set(cells.map(r=>r.configuration.id)).size!==9||new Set(cells.map(r=>r.configuration.studyIdentity)).size!==9)return partial;
 if(new Set(cells.map(r=>stableHash({context:r.configuration.contextTokens,launch:r.configuration.launchConfig,seeds:r.configuration.seeds,workload:r.configuration.workload}))).size!==1)return partial;
 if(new Set(cells.map(r=>r.configuration.studyGroupIdentity)).size!==1||!cells[0].configuration.studyGroupIdentity)return partial;
 if(cells.some(r=>JSON.stringify(r.configuration.seeds)!==JSON.stringify([42,100045])))return partial;
 // Verify every two-factor pair occurs exactly once, not just marginals.
 for(let i=0;i<FACTORS.length;i++)for(let j=i+1;j<FACTORS.length;j++){
  const pairs=new Set(cells.map(r=>JSON.stringify([r.configuration.sampling[FACTORS[i]],r.configuration.sampling[FACTORS[j]]])));
  if(pairs.size!==9)return partial;
 }
 const mainEffects={},sampling={thinking:false};
 for(const [i,factor] of FACTORS.entries()){
  const levels=LEVELS[i].map(level=>{
   const group=cells.filter(r=>r.configuration.sampling[factor]===level);
   if(group.length!==3)return null;
   return {level,meanStrictSuccess:group.reduce((n,r)=>n+r.strictSuccessRate,0)/3,meanCorrectTasksPerMinute:group.reduce((n,r)=>n+r.correctTasksPerMinute,0)/3};
  });
  if(levels.some(v=>v===null))return partial;
  mainEffects[factor]=levels;
  const best=[...levels].sort((a,b)=>b.meanStrictSuccess-a.meanStrictSuccess||b.meanCorrectTasksPerMinute-a.meanCorrectTasksPerMinute)[0];
  sampling[factor]=best.level;
 }
 const observedBest=observation([...cells].sort(metricsOrder)[0]);
 return {complete:true,cells:9,studyGroupIdentity:cells[0].configuration.studyGroupIdentity,mainEffects,observedBest,predictedCombination:{sampling:normalizeSampling(sampling),criterion:'quality-first-throughput-tiebreak',observedInArray:cells.some(r=>JSON.stringify(normalizeSampling(r.configuration.sampling))===JSON.stringify(normalizeSampling(sampling)))}};
}
function sameSampling(a,b){try{return JSON.stringify(normalizeSampling(a))===JSON.stringify(normalizeSampling(b));}catch{return false;}}
function exactSignP(w,l){const n=w+l;if(!n)return 1;let term=1,sum=1;for(let k=1;k<=Math.min(w,l);k++){term*=((n-k+1)/k);sum+=term;}return Math.min(1,2*sum/2**n);}
function pairedCases(r){
 const items=r?.studyReport?.pairedCases;
 if(!Array.isArray(items)||items.length!==8)return null;
 const m=new Map();
 for(const x of items){
  if(![223344,557799].includes(x.repeatSeed)||typeof x.caseId!=='string'||typeof x.strictSuccess!=='boolean'||!number(x.elapsedSeconds,0,1e6))return null;
  const k=x.repeatSeed+':'+x.caseId;if(m.has(k))return null;m.set(k,x);
 }
 if([223344,557799].some(seed=>items.filter(x=>x.repeatSeed===seed).length!==4))return null;
 return m;
}
function pairedDecision(predicted,control,same){
 if(!predicted)return {status:'incomplete',recommendation:BASE,reason:'missing-verified-predicted-confirmation'};
 if(same)return {status:'same-settings',recommendation:BASE,reason:'predicted-equals-default-no-improvement-claim'};
 if(!control)return {status:'incomplete',recommendation:BASE,reason:'missing-verified-paired-control'};
 const a=pairedCases(predicted),b=pairedCases(control);
 if(!a||!b||a.size!==b.size||[...a.keys()].some(k=>!b.has(k)))return {status:'incomplete',recommendation:BASE,reason:'unmatched-paired-cases'};
 let wins=0,losses=0,faster=0,slower=0,latencyPairs=0;const deltas=[];
 for(const [k,x] of a){const y=b.get(k);if(x.strictSuccess&&!y.strictSuccess)wins++;if(!x.strictSuccess&&y.strictSuccess)losses++;if(x.strictSuccess&&y.strictSuccess){latencyPairs++;const d=x.elapsedSeconds-y.elapsedSeconds;deltas.push(d);if(d<0)faster++;else if(d>0)slower++;}}
 const p=exactSignP(wins,losses),latencyP=exactSignP(faster,slower);
 const qualitySupported=wins>losses&&p<=.05&&predicted.correctTasksPerMinute>=control.correctTasksPerMinute;
 const latencySupported=wins===0&&losses===0&&latencyPairs>=6&&faster>slower&&latencyP<=.05&&predicted.correctTasksPerMinute>=control.correctTasksPerMinute;
 return {status:qualitySupported||latencySupported?'supported':'inconclusive-or-poorer',recommendation:qualitySupported||latencySupported?predicted.configuration.sampling:BASE,reason:qualitySupported?'paired-quality-improvement':latencySupported?'paired-success-latency-improvement':'retain-default-insufficient-paired-evidence',pairedQuality:{wins,losses,ties:a.size-wins-losses,twoSidedExactP:p},pairedSuccessfulLatency:{pairs:latencyPairs,faster,slower,tied:latencyPairs-faster-slower,twoSidedExactP:latencyP,meanDeltaSeconds:deltas.length?deltas.reduce((x,y)=>x+y,0)/deltas.length:null},pairedCorrectTasksPerMinute:{predicted:predicted.correctTasksPerMinute,control:control.correctTasksPerMinute}};
}
export function taguchiSummary(rows){
 const candidates=rows.filter(r=>r?.configuration?.workload==='sampling-quick-repeat-v1'&&r.status==='completed'&&r.studyMatched===true);
 const analysis=analyseL9(candidates);
 const evidence=(r,workload,id,sampling)=>r?.status==='completed'&&r.studyMatched===true&&r.configuration?.workload===workload&&r.repetitions===2&&number(r.strictSuccessRate,0,1)&&number(r.correctTasksPerMinute,0,1e6)&&analysis.complete&&r.configuration.studyGroupIdentity===analysis.studyGroupIdentity&&r.configuration.id===id&&JSON.stringify(r.configuration.seeds)===JSON.stringify([223344,557799])&&r.studyReport?.summary?.measured===8&&r.studyReport?.summary?.attempted===8&&number(r.studyReport?.summary?.wilson95?.lower,0,1)&&number(r.studyReport?.summary?.wilson95?.upper,0,1)&&r.studyReport.summary.wilson95.lower<=r.studyReport.summary.wilson95.upper&&sameSampling(r.configuration.sampling,sampling);
 const confirmed=rows.filter(r=>evidence(r,'sampling-confirmation-v1','taguchi-confirm-predicted',analysis.predictedCombination?.sampling));
 const controls=rows.filter(r=>evidence(r,'sampling-control-v1','taguchi-confirm-default-control',BASE));
 const predicted=confirmed.length===1?confirmed[0]:null,control=controls.length===1?controls[0]:null;
 const confirmation=predicted?[{...observation(predicted),predictedMatch:true,deltaVsObservedBest:{strictSuccessRate:predicted.strictSuccessRate-analysis.observedBest.strictSuccessRate,correctTasksPerMinute:predicted.correctTasksPerMinute-analysis.observedBest.correctTasksPerMinute,comparison:'descriptive-only-independent-seeds'}}]:[];
 return {...analysis,confirmation,control:control?[observation(control)]:[],pairedRecommendation:pairedDecision(predicted,control,analysis.complete&&sameSampling(analysis.predictedCombination.sampling,BASE)),limitations:['Marginal main effects do not resolve interactions.','Independent confirmation versus original L9 is descriptive only.','Paired fresh-seed confirmation/control uses eight tasks; small-sample exact tests do not establish general or continuous optimum.']};
}
