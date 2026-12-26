/** Evidence-only workload ranking. Comparisons are partitioned by exact benchmark cases and settings. */
import {stableHash} from './store.js';
import {guardedLifecycleIndex,guardedLifecycleOK} from './matrix.js';
import {missionSummary,pareto,pairedComparison} from './statistics.js';
import {summarizeTaskEfficiency} from './task-efficiency.js';
const measuredStatuses=new Set(['completed','model_failure','model_protocol_failure','timeout','budget_exceeded']);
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
const same=(a,b)=>stableHash(a??null)===stableHash(b??null);
const sameTrialScope=(q,p)=>same(q.model,p.model)&&same(q.artifactId,p.artifactId)&&same(q.hardware,p.hardware)&&same(q.scheduled,p.scheduled)&&same(q.scheduleRunId,p.scheduleRunId)&&same(q.automationIdentity,p.automationIdentity)&&(p.scheduled!==true||same(q.benchmarkMode,p.benchmarkMode)&&same(q.level,p.level));
/** A separate descriptive cost projection. Failed/partial invocations are
 * never inserted into the quality ranking. One exact archived run only. */
function operationalRun(run,trialRecords,records,workload){
 const p=run.payload,requested=p.requestedCases??p.summary?.taskEfficiency?.coverage?.requested??null,expected=Number.isSafeInteger(requested)&&requested>=trialRecords.length?requested:null;
 const base={runId:p.runId,model:p.model??null,workload,rankEligible:false,coverage:{requestedRunCases:expected,recordedRunCases:trialRecords.length,selectedCases:null,unrecordedRunCases:expected===null?null:expected-trialRecords.length},taskEfficiency:null};
 const unavailable=reason=>({...base,status:'unavailable',reason});
 if(!Number.isSafeInteger(p.summary?.attempted)||p.summary.attempted!==trialRecords.length||!trialRecords.length)return unavailable('missing-or-ambiguous-trial-records');
 const seen=new Set(),trials=[];
 for(const row of trialRecords){const q=row.payload,t=q.trial;
  // Outer immutable scope must agree. Missing historical scope is not filled
  // from another run. Disabled cases may lack a fixture hash or budget.
  if(!t||typeof t.id!=='string'||!t.id||typeof t.version!=='string'||!t.version||!Number.isInteger(t.seed)||!sameTrialScope(q,p))return unavailable('trial-scope-unverified');
  const id=stableHash({id:t.id,version:t.version,seed:t.seed,mode:t.mode??null});if(seen.has(id))return unavailable('duplicate-exact-case');seen.add(id);trials.push(t);
 }
 let lifecycle='attached-or-legacy-unverified';
 if(p.scheduled===true){const lives=records.filter(r=>r.kind==='plan'&&r.payload?.kind==='scheduled-result'&&r.payload.scheduleRunId===p.scheduleRunId);
  if(lives.length!==1||typeof run.id!=='string'||lives[0].payload.scheduled!==true||!Array.isArray(lives[0].payload.reportIds)||lives[0].payload.reportIds.filter(id=>id===run.id).length!==1||!same(lives[0].payload.artifactId,p.artifactId)||!same(lives[0].payload.automationIdentity,p.automationIdentity)||!same(lives[0].payload.benchmarkMode,p.benchmarkMode))return unavailable('scheduled-lifecycle-link-unverified');
  const l=lives[0].payload;lifecycle=l.memorySafety?.cleanup?.confirmed!==true?'owned-cleanup-unverified':l.completed===true&&l.memorySafety?.breach===null?'guarded-completed':'guarded-incomplete-cleanup-confirmed';
 }
 const selected=trials.filter(t=>selectedTrial(t,workload));if(!selected.length)return unavailable('no-recorded-matching-workload');
 return {...base,status:'observed-attempts-only',reason:null,lifecycle,coverage:{...base.coverage,selectedCases:selected.length},taskEfficiency:summarizeTaskEfficiency(selected,{expectedAttempts:workload==='all'?expected:null})};
}
/** Never rank unmatched sets, unmeasured cases, incomplete trials, or mixed framework versions.
 * When crossMachine=true, exact trials can be compared across hardware but each row retains its hardware. */
