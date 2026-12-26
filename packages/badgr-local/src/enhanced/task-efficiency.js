/** Private descriptive task-efficiency evidence. Never used for ranking or admission. */
import {distribution,wilson} from './statistics.js';
import {stableHash} from './store.js';

const NEVER_STARTED=new Set(['disabled','unsupported']);
const MEASURED=new Set(['completed','model_failure','model_protocol_failure','timeout','budget_exceeded']);
const OTHER_ATTEMPTS=new Set(['infrastructure_failure','infrastructure_error','cancelled']);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const duration=x=>Number.isFinite(x)&&x>0;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const finiteSum=xs=>{const sum=xs.reduce((a,b)=>a+b,0);return Number.isFinite(sum)?sum:null;};
const countSum=xs=>{const sum=finiteSum(xs);return count(sum)?sum:null;};
const success=t=>t.status==='completed'&&t.strictSuccess===true;
const knownOutcome=t=>(MEASURED.has(t.status)||OTHER_ATTEMPTS.has(t.status))&&typeof t.strictSuccess==='boolean'&&(!t.strictSuccess||t.status==='completed');
const observed=(xs,sum=finiteSum)=>{
 const values=xs.filter(x=>x!==null),observedTotal=values.length?sum(values):null;
 return {observed:values.length,expected:xs.length,observedTotal,total:values.length===xs.length?observedTotal:null,distribution:distribution(values)};
};
const perSuccess=(cost,n)=>cost!==null&&Number.isFinite(cost)&&Number.isSafeInteger(n)&&n>0&&Number.isFinite(cost/n)?cost/n:null;
const unpool=data=>{data.total=null;data.observedTotal=null;data.distribution=distribution([]);};
const rate=(n,d,scale)=>n!==null&&Number.isFinite(d)&&d>0&&Number.isFinite(scale*n/d)?scale*n/d:null;

/** Exact native OpenAI-style counters, archived by runMission. No estimate from characters,
 * requested budgets, visible content, latency/TPS, or zero-initialized missing stats. */
function usage(t){
 const missing={input:null,output:null,reasoning:null};
 const s=t.stats;
 if(!s||!count(s.iterations)||s.iterations===0||s.tokensReported!==true||s.usageTurns!==s.iterations||!Array.isArray(t.trace))return missing;
 const turns=t.trace.filter(r=>r?.type==='model');
 if(turns.length!==s.iterations)return missing;
 const inputs=[],outputs=[],reasons=[];
 for(const turn of turns){
  const u=turn.usage;
  if(!u||!count(u.prompt_tokens)||!count(u.completion_tokens))return missing;
  if(u.total_tokens!==undefined&&(!count(u.total_tokens)||u.total_tokens!==u.prompt_tokens+u.completion_tokens))return missing;
  inputs.push(u.prompt_tokens);outputs.push(u.completion_tokens);
  const r=u.completion_tokens_details?.reasoning_tokens;
  reasons.push(count(r)&&r<=u.completion_tokens?r:null);
 }
 const input=countSum(inputs),output=countSum(outputs);
 if(input===null||output===null||s.promptTokens!==input||s.completionTokens!==output)return missing;
 return {input,output,reasoning:reasons.every(count)?countSum(reasons):null};
}

