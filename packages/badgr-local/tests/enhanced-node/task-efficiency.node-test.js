import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeTaskEfficiency as efficiency} from '../../src/enhanced/task-efficiency.js';
import {stableHash} from '../../src/enhanced/store.js';
import {runSuite,runMission,createOpenAIAdapter} from '../../src/enhanced/agent.js';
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
 const archive=[{kind:'agent',payload:{kind:'run',runId:'run',model:'fixture',summary:suite.summary}},{kind:'agent',payload:{kind:'trial',runId:'run',model:'fixture',trial:suite.results[0]}}];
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

const directCase=id=>({id,version:'v',category:'math',mode:'direct',prompt:'1+1',expected:{final:{kind:'exact',value:'2'}},seed:1});
test('malformed assistant response preserves only bounded returned counters and observed request time, no malformed content',async()=>{const malformed={message:{content:{private:'DO-NOT-ARCHIVE'}},usage:{prompt_tokens:10,completion_tokens:5,total_tokens:15,completion_tokens_details:{reasoning_tokens:2},private:'DO-NOT-ARCHIVE'}};const r=await runMission(directCase('bad'),{adapter:{kind:'fixture',model:'fixture',complete:async()=>malformed}});assert.equal(r.status,'model_protocol_failure');assert.equal(r.strictSuccess,false);assert.equal(r.stats.usageTurns,1);assert.equal(r.trace.length,1);assert.equal(r.trace[0].content,null);assert.deepEqual(r.trace[0].toolCalls,[]);assert.ok(r.trace[0].elapsedMs>=0);assert.doesNotMatch(JSON.stringify(r),/DO-NOT-ARCHIVE/);const ok=await runMission(directCase('ok'),{adapter:{kind:'fixture',model:'fixture',complete:async()=>({message:{content:'2'},usage:{prompt_tokens:10,completion_tokens:5}})}});const e=efficiency([ok,r]);assert.equal(e.coverage.strictSuccesses,1);assert.equal(e.coverage.modelFailures,1);assert.equal(e.tokens.generated.total,10);assert.equal(e.successfulTasksPerMillionGeneratedTokens,100000);assert.equal(e.tokens.reasoning.total,null);for(const usage of [{prompt_tokens:10,completion_tokens:5,total_tokens:16},{prompt_tokens:1.5,completion_tokens:2},{prompt_tokens:10,completion_tokens:2147483648}]){const q=await runMission(directCase('bad'),{adapter:{kind:'fixture',model:'fixture',complete:async()=>({...malformed,usage})}});assert.equal(q.status,'model_protocol_failure');assert.equal(efficiency([q]).tokens.generated.total,null);}});
test('actual local OpenAI-compatible adapter missing message keeps returned usage, late cancellation never grades success',async t=>{t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({choices:[{}],usage:{prompt_tokens:12,completion_tokens:4,total_tokens:16}}),{status:200}));const a=createOpenAIAdapter({model:'fixture'}),r=await runMission(directCase('missing'),{adapter:a});assert.equal(r.status,'model_protocol_failure');assert.equal(efficiency([r]).tokens.generated.total,4);const controller=new AbortController();const late=await runMission(directCase('late'),{signal:controller.signal,adapter:{kind:'fixture',model:'fixture',complete:async()=>{controller.abort();return {message:{content:'2'},usage:{prompt_tokens:10,completion_tokens:3}};}}});assert.equal(late.status,'cancelled');assert.equal(late.strictSuccess,false);assert.equal(late.trace[0].content,null);assert.equal(efficiency([late]).tokens.generated.total,3);const infra=await runMission(directCase('unknown'),{adapter:{kind:'fixture',model:'fixture',complete:async()=>{throw Error('synthetic unavailable');}}});assert.equal(infra.status,'infrastructure_failure');assert.ok(infra.trace[0].elapsedMs>=0);assert.equal(efficiency([infra]).tokens.generated.total,null);});
test('local adapter JSON null or primitive envelopes are protocol failures with unknown usage',async t=>{let payload=null;t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify(payload),{status:200}));const adapter=createOpenAIAdapter({model:'fixture'});for(const value of [null,false,42,'invalid',[]]){payload=value;const row=await runMission(directCase('invalid-envelope'),{adapter});assert.equal(row.status,'model_protocol_failure');assert.equal(row.strictSuccess,false);assert.equal(row.trace[0].content,null);assert.ok(row.trace[0].elapsedMs>=0);assert.equal(efficiency([row]).tokens.generated.total,null);}});
test('archive operational efficiency is separate from ranking and includes infrastructure/cancellation observed costs',async()=>{let n=0;const suite=await runSuite({cases:[directCase('ok'),directCase('protocol'),directCase('infra')],adapter:{kind:'fixture',model:'fixture',complete:async()=>{n++;if(n===3)throw Error('synthetic infra');return {message:n===1?{content:'2'}:{content:[]},usage:{prompt_tokens:10,completion_tokens:5}};}}});const outer={runId:'efficiency-run',model:'fixture',artifactId:null,hardware:null},run={id:'run-record',kind:'agent',payload:{...outer,kind:'run',summary:suite.summary}},trials=suite.results.map((trial,i)=>({id:'trial-'+i,kind:'agent',payload:{...outer,kind:'trial',trial}}));const a=recommendRuns([run,...trials],{workload:'all'});assert.equal(a.groups.length,0);assert.equal(a.skipped.length,1);const row=a.operationalEfficiency[0],e=row.taskEfficiency;assert.equal(row.rankEligible,false);assert.equal(row.coverage.requestedRunCases,3);assert.equal(row.coverage.unrecordedRunCases,0);assert.equal(e.coverage.modelFailures,1);assert.equal(e.coverage.infrastructureOrCancelled,1);assert.equal(e.coverage.strictSuccesses,1);assert.equal(e.durationSeconds.total,suite.results.reduce((n,t)=>n+t.elapsedSeconds,0));assert.equal(e.successfulTasksPerHour,3600/e.durationSeconds.total);assert.equal(e.tokens.generated.total,null);assert.equal(e.tokens.generated.observedTotal,10);assert.equal(e.successfulTasksPerKWh,null);const duplicated=recommendRuns([run,...trials.slice(0,2),trials[0]],{workload:'all'});assert.equal(duplicated.operationalEfficiency[0].taskEfficiency,null);const drift=structuredClone(trials);drift[0].payload.hardware={different:true};assert.equal(recommendRuns([run,...drift],{workload:'all'}).operationalEfficiency[0].taskEfficiency,null);});
test('exact incomplete scheduled lifecycle can expose mission-only cost but cannot rank, missing linkage is unavailable',()=>{const outer={runId:'r',model:'fixture',artifactId:'sha256:'+'a'.repeat(64),hardware:{fixture:true},scheduled:true,scheduleRunId:'schedule',automationIdentity:'identity',benchmarkMode:'agent',level:'quick'},a=trial({id:'a',model:'fixture'}),b=trial({id:'b',model:'fixture',status:'cancelled'}),run={id:'run-record',kind:'agent',payload:{...outer,kind:'run',summary:{attempted:2},requestedCases:3,profileConfig:{maxMemoryBytes:8*2**30}}},rows=[a,b].map((trial,i)=>({id:'trial-'+i,kind:'agent',payload:{...outer,kind:'trial',trial}})),life={kind:'plan',payload:{...outer,kind:'scheduled-result',completed:false,memorySafety:{breach:null,cleanup:{confirmed:true}},reportIds:['run-record']}};const r=recommendRuns([run,...rows,life],{workload:'all'});assert.equal(r.groups.length,0);assert.equal(r.operationalEfficiency[0].lifecycle,'guarded-incomplete-cleanup-confirmed');assert.equal(r.operationalEfficiency[0].coverage.unrecordedRunCases,1);assert.equal(r.operationalEfficiency[0].taskEfficiency.successfulTasksPerHour,180);assert.equal(r.operationalEfficiency[0].taskEfficiency.coverage.infrastructureOrCancelled,1);assert.equal(r.operationalEfficiency[0].taskEfficiency.coverage.modelFailures,0);assert.equal(recommendRuns([run,...rows],{workload:'all'}).operationalEfficiency[0].taskEfficiency,null);});

