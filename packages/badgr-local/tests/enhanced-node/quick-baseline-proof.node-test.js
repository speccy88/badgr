import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildCases,DEFAULT_BUDGET} from '../../src/enhanced/fixtures/suites.js';
import {hardwareProfile} from '../../src/enhanced/coverage-resume.js';
import {stableHash} from '../../src/enhanced/store.js';
import {buildQuickProof,finalizeQuickProof,planPracticalFollowup} from '../../src/enhanced/quick-baseline-proof.js';
const x='a'.repeat(64),revision='b'.repeat(40),runtime='llama.cpp-cpu',now=Date.parse('2030-01-01T00:00:00Z');
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hardware={source:'detected',platform:'linux',release:'test',architecture:'x64',cpu:{model:'synthetic',logicalCores:2},memory:{totalBytes:8000,unified:false},gpus:[],runtimes:{[runtime]:{version:'test'}}};
const launchConfig={contextTokens:4096,gpuLayers:0},budget={...DEFAULT_BUDGET,context:4096,maxTokens:256,timeoutMs:1000},seed=42;
const cases=buildCases('quick',seed),files=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:x,gitBlob:revision}];
const sourceProof={protocol:'verified-git-closure-v1',commit:revision,files,closureDigest:stableHash(files)};
function setup(){
 const common={scheduled:true,scheduleRunId:'life-key',automationIdentity:'run-key',artifactId:'sha256:'+x};
 const sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+x,memoryMiB:256,cpus:1,maxPids:64};
 const execution={artifactSha256:x,revision,instance:x,engine:{executable:x,version:'test',libraries:[]},hardware:hardwareProfile(hardware,runtime),launchConfig,actualConfig:launchConfig,args:['--ctx-size','4096'],runnerHashes:{'agent.js':x},sandbox,budget,adapter:{kind:runtime,model:'synthetic',framework:'reference',frameworkVersion:null},residency:'cpu',runnerSourceProof:sourceProof,quickRawHashes:Object.fromEntries(cases.map(c=>[c.id,sha(c)]))};
 const trialRows=cases.map((c,i)=>({id:'t'+i,kind:'agent',payload:{...common,kind:'trial',runId:'quick-run',level:'quick',trial:{id:c.id,version:c.version,seed:c.seed,category:c.category,mode:c.mode,adapter:runtime,model:'synthetic',framework:'reference',frameworkVersion:null,budget,caseHash:sha(c),status:'completed',strictSuccess:true,elapsedSeconds:3,isolation:c.mode==='agent'?sandbox:null}}}));
 const run={id:'q',kind:'agent',payload:{...common,kind:'run',level:'quick',runId:'quick-run',framework:'reference',frameworkVersion:null,requestedCases:4,completedCases:4,caseIds:cases.map(c=>c.id),profileConfig:{runtimeKind:runtime,launchConfig,budget,seed},summary:{attempted:4,measured:4,timeouts:0,disabled:0,cancelled:0,infrastructureFailures:0,strictSuccesses:4,strictSuccessRate:1,elapsedSeconds:12,correctTasksPerMinute:20}}};
 const proofRow={id:'proof',kind:'plan',payload:{...common,...buildQuickProof({execution,run,trialRows})}};
 const lifecycle={id:'life',kind:'plan',payload:{...common,kind:'scheduled-result',completed:true,reportIds:['q','proof'],hardware,engineEvidence:{version:'test'},memorySafety:{kind:runtime,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:200,peakRssBytes:200,processSamples:4,minHostAvailableBytes:6000,hostReserveBytes:1000,ceilingBytes:1000,sampleIntervalMs:200,sampleTimeoutMs:1400,residency:'cpu'}}};
 const records=[run,...trialRows,proofRow,lifecycle],store={get:id=>records.find(r=>r.id===id),list:()=>records.filter(r=>r.kind==='agent'),listScheduledAutomation:()=>[]};
 const finalization={id:'final',kind:'plan',payload:{...common,...finalizeQuickProof({proofRow,lifecycle,sourceProof,store})}};
 const candidate={sha256:x,variant:{revision},installed:false,fit:{allowed:true}},owned={sha256:x,file:'/fictional/model'};
 let n=0;
 const args={finalization,store,candidate,owned,retainedUntil:now+600000,sourceProof,hardware,runtime,launchConfig,cap:6,remainingMs:120000,now,verifyOwned:async()=>{n++;return true}};
 return{args,execution,run,trialRows,proofRow,lifecycle,records,finalization,checks:()=>n};
}
test('exact original quick proof, final guard, source and retained ownership select a bounded case plan only',async()=>{
 const f=setup(),p=await planPracticalFollowup(f.args);assert(p);assert.equal(p.caseIds.length,6);assert(p.requiresPostLoadProof);assert.equal(p.budget.maxTokens,768);assert.equal(f.checks(),1);
 assert.equal(p.identity,(await planPracticalFollowup(f.args)).identity);assert.equal(p.budgetMs,120000);
});
test('rejects old records missing hashes, changed trial, changed guard and source; no guessed eligibility',async()=>{
 for(const change of [f=>delete f.trialRows[0].payload.trial.caseHash,f=>f.trialRows[1].payload.trial.strictSuccess=false,f=>f.lifecycle.payload.memorySafety.cleanup.confirmed=false,f=>f.lifecycle.payload.memorySafety.swapoutDelta=1,f=>f.args.sourceProof={...sourceProof,commit:'c'.repeat(40)},f=>f.args.candidate.variant.revision='c'.repeat(40),f=>f.args.launchConfig={...launchConfig,gpuLayers:1},f=>f.args.hardware={...hardware,release:'new'},f=>f.args.finalization=null,f=>f.args.owned.deletedAt='done']){
  const f=setup();change(f);assert.equal(await planPracticalFollowup(f.args),null);assert.equal(f.checks(),0);
 }
});
test('no forced acquisition, no repeat even with uncertain profile or prior aborted jobs, no expiry extension',async()=>{
 for(const change of [f=>f.args.retainedUntil=now+1000,f=>f.args.remainingMs=1000,f=>f.args.candidate.installed=true,f=>f.args.candidate.fit.allowed=false,f=>f.args.store.listScheduledAutomation=()=>[{id:'aborted'}],f=>f.records.push({kind:'agent',payload:{artifactId:'sha256:'+x,level:'practical-heldout-v2'}}),f=>f.args.store.list=()=>Array(10000).fill({})]){
  const f=setup();change(f);assert.equal(await planPracticalFollowup(f.args),null);assert.equal(f.checks(),0);
 }
});
test('post-load evidence must match actual executable, args, runtime configuration, sandbox and guard settings',async()=>{
 const {matchesPracticalFollowupExecution}=await import('../../src/enhanced/quick-baseline-proof.js');
 const f=setup(),p=await planPracticalFollowup(f.args);
 assert(matchesPracticalFollowupExecution(p,{executionProof:f.execution,guardSettings:p.guardSettings}));
 for(const e of [{...f.execution,engine:{...f.execution.engine,executable:'c'.repeat(64)}},{...f.execution,args:['--ctx-size','8192']},{...f.execution,actualConfig:{...f.execution.actualConfig,cacheTypeK:'q8_0'}},{...f.execution,sandbox:{...f.execution.sandbox,imageId:'sha256:'+'c'.repeat(64)}}]){
  assert(!matchesPracticalFollowupExecution(p,{executionProof:e,guardSettings:p.guardSettings}));
 }
 assert(!matchesPracticalFollowupExecution(p,{executionProof:f.execution,guardSettings:{...p.guardSettings,ceilingBytes:999}}));
});