// Additive evidence of the accepted native counters on individually observed
// model turns, including an incomplete multi-turn mission. Keep the existing
// full-mission usage() and every rate unchanged: partial costs are not totals.
function reconcileObservedTurns(t){
 const s=t.stats,expected=count(s?.iterations)?s.iterations:null;
 const missing={expected,reconciled:false,accounted:0,reasoningReported:0,input:null,output:null,reasoning:null};
 if(expected===null||!count(s.usageTurns)||s.usageTurns>expected||s.tokensReported!==(expected>0&&s.usageTurns===expected)||!Array.isArray(t.trace))return missing;
 const turns=t.trace.filter(r=>r?.type==='model');if(turns.length!==expected)return missing;
 // Mirror the bound and component checks of runMission's returnedUsage.
 // Accept old incompatible/unreconciled observations only as unavailable.
 const bounded=x=>count(x)&&x<=2147483647;
 const inputs=[],outputs=[],reasons=[];
 for(const {usage:u} of turns){
  if(!u||!bounded(u.prompt_tokens)||!bounded(u.completion_tokens)||u.total_tokens!==undefined&&(!bounded(u.total_tokens)||u.total_tokens!==u.prompt_tokens+u.completion_tokens))continue;
  inputs.push(u.prompt_tokens);outputs.push(u.completion_tokens);
  const r=u.completion_tokens_details?.reasoning_tokens;if(bounded(r)&&r<=u.completion_tokens)reasons.push(r);
 }
 const input=countSum(inputs),output=countSum(outputs);
 if(inputs.length!==s.usageTurns||input===null||output===null||input!==s.promptTokens||output!==s.completionTokens)return missing;
 return {expected,reconciled:true,accounted:inputs.length,reasoningReported:reasons.length,input:inputs.length?input:null,output:outputs.length?output:null,reasoning:reasons.length?countSum(reasons):null};
}
function observedModelTurns(rows,sameCounters){
 const evidence=rows.map(reconcileObservedTurns),verified=evidence.filter(x=>x.reconciled);
 const expected=evidence.every(x=>x.expected!==null)?countSum(evidence.map(x=>x.expected)):null;
 const accounted=countSum(verified.map(x=>x.accounted)),reasoningReported=countSum(verified.map(x=>x.reasoningReported));
 const subtotal=key=>{const xs=verified.map(x=>x[key]).filter(x=>x!==null);return sameCounters&&xs.length?countSum(xs):null;};
 const input=subtotal('input'),output=subtotal('output');
 return {method:'reconciled-observed-native-model-turn-subtotal-v1',scope:'descriptive-observed-subtotals-only',compatibleSource:sameCounters,
  coverage:{attemptedMissions:rows.length,reconciledMissions:verified.length,unreconciledMissions:rows.length-verified.length,expectedTurns:expected,accountedTurns:accounted,unaccountedTurns:expected!==null&&accounted!==null?expected-accounted:null,reasoningReportedTurns:reasoningReported},
  subtotals:{prompt:input,generated:output,processed:input!==null&&output!==null?countSum([input,output]):null,reasoning:subtotal('reasoning')}};
}

/** Energy is optional, supplied only by a caller that independently verified a native
 * meter receipt covering this exact mission interval. This module checks linkage and
 * scope, not the physical meter. Existing archives have no such receipts. */
function energyValue(t,e){
 if(!e||e.method!=='measured-task-energy-v1'||e.boundary!=='entire-mission-elapsed-v1'||
 !['whole-system','single-device'].includes(e.scope)||!sha(e.sourceSha256)||!sha(e.meterScopeSha256)||!sha(e.trialSha256)||
 e.trialSha256!==stableHash(t)||!duration(e.joules))return null;
 return e.joules;
}

/** One invocation/run scope only. Include every actual attempt (including errors and
 * cancellation) in cost denominators; disabled/unsupported cases were never started.
 * Not a replacement for strict quality statistics, which exclude infrastructure. */
