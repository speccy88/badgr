import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildBenchmarkMatrix} from '../../src/enhanced/matrix.js';
import {formatMatrixValue,sortMatrixRows} from '../../src/enhanced/dashboard/matrix-ui.js';
import {demoRecords} from '../../examples/enhanced/demo.mjs';
const at='2026-01-01T00:00:00Z';
const hw={platform:'linux',architecture:'x64',cpu:{model:'CPU',logicalCores:8},memory:{totalBytes:16*2**30,unified:false},gpus:[{name:'GPU',vendor:'nvidia',totalBytes:8*2**30}],runtimes:{'llama.cpp-cuda':{version:'1.2.3'}}};
const sha=x=>'sha256:'+String(x).repeat(64);
function run(id,{model=id,context=4096,total=2,ok=2,times=[10,10],version='v1',seed=0,runtime='llama.cpp-cuda',status='completed',artifactId=sha('a'),hardware=hw,time=at,source='measured'}={}){
 const trials=Array.from({length:total},(_,i)=>({id:'case-'+i,version,category:i?'math':'python_programming',mode:'agent',seed,fixtureHash:'fixture-'+i,budget:{context},status,strictSuccess:i<ok,elapsedSeconds:times[i]??10,stats:{toolCalls:1}}));
 return [{id,at:time,kind:'agent',payload:{kind:'run',runId:id,model,level:'quick',framework:'reference',hardware,runtimeKind:runtime,artifactId,source,summary:{attempted:total,strictSuccessRate:ok/total,strictSuccesses:ok,measured:total,correctTasksPerMinute:1}}},...trials.map((t,i)=>({id:id+'-trial-'+i,at:time,kind:'agent',payload:{kind:'trial',runId:id,source,trial:t}}))];
}
function native(id,{model=id,artifactId=sha('a'),hardware=hw,build='build-a',context=512,rate=50,time=at}={}){
 return {id,at:time,kind:'performance',payload:{kind:'native-bench',model,artifactId,hardware,settings:{backend:'cuda',promptTokens:context,generationTokens:128,gpuLayers:99,repetitions:3},tests:[{test:'pp'+context,rateTokensPerSecond:500,buildCommit:build},{test:'tg128',rateTokensPerSecond:rate,buildCommit:build}]}};
}
test('default matched agent rank prioritizes strict success then useful throughput, never mixes contexts',()=>{
 const m=buildBenchmarkMatrix([...run('fast-wrong',{ok:1,times:[1,1]}),...run('slow-correct',{times:[20,20]}),...run('fast-correct',{times:[5,5]}),...run('different-context',{context:8192,times:[1,1]})]);
 const same=m.groups.find(g=>g.rows.length===3);
 assert.deepEqual(same.rows.map(r=>r.model),['fast-correct','slow-correct','fast-wrong']);
 assert.deepEqual(same.rows.map(r=>r.rank),[1,2,3]);
 assert.equal(same.rows[0].metrics.correctTasksPerMinute,12);
 assert.equal(same.rows[0].metrics['category:python_programming'],1);
 assert.equal(same.rows[2].metrics['category:math'],0);
 assert.equal(m.groups.length,2);
 assert.equal(same.rows[0].details.length,2);
});
test('incomplete and unknown evidence remains visible but unranked; missing values are null',()=>{
 const a=run('no-trials'),bad=run('failed',{status:'infrastructure_failure'}),unknown=run('unknown',{runtime:null});
 const m=buildBenchmarkMatrix([a[0],...bad,...unknown]);
 assert.equal(m.summary.runRows,3);
 assert.ok(m.groups.every(g=>!g.rankable));
 assert.ok(m.groups.every(g=>g.rows.every(r=>r.rank===null)));
 assert.ok(m.groups.flatMap(g=>g.rows).find(r=>r.model==='no-trials').status.includes('Incomplete'));
 assert.equal(m.groups.flatMap(g=>g.rows).find(r=>r.model==='failed').metrics.generationRate,null);
});
test('inference ranks separate exact pp/tg, hardware and runtime protocol',()=>{
 const other={...hw,memory:{totalBytes:32*2**30}};
 const m=buildBenchmarkMatrix([native('fast',{rate:100}),native('slow',{rate:20}),native('different-build',{build:'build-b'}),native('different-context',{context:1024}),native('other-hardware',{hardware:other})]);
 const group=m.groups.find(g=>g.rows.length===2);
 assert.equal(m.groups.length,4);assert.deepEqual(group.rows.map(r=>r.model),['fast','slow']);
 assert.equal(group.rows[0].metrics.promptRate,500);assert.equal(group.rows[0].metrics.ttftMs,null);
});
test('overview joins same immutable artifact+hardware only; newest repeat not fastest',()=>{
 const r=buildBenchmarkMatrix([...run('agent',{model:'same',artifactId:sha('a'),time:'2026-02-01T00:00:00Z'}),native('old-fast',{model:'same',rate:99,artifactId:sha('a')}),native('new-slow',{model:'same',rate:20,artifactId:sha('a'),time:'2026-02-02T00:00:00Z'}),native('different-artifact',{model:'same',artifactId:sha('b')}),native('unverified',{model:'same',artifactId:null}),native('unverified2',{model:'same',artifactId:null})]);
 assert.equal(r.overview.rows.length,4);
 const merged=r.overview.rows.find(x=>x.artifactId===sha('a'));
 assert.equal(merged.observations,3);assert.equal(Object.keys(merged.protocols).length,2);
 const latest=Object.values(merged.protocols).find(x=>x.runCount===2);
 assert.equal(latest.metrics.generationRate,20);
 assert.equal(r.overview.rows.filter(x=>!x.joined).length,2);
 assert.ok(r.overview.defaultProtocol);
});
test('cycle, orphan and tuning observations stay separate from rankings; caps explicit',()=>{
 const missing=run('orphan').slice(1);
 const cycle={id:'cyc',at,kind:'plan',payload:{kind:'automation-cycle',runtime:'cuda',benchmarkMode:'inference',results:[{id:'model1',model:'x',status:'completed',generationTokensPerSecond:12,archiveIds:['a']},{id:'model2',status:'failed'}]}};
 const tuning={id:'tune',at,kind:'tuning',payload:{objective:'generation-speed',recommendation:{config:{threads:4},heldOutValidated:true,heldOutImproved:false,heldOutObjectiveScore:42,baselineObjectiveScore:46},stages:[{stage:0,reports:[{config:{threads:2},score:46}]}]}};
 const m=buildBenchmarkMatrix([...missing,cycle,tuning],{displayLimit:2,inputTotal:100});
 assert.equal(m.summary.runRows,4);assert.equal(m.summary.displayedRows,2);assert.equal(m.summary.omittedRows,2);
 assert.equal(m.summary.inputTotal,100);assert.ok(m.groups.every(g=>!g.rankable));
});
test('fictional demo not exposed in actual matrix, demo builds matched groups and cross-suite examples',()=>{
 const data=demoRecords();
 assert.equal(buildBenchmarkMatrix(data).summary.runRows,0);
 const m=buildBenchmarkMatrix(data,{allowDemo:true});
 assert.equal(m.demo,true);assert.ok(m.groups.some(g=>g.rankable&&g.kind==='agent'&&g.rows.length>=2));
 assert.ok(m.groups.some(g=>g.rankable&&g.kind==='inference'));
 assert.ok(m.overview.rows.some(r=>Object.keys(r.protocols).length>=2));
});
test('UI sorting preserves missing measurements last and formatting uses em dash, units and explicit zero',()=>{
 const rows=[{id:'missing',model:'M',rank:null,metrics:{x:null}},{id:'zero',model:'Z',rank:2,metrics:{x:0}},{id:'high',model:'H',rank:1,metrics:{x:3}}];
 assert.deepEqual(sortMatrixRows(rows,'x','desc').map(r=>r.id),['high','zero','missing']);
 assert.deepEqual(sortMatrixRows(rows,'x','asc').map(r=>r.id),['zero','high','missing']);
 assert.deepEqual(sortMatrixRows(rows,'rank','asc').map(r=>r.id),['high','zero','missing']);
 assert.equal(formatMatrixValue(null),'—');assert.equal(formatMatrixValue(0),'0');
 assert.equal(formatMatrixValue(.5,'percent'),'50%');assert.equal(formatMatrixValue(2**30,'gib'),'1');
});

