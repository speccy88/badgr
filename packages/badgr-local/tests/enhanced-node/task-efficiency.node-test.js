import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeTaskEfficiency as efficiency} from '../../src/enhanced/task-efficiency.js';
import {stableHash} from '../../src/enhanced/store.js';
import {runSuite} from '../../src/enhanced/agent.js';
import {recommendRuns} from '../../src/enhanced/recommendation.js';

function trial({id='a',status='completed',strictSuccess=status==='completed',elapsedSeconds=10,adapter='llama.cpp-cuda',input=100,output=50,reason=20,...extra}={}){
 const usage={prompt_tokens:input,completion_tokens:output,total_tokens:input+output,...(reason===null?{}:{completion_tokens_details:{reasoning_tokens:reason}})};
 return {id,seed:1,fixtureHash:'f',version:'v',category:'math',mode:'direct',budget:{},status,strictSuccess,elapsedSeconds,adapter,
 stats:{iterations:1,usageTurns:1,tokensReported:true,promptTokens:input,completionTokens:output},trace:[{type:'model',usage}],...extra};
}
test('failed attempts and timeouts contribute all actual usage, not just successes',()=>{
 const rows=[trial(),trial({id:'failure',status:'model_failure',elapsedSeconds:20,input:200,output:100,reason:30}),trial({id:'timeout',status:'timeout',elapsedSeconds:30,input:300,output:150,reason:0})];
 const out=efficiency(rows,{expectedAttempts:4});
 assert.equal(out.coverage.strictSuccesses,1);assert.equal(out.coverage.allRequestedRecorded,false);
 assert.equal(out.coverage.modelFailures,2);assert.equal(out.durationSeconds.total,60);assert.equal(out.durationSeconds.distribution.median,20);
 assert.equal(out.durationSeconds.distribution.p95,29);assert.equal(out.durationSeconds.distribution.sd,10);
 assert.equal(out.successfulTasksPerHour,60);assert.equal(out.successfulTasksPerMillionGeneratedTokens,1e6/300);
 assert.equal(out.successfulTasksPerMillionProcessedTokens,1e6/900);assert.equal(out.tokens.reasoning.total,50);
 assert.equal(out.tokens.finalAnswer,null);assert.equal(out.tokens.toolInput,null);assert.equal(out.tokens.toolOutput,null);assert.equal(out.successfulTasksPerKWh,null);
});
test('missing counters, disabled, cancelled and infrastructure remain honest',()=>{
 const rows=[trial(),trial({id:'infra',status:'infrastructure_failure',elapsedSeconds:5,stats:{iterations:1},trace:[]}),trial({id:'cancelled',status:'cancelled',elapsedSeconds:2,stats:{iterations:0},trace:[]}),{id:'disabled',status:'disabled',elapsedSeconds:0,strictSuccess:false}];
 const out=efficiency(rows);assert.equal(out.coverage.attempted,3);assert.equal(out.coverage.notStarted,1);
 assert.equal(out.coverage.infrastructureOrCancelled,2);assert.equal(out.successfulTasksPerHour,3600/17);
 assert.equal(out.tokens.generated.observed,1);assert.equal(out.tokens.generated.observedTotal,50);assert.equal(out.tokens.generated.total,null);
 assert.equal(out.successfulTasksPerMillionGeneratedTokens,null);assert.equal(out.tokens.reasoning.total,null);
});
test('unknown outcomes and missing elapsed time refuse rates; zero successes genuine zero',()=>{
 const missing=trial();delete missing.strictSuccess;assert.equal(efficiency([missing]).successfulTasksPerHour,null);
 assert.equal(efficiency([trial({status:'unknown'})]).successfulTasksPerHour,null);
 assert.equal(efficiency([trial({elapsedSeconds:null})]).successfulTasksPerHour,null);
 assert.equal(efficiency([trial({status:'model_failure'})]).successfulTasksPerHour,0);
 assert.equal(efficiency([]).successfulTasksPerHour,null);
});
test('native reasoning absent or inconsistent never derived from generated tokens',()=>{
 for(const r of [null,-1,51,1.5])assert.equal(efficiency([trial({reason:r})]).tokens.reasoning.total,null);
 const t=trial();t.trace[0].usage.total_tokens=900;
 assert.equal(efficiency([t]).tokens.generated.total,null);
 const partial=trial();partial.stats.completionTokens=49;
 assert.equal(efficiency([partial]).tokens.generated.total,null);
 const two=trial();two.stats.iterations=2;two.stats.usageTurns=2;two.stats.promptTokens=200;two.stats.completionTokens=100;two.trace.push({type:'model',usage:{prompt_tokens:100,completion_tokens:50}});
 assert.equal(efficiency([two]).tokens.generated.total,100);assert.equal(efficiency([two]).tokens.reasoning.total,null);
 assert.equal(efficiency([trial({reason:0})]).tokens.reasoning.total,0);
});
test('different native adapters do not pool counters',()=>{
 const out=efficiency([trial(),trial({adapter:'ollama'})]);
 assert.equal(out.tokens.compatibleSource,false);assert.equal(out.tokens.generated.observedTotal,null);assert.equal(out.successfulTasksPerMillionGeneratedTokens,null);
 assert.equal(efficiency([trial({model:'a'}),trial({model:'b'})]).successfulTasksPerMillionGeneratedTokens,null);
});
test('measured energy is linked to each exact attempt and one meter boundary only',()=>{
 const rows=[trial(),trial({id:'b',status:'model_failure'})];
 const meters=rows.map(t=>({method:'measured-task-energy-v1',boundary:'entire-mission-elapsed-v1',scope:'whole-system',sourceSha256:'b'.repeat(64),meterScopeSha256:'c'.repeat(64),trialSha256:stableHash(t),joules:1800}));
 assert.equal(efficiency(rows,{verifiedEnergyByIndex:meters}).successfulTasksPerKWh,1000);
 for(const field of ['trialSha256','boundary','method','meterScopeSha256','scope']){
  const changed=meters.map((e,i)=>i?{...e,[field]:field==='scope'?'single-device':'d'.repeat(64)}:e);
  assert.equal(efficiency(rows,{verifiedEnergyByIndex:changed}).successfulTasksPerKWh,null);
 }
 assert.equal(efficiency(rows,{verifiedEnergyByIndex:[meters[0],null]}).successfulTasksPerKWh,null);
});
test('runSuite actual entry point and archive recommendation derive same task efficiency',async()=>{
 const cases=[{id:'fixture',version:'v',category:'math',mode:'direct',prompt:'1+1',expected:{final:{kind:'exact',value:'2'}},seed:1}];
 const suite=await runSuite({cases,adapter:{kind:'fixture',model:'fixture',complete:async()=>({message:{content:'2'},usage:{prompt_tokens:10,completion_tokens:2,completion_tokens_details:{reasoning_tokens:1}}})}});
 assert.equal(suite.summary.taskEfficiency.coverage.strictSuccesses,1);
 assert.equal(suite.summary.taskEfficiency.tokens.reasoning.total,1);
 assert.equal(suite.summary.taskEfficiency.coverage.allRequestedRecorded,true);
 const archive=[{kind:'agent',payload:{kind:'run',runId:'run',model:'fixture',summary:suite.summary}},{kind:'agent',payload:{kind:'trial',runId:'run',trial:suite.results[0]}}];
 const result=recommendRuns(archive,{workload:'all'});
 assert.equal(result.groups[0].rows[0].taskEfficiency.successfulTasksPerMillionGeneratedTokens,500000);
});

