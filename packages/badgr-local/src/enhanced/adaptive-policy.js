// Local interpretation of prevalidated adaptive research lanes. No admission,
// download, configuration creation or execution authority lives here.
import {planResearchPolicy} from './ai-policy.js';
const LANES=Object.freeze({
 'native-cache':{action:'alternate-quantization',configuration:'other'},
 'native-batch-flash':{action:'diversification',configuration:'other'},
 'near-capacity':{action:'near-capacity',configuration:'default'},
 'measured-family':{action:'quality-first',configuration:'default'},
 'other-family':{action:'diversification',configuration:'default'}
});
const REASONS=new Set(['quality-evidence','exploration-value','uncertainty','resource-efficiency','resume-efficiency','discovery-exhausted','failure-avoidance','insufficient-evidence']);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const laneExists=id=>Object.hasOwn(LANES,id);
/** An exclusive classification so a result is credited to exactly the policy
 * lane it actually used. Configuration lanes only reflect a choice already
 * returned by the deterministic native configuration planner. */
export function researchLane(candidate,configuration){
 if(!candidate?.selection)return null;
 if(configuration&&!configuration.baseline){
  if(configuration.launchConfig?.cacheTypeK||configuration.launchConfig?.cacheTypeV)return 'native-cache';
  return 'native-batch-flash';
 }
 const s=candidate.selection;
 if(finite(s.measuredFamilyHint)&&s.measuredFamilyHint>=.15&&s.familyCompleted>0)return 'measured-family';
 if((finite(s.relativeCapacity)&&s.relativeCapacity>=.7)||(finite(s.utilization)&&s.utilization>=.75))return 'near-capacity';
 return 'other-family';
}
function failureClass(a){
 const s=String(a.reason??'').toLowerCase();
 const breach=String(a.memorySafety?.breach?.reason??'').toLowerCase();
 if(/memory|vram|swap|pageout/.test(breach)||/watchdog.*memory|memory.*watchdog/.test(s))return 'watchdog-memory';
 if(/thermal|temperature/.test(s+breach))return 'watchdog-temperature';
 if(/cleanup|unload/.test(s))return 'cleanup-failed';
 if(/disk|storage/.test(s))return 'disk-limit';
 if(/download.*limit|download.*budget/.test(s))return 'download-limit';
 if(/timeout|timed out|cancel|interrupt/.test(s))return 'timeout';
 if(/fit|insufficient.*memory/.test(s))return 'fit-rejected';
 if(/checksum|sha.?256|artifact.*invalid/.test(s))return 'invalid-artifact';
 if(/engine|runtime.*unsupported/.test(s))return 'engine-incompatible';
 return 'benchmark-failed';
}
/** Matched synthetic observations only, never prompts/paths/model IDs.
 * Earlier completed archives may provide evidence when they preserve their
 * actual selection metadata/config. Failed history is categorical only. */