test('automated inference ranks three timed trials and retains but excludes warmup from ranking',()=>{
 const id='automatic-run';
 const base={id,at,kind:'performance',payload:{kind:'run',runId:id,model:'Test model',backend:'llama.cpp-cuda',hardware:hw,benchmarkVersion:'automation-inference-v1',matchedGenerationLength:128,comparable:true,qualityEvaluated:false,profileConfig:{runtimeKind:'llama.cpp-cuda',launchConfig:{contextTokens:2048,gpuLayers:99}},summary:{trials:3,completed:3,validatedCases:0,strictCorrect:0,strictSuccess:{rate:null},generationTokensPerSecond:{median:42},promptTokensPerSecond:{median:200}}}};
 const trials=[true,false,false,false].map((warmup,i)=>({id:'trial-'+i,at,kind:'performance',payload:{kind:'trial',runId:id,trial:{caseId:'case-'+(i===0?1:i),seed:i===0?1:i,warmup,status:'ok',usage:{outputTokens:128},elapsedMs:100}}}));
 const m=buildBenchmarkMatrix([base,...trials]);
 const row=m.groups.find(g=>g.rankable&&g.kind==='inference').rows[0];
 assert.equal(row.metrics.measured,3);assert.equal(row.rank,1);assert.equal(row.metrics.generationRate,42);assert.equal(row.metrics.strictRate,null);assert.equal(row.details.length,4);assert.ok(row.details.some(t=>t.status.includes('warmup')));
});

test('guarded lifecycle is required for rank, and ngram and baseline have distinct comparison groups',()=>{
 const make=(id,mode)=>{
  const records=run(id);
  Object.assign(records[0].payload,{scheduled:true,scheduleRunId:id,profileConfig:{maxMemoryBytes:8*2**30,engineProfile:{id:'llama.cpp'},...(mode?{optimization:{mode:'ngram-cache',staticSha256:'a'.repeat(64),maxBytes:16777216}}:{})}});
  return records;
 };
 const life=(id,completed)=>({id:'life-'+id,at,kind:'plan',payload:{kind:'scheduled-result',scheduleRunId:id,completed,memorySafety:{breach:completed?null:{code:'memory_ceiling'},cleanup:{confirmed:true}}}});
 const m=buildBenchmarkMatrix([...make('baseline',false),life('baseline',true),...make('ssd',true),life('ssd',true),...make('aborted',false),life('aborted',false),...make('missing',false)]);
 assert.equal(m.groups.filter(g=>g.rankable).length,2);
 const bad=m.groups.flatMap(g=>g.rows).filter(r=>['aborted','missing'].includes(r.model));assert.ok(bad.every(r=>r.rank===null&&r.status.includes('cleanup')));
});
