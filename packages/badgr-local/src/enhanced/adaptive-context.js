// SPDX-License-Identifier: Apache-2.0
// Read-only advisory context ladder. No launch, model IO, network or archive mutation.
import {evaluateFitPolicy} from './fit-policy.js';
import {planLongContextStudy,LONG_CONTEXT_PROTOCOL} from './long-context.js';
import {stableHash} from './store.js';
export const CONTEXT_LADDER=Object.freeze(Array.from({length:12},(_,i)=>512*2**i));
export const CURRENT_CONTEXT_PROTOCOL_MAX=131072;
const MAX=1048576,HEX=/^[a-f0-9]{64}$/,integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const finite=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
const exact=(a,b)=>a!==undefined&&b!==undefined&&stableHash(a)===stableHash(b);
const unknown=reason=>({state:'unknown',reason});
function insist(ok,msg){if(!ok)throw Error(msg);}
function cleanGuard(g,runtime,cap){
 return g?.kind===runtime&&g.breach===null&&g.cleanup?.attempted===true&&g.cleanup.confirmed===true&&g.killRequested===false&&g.swapoutDelta===0&&
 (runtime!=='llama.cpp-metal'||g.pageoutDelta===0)&&integer(g.processSamples,3,1e8)&&integer(g.devicePeakBytes,1,cap)&&g.ceilingBytes===cap&&
 integer(g.hostReserveBytes,1,Number.MAX_SAFE_INTEGER)&&integer(g.minHostAvailableBytes,g.hostReserveBytes,Number.MAX_SAFE_INTEGER)&&
 (runtime==='llama.cpp-cuda'?g.residency==='gpu-reported-full'&&g.strictCudaEvidence?.state==='verified'&&g.devicePeakBytes===g.peakGpuProcessBytes&&integer(g.gpuReserveBytes,1,Number.MAX_SAFE_INTEGER)&&integer(g.minGpuFreeBytes,g.gpuReserveBytes,Number.MAX_SAFE_INTEGER):runtime==='llama.cpp-metal'?g.residency==='gpu-reported-full'&&g.devicePeakBytes===g.peakPhysicalFootprintBytes:runtime==='llama.cpp-cpu'&&g.devicePeakBytes===g.peakRssBytes);
}
const digest=x=>typeof x==='string'&&HEX.test(x);
function actualCase(row,spec){
 const e=row?.contextEvidence,u=row?.usage,p=row?.preflight;
 return row?.protocol===LONG_CONTEXT_PROTOCOL&&row.fixtureVersion==='1.0.0'&&row.status==='scored'&&typeof row.strictCorrect==='boolean'&&
 row.seed===spec.seed&&row.variant===spec.variant&&row.position===spec.position&&row.contextTokens===spec.contextTokens&&row.targetTokens===spec.targetTokens&&
 row.maxOutputTokens===spec.maxOutputTokens&&row.safetyMarginTokens===spec.safetyMarginTokens&&digest(row.workloadDigest)&&digest(row.comparisonFingerprint)&&
 e?.verified===true&&e.protocol===LONG_CONTEXT_PROTOCOL&&e.contextTokens===spec.contextTokens&&['llama.cpp-chat-input-tokens','llama.cpp-apply-template-tokenize-add-special'].includes(e.source)&&
 p?.source===e.source&&integer(p.tokenCount,1,spec.targetTokens)&&e.nativeTokenCount===p.tokenCount&&e.runtimePromptTokens===p.tokenCount&&u?.promptTokens===p.tokenCount&&
 integer(u.outputTokens,0,spec.maxOutputTokens)&&e.outputTokens===u.outputTokens&&p.tokenCount+spec.maxOutputTokens+spec.safetyMarginTokens<=spec.contextTokens&&
 spec.targetTokens-p.tokenCount<=Math.max(64,Math.floor(spec.targetTokens*.03))&&finite(row.metrics?.elapsedMs,.001,600000);
}
function analyse(row,contextTokens,{runtime,maxMemoryBytes,practicalP90Ms}){
 const none={accepted:unknown('no-reconciled-runtime-count'),fits:unknown('no-clean-reconciled-runtime-fit'),stable:unknown('no-complete-reconciled-context-run'),guardClean:unknown('no-clean-guard'),useful:unknown('no-complete-measured-study'),practical:unknown('no-matched-complete-useful-latency'),measuredPromptTokens:null,latencyP90Ms:null};
 if(!row)return none;
 if(row.memorySafety?.breach!==null&&row.memorySafety?.breach!==undefined)
   return {...none,stable:{state:'no',reason:'observed-guard-breach'},guardClean:{state:'no',reason:'observed-guard-breach'},stop:true};
 if(!cleanGuard(row.memorySafety,runtime,maxMemoryBytes))return {...none,stop:true};
 const guardClean={state:'yes',reason:'matched-clean-guard-evidence'};
 const c=row.configuration,report=row.studyReport;
 if(row.status!=='completed'||row.studyMatched!==true||!digest(row.studyIdentity)||row.studyIdentity!==c?.studyIdentity||c?.studyKind!=='context'||c.workload!=='long-context-retrieval-v1'||c.contextTokens!==contextTokens||!report||report.protocol!==LONG_CONTEXT_PROTOCOL)return {...none,guardClean,stop:true};
 const expectedStudy={protocol:LONG_CONTEXT_PROTOCOL,targetContextTokens:contextTokens,promptTargetFraction:.7,cases:2,seed:42};
 if(!exact(c.contextStudy,expectedStudy))return {...none,guardClean,stop:true};
 let plan;try{plan=planLongContextStudy(expectedStudy,contextTokens)}catch{return {...none,guardClean,stop:true}}
 const results=report.results;
 if(!Array.isArray(results)||results.length!==plan.trials.length||report.completed!==true||report.contextEvidence?.verified!==true||report.contextEvidence.contextTokens!==contextTokens)return {...none,guardClean,stop:true};
 const matched=[];
 for(const spec of plan.trials){
   const rows=results.filter(r=>r?.targetTokens===spec.targetTokens&&r?.seed===spec.seed&&r?.variant===spec.variant&&r?.position===spec.position);
   if(rows.length!==1||!actualCase(rows[0],spec))return {...none,guardClean,stop:true};
   matched.push(rows[0]);
 }
 if(new Set(matched.map(x=>x.workloadDigest)).size!==matched.length||new Set(matched.map(x=>x.preflight.source)).size!==1)return {...none,guardClean,stop:true};
 const accepted={state:'yes',reason:'native-tokenizer-and-runtime-counts-reconciled'};
 const useful={state:matched.every(r=>r.strictCorrect)?'yes':'no',reason:'all-independent-retrieval-and-multihop-cases'};
 const latencies=matched.map(r=>r.metrics.elapsedMs).sort((a,b)=>a-b);
 const latencyP90Ms=latencies[Math.ceil(latencies.length*.9)-1];
 const practical={state:useful.state==='yes'&&latencyP90Ms<=practicalP90Ms?'yes':'no',reason:'strict-quality-and-user-latency-budget'};
 const largest=Math.max(...matched.map(r=>r.targetTokens)),high=matched.filter(r=>r.targetTokens===largest);
 const measuredPromptTokens={min:Math.min(...high.map(r=>r.usage.promptTokens)),max:Math.max(...high.map(r=>r.usage.promptTokens))};
 return {accepted,fits:{state:'yes',reason:'observed-clean-reconciled-runtime-fit'},stable:{state:'yes',reason:'complete-reconciled-context-study-and-clean-guard'},guardClean,useful,practical,measuredPromptTokens,latencyP90Ms,measuredCases:matched.length,stop:practical.state!=='yes'};
}
function scopeMatch(r,s){return r?.sha256===s.artifactSha256&&r.workloadScope===s.workloadScope&&r.configuration?.studyGroupIdentity===s.studyGroupIdentity;}
/** Rows are caller-provided exports of private scheduler results; this function
 * checks their consistency, NOT their provenance/authorization. A scheduler
 * must still independently verify immutable archive links, actual fit, deadline
 * and ownership before any execution. All unmeasured fields stay unknown. */