export function summarizeTaskEfficiency(trials,{expectedAttempts=null,verifiedEnergyByIndex=null}={}){
 if(!Array.isArray(trials)||trials.some(t=>!t||typeof t!=='object'||Array.isArray(t)))throw new TypeError('Expected mission trial objects');
 if(expectedAttempts!==null&&(!count(expectedAttempts)||expectedAttempts<trials.length))throw new TypeError('Invalid expected attempt count');
 if(verifiedEnergyByIndex!==null&&(!Array.isArray(verifiedEnergyByIndex)||verifiedEnergyByIndex.length!==trials.length))throw new TypeError('Energy receipt index must match every trial');
 const attempted=trials.map((trial,index)=>({trial,index})).filter(({trial})=>!NEVER_STARTED.has(trial.status));
 const rows=attempted.map(({trial})=>trial),validOutcomes=rows.filter(knownOutcome),successes=validOutcomes.filter(success).length;
 const allOutcomes=rows.length>0&&validOutcomes.length===rows.length;
 const modelMeasured=validOutcomes.filter(t=>MEASURED.has(t.status));
 const time=observed(rows.map(t=>duration(t.elapsedSeconds)?t.elapsedSeconds:null));
 // The source of counters is an adapter, not a claim of physical/runtime equivalence.
 // Never combine unknown or different sources to compute a token rate.
 const adapters=new Set(rows.map(t=>typeof t.adapter==='string'&&t.adapter.trim()?t.adapter:null));
 const runScopes=new Set(rows.map(t=>JSON.stringify([t.adapter??null,t.model??null,t.version??null,t.framework??null,t.frameworkVersion??null])));
 const singleRunScope=runScopes.size===1;
 const sameCounters=adapters.size===1&&!adapters.has(null)&&singleRunScope;
 const successfulTime=observed(rows.filter(success).map(t=>duration(t.elapsedSeconds)?t.elapsedSeconds:null));
 const iterations=observed(rows.map(t=>count(t.stats?.iterations)?t.stats.iterations:null),countSum);
 const repeatedToolCalls=observed(rows.map(t=>count(t.stats?.repeatedCalls)?t.stats.repeatedCalls:null),countSum);
 if(!singleRunScope)for(const x of [time,successfulTime,iterations,repeatedToolCalls])unpool(x);
 const counters=rows.map(usage);
 const input=observed(counters.map(u=>u.input),countSum),output=observed(counters.map(u=>u.output),countSum);
 const processed=observed(counters.map(u=>u.input===null||u.output===null?null:countSum([u.input,u.output])),countSum);
 const reasoning=observed(counters.map(u=>u.reasoning),countSum);
 if(!sameCounters)for(const x of [input,output,processed,reasoning])unpool(x);
 const energy=observed(attempted.map(({trial,index})=>energyValue(trial,verifiedEnergyByIndex?.[index])));
 const energyScopes=new Set(attempted.map(({index})=>verifiedEnergyByIndex?.[index]?.scope??null));
 const meters=new Set(attempted.map(({index})=>verifiedEnergyByIndex?.[index]?.meterScopeSha256??null));
 const energyScope=singleRunScope&&meters.size===1&&!meters.has(null)&&energyScopes.size===1&&!energyScopes.has(null)&&energy.total!==null?[...energyScopes][0]:null;
 if(!energyScope)unpool(energy);
 const n=allOutcomes?successes:null;
 return {
  schema:'task-efficiency-v1',scope:'observed-mission-attempts-only',
  comparisonAdmission:{rankEligible:false,scopeCompatible:singleRunScope,reason:'descriptive-only; exact matched fixture, guard and configuration admission is separate'},
  coverage:{requested:expectedAttempts,recorded:trials.length,attempted:rows.length,notStarted:trials.length-rows.length,
   knownOutcomes:validOutcomes.length,strictSuccesses:n,modelMeasured:modelMeasured.length,
   modelFailures:modelMeasured.filter(t=>!success(t)).length,infrastructureOrCancelled:validOutcomes.filter(t=>OTHER_ATTEMPTS.has(t.status)).length,
   strictSuccessFraction:singleRunScope&&allOutcomes?successes/rows.length:null,strictSuccessWilson95:singleRunScope&&allOutcomes?wilson(successes,rows.length):null,
   // A supplied expected count is not a proof that the requested fixture set matches.
   allRequestedRecorded:expectedAttempts===null?null:expectedAttempts===trials.length},
  durationSeconds:{method:'sum-entire-mission-wall-time-v1',...time},
  successfulOnlyDurationSeconds:{method:'successful-mission-observations-only-v1',...successfulTime},
  // Archived model request attempts (including failed) and duplicate tool calls only.
  // Neither is a count of provider retries or of repeated task attempts.
  iterations:{method:'archived-model-request-iterations-v1',...iterations},
  repeatedToolCalls:{method:'archived-identical-tool-call-repetitions-v1',...repeatedToolCalls},
  retries:null,
  segmentDurationSeconds:{reasoning:null,finalAnswer:null,toolInput:null,toolOutput:null},
  perSuccessfulTask:{method:'all-observed-attempt-costs-divided-by-strict-successes-v1',
   elapsedSeconds:perSuccess(time.total,n),generatedTokens:perSuccess(output.total,n),processedTokens:perSuccess(processed.total,n),
   reasoningTokens:perSuccess(reasoning.total,n),energyJoules:perSuccess(energy.total,n),
   energyKWh:perSuccess(energy.total===null?null:energy.total/3.6e6,n)},
  tokens:{method:'native-prompt-completion-usage-per-model-turn-v1',adapter:sameCounters?[...adapters][0]:null,compatibleSource:sameCounters,
   prompt:input,generated:output,processed,reasoning,observedModelTurns:observedModelTurns(rows,sameCounters),
   // No native disaggregated counters available in current archive schema.
   finalAnswer:null,toolInput:null,toolOutput:null},
  energyJoules:{method:energyScope?'measured-task-energy-v1':null,scope:energyScope,...energy},
  successfulTasksPerHour:rate(n,time.total,3600),
  successfulTasksPerMillionGeneratedTokens:sameCounters?rate(n,output.total,1e6):null,
  successfulTasksPerMillionProcessedTokens:sameCounters?rate(n,processed.total,1e6):null,
  successfulTasksPerKWh:energyScope?rate(n,energy.total,3.6e6):null,
  timingExcludes:'between-mission gaps, model load outside mission, suite setup outside mission',
  comparison:'Descriptive only; compare matched guarded workload, runtime/harness, counter and measurement scope.'
 };
}
