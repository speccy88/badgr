/** Evidence-only workload ranking. Comparisons are partitioned by exact benchmark cases and settings. */
import {stableHash} from './store.js';
import {guardedLifecycleIndex,guardedLifecycleOK} from './matrix.js';
import {missionSummary,pareto,pairedComparison} from './statistics.js';
import {summarizeTaskEfficiency} from './task-efficiency.js';
const excluded=new Set(['disabled','unsupported','infrastructure_failure','infrastructure_error','cancelled']);
const categoryMap={
 conversation:['knowledge','general_knowledge','instruction_following','structured_json','french_language'],
 coding:['python_programming','debugging','code','coding','cross_file_reasoning'],
 math:['math','mathematics'],
 french:['french','french_language'],
 'tool-calling':['basic_tool_calling','tool_calling','multi_step_tool_calling','multi_step','error_recovery','assistant_capability_ladder','assistant_ladder'],
 'document-analysis':['data_analysis','long_context','contradictory_information','archive_synthesis','cross_file_reasoning'],
 'long-context':['long_context'],
};
export const WORKLOADS=Object.freeze(['agent','conversation','coding','math','french','tool-calling','document-analysis','long-context','all']);
export function selectedTrial(trial,workload){
 if(workload==='all')return true;
 if(workload==='agent')return trial.mode==='agent';
 return categoryMap[workload]?.includes(String(trial.category??'').toLowerCase().replace(/[ -]/g,'_'))??false;
}
function hardwareIdentity(hw){
 return {platform:hw?.platform??null,architecture:hw?.architecture??null,cpu:hw?.cpu?.model??null,memoryBytes:hw?.memory?.totalBytes??null,gpus:(hw?.gpus??[]).map(g=>({name:g.name,vendor:g.vendor,totalBytes:g.totalBytes??null})),unified:hw?.memory?.unified??null};
}
function evidenceIdentity(t){
 return {id:t.id,version:t.version,seed:t.seed,fixtureHash:t.fixtureHash??null,budget:t.budget??null,mode:t.mode,category:t.category,framework:t.framework??'reference',frameworkVersion:t.frameworkVersion??null};
}
/** Never rank unmatched sets, unmeasured cases, incomplete trials, or mixed framework versions.
 * When crossMachine=true, exact trials can be compared across hardware but each row retains its hardware. */
export function recommendRuns(records,{workload='agent',sort='throughput',crossMachine=false,minCases=1,allowDemo=false}={}){
 if(!WORKLOADS.includes(workload)||!['throughput','accuracy','latency'].includes(sort)||!Number.isInteger(minCases)||minCases<1||minCases>10000)throw Error('Invalid recommendation configuration');
 const groups=new Map(),skipped=[],lifecycles=guardedLifecycleIndex(records);
 const runs=records.filter(r=>r.kind==='agent'&&r.payload.kind==='run'&&r.payload.runId&&(allowDemo||r.payload.source!=='synthetic-demo'));
 for(const run of runs){
  const p=run.payload,trialRecords=records.filter(r=>r.kind==='agent'&&r.payload.kind==='trial'&&r.payload.runId===p.runId&&(allowDemo||r.payload.source!=='synthetic-demo'));
  if(!guardedLifecycleOK(p,lifecycles)){skipped.push({runId:p.runId,reason:'guarded run has no verified successful cleanup'});continue;}
  if(trialRecords.length!==p.summary?.attempted){skipped.push({runId:p.runId,reason:'missing trial records or duplicate results'});continue;}
  const trials=trialRecords.map(r=>r.payload.trial).filter(Boolean).filter(t=>selectedTrial(t,workload));
  if(trials.length<minCases){skipped.push({runId:p.runId,reason:'insufficient matching workload trials'});continue;}
  if(trials.some(t=>excluded.has(t.status)||typeof t.strictSuccess!=='boolean'||!Number.isFinite(t.elapsedSeconds)||!t.version||!t.id||!Number.isInteger(t.seed)||!t.fixtureHash||!t.budget)){
   skipped.push({runId:p.runId,reason:'unmeasured, invalid, disabled or infrastructure-affected workload trials'});continue;
  }
  const matched=trials.map(evidenceIdentity).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const matchKeys=matched.map(t=>stableHash(t));
  if(new Set(matchKeys).size!==matched.length){skipped.push({runId:p.runId,reason:'duplicate matched trials'});continue;}
  const hw=hardwareIdentity(p.hardware);
  const comparisonKey=stableHash({workload,matched,hardware:crossMachine?null:hw,...(p.profileConfig?.engineProfile?{engine:p.profileConfig.engineProfile,version:p.hardware?.runtimes?.[p.runtimeKind]?.version??null,optimization:p.profileConfig.optimization?{mode:p.profileConfig.optimization.mode,staticSha256:p.profileConfig.optimization.staticSha256??null,maxBytes:p.profileConfig.optimization.maxBytes}:null}:{})});
  const summary=missionSummary(trials);
  const row={runId:p.runId,model:p.model,framework:p.framework??'reference',hardware:hw,workload,comparability:'matched-case evidence only',
   artifactIdentity:p.artifactId??null,artifactIdentitySource:p.artifactId?'operator-supplied':'unknown',strictRate:summary.strictRate,strictSuccesses:summary.strictSuccesses,cases:summary.trials,strictWilson95:summary.strictWilson95,taskEfficiency:summarizeTaskEfficiency(trials),correctTasksPerMinute:summary.correctTasksPerMinute,medianLatencySeconds:summary.latencySeconds.median,meanLatencySeconds:summary.latencySeconds.mean,
   trials:trials.map(t=>({caseId:t.id,seed:t.seed,strictSuccess:t.strictSuccess,status:t.status}))};
  if(!groups.has(comparisonKey))groups.set(comparisonKey,[]);groups.get(comparisonKey).push(row);
 }
 const ranked=[];
 for(const [comparisonKey,rows] of groups){
  const metric=sort==='throughput'?'correctTasksPerMinute':sort==='accuracy'?'strictRate':'medianLatencySeconds';
  const direction=sort==='latency'?-1:1;
  const ordered=rows.sort((a,b)=> direction*((b[metric]??(direction===1?-Infinity:Infinity))-(a[metric]??(direction===1?-Infinity:Infinity)))||b.strictRate-a.strictRate||a.runId.localeCompare(b.runId));
  let paired=null;
  if(ordered.length>=2)paired=pairedComparison(ordered[0].trials,ordered[1].trials);
  const front=pareto(ordered,[{field:'strictRate',direction:'max'},{field:'correctTasksPerMinute',direction:'max'},{field:'medianLatencySeconds',direction:'min'}]).map(r=>r.runId);
  ranked.push({comparisonKey,matchedCases:ordered[0]?.cases??0,rankingBasis:metric,comparative:ordered.length>=2,paretoFrontier:front,topTwoPaired:paired,rows:ordered.map(({trials,...row})=>row)});
 }
 return {schema:1,workload,sort,crossMachine,source:allowDemo?'synthetic-demo':'measured-matched-agent-trials',groups:ranked,skipped,warning:allowDemo?'Fictional sample values for illustration only; no actual model or hardware was measured.':'A ranking is conditional on these cases/settings and verified local measurement provenance. No universal intelligence score.'};
}