test('actual multi-turn failed/cancelled mission preserves reconciled known turn costs without full rates',async()=>{
 const framework={id:'fixture-framework',version:'1',run:async({complete,initialMessages})=>{await complete(initialMessages);await complete(initialMessages);return {content:'2',status:'completed'};}};
 const known={message:{content:'partial'},usage:{prompt_tokens:11,completion_tokens:5,total_tokens:16,completion_tokens_details:{reasoning_tokens:2}}};
 const controller=new AbortController();let n=0;
 const infra=await runMission(directCase('multi-infra'),{framework,adapter:{kind:'fixture',model:'fixture',complete:async()=>{if(++n===1)return known;throw Error('synthetic transport failure');}}});
 n=0;const cancelled=await runMission(directCase('multi-cancelled'),{framework,signal:controller.signal,adapter:{kind:'fixture',model:'fixture',complete:async()=>{if(++n===1)return known;controller.abort();return {message:{content:'late'}};}}});
 for(const row of [infra,cancelled]){assert.equal(row.stats.iterations,2);assert.equal(row.stats.usageTurns,1);assert.equal(row.stats.tokensReported,false);assert.equal(row.strictSuccess,false);}
 assert.equal(infra.status,'infrastructure_failure');assert.equal(cancelled.status,'cancelled');
 const out=efficiency([infra,cancelled]);const d=out.tokens.observedModelTurns;
 assert.deepEqual(d.coverage,{attemptedMissions:2,reconciledMissions:2,unreconciledMissions:0,expectedTurns:4,accountedTurns:2,unaccountedTurns:2,reasoningReportedTurns:2});
 assert.deepEqual(d.subtotals,{prompt:22,generated:10,processed:32,reasoning:4});assert.equal(out.tokens.generated.total,null);assert.equal(out.tokens.reasoning.total,null);assert.equal(out.successfulTasksPerMillionGeneratedTokens,null);assert.equal(out.perSuccessfulTask.generatedTokens,null);assert.equal(out.comparisonAdmission.rankEligible,false);
});
test('observed turn subtotal requires exact bounded usage/iteration reconciliation and refuses mixed source',()=>{
 const p=trial();p.stats.iterations=2;p.stats.tokensReported=false;p.trace.push({type:'model',usage:{}});
 const a=efficiency([p]).tokens.observedModelTurns;assert.equal(a.coverage.accountedTurns,1);assert.equal(a.coverage.unaccountedTurns,1);assert.equal(a.subtotals.generated,50);
 for(const mutate of [x=>x.stats.usageTurns=2,x=>x.stats.tokensReported=true,x=>x.stats.promptTokens=99,x=>x.stats.completionTokens=49,x=>x.trace.pop(),x=>x.trace[0].usage.total_tokens=99,x=>x.trace[0].usage.prompt_tokens=2147483648]){const row=structuredClone(p);mutate(row);const d=efficiency([row]).tokens.observedModelTurns;assert.equal(d.coverage.reconciledMissions,0);assert.equal(d.coverage.accountedTurns,0);assert.equal(d.subtotals.generated,null);assert.equal(d.subtotals.reasoning,null);}
 const noReason=structuredClone(p);delete noReason.trace[0].usage.completion_tokens_details;const mixedReason=efficiency([p,noReason]).tokens.observedModelTurns;assert.equal(mixedReason.coverage.reasoningReportedTurns,1);assert.equal(mixedReason.subtotals.reasoning,20);
 const unsupported=structuredClone(p);unsupported.adapter='different';const m=efficiency([p,unsupported]).tokens.observedModelTurns;assert.equal(m.compatibleSource,false);assert.deepEqual(m.subtotals,{prompt:null,generated:null,processed:null,reasoning:null});
 const empty=trial({status:'infrastructure_failure',stats:{iterations:0,usageTurns:0,tokensReported:false,promptTokens:0,completionTokens:0},trace:[]});const z=efficiency([empty]).tokens.observedModelTurns;assert.equal(z.coverage.reconciledMissions,1);assert.equal(z.coverage.expectedTurns,0);assert.equal(z.subtotals.generated,null);
 const missing=structuredClone(p);delete missing.stats.iterations;assert.equal(efficiency([p,missing]).tokens.observedModelTurns.coverage.expectedTurns,null);
});
