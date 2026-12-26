import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recommendRuns} from '../../src/enhanced/recommendation.js';
const mk=(runId,model,time,ok,{context=8192,seed=0,status='completed',framework='reference'}={})=>{
 const hardware={platform:'linux',architecture:'x64',cpu:{model:'synthetic'},memory:{totalBytes:8*2**30},gpus:[]};
 const trial={id:'case-1',version:'v1',mode:'agent',category:'python_programming',seed,fixtureHash:'fixture-hash',budget:{context},framework,status,strictSuccess:ok,elapsedSeconds:time};
 return [{kind:'agent',payload:{kind:'run',runId,model,framework,hardware,summary:{attempted:1}}},{kind:'agent',payload:{kind:'trial',runId,model,hardware,trial}}];
};
test('ranking uses only complete exactly matched workload observations',()=>{
 const a=mk('a','fast',15,true),b=mk('b','slow',30,true),c=mk('c','other context',1,true,{context:4096}),d=mk('d','disabled',0,false,{status:'disabled'});
 const r=recommendRuns([...a,...b,...c,...d],{workload:'coding'});
 assert.equal(r.groups.length,2);const pair=r.groups.find(g=>g.comparative);
 assert.equal(pair.rows[0].model,'fast');assert.equal(pair.rows[0].correctTasksPerMinute,4);
 assert.deepEqual(pair.paretoFrontier,['a']);assert.equal(pair.topTwoPaired.matched,1);assert.equal(r.skipped.length,1);
});
test('does not rank missing records, duplicate trials or text cases in agent workload',()=>{
 const a=mk('a','one',15,true);assert.equal(recommendRuns([a[0]],{}).groups.length,0);assert.equal(recommendRuns([...a,a[1]],{}).groups.length,0);a[1].payload.trial.mode='direct';assert.equal(recommendRuns(a,{workload:'agent'}).groups.length,0);
});

test('guarded agent recommendations require successful lifecycle and separate decoding scopes',()=>{
 const make=(id,mode)=>{
  const pair=mk(id,id,10,true);
  Object.assign(pair[1].payload,{scheduled:true,scheduleRunId:id});
  Object.assign(pair[0].payload,{scheduled:true,scheduleRunId:id,profileConfig:{maxMemoryBytes:8*2**30,engineProfile:{id:'llama.cpp'},...(mode?{optimization:{mode:'ngram-cache',staticSha256:'b'.repeat(64),maxBytes:16777216}}:{})}});
  return pair;
 };
 const life=(id,completed)=>({kind:'plan',payload:{kind:'scheduled-result',scheduleRunId:id,completed,memorySafety:{breach:completed?null:{code:'memory_ceiling'},cleanup:{confirmed:true}}}});
 const r=recommendRuns([...make('base',false),life('base',true),...make('static',true),life('static',true),...make('failed',false),life('failed',false),...make('missing',false)]);
 assert.equal(r.groups.length,2);assert.equal(r.skipped.length,2);
 assert.ok(r.skipped.every(x=>x.reason.includes('cleanup')));
});


test('ranking rejects duplicated runs, borrowed or malformed outer trial scope, without dropping valid peers',()=>{
 const valid=mk('valid','model',15,true);
 const d=mk('dup','duplicated',1,true);
 const duplicate=recommendRuns([...valid,...d,d[0]]);
 assert.deepEqual(duplicate.groups.flatMap(g=>g.rows.map(r=>r.runId)),['valid']);
 assert.equal(duplicate.skipped.filter(x=>x.reason.includes('duplicate run')).length,2);
 for(const [field,value] of Object.entries({model:'borrowed',artifactId:'other',hardware:{other:true},scheduled:true,scheduleRunId:'other',automationIdentity:'other'})){
  const drift=mk('drift','fast',1,true);drift[1].payload[field]=value;
  const result=recommendRuns([...valid,...drift]);
  assert.deepEqual(result.groups.flatMap(g=>g.rows.map(r=>r.runId)),['valid'],field);
  assert.equal(result.skipped[0].reason,'malformed trial or trial scope unverified',field);
 }
 const malformed=mk('bad','bad',1,true);malformed[1].payload.trial=null;
 assert.equal(recommendRuns(malformed).groups.length,0);
});

test('ranking never drops invalid measured durations or treats unknown outcomes as successes',()=>{
 const valid=mk('valid','model',15,true);
 for(const [status,ok,time] of [['completed',true,-1],['completed',true,NaN],['unknown',true,1],['model_failure',true,1],['infrastructure_failure',false,0]]){
  const bad=mk('bad','bad',time,ok,{status});
  bad[0].payload.summary.attempted=2;
  const second=structuredClone(valid[1]);Object.assign(second.payload,{runId:'bad',model:'bad'});second.payload.trial.id='case-2';
  const r=recommendRuns([...valid,...bad,second]);
  assert.deepEqual(r.groups.flatMap(g=>g.rows.map(row=>row.runId)),['valid']);
  assert.equal(r.skipped.length,1);
 }
 // Observed failure preserves a genuine zero, unlike missing/infrastructure.
 const failed=mk('failed','model',15,false,{status:'model_failure'});
 const result=recommendRuns([...valid,...failed]);
 assert.equal(result.groups[0].matchedCases,1);
 assert.equal(result.groups[0].rows[1].strictRate,0);
 assert.equal(result.groups[0].rows[1].correctTasksPerMinute,0);
});
