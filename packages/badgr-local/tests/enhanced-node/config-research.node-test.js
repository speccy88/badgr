import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planConfigurations,configurationScope,researchArtifactKey,selectConfiguration,bestResearchResult,bestHeldoutResearchResult} from '../../src/enhanced/config-research.js';
const GIB=2**30;
const settings={researchMode:'balanced',researchKnobs:'all',maxResearchConfigs:6,fitPolicy:'safe-fit',contextTokens:4096,maxMemoryGiB:8,binary:'llama-server'};
const hw={platform:'linux',architecture:'x64',memory:{totalBytes:16*GIB,availableBytes:12*GIB,unified:false},gpus:[{vendor:'nvidia',totalBytes:8*GIB,freeBytes:7.75*GIB,unified:false}],runtimes:{'llama.cpp-cuda':{available:true,version:'fixture build'},'llama.cpp-cpu':{available:true,version:'fixture CPU'}}};
const runtime='llama.cpp-cuda';
const model={id:'synthetic-model',format:'gguf',complete:true,weightBytes:4*GIB,shape:{architecture:'llama',layers:24,hiddenSize:2048,attentionHeads:16,kvHeads:4,keyHeadDim:128,valueHeadDim:128,contextLength:16384,vocabSize:32768}};
const help='--n-gpu-layers N\n--cache-type-k TYPE\n  allowed values: f32, f16, q8_0, q4_0\n--cache-type-v TYPE\n  allowed values: f16, q8_0, q4_0\n--flash-attn on|off|auto\n--batch-size N\n--ubatch-size N';
const plan=(options={})=>planConfigurations({model,hardware:hw,runtime,help,settings,...options});
test('native configuration research is bounded, exact, and refuses unadvertised cache options',()=>{
 const list=plan();
 assert.deepEqual(list.map(p=>p.id),['baseline','kv-q8','batch-256-128','flash-on','kv-q4','batch-512-256']);
 assert.ok(list.every(x=>x.eligible));
 assert.equal(list[1].launchConfig.cacheTypeK,'q8_0');assert.equal(list[1].launchConfig.cacheTypeV,'q8_0');
 assert.ok(list[1].fit.estimate.kvBytes<list[0].fit.estimate.kvBytes);
 assert.equal(list[2].launchConfig.microbatchSize,128);
 const limited=plan({settings:{...settings,maxResearchConfigs:3}});assert.equal(limited.length,3);
 assert.deepEqual(plan({help:help.replace('allowed values: f16, q8_0, q4_0','allowed values: f16')}).map(p=>p.id),['baseline','batch-256-128','flash-on','batch-512-256']);
 assert.deepEqual(plan({help:''}).map(p=>p.id),['baseline']);
 assert.deepEqual(plan({settings:{...settings,researchMode:'off'}}).map(p=>p.id),['baseline']);
 assert.deepEqual(plan({settings:{...settings,researchKnobs:'cache'}}).map(p=>p.id),['baseline','kv-q8','kv-q4']);
 assert.ok(plan({settings:{...settings,maxMemoryGiB:1}}).every(p=>!p.eligible));
});
test('scope separates launch knobs, runtime version, binary and fit; unchanged identity stable',()=>{
 const [base,other]=plan();
 const scope=c=>configurationScope('workload-scope',{binary:'llama-server',version:'fixture build',fitPolicy:'safe-fit',configuration:c});
 assert.notEqual(scope(base),scope(other));assert.equal(scope(base),scope({...base,label:'different label'}));
 assert.notEqual(scope(base),configurationScope('workload-scope',{binary:'alternative',version:'fixture build',fitPolicy:'safe-fit',configuration:base}));
});
test('exact completed variants and verified legacy baseline are skipped; failed variants not auto-retried',()=>{
 const sha='a'.repeat(64),baseScope='workload-scope',configurations=plan(),baseline=configurations[0];
 const legacyKey=researchArtifactKey(baseScope,sha),attempts={[legacyKey]:{status:'completed',archiveIds:['run-old']}};
 const store={get:id=>id==='run-old'?{kind:'agent',payload:{kind:'run',profileConfig:{runtimeKind:runtime,launchConfig:{...baseline.launchConfig,contextTokens:settings.contextTokens}}}}:null};
 const select=(extra={})=>selectConfiguration({configurations,baseScope,artifactSha:sha,settings,hardware:hw,runtime,attempts,store,...extra});
 const first=select();assert.equal(first.configuration.id,'kv-q8');
 attempts[first.key]={status:'completed'};
 const second=select();assert.equal(second.configuration.id,'batch-256-128');
 attempts[second.key]={status:'failed',reason:'memory safety breach'};
 assert.equal(select().configuration.id,'flash-on');
 const changed=select({settings:{...settings,binary:'other'}});
 assert.notEqual(changed.key,first.key);
});
test('quick and held-out comparisons use separate exact matching scopes',()=>{
 const attempts={a:{id:'a',status:'completed',scope:'w',benchmarkMode:'agent',strictSuccessRate:1,correctTasksPerMinute:2,heldout:{comparable:true,workloadId:'held-8',measured:8,strictSuccessRate:.75,correctTasksPerMinute:1}},
  b:{id:'b',status:'completed',scope:'cfg',workloadScope:'w',benchmarkMode:'agent',strictSuccessRate:.75,correctTasksPerMinute:8,heldout:{comparable:true,workloadId:'held-8',measured:8,strictSuccessRate:1,correctTasksPerMinute:1}},
  c:{id:'c',status:'completed',scope:'another',workloadScope:'w',benchmarkMode:'agent',strictSuccessRate:.5,correctTasksPerMinute:99,heldout:{comparable:true,workloadId:'held-12',measured:12,strictSuccessRate:1,correctTasksPerMinute:10}},
  d:{id:'d',status:'failed',workloadScope:'w',benchmarkMode:'agent',strictSuccessRate:1,correctTasksPerMinute:100}};
 assert.equal(bestResearchResult(attempts,'w','agent').id,'a');
 const groups=bestHeldoutResearchResult(attempts,'w');
 assert.equal(groups.find(g=>g.workloadId==='held-8').best.id,'b');
 assert.equal(groups.find(g=>g.workloadId==='held-12').candidates,1);
});