export function planAdaptiveContext({model,hardware,runtime,scope,settings={},prior=[]}={}){
 insist(scope&&digest(scope.artifactSha256)&&digest(scope.workloadScope)&&digest(scope.studyGroupIdentity),'Exact artifact/workload/group scope required');
 insist(['llama.cpp-cuda','llama.cpp-metal','llama.cpp-cpu'].includes(runtime),'Unsupported context runtime');
 const {maxContextTokens=MAX,minContextTokens=512,maxMemoryBytes=8*2**30,maxTrials=6,maxStudyMs=300000,remainingMs=3600000,cleanupReserveMs=90000,practicalP90Ms=120000,fitPolicy='safe-fit',cacheTypeK='f16',cacheTypeV='f16',microbatch=512}=settings;
 insist(integer(minContextTokens,512,MAX)&&integer(maxContextTokens,minContextTokens,MAX)&&integer(maxMemoryBytes,1,Number.MAX_SAFE_INTEGER)&&integer(maxTrials,1,12)&&integer(maxStudyMs,1000,3600000)&&integer(remainingMs,0,86400000)&&integer(cleanupReserveMs,60000,3600000)&&integer(practicalP90Ms,100,600000),'Invalid bounded context settings');
 insist(Array.isArray(prior)&&prior.length<=128,'Context history exceeds bounded input');
 const advertised=integer(model?.shape?.contextLength,512,MAX*16)?model.shape.contextLength:null;
 const knownHeader=model?.shape?.metadataComplete===true&&['gguf-header','gguf-owned-header'].includes(model.shape.metadataSource);
 const cap=Math.min(maxContextTokens,advertised??maxContextTokens);
 const bands=[...new Set([...CONTEXT_LADDER.filter(x=>x>=minContextTokens&&x<=maxContextTokens),minContextTokens,maxContextTokens,...(advertised!==null&&advertised>=minContextTokens&&advertised<=maxContextTokens?[advertised]:[])])].sort((a,b)=>a-b);
 const matched=prior.filter(r=>scopeMatch(r,scope));
 const observedContexts=matched.map(r=>r.configuration.contextTokens);
 const duplicate=new Set(observedContexts).size!==observedContexts.length;
 let stop=observedContexts.some(x=>!bands.includes(x))?'exact-history-outside-reviewed-ladder':duplicate?'duplicate-exact-context-history':matched.length>=maxTrials?'trial-budget-exhausted':remainingMs<maxStudyMs+cleanupReserveMs?'insufficient-time-with-cleanup':null;
 let next=null;
 const rows=bands.map(contextTokens=>{
   const declared=advertised===null?unknown('publisher-context-not-known'):contextTokens<=advertised?{state:'yes',reason:'reported-context-metadata'}:{state:'no',reason:'above-reported-context'};
   let fit=unknown('metadata-or-protocol-not-supported'),protocol=null;
   if(contextTokens<=cap&&contextTokens<=CURRENT_CONTEXT_PROTOCOL_MAX&&knownHeader){
     try{protocol=planLongContextStudy({protocol:LONG_CONTEXT_PROTOCOL,targetContextTokens:contextTokens,promptTargetFraction:.7,cases:2,seed:42},contextTokens)}catch{}
     if(protocol){
       const f=evaluateFitPolicy(model,hardware,{runtime,contextTokens,fitPolicy,maxMemoryBytes,cacheTypeK,cacheTypeV,microbatch});
       fit=f.allowed?{state:'estimate-allowed',requiredBytes:f.requiredBytes,usableBytes:f.usableBytes}:f.staticMemoryCeiling?{state:'estimate-denied-policy-cap',requiredBytes:f.requiredBytes,maxMemoryBytes,physicalImpossibilityProven:false}:unknown('advisory-fit-denied-or-insufficient');
     }
   }
   const candidates=matched.filter(r=>r.configuration.contextTokens===contextTokens);
   const evidence=analyse(candidates.length===1?candidates[0]:null,contextTokens,{runtime,maxMemoryBytes,practicalP90Ms});
   const row={contextTokens,advertised:declared,fit,protocol:contextTokens>CURRENT_CONTEXT_PROTOCOL_MAX?'not-yet-supported':protocol?'bounded-long-context-v1':'unavailable',...evidence};
   if(candidates.length>0){
     if(candidates.length!==1||evidence.stop)stop??=candidates.length!==1?'ambiguous-attempt':'prior-context-not-practical-or-verified';
   }else if(!stop&&next===null&&declared.state==='yes'&&fit.state==='estimate-allowed'&&protocol){
     next={contextTokens,contextStudy:{protocol:LONG_CONTEXT_PROTOCOL,targetContextTokens:contextTokens,promptTargetFraction:.7,cases:2,seed:42},plannedCases:protocol.trials.length,maxStudyMs,cleanupReserveMs,requiresFreshGuard:true,executionAuthorized:false};
   }else if(!stop&&next===null&&fit.state==='estimate-denied-policy-cap')stop='static-policy-cap';
   return row;
 });
 // A later observed refusal or ambiguous exact history blocks a new proposal,
 // including lower untested bands. Never automatically rerun a terminal attempt.
 if(stop)next=null;
 const yes=(key)=>rows.filter(r=>r[key]?.state==='yes').map(r=>r.contextTokens);
 const conservative=rows.filter(r=>r.useful.state==='yes').map(r=>r.measuredPromptTokens.min);
 return {schema:'adaptive-context-review-v1',source:'caller-provided-scheduler-export-consistency-only',executionAuthorized:false,scope,protocolMaxContextTokens:CURRENT_CONTEXT_PROTOCOL_MAX,observedAdvertisedContextTokens:advertised,maxTrials,attemptedExactContexts:matched.length,ignoredNonmatchingRows:prior.length-matched.length,stopReason:stop??(next?null:'no-currently-supported-admissible-band'),next,rows,highestObservedAcceptedContext:Math.max(0,...yes('accepted'))||null,highestObservedFitContext:Math.max(0,...yes('fits'))||null,highestGuardedStableContext:Math.max(0,...yes('stable'))||null,highestUsefulMeasuredPromptTokens:Math.max(0,...conservative)||null,highestPracticalContext:Math.max(0,...yes('practical'))||null,limitations:['Advertised/estimated context is never measured capacity.','Existing protocol supports up to 131072 only; higher bands are explicitly not-yet-supported, not failures.','A missing, incomplete or unmatched observation is not a quality score.','The planner cannot authenticate supplied archive data or authorize a launch.']};
}