test('successful-only time distribution differs from all-attempt cost per success',()=>{
 const rows=[trial({elapsedSeconds:10}),trial({id:'b',elapsedSeconds:30}),trial({id:'c',status:'model_failure',elapsedSeconds:40})];
 for(const t of rows)t.stats.repeatedCalls=t.status==='completed'?0:2;
 const r=efficiency(rows,{expectedAttempts:5}),s=r.successfulOnlyDurationSeconds;
 assert.equal(s.expected,2);assert.equal(s.distribution.mean,20);assert.equal(s.distribution.median,20);assert.equal(s.distribution.p95,29);
 assert.equal(r.perSuccessfulTask.elapsedSeconds,40);assert.equal(r.perSuccessfulTask.generatedTokens,75);
 assert.equal(r.perSuccessfulTask.processedTokens,225);assert.equal(r.perSuccessfulTask.reasoningTokens,30);
 assert.equal(r.iterations.total,3);assert.equal(r.repeatedToolCalls.total,2);assert.equal(r.retries,null);
 assert.deepEqual(r.segmentDurationSeconds,{reasoning:null,finalAnswer:null,toolInput:null,toolOutput:null});
 assert.equal(r.comparisonAdmission.rankEligible,false);assert.equal(r.coverage.allRequestedRecorded,false);
});
test('zero successes, unknown counters and partial success time never fabricate per-success values',()=>{
 const zero=efficiency([trial({status:'model_failure'})]);
 for(const [key,value] of Object.entries(zero.perSuccessfulTask))if(key!=='method')assert.equal(value,null);
 assert.equal(zero.successfulOnlyDurationSeconds.distribution.mean,null);
 const missing=trial({id:'b',elapsedSeconds:null});delete missing.stats.iterations;
 const r=efficiency([trial(),missing]);
 assert.equal(r.successfulOnlyDurationSeconds.observed,1);assert.equal(r.successfulOnlyDurationSeconds.expected,2);
 assert.equal(r.successfulOnlyDurationSeconds.total,null);assert.equal(r.perSuccessfulTask.elapsedSeconds,null);
 assert.equal(r.perSuccessfulTask.generatedTokens,null);assert.equal(r.iterations.total,null);
 assert.equal(r.comparisonAdmission.rankEligible,false);
});
test('mixed model scope refuses all pooled cost/rate distributions even when counts are present',()=>{
 const rows=[trial({model:'a'}),trial({model:'b'})];
 const supplied=rows.map(t=>({method:'measured-task-energy-v1',boundary:'entire-mission-elapsed-v1',scope:'whole-system',sourceSha256:'b'.repeat(64),meterScopeSha256:'c'.repeat(64),trialSha256:stableHash(t),joules:1800}));
 const r=efficiency(rows,{verifiedEnergyByIndex:supplied});
 assert.equal(r.comparisonAdmission.scopeCompatible,false);assert.equal(r.coverage.strictSuccessFraction,null);
 assert.equal(r.successfulTasksPerHour,null);assert.equal(r.successfulTasksPerKWh,null);
 assert.equal(r.successfulOnlyDurationSeconds.distribution.mean,null);assert.equal(r.iterations.total,null);
 for(const [key,value] of Object.entries(r.perSuccessfulTask))if(key!=='method')assert.equal(value,null);
});
test('verified joules per success includes failed task energy; zero successes and missing meter refuse',()=>{
 const rows=[trial(),trial({status:'model_failure'})];
 const supplied=rows.map(t=>({method:'measured-task-energy-v1',boundary:'entire-mission-elapsed-v1',scope:'single-device',sourceSha256:'b'.repeat(64),meterScopeSha256:'c'.repeat(64),trialSha256:stableHash(t),joules:1800}));
 const r=efficiency(rows,{verifiedEnergyByIndex:supplied});
 assert.equal(r.perSuccessfulTask.energyJoules,3600);assert.equal(r.perSuccessfulTask.energyKWh,.001);
 assert.equal(efficiency(rows,{verifiedEnergyByIndex:[supplied[0],null]}).perSuccessfulTask.energyJoules,null);
 assert.equal(efficiency([rows[1]],{verifiedEnergyByIndex:[supplied[1]]}).perSuccessfulTask.energyKWh,null);
});