export function recommendRuns(records,{workload='agent',sort='throughput',crossMachine=false,minCases=1,allowDemo=false}={}){
 if(!WORKLOADS.includes(workload)||!['throughput','accuracy','latency'].includes(sort)||!Number.isInteger(minCases)||minCases<1||minCases>10000)throw Error('Invalid recommendation configuration');
 const groups=new Map(),skipped=[],operationalEfficiency=[],lifecycles=guardedLifecycleIndex(records);
 const runs=records.filter(r=>r.kind==='agent'&&r.payload.kind==='run'&&r.payload.runId&&(allowDemo||r.payload.source!=='synthetic-demo'));
 const runCounts=new Map();for(const r of runs)runCounts.set(r.payload.runId,(runCounts.get(r.payload.runId)??0)+1);const operationalSeen=new Set();
 for(const run of runs){
  const p=run.payload,trialRecords=records.filter(r=>r.kind==='agent'&&r.payload.kind==='trial'&&r.payload.runId===p.runId&&(allowDemo||r.payload.source!=='synthetic-demo'));
  if(!operationalSeen.has(p.runId)){operationalSeen.add(p.runId);operationalEfficiency.push(runCounts.get(p.runId)===1?operationalRun(run,trialRecords,records,workload):{runId:p.runId,model:p.model??null,workload,rankEligible:false,status:'unavailable',reason:'duplicate-run',taskEfficiency:null});}
  if(runCounts.get(p.runId)!==1){skipped.push({runId:p.runId,reason:'duplicate run identity'});continue;}
  if(!guardedLifecycleOK(p,lifecycles)){skipped.push({runId:p.runId,reason:'guarded run has no verified successful cleanup'});continue;}
  if(trialRecords.length!==p.summary?.attempted){skipped.push({runId:p.runId,reason:'missing trial records or duplicate results'});continue;}
  if(trialRecords.some(r=>!r.payload.trial||typeof r.payload.trial!=='object'||Array.isArray(r.payload.trial)||!sameTrialScope(r.payload,p))){skipped.push({runId:p.runId,reason:'malformed trial or trial scope unverified'});continue;}
  const trials=trialRecords.map(r=>r.payload.trial).filter(t=>selectedTrial(t,workload));
  if(trials.length<minCases){skipped.push({runId:p.runId,reason:'insufficient matching workload trials'});continue;}
  if(trials.some(t=>!measuredStatuses.has(t.status)||typeof t.strictSuccess!=='boolean'||t.strictSuccess&&t.status!=='completed'||!Number.isFinite(t.elapsedSeconds)||t.elapsedSeconds<0||!t.version||!t.id||!Number.isInteger(t.seed)||!t.fixtureHash||!t.budget)){
   skipped.push({runId:p.runId,reason:'unmeasured, invalid, disabled or infrastructure-affected workload trials'});continue;
  }
  const matched=trials.map(evidenceIdentity).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const matchKeys=matched.map(t=>stableHash(t));
  if(new Set(matchKeys).size!==matched.length){skipped.push({runId:p.runId,reason:'duplicate matched trials'});continue;}
  const hw=hardwareIdentity(p.hardware);
  const comparisonKey=stableHash({workload,matched,hardware:crossMachine?null:hw,...(p.profileConfig?.engineProfile?{engine:p.profileConfig.engineProfile,version:p.hardware?.runtimes?.[p.runtimeKind]?.version??null,optimization:p.profileConfig.optimization?{mode:p.profileConfig.optimization.mode,staticSha256:p.profileConfig.optimization.staticSha256??null,maxBytes:p.profileConfig.optimization.maxBytes}:null}:{})});
  const summary=missionSummary(trials);
  if(summary.trials!==matched.length){skipped.push({runId:p.runId,reason:'incomplete matched trial summary'});continue;}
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
 return {schema:1,workload,sort,crossMachine,source:allowDemo?'synthetic-demo':'measured-matched-agent-trials',groups:ranked,skipped,operationalEfficiency,warning:allowDemo?'Fictional sample values for illustration only; no actual model or hardware was measured.':'A ranking is conditional on these cases/settings and verified local measurement provenance. No universal intelligence score.'};
}
