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
  Object.assign(pair[0].payload,{scheduled:true,scheduleRunId:id,profileConfig:{maxMemoryBytes:8*2**30,engineProfile:{id:'llama.cpp'},...(mode?{optimization:{mode:'ngram-cache',staticSha256:'b'.repeat(64),maxBytes:16777216}}:{})}});
  return pair;
 };
 const life=(id,completed)=>({kind:'plan',payload:{kind:'scheduled-result',scheduleRunId:id,completed,memorySafety:{breach:completed?null:{code:'memory_ceiling'},cleanup:{confirmed:true}}}});
 const r=recommendRuns([...make('base',false),life('base',true),...make('static',true),life('static',true),...make('failed',false),life('failed',false),...make('missing',false)]);
 assert.equal(r.groups.length,2);assert.equal(r.skipped.length,2);
 assert.ok(r.skipped.every(x=>x.reason.includes('cleanup')));
});