export function matchedPolicyHistory(attempts,scope,benchmarkMode,validLaneIds){
 const allowed=new Set(validLaneIds);
 return Object.values(attempts??{}).filter(a=>a.scope===scope||a.workloadScope===scope).flatMap(a=>{
  const laneId=laneExists(a.policyLane)?a.policyLane:researchLane(a,a.configuration);
  if(!allowed.has(laneId))return [];
  if(a.status==='failed')return [{laneId,synthetic:true,matched:true,status:'failed',failure:failureClass(a)}];
  if(a.status!=='completed'||!(a.archiveIds?.length)||(a.benchmarkMode??'agent')!==benchmarkMode)return [];
  const valid=benchmarkMode==='agent'?a.measured===4&&finite(a.strictSuccessRate)&&finite(a.correctTasksPerMinute):a.measured===3&&a.comparable===true&&finite(a.generationTokensPerSecond);
  if(!valid||a.configuration?.studyKind||a.memorySafety?.breach!==null||a.memorySafety?.cleanup?.confirmed!==true)return [];
  const duration=Date.parse(a.finishedAt)-Date.parse(a.startedAt);
  const peak=a.memorySafety?.devicePeakBytes,ceiling=a.memorySafety?.ceilingBytes;
  return [{laneId,synthetic:true,matched:true,status:'completed',strictSuccessRate:benchmarkMode==='agent'?a.strictSuccessRate:undefined,correctTasksPerMinute:benchmarkMode==='agent'?a.correctTasksPerMinute:undefined,generationTokensPerSecond:a.generationTokensPerSecond,heldout:a.heldout?.comparable===true,durationMinutes:finite(duration)&&duration>=0?duration/60000:undefined,peakMemoryFraction:finite(peak)&&finite(ceiling)&&ceiling>0?peak/ceiling:undefined}];
 }).slice(-96);
}
export function prepareAdaptivePolicy(candidates,{choices,attempts,scope,benchmarkMode,discoveredCount}={}){
 const groups=new Map(),byCandidate=new Map();
 for(const candidate of candidates){
  // Caller already performed deterministic fit/dedup/identity check. Existing
  // owned acquisitions are not policy-controlled, even if eligible.
  if(!candidate.eligible||candidate.acquired?.owned||candidate.acquired?.resumeBytes>0||!choices?.has(candidate))continue;
  const laneId=researchLane(candidate,choices.get(candidate)?.configuration);
  if(!laneExists(laneId))continue;
  byCandidate.set(candidate,laneId);
  if(!groups.has(laneId))groups.set(laneId,[]);
  groups.get(laneId).push(candidate);
 }
 const lanes=[...groups].map(([id,rows])=>({id,...LANES[id],enabled:true,available:true,prevalidated:true,eligibleCount:rows.length,untriedCount:rows.length}));
 const observations=matchedPolicyHistory(attempts,scope,benchmarkMode,lanes.map(l=>l.id));
 return {lanes,groups,byCandidate,summary:{eligibleCount:byCandidate.size,discoveredCount,completedCount:observations.filter(o=>o.status==='completed').length,observations}};
}
export async function applyAdaptivePolicy(candidates,{prepared,enabled=false,model,signal,planner=planResearchPolicy}={}){
 const args={enabled,model,signal,timeoutMs:20000,maxOutputTokens:768,lanes:prepared.lanes,summary:prepared.summary};
 const allowed=new Map(prepared.lanes.map(l=>[l.id,l.action]));
 const validate=r=>r&&Array.isArray(r.actions)&&r.actions.length<=3&&new Set(r.actions.map(a=>a.laneId)).size===r.actions.length&&r.actions.every(a=>allowed.get(a.laneId)===a.action&&REASONS.has(a.rationale))&&['deterministic-feedback','openai-responses'].includes(r.decision?.source);
 let response;
 try{response=await planner(args);if(!validate(response))throw Error('invalid policy');}
 catch{response=await planResearchPolicy({...args,enabled:false});response.decision.reason='invalid-or-unavailable-policy';}
 const actions=response.actions.map(({laneId,action,rationale})=>({laneId,action,rationale}));
 // Reorder only admitted groups, preserving previous ranking within each lane
 // (including optional catalog adviser). Never change candidate objects.
 const ids=[...actions.map(a=>a.laneId),...prepared.groups.keys()].filter((id,i,all)=>all.indexOf(id)===i);
 const ordered=ids.flatMap(id=>prepared.groups.get(id)??[]);
 const slots=new Set(ordered);let i=0;
 return {candidates:candidates.map(c=>slots.has(c)?ordered[i++]:c),byCandidate:prepared.byCandidate,decision:{source:response.decision.source,reason:typeof response.decision.reason==='string'&&/^[a-z0-9_-]{1,80}$/.test(response.decision.reason)?response.decision.reason:'policy-result',model:typeof response.decision.model==='string'&&/^gpt-[A-Za-z0-9._-]{1,80}$/.test(response.decision.model)?response.decision.model:null,usage:Object.fromEntries(['inputTokens','outputTokens','totalTokens'].flatMap(k=>Number.isSafeInteger(response.decision.usage?.[k])&&response.decision.usage[k]>=0?[[k,response.decision.usage[k]]]:[])),observations:prepared.summary.observations.length,actions,availableLanes:prepared.lanes.map(l=>({id:l.id,action:l.action,eligibleCount:l.eligibleCount}))}};
}
