// Runtime workflow integration: synthetic protocol fixture, not model measurements.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {openStore} from '../../src/enhanced/store.js';
import {createBackend} from '../../src/enhanced/runtime.js';
import {runScheduledWorkflow,verifiedManagedAdapterKind} from '../../src/enhanced/scheduled-workflow.js';
const binary=fileURLToPath(new URL('./fixture-server.mjs',import.meta.url));
const content=Buffer.from('GGUF synthetic protocol fixture; no real model');
const sha256=createHash('sha256').update(content).digest('hex');
async function fixture(){
 const dir=await fs.mkdtemp(path.join(tmpdir(),'badgr-workflow-test-'));
 const root=path.join(dir,'model-root');await fs.mkdir(root);
 const modelPath=path.join(root,'fixture.gguf');await fs.writeFile(modelPath,content);
 const home=path.join(dir,'private');const store=await openStore(home);
 const config={enabled:true,stabilization:{stableMs:1000,maxWaitMs:4000,intervalMs:200},sandboxImage:'test-only-not-real-sandbox',modelRoots:[root],candidates:[{id:'fixture',modelPath,modelName:'fixture',sha256,backend:{kind:'llama.cpp-cpu',binary,config:{gpuLayers:0}}}],limits:{maxCandidates:1,maxRuntimeMs:60000,maxJobMs:50000},benchmark:{maxTokens:16,requestTimeoutMs:3000,taskTimeoutMs:5000}};
 return {dir,root,home,store,config};
}
const clean=async f=>{f.store.close();await fs.rm(f.dir,{recursive:true,force:true})};
const safePreflight=async()=>({allowed:true,hardware:{source:'TEST ONLY'}}),safeThermal=async()=>true;
// Explicit synthetic telemetry for protocol fixtures only; real workflow defaults to native watchdog.
const safeMemory=async({pid,platform})=>({hostAvailableBytes:32*2**30,swapouts:100,...(platform==='darwin'?{pressureFreePercent:60,pageouts:50,...(pid?{physicalFootprintBytes:2**20,peakPhysicalFootprintBytes:2**20}:{physicalProbeVerified:true})}:pid?{rssBytes:2**20,peakRssBytes:2**20,swapBytes:0}:{})});
const sandboxFactory=()=>({verify:async()=>({verified:true,adapter:'test-double-not-real-isolation'}),async createWorkspace(fixtures){
 const p=await fs.mkdtemp(path.join(tmpdir(),'badgr-workflow-fake-sandbox-'));
 for(const [name,value] of Object.entries(fixtures)){const f=path.join(p,name);await fs.mkdir(path.dirname(f),{recursive:true});await fs.writeFile(f,value)}
 return p;
 },execute:async()=>{throw Error('test fixture must not execute model tools')},cleanup:async p=>fs.rm(p,{recursive:true,force:true})});
test('scheduled workflow preview never touches model or launch and prevents unauthorized backend kinds',async()=>{
 const f=await fixture();try{
  await fs.unlink(f.config.candidates[0].modelPath);
  const res=await runScheduledWorkflow({config:f.config,home:f.home,store:f.store,dryRun:true,backendFactory:()=>{throw Error('must not launch')},preflight:()=>{throw Error('must not inspect')}});
  assert.equal(res.executed,0);assert.equal(res.dryRun,true);assert.equal(res.decisions[0].action,'benchmark-local');
  await assert.rejects(fs.stat(path.join(f.home,'schedule')),/ENOENT/);
  const bad={...f.config,candidates:[{...f.config.candidates[0],backend:{kind:'ollama'}}]};
  await assert.rejects(runScheduledWorkflow({config:bad,home:f.home,dryRun:true}),/owned llama.cpp/);
  await assert.rejects(runScheduledWorkflow({config:{...f.config,enabled:false},home:f.home,store:f.store,dryRun:false}),/enabled=true/);
 }finally{await clean(f)}
});
test('owned private process + actual runtime protocol + actual evaluator + SQLite persistence, no promotion on poor test answers', {skip:process.platform==='win32'}, async()=>{
 const f=await fixture();let owned;
 const factory=opts=>(owned=createBackend(opts));
 try{
  const r=await runScheduledWorkflow({config:{...f.config,promotion:{enabled:true,minRemainingMs:1000}},home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory:factory});
  assert.equal(r.executed,1);assert.equal(r.results[0].status,'completed');
  assert.equal(owned.child,null);
  const all=f.store.list({limit:100});
  assert.equal(all.filter(x=>x.kind==='performance'&&x.payload.kind==='trial').length,3);
  assert.equal(all.filter(x=>x.kind==='agent'&&x.payload.kind==='trial').length,4);
  assert.ok(all.filter(x=>x.kind==='agent'&&x.payload.kind==='trial').every(x=>x.payload.trial.adapter==='llama.cpp-cpu'));
  assert.equal(all.filter(x=>x.kind==='agent'&&x.payload.kind==='run').length,1);
  assert.equal(all.find(x=>x.payload.kind==='scheduled-promotion').payload.promotion,'quick-screening-threshold-not-met');
  assert.ok(all.every(x=>x.payload.artifactId==='sha256:'+sha256));
  const again=await runScheduledWorkflow({config:{...f.config,promotion:{enabled:true,minRemainingMs:1000}},home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory:()=>{throw Error('must not duplicate benchmark')}});
  assert.equal(again.executed,0);
 }finally{await owned?.unload();await clean(f)}
});
test('matched screening promotion uses distinct held-out IDs and bounded standard case count',async()=>{
 const f=await fixture();let stageCalls=[],ownedLoads=0,ownedUnloads=0;
 const backendFactory=()=>{const b={model:'fixture',kind:'fixture',child:null,load:async()=>{ownedLoads++;b.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected fixture termination')}};return {managed:true}},unload:async()=>{ownedUnloads++;b.child=null;return {ok:true}},generate:async()=>{throw Error('mock suite uses deterministic answers')}};return b};
 const perf=async()=>({summary:{infrastructureFailures:0},trials:[]});
 const suite=async({level,cases,onResult})=>{stageCalls.push({level,cases});const results=cases.map(c=>({id:c.id,strictSuccess:true,status:'completed'}));for(const x of results)await onResult(x);return {results,summary:{measured:results.length,strictSuccessRate:1,correctTasksPerMinute:20,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}}};
 try{
  const r=await runScheduledWorkflow({config:{...f.config,promotion:{enabled:true,maxStandardCases:3,minRemainingMs:1000}},home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory,perf,suite});
  assert.equal(r.results[0].status,'completed');assert.equal(ownedLoads,1);assert.equal(ownedUnloads,1);
  assert.deepEqual(stageCalls.map(x=>[x.level,x.cases.length]),[['quick',4],['standard-heldout-screening',3]]);
  const ids=new Set(stageCalls[0].cases.map(x=>x.id));assert.ok(stageCalls[1].cases.every(x=>!ids.has(x.id)));
  assert.equal(f.store.list().find(x=>x.payload.kind==='scheduled-promotion').payload.promotion,'completed');
 }finally{await clean(f)}
});
test('bad checksum and guard denial prevent runtime launch; download opt-in explicitly rejected',async()=>{
 const f=await fixture();const backendFactory=()=>{throw Error('must not launch backend')};
 try{
  const guard=await runScheduledWorkflow({config:f.config,home:f.home,store:f.store,dryRun:false,preflight:async()=>({allowed:false,reason:'GPU busy'}),thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory});
  assert.equal(guard.executed,0);assert.equal(guard.guardStops[0].reason,'GPU busy');
  await fs.appendFile(f.config.candidates[0].modelPath,'changed bytes');
  const verification=await runScheduledWorkflow({config:f.config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory});
  assert.equal(verification.results[0].status,'failed');
  assert.match(f.store.list().find(x=>x.payload.kind==='scheduled-result').payload.failure,/SHA/);
  await assert.rejects(runScheduledWorkflow({config:{...f.config,allowDownloads:true},home:f.home,store:f.store,dryRun:false}),/download is not implemented/);
 }finally{await clean(f)}
});
test('dry-run preserves plan-only compatibility',async()=>{
 const f=await fixture();try{
  const output=await runScheduledWorkflow({config:{plan:{schema:1,source:'planned-not-executed',decisions:[{id:'public-model',decision:'download-review'}]},profile:{id:'v1'}},home:f.home,dryRun:true});
  assert.equal(output.dryRun,true);assert.equal(output.executed,0);assert.equal(output.decisions[0].action,'skip');
 }finally{await clean(f)}
});

test('inference-only workflow owns process and archives observed speed without calling agent sandbox or scoring quality',{skip:process.platform==='win32'},async()=>{
 const f=await fixture();let owned;
 try{
  const config={...f.config,benchmarkMode:'inference',sandboxImage:undefined};
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,backendFactory:opts=>(owned=createBackend(opts)),sandboxFactory:()=>{throw Error('must not create sandbox')},suite:()=>{throw Error('must not run agent suite')}});
  assert.equal(r.results[0].status,'completed');assert.equal(owned.child,null);
  const row=f.store.list({kind:'performance'}).find(r=>r.payload.kind==='run');
  assert.equal(row.payload.benchmarkMode,'inference');assert.equal(row.payload.qualityEvaluated,false);assert.equal(row.payload.summary.completed,3);assert.equal(row.payload.comparable,false);
  assert.equal(f.store.list({kind:'agent'}).length,0);
 }finally{await owned?.unload();await clean(f);}
});
test('load-time memory breach kills owned child and archives high water and cleanup proof',async()=>{
 const f=await fixture();let owned;
 const backendFactory=opts=>{
  const b={child:null,model:'fixture',kind:'llama.cpp',async load(_m,_cfg,{signal}){
   b.child={pid:777,exitCode:null,signalCode:null,kills:[],kill(sig){this.kills.push(sig);this.signalCode=sig;return true}};
   b.lastChild=b.child;opts.onChildSpawn(b.child);
   await new Promise((resolve,reject)=>{if(signal.aborted)reject(Error('load cancelled'));else signal.addEventListener('abort',()=>reject(Error('load cancelled')),{once:true})});
   return {managed:true};
  },async unload(){b.child=null;return {ok:true}}};owned=b;return b;
 };
 const memorySample=async p=>({...await safeMemory(p),...(p.pid?(p.platform==='darwin'?{physicalFootprintBytes:9*2**30,peakPhysicalFootprintBytes:9*2**30}:{peakRssBytes:9*2**30}):{})});
 try{
  const r=await runScheduledWorkflow({config:f.config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,sandboxFactory,backendFactory,memorySample,perf:()=>{throw Error('must not run inference')}});
  assert.equal(r.results[0].status,'failed');assert.ok(r.results[0].resultId);
  const result=f.store.get(r.results[0].resultId).payload;
  assert.equal(result.completed,false);assert.equal(result.memorySafety.breach.code,'memory_ceiling');assert.equal(result.memorySafety.devicePeakBytes,9*2**30);
  assert.equal(result.memorySafety.cleanup.confirmed,true);assert.deepEqual(owned.lastChild.kills,['SIGKILL']);assert.equal(owned.child,null);
  assert.ok(r.guardStops.some(x=>x.memorySafety));
 }finally{await clean(f)}
});
test('final memory sample overrides earlier completed inference, never advertises a successful run',async()=>{
 const f=await fixture();let finishedPerf=false,owned;
 const backendFactory=opts=>{
  const b={child:null,model:'fixture',kind:'fixture',async load(){
    b.child={pid:778,exitCode:null,signalCode:null,kill(sig){this.signalCode=sig;return true}};
    opts.onChildSpawn(b.child);return {managed:true};
  },unload:async()=>{b.child=null;return {ok:true}}};owned=b;return b;
 };
 const memorySample=async p=>({...await safeMemory(p),...(p.pid&&finishedPerf?(p.platform==='darwin'?{physicalFootprintBytes:9*2**30,peakPhysicalFootprintBytes:9*2**30}:{peakRssBytes:9*2**30}):{})});
 const perf=async()=>{finishedPerf=true;return {summary:{completed:3,infrastructureFailures:0},trials:[]}};
 try{
  const r=await runScheduledWorkflow({config:{...f.config,benchmarkMode:'inference',sandboxImage:undefined},home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,backendFactory,memorySample,perf});
  assert.equal(r.results[0].status,'failed');const result=f.store.get(r.results[0].resultId).payload;
  assert.equal(result.completed,false);assert.equal(result.memorySafety.breach.code,'memory_ceiling');
  assert.equal(result.memorySafety.cleanup.confirmed,true);assert.equal(owned.child,null);
 }finally{await clean(f)}
});
test('optional synthetic judge runs only after strong quick results, under watchdog, with separate unscored failure evidence',async()=>{
 const f=await fixture();let calls=0,loaded=false;
 const backendFactory=()=>{const b={model:'fixture',kind:'fixture',child:null,load:async()=>{loaded=true;b.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected fixture termination')}};return {managed:true}},unload:async()=>{loaded=false;b.child=null;return{ok:true}}};return b};
 const perf=async()=>({summary:{infrastructureFailures:0},trials:[]});
 const suite=async({cases})=>({results:cases.map(c=>({id:c.id,status:'completed',strictSuccess:true})),summary:{measured:cases.length,strictSuccessRate:1,correctTasksPerMinute:20,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}});
 try{
  const config={...f.config,limits:{...f.config.limits,maxRuntimeMs:140000,maxJobMs:130000},aiJudge:{enabled:true,model:'gpt-6.3-astra',cases:1}};
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory,perf,suite,generateJudgeAnswer:async(o)=>{assert.equal(loaded,true);assert.ok(o.signal);assert.equal(o.timeoutMs,45000);return{status:'completed',answer:'synthetic-only'};},judge:async(_answer,o)=>{calls++;assert.equal(loaded,true);assert.equal(o.allowSyntheticUpload,true);assert.equal(o.judgeModel,'gpt-6.3-astra');return {status:'unscored',reason:'judge_unavailable'};}});
  assert.equal(r.results[0].status,'completed');assert.equal(calls,1);assert.equal(loaded,false);
  const j=f.store.list().find(x=>x.payload.kind==='scheduled-ai-judge');assert.equal(j.payload.supplementary,true);assert.equal(j.payload.records[0].status,'unscored');assert.ok(!JSON.stringify(j).includes('synthetic-only'));
 }finally{await clean(f)}
});
test('persistent post-checksum swap pressure defers before any owned child is launched and archives the categorical reason',async()=>{
 const f=await fixture();let samples=0,launches=0;
 try{
  const config={...f.config,stabilization:{stableMs:1000,maxWaitMs:1500,intervalMs:100}};
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:async p=>({...await safeMemory(p),swapouts:++samples}),sandboxFactory,backendFactory:()=>{launches++;throw Error('must not launch')}});
  assert.equal(launches,0);assert.equal(r.results[0].status,'failed');
  const row=f.store.get(r.results[0].resultId).payload;
  assert.equal(row.stage,'memory-stabilization');assert.equal(row.resourceDeferral.runtimeStarted,false);assert.equal(row.resourceDeferral.category,'prelaunch-resource-stabilization');
  assert.equal(row.stabilization.status,'deferred');assert.ok(row.stabilization.swapCounterChanges>0);assert.equal(row.reportIds.length,0);assert.equal(row.memorySafety,null);
  assert.ok(await fs.stat(f.config.candidates[0].modelPath));
 }finally{await clean(f);}
});
test('sampling study executes two seeded matched quick workloads through owned runtime, archives separately and propagates exact sampling knobs',{skip:process.platform==='win32'},async()=>{
 const f=await fixture();let owned,requests=[];
 try{
  const config={...f.config,benchmark:{...f.config.benchmark,contextTokens:4096,sampling:{temperature:.7,topP:.8,topK:40},study:{kind:'sampling',identity:'a'.repeat(64),workload:'sampling-quick-repeat-v1',contextStudy:null,seeds:[42,100045]}}};
  const factory=opts=>{owned=createBackend(opts);const generate=owned.generate.bind(owned);owned.generate=req=>{requests.push({temperature:req.temperature,top_p:req.top_p,top_k:req.top_k,seed:req.seed});return generate(req)};return owned};
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory:factory});
  assert.equal(r.results[0].status,'completed');assert.equal(owned.child,null);assert.ok(requests.length>=8);assert.ok(requests.every(x=>x.temperature===.7&&x.top_p===.8&&x.top_k===40));
  assert.ok(new Set(requests.map(x=>x.seed)).size>1);
  const study=f.store.list({kind:'plan'}).find(r=>r.payload.kind==='scheduled-study').payload;
  assert.equal(study.matched,true);assert.equal(study.repetitions,2);assert.equal(study.report.summary.measured,8);assert.equal(study.report.pairedCases.length,8);assert.equal(new Set(study.report.pairedCases.map(x=>x.repeatSeed+':'+x.caseId)).size,8);assert.equal(f.store.list({kind:'agent'}).length,0);
 }finally{await owned?.unload();await clean(f);}
});
test('context study uses loaded owned backend, guard signal, explicit finite duration, and does not claim completion without verified token evidence',{skip:process.platform==='win32'},async()=>{
 const f=await fixture();let owned;
 try{
  const config={...f.config,benchmarkMode:'inference',sandboxImage:undefined,benchmark:{...f.config.benchmark,contextTokens:4096,study:{kind:'context',identity:'b'.repeat(64),workload:'long-context-retrieval-v1',contextStudy:{protocol:'long-context-retrieval-v1',targetContextTokens:4096,promptTargetFraction:.7,cases:2,seed:42},seeds:[42]}}};
  let called=false;
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,backendFactory:opts=>(owned=createBackend(opts)),contextRunner:async({backend,contextStudy,signal,maxStudyMs})=>{called=true;assert.equal(backend,owned);assert.ok(backend.child);assert.ok(signal&&!signal.aborted);assert.ok(maxStudyMs>=1000&&maxStudyMs<=50000);assert.equal(contextStudy.targetContextTokens,4096);return {completed:false,contextEvidence:{verified:false},status:'unsupported'};}});
  assert.ok(called);assert.equal(r.results[0].status,'failed');assert.equal(owned.child,null);
  const report=f.store.list({kind:'plan'}).find(r=>r.payload.kind==='scheduled-study').payload;
  assert.equal(report.matched,false);assert.equal(report.report.contextEvidence.verified,false);
 }finally{await owned?.unload();await clean(f);}
});

test('context study rejects forged complete summary without exact case evidence under the owned guard',{skip:process.platform==='win32'},async()=>{
 const f=await fixture();let owned;
 try{
  const config={...f.config,benchmarkMode:'inference',sandboxImage:undefined,benchmark:{...f.config.benchmark,contextTokens:4096,study:{kind:'context',identity:'b'.repeat(64),workload:'long-context-retrieval-v1',contextStudy:{protocol:'long-context-retrieval-v1',targetContextTokens:4096,promptTargetFraction:.7,cases:2,seed:42},seeds:[42]}}};
  let called=false;
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,backendFactory:opts=>(owned=createBackend(opts)),contextRunner:async({backend,contextStudy,signal,maxStudyMs})=>{called=true;assert.equal(backend,owned);assert.ok(backend.child);assert.ok(signal&&!signal.aborted);assert.ok(maxStudyMs>=1000&&maxStudyMs<=50000);assert.equal(contextStudy.targetContextTokens,4096);return {protocol:'long-context-retrieval-v1',completed:true,contextEvidence:{verified:true,contextTokens:4096},correctRate:1,validatedThreshold:{actualPromptTokenRange:{min:999999}},results:[]};}});
  assert.ok(called);assert.equal(r.results[0].status,'failed');assert.equal(owned.child,null);
  const report=f.store.list({kind:'plan'}).find(r=>r.payload.kind==='scheduled-study').payload;
  assert.equal(report.matched,false);assert.equal(report.strictSuccessRate,null);assert.equal(report.report.contextEvidence.verified,true); // raw report retained, not admitted
  const malformed={...config,benchmark:{...config.benchmark,study:{...config.benchmark.study,contextStudy:{...config.benchmark.study.contextStudy,promptTargetFractions:[.7]}}}};await assert.rejects(runScheduledWorkflow({config:malformed,home:f.home,store:f.store,dryRun:true}),/Invalid bounded context study/);
 }finally{await owned?.unload();await clean(f);}
});

test('opt-in domain promotion is balanced, archived separately and never changes quick baseline',async()=>{
 const f=await fixture();let calls=[];
 const factory=()=>{const b={model:'fixture',kind:'fixture',child:null,load:async()=>{b.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected fixture termination')}};return {managed:true}},unload:async()=>{b.child=null;return {ok:true}},generate:async()=>{throw Error('mock suite')}};return b};
 const perf=async()=>({summary:{infrastructureFailures:0},trials:[]});
 const suite=async({level,cases,onResult,budget})=>{
  calls.push({level,cases,budget});
  const results=cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,fixtureHash:createHash('sha256').update(JSON.stringify(c.fixture??{})).digest('hex'),status:'completed',elapsedSeconds:1,strictSuccess:true,budget:{...c.budget,...budget},framework:'reference',adapter:'fixture',isolation:c.mode==='agent'?{verified:true,imageId:'mock-only'}:null}));
  for(const r of results)await onResult(r);
  return {level,results,summary:{measured:results.length,strictSuccessRate:1,correctTasksPerMinute:60,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}};
 };
 try{
  const config={...f.config,limits:{...f.config.limits,maxRuntimeMs:600000,maxJobMs:500000},domainStudy:{enabled:true,maxCases:9,maxDurationMs:300000}};
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory:factory,perf,suite});
  assert.equal(r.results[0].status,'completed');assert.deepEqual(calls.map(x=>[x.level,x.cases.length]),[['quick',4],['domain-scorecard-v1',9]]);
  assert.equal(new Set(calls[1].cases.map(x=>x.category)).size,9);
  assert.equal(calls[0].budget.maxTokens,16);assert.equal(calls[1].budget.maxTokens,768);
  const rows=f.store.list({kind:'agent'}).filter(x=>x.payload.kind==='run');
  const quick=rows.find(x=>x.payload.level==='quick'),domain=rows.find(x=>x.payload.level==='domain-scorecard-v1');
  assert.equal(quick.payload.summary.measured,4);assert.equal(quick.payload.domainScorecard.scope,'legacy-partial');
  assert.equal(domain.payload.domainScorecard.rows.length,9);assert.equal(domain.payload.domainScorecard.rows.every(row=>row.status==='partial'&&row.measured===1),true);
  assert.equal(f.store.list().find(x=>x.payload.kind==='scheduled-domain-promotion').payload.domainPromotion,'partial');
 }finally{await clean(f)}
});

test('professional promotion is a separate balanced protocol, not a v1 domain run',async()=>{
 const f=await fixture();let calls=[];
 const factory=()=>{const b={model:'fixture',kind:'fixture',child:null,load:async()=>{b.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected fixture termination')}};return {managed:true}},unload:async()=>{b.child=null;return {ok:true}},generate:async()=>{throw Error('mock suite')}};return b};
 const perf=async()=>({summary:{infrastructureFailures:0},trials:[]});
 const suite=async({level,cases,onResult,budget})=>{
  calls.push({level,cases,budget});
  const results=cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,fixtureHash:createHash('sha256').update(JSON.stringify(c.fixture??{})).digest('hex'),...(c.priorMessages?{priorMessagesHash:createHash('sha256').update(JSON.stringify(c.priorMessages)).digest('hex')}:{}),status:'completed',elapsedSeconds:1,strictSuccess:true,budget:{...c.budget,...budget},framework:'reference',adapter:'fixture',isolation:c.mode==='agent'?{verified:true,imageId:'mock-only'}:null}));
  for(const r of results)await onResult(r);
  return {level,results,summary:{measured:results.length,strictSuccessRate:1,correctTasksPerMinute:60,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}};
 };
 try{
  const config={...f.config,limits:{...f.config.limits,maxRuntimeMs:600000,maxJobMs:500000},domainStudy:{enabled:true,tier:'professional',maxCases:8,maxDurationMs:300000}};
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory:factory,perf,suite});
  assert.equal(r.results[0].status,'completed');assert.deepEqual(calls.map(x=>[x.level,x.cases.length]),[['quick',4],['professional-work-v1',8]]);
  assert.equal(new Set(calls[1].cases.map(x=>x.category)).size,8);
  assert.equal(calls[0].budget.maxTokens,16);assert.equal(calls[1].budget.maxTokens,768);
  const rows=f.store.list({kind:'agent'}).filter(x=>x.payload.kind==='run');
  const quick=rows.find(x=>x.payload.level==='quick'),domain=rows.find(x=>x.payload.level==='professional-work-v1');
  assert.equal(quick.payload.summary.measured,4);assert.equal(quick.payload.domainScorecard.scope,'legacy-partial');
  assert.equal(domain.payload.professionalScorecard.rows.length,8);assert.equal(domain.payload.professionalScorecard.rows.every(row=>row.status==='partial'&&row.measured===1),true);
  assert.equal(f.store.list().find(x=>x.payload.kind==='scheduled-professional-promotion').payload.domainPromotion,'partial');
 }finally{await clean(f)}
});

test('exact coverage opt-in initial batch and explicit owned reuse skip performance/quick and only fill missing cases',async()=>{
 const f=await fixture(),calls=[];
 const {coverageManifest}=await import('../../src/enhanced/coverage-resume.js');
 const X='a'.repeat(64),isolation={verified:true,adapter:'rootless-podman',imageId:'sha256:'+X,memoryMiB:256,cpus:1,maxPids:64};
 const factory=()=>{const b={model:'fixture',kind:'fixture',child:null,load:async()=>{b.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected fixture termination')}};return {managed:true}},unload:async()=>{b.child=null;return {ok:true}},generate:async()=>{throw Error('mock suite')}};return b};
 const perf=async()=>{calls.push('performance');return {summary:{infrastructureFailures:0},trials:[]}};
 const coverageIdentity=async({protocol,candidate,budget,adapter})=>coverageManifest({protocol,artifactSha256:candidate.sha256,revision:'b'.repeat(40),instance:X,engine:{executable:X,version:'test-only',libraries:[]},hardware:{test:true},launchConfig:{contextTokens:budget.context},actualConfig:{contextTokens:budget.context},args:['-m','fixture'],sandbox:isolation,budget,adapter,runnerHashes:Object.fromEntries(['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'].map(k=>[k,X])),residency:'test'});
 const suite=async({level,cases,onResult,budget})=>{
  calls.push({level,ids:cases.map(c=>c.id)});
  const results=cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,fixtureHash:createHash('sha256').update(JSON.stringify(c.fixture??{})).digest('hex'),status:'completed',elapsedSeconds:1,strictSuccess:true,budget:{...c.budget,...budget},framework:'reference',frameworkVersion:null,model:'fixture',adapter:'fixture',isolation:c.mode==='agent'?isolation:null}));
  for(const r of results)await onResult?.(r);
  return {level,results,summary:{measured:results.length,strictSuccessRate:1,correctTasksPerMinute:60,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}};
 };
 try{
  const config={...f.config,limits:{...f.config.limits,maxRuntimeMs:600000,maxJobMs:500000},domainStudy:{enabled:true,resume:true,maxCases:9,maxDurationMs:300000}};
  const go=cfg=>runScheduledWorkflow({config:cfg,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory:factory,perf,suite,coverageIdentity});
  const first=await go(config);assert.equal(first.results[0].status,'completed');
  const second=await go({...config,profile:{id:'explicit-coverage-reuse'},coverageOnly:true});assert.equal(second.results[0].status,'completed');
  assert.equal(calls.filter(x=>x==='performance').length,1);
  assert.equal(calls.filter(x=>x.level==='quick').length,1);
  const cov=calls.filter(x=>x.level==='coverage-resume-v1');assert.equal(cov.length,2);assert.equal(new Set(cov.flatMap(x=>x.ids)).size,18);
  const batches=f.store.list({kind:'plan',payloadKind:'coverage-batch'});assert.equal(batches.length,2);assert.equal(Math.max(...batches.map(x=>x.payload.coverageReport.measured)),18);
 }finally{await clean(f)}
});

test('default preflight blocks actual EAGLE3 GGUF header before any backend or sandbox start',async()=>{
 const f=await fixture();
 try{
  const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;};
  const str=x=>{const b=Buffer.from(x);return Buffer.concat([u64(b.length),b]);};
  const draft=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(1),str('general.architecture'),u32(8),str('eagle3')]);
  const c=f.config.candidates[0];await fs.writeFile(c.modelPath,draft);c.sha256=createHash('sha256').update(draft).digest('hex');
  const result=await runScheduledWorkflow({config:f.config,home:f.home,store:f.store,dryRun:false,backendFactory:()=>{throw Error('must not launch')},sandboxFactory:()=>{throw Error('must not create sandbox')}});
  assert.equal(result.guardStops[0].category,'static-standalone-role-incompatible');
  assert.equal(result.guardStops[0].measured,false);assert.equal(result.guardStops[0].runtimeStarted,false);
  assert.equal(result.guardStops[0].modelRole.role,'speculative-draft');
  assert.equal(result.results.some(x=>x.status==='completed'),false);
 }finally{await clean(f);}
});
test('optional practical holdout is independent and exact, with guarded duplicate prevention',async()=>{
 const {practicalPlan}=await import('../../src/enhanced/practical-quality.js');
 const {practicalCaseHash}=await import('../../src/enhanced/fixtures/practical-holdout.js');
 const f=await fixture(),calls=[];
 const backendFactory=()=>{const b={model:'fixture',kind:'fixture',child:null,load:async()=>{b.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected fixture kill')}};return {managed:true}},unload:async()=>{b.child=null;return {ok:true}},generate:async()=>{throw Error('mock suite')}};return b};
 const suite=async({level,cases,budget,onResult})=>{calls.push(level);const results=cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,caseHash:practicalCaseHash(c),budget:{...c.budget,...budget},strictSuccess:true,status:'completed',elapsedSeconds:3,isolation:c.mode==='agent'?{verified:true,adapter:'test-double'}:null}));for(const r of results)await onResult(r);return {level,results,summary:{measured:results.length,attempted:results.length,strictSuccessRate:1,correctTasksPerMinute:20,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}}};
 try{
  const config={...f.config,limits:{...f.config.limits,maxJobMs:90000,maxRuntimeMs:100000},promotion:{enabled:true,protocol:'practical-heldout-v2',maxStandardCases:6,minRemainingMs:1000}};
  const args={config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory,perf:async()=>({summary:{infrastructureFailures:0},trials:[]}),suite};
  const r=await runScheduledWorkflow(args);
  assert.equal(r.results[0].status,'completed');
  assert.deepEqual(calls,['quick','practical-heldout-v2']);
  const h=f.store.list().find(x=>x.payload.kind==='run'&&x.payload.level==='practical-heldout-v2').payload;
  assert.deepEqual(h.caseIds,practicalPlan(6).map(c=>c.id));assert.equal(h.practicalScorecard.measured,6);assert.equal(h.practicalScorecard.strictSuccessRate,1);assert(h.practicalScorecard.complete);
  assert.equal((await runScheduledWorkflow(args)).executed,0);assert.equal(calls.length,2);
 }finally{await clean(f)}
});

test('post-checksum CUDA loading headroom archive is a no-child prelaunch deferral, not a measured watchdog failure',async()=>{
 const f=await fixture();let launched=0;
 try{
  const config={...f.config,benchmarkMode:'inference',sandboxImage:undefined,stabilization:{stableMs:1000,maxWaitMs:1500,intervalMs:100},candidates:[{...f.config.candidates[0],backend:{kind:'llama.cpp-cuda',binary,config:{gpuLayers:10000}}}]};
  const hostLoading={schema:1,applicable:true,allowed:false,requiredHostBytes:7_810_000_000,category:'prelaunch-host-loading-headroom',physicalImpossibilityProven:false,measured:false};
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:async()=>({allowed:false,deferable:true,reason:'Conservative loading headroom',hostLoading,hardware:{source:'synthetic'}}),thermal:safeThermal,memorySample:async()=>({hostAvailableBytes:5_720_000_000,swapouts:50,gpuFreeBytes:8*2**30,gpuTotalBytes:8*2**30,gpuGlobalUsedBytes:0,gpuProcessPresent:false,gpuProcessBytes:0}),backendFactory:()=>{launched++;throw Error('must not launch')}});
  assert.equal(launched,0);const life=f.store.get(r.results[0].resultId).payload;
  assert.equal(life.completed,false);assert.equal(life.stage,'memory-stabilization');assert.equal(life.memorySafety,null);assert.deepEqual(life.reportIds,[]);
  assert.equal(life.resourceDeferral.category,'prelaunch-host-loading-headroom');assert.equal(life.resourceDeferral.runtimeStarted,false);
  assert.equal(life.hostLoading.measured,false);assert.equal(life.stabilization.swapCounterChanges,0);
 }finally{await clean(f);}
});
test('opt-in ordinary quick capture and exclusive reserved practical follow-up do not repeat quick/performance',async()=>{
 const {hardwareProfile}=await import('../../src/enhanced/coverage-resume.js');
 const {buildCases,DEFAULT_BUDGET}=await import('../../src/enhanced/fixtures/suites.js');
 const {stableHash,acquireLock,atomicPrivateJson}=await import('../../src/enhanced/store.js');
 const {planPracticalFollowup}=await import('../../src/enhanced/quick-baseline-proof.js');
 const {reservePracticalFollowup,settlePracticalFollowup}=await import('../../src/enhanced/practical-followup-dispatch.js');
 const X='a'.repeat(64),REV='b'.repeat(40),runtime='llama.cpp-cpu';
 const files=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:X,gitBlob:REV}],sourceProof={protocol:'verified-git-closure-v1',commit:REV,files,closureDigest:stableHash(files)};
 const hardware={source:'detected',platform:'linux',release:'fixture',architecture:'x64',cpu:{model:'synthetic',logicalCores:2},memory:{totalBytes:16*2**30,unified:false},gpus:[],runtimes:{[runtime]:{version:'fixture'}}};
 const sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+X,memoryMiB:256,cpus:1,maxPids:64};
 const f=await fixture(),calls=[];
 const backendFactory=()=>{const b={model:'fixture',kind:runtime,child:null,load:async()=>{calls.push('load');b.child={pid:123};return {managed:true,engine:{version:'fixture'}}},unload:async()=>{calls.push('unload');b.child=null;return {ok:true}},generate:async()=>{throw Error('mock suite')}};return b};
 const memoryWatchdogFactory=({signal})=>({signal,arm:async()=>true,childStarted(){},verifyLoaded:async()=>true,reason:()=>null,close:async()=>{},report:cleanup=>({kind:runtime,breach:null,cleanup,killRequested:false,swapoutDelta:0,devicePeakBytes:2**20,peakRssBytes:2**20,processSamples:5,minHostAvailableBytes:8*2**30,hostReserveBytes:2*2**30,ceilingBytes:8*2**30,sampleIntervalMs:200,sampleTimeoutMs:1400,residency:'cpu'})});
 const hash=c=>createHash('sha256').update(JSON.stringify(c)).digest('hex');
 const suite=async({level,cases,budget,onResult})=>{calls.push(level);const results=cases.map(c=>({id:c.id,version:c.version,seed:c.seed,category:c.category,mode:c.mode,budget:{...DEFAULT_BUDGET,...c.budget,...budget},caseHash:hash(c),strictSuccess:true,status:'completed',elapsedSeconds:3,isolation:c.mode==='agent'?sandbox:null,adapter:runtime,model:'fixture',framework:'reference',frameworkVersion:null}));for(const r of results)await onResult(r);return {level,framework:'reference',frameworkVersion:null,results,summary:{measured:results.length,attempted:results.length,strictSuccesses:results.length,strictSuccessRate:1,elapsedSeconds:3*results.length,correctTasksPerMinute:20,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}}};
 try{
  const managed=path.join(f.home,'managed-models');await fs.mkdir(managed);const modelPath=path.join(managed,'fixture.gguf');await fs.copyFile(f.config.candidates[0].modelPath,modelPath);
  const config={...f.config,automationIdentity:'baseline',modelRoots:[managed],captureQuickBaselineProof:true,candidates:[{...f.config.candidates[0],modelPath,revision:REV}]};
  const deps={home:f.home,store:f.store,dryRun:false,preflight:async()=>({allowed:true,hardware}),thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory,memoryWatchdogFactory,perf:async()=>({summary:{infrastructureFailures:0},trials:[]}),suite,
   quickExecutionProof:async({seed,budget,launchConfig})=>({artifactSha256:sha256,revision:REV,instance:X,engine:{executable:X,version:'fixture',libraries:[]},hardware:hardwareProfile(hardware,runtime),launchConfig,actualConfig:{...launchConfig,contextTokens:budget.context},args:['--ctx-size',String(budget.context)],runnerHashes:{'agent.js':X},sandbox,budget:{...DEFAULT_BUDGET,...budget},adapter:{kind:runtime,model:'fixture',framework:'reference',frameworkVersion:null},residency:'cpu',runnerSourceProof:sourceProof,quickRawHashes:Object.fromEntries(buildCases('quick',seed).map(c=>[c.id,hash(c)]))}),
   quickSourceProof:async()=>sourceProof};
  const r=await runScheduledWorkflow({config,...deps});
  assert.equal(r.results[0].status,'completed');
  const rows=f.store.list(),proof=rows.find(x=>x.payload.kind==='quick-baseline-proof'),final=rows.find(x=>x.payload.kind==='quick-baseline-finalization');
  assert(proof);assert(final);assert.equal(final.payload.proofId,proof.id);assert.equal(proof.payload.trials.length,4);assert.deepEqual(calls,['load','quick','unload']);
  const now=Date.now(),candidate={sha256,variant:{revision:REV},installed:false,fit:{allowed:true}},owned={sha256,file:modelPath},state={schema:1,attempts:{},owned:{[sha256]:owned}};
  const plan=await planPracticalFollowup({finalization:final,store:f.store,candidate,owned,retainedUntil:true,sourceProof,hardware,runtime,launchConfig:proof.payload.execution.launchConfig,cap:6,remainingMs:180000,now,verifyOwned:async()=>true});assert(plan);
  const release=acquireLock(f.home);
  try{
   const reservation=reservePracticalFollowup(state,{plan,retainedUntil:true,deadline:now+180000},{now});
   atomicPrivateJson(path.join(f.home,'automation-state.json'),state);
   const followup={...config,captureQuickBaselineProof:false,automationIdentity:plan.identity,practicalFollowup:plan.identity,profile:{id:'practical-test'},candidates:[{...config.candidates[0],backend:{...config.candidates[0].backend,config:proof.payload.execution.launchConfig}}],limits:{maxCandidates:1,maxRuntimeMs:150000,maxJobMs:150000}};
   // This injected fixture's prelaunch and post-load checks use real archive
   // records, exact guard evidence and current-process private lock.
   const next=await runScheduledWorkflow({config:followup,...deps});
   assert.equal(next.results[0].status,'completed');
   const life=f.store.get(next.results[0].resultId);
   assert.equal(settlePracticalFollowup(state,reservation.identity,{store:f.store,executed:1,lifecycle:life}).measured,6);
   assert.deepEqual(calls,['load','quick','unload','load','practical-heldout-v2','unload']);
   assert.equal(f.store.list({kind:'performance'}).filter(x=>x.payload.kind==='run').length,1);
   assert.equal(await planPracticalFollowup({finalization:final,store:f.store,candidate,owned,retainedUntil:true,sourceProof,hardware,runtime,launchConfig:proof.payload.execution.launchConfig,cap:6,remainingMs:180000,now:Date.now(),verifyOwned:async()=>true}),null);
  }finally{release()}

 }finally{await clean(f)}
});

test('adaptive 30-second loading stability cannot be silently shortened to user job wait; archive no-child deferral',async()=>{
 const f=await fixture();let launched=0,stabilized=0;
 try{
  const config={...f.config,benchmarkMode:'inference',sandboxImage:undefined,stabilization:{stableMs:1000,maxWaitMs:1500,intervalMs:100},candidates:[{...f.config.candidates[0],backend:{kind:'llama.cpp-cuda',binary,config:{gpuLayers:10000}}}]};
  const hostLoading={schema:1,applicable:true,allowed:true,requiredHostBytes:6*2**30,minimumStableWindowMs:30000,adaptiveRisk:{causation:'unattributed-global-host-swap'},physicalImpossibilityProven:false,measured:false};
  const r=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:async()=>({allowed:true,hostLoading,hardware:{source:'synthetic'}}),thermal:safeThermal,stabilize:async()=>{stabilized++;throw Error('must not shorten stability')},backendFactory:()=>{launched++;throw Error('must not launch')}});
  assert.equal(launched,0);assert.equal(stabilized,0);
  const life=f.store.get(r.results[0].resultId).payload;assert.equal(life.completed,false);assert.equal(life.memorySafety,null);assert.deepEqual(life.reportIds,[]);
  assert.equal(life.resourceDeferral.reason,'adaptive-stable-window-time-budget');assert.equal(life.resourceDeferral.runtimeStarted,false);assert.equal(life.hostLoading.measured,false);
 }finally{await clean(f);}
});
test('all-completed dedicated domain policy measures weak quick results before optional heldout without fabricating evidence',async()=>{
 for(const [policy,weak,expected,condition] of [['all-completed',true,['quick','domain-scorecard-v1']],['promoted',true,['quick']],['all-completed',false,['quick','domain-scorecard-v1','standard-heldout-screening']],['all-completed',true,['quick'],'budget'],['all-completed',true,['quick'],'resume'],['all-completed',true,['quick'],'unsafe']]){
 const f=await fixture();const calls=[];
 const factory=()=>{const b={model:'fixture',kind:'fixture',child:null,load:async()=>{b.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected kill')}};return {managed:true}},unload:async()=>{b.child=null;return {ok:true}},generate:async()=>{throw Error('mock suite')}};return b};
 const suite=async({level,cases,onResult,budget})=>{calls.push(level);const pass=level!=='quick'||!weak,results=cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,fixtureHash:createHash('sha256').update(JSON.stringify(c.fixture??{})).digest('hex'),status:condition==='unsafe'&&level==='quick'?'cancelled':pass?'completed':'model_failure',strictSuccess:pass,elapsedSeconds:1,budget:{...c.budget,...budget},framework:'reference',adapter:'fixture',isolation:c.mode==='agent'?{verified:true,imageId:'mock-only'}:null}));for(const r of results)await onResult(r);return {level,results,summary:{attempted:results.length,measured:results.length,strictSuccessRate:pass?1:0,correctTasksPerMinute:pass?60:0,disabled:0,infrastructureFailures:0,cancelled:condition==='unsafe'&&level==='quick'?4:0,timeouts:0}}};
 try{const config={...f.config,limits:{...f.config.limits,maxRuntimeMs:600000,maxJobMs:500000},domainStudy:{enabled:true,policy,resume:condition==='resume',maxCases:9,maxDurationMs:condition==='budget'?120000:300000},promotion:{enabled:true,maxStandardCases:3,minRemainingMs:1000}};
 const result=await runScheduledWorkflow({config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory:factory,perf:async()=>({summary:{infrastructureFailures:0},trials:[]}),suite,coverageIdentity:async()=>{throw Error('synthetic proof unavailable')}});
 assert.equal(result.results[0].status,condition==='unsafe'?'failed':'completed');assert.deepEqual(calls,expected);
 const card=f.store.list({kind:'agent'}).find(r=>r.payload.level==='domain-scorecard-v1'&&r.payload.kind==='run');
 if(policy==='all-completed'&&!condition){assert.equal(card.payload.domainScorecard.rows.filter(r=>r.measured===1).length,9);assert.equal(card.payload.requestedCases,9);}else assert.equal(card,undefined);
 if(condition){const decision=f.store.list({kind:'plan'}).find(r=>r.payload.domainStudyPolicy==='all-completed'&&r.payload.domainPromotion);assert.equal(decision.payload.domainPromotion,({budget:'insufficient-balanced-time-budget',resume:'exact-coverage-unavailable',unsafe:'quick-unsafe-or-incomplete'})[condition]);}
 }finally{await clean(f)}
 }
});

test('real managed factory transport remains generic while verified native adapter identity matches physical runtime',()=>{
 const options={modelPath:'/fixture/not-loaded.gguf',model:'fixture'};
 for(const acceleration of ['cpu','metal',...(process.platform==='win32'?[]:['cuda'])]){
  const kind='llama.cpp-'+acceleration,backend=createBackend({...options,kind,strictGpu:acceleration==='cuda'});
  assert.equal(backend.kind,'llama.cpp');assert.equal(backend.acceleration,acceleration);assert.equal(backend.child,null);
  // No GPU is loaded. Supply the exact synthetic post-watchdog load evidence.
  const residency=acceleration==='cpu'?'cpu-configured-weights-reported':'gpu-reported-full';
  backend.residency=residency;
  const load={managed:true,strictGpu:acceleration==='cuda',residency};
  assert.equal(verifiedManagedAdapterKind(backend,load,kind),kind);
  assert.throws(()=>verifiedManagedAdapterKind(backend,load,kind==='llama.cpp-cpu'?'llama.cpp-metal':'llama.cpp-cpu'),/mismatch/);
  assert.throws(()=>verifiedManagedAdapterKind(backend,{...load,managed:false},kind),/unverified/);
  assert.throws(()=>verifiedManagedAdapterKind(backend,{...load,residency:'unknown'},kind),/unverified/);
  if(acceleration==='cuda')assert.throws(()=>verifiedManagedAdapterKind(backend,{...load,strictGpu:false},kind),/mismatch/);
 }
});

test('opt-in Agentic reference workflow executes two matched 27-case batches and never repeats Quick or completed cases',async()=>{
 const f=await fixture(),calls=[];
 const {coverageManifest}=await import('../../src/enhanced/coverage-resume.js');
 const {AGENTIC_PROTOCOL}=await import('../../src/enhanced/agentic-rating.js');
 const {syntheticAgenticEvidence}=await import('./fixtures/agentic-evidence.mjs');
 const X='a'.repeat(64),isolation={verified:true,adapter:'rootless-podman',imageId:'sha256:'+X,memoryMiB:256,cpus:1,maxPids:64};
 const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
 let identity;
 const factory=()=>{const b={model:'fixture',kind:'fixture',child:null,load:async()=>{b.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected fixture termination')}};return {managed:true}},unload:async()=>{b.child=null;return {ok:true}},generate:async()=>{throw Error('mock suite')}};return b};
 const perf=async()=>{calls.push('performance');return {summary:{infrastructureFailures:0},trials:[]}};
 const coverageIdentity=async({protocol,candidate,budget,adapter})=>{
  assert.equal(protocol,AGENTIC_PROTOCOL);
  identity=coverageManifest({protocol,artifactSha256:candidate.sha256,revision:'b'.repeat(40),instance:X,engine:{executable:X,version:'test-only',libraries:[]},hardware:{test:true},launchConfig:{contextTokens:budget.context},actualConfig:{contextTokens:budget.context},args:['-m','fixture'],sandbox:isolation,budget,adapter,runnerHashes:Object.fromEntries(['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js','agentic-rating.js','agentic-rubric.js','fixtures/agentic-rating.js'].map(k=>[k,X])),residency:'test'});
  return identity;
 };
 const suite=async({level,cases,onResult,budget})=>{
  calls.push({level,ids:cases.map(c=>c.id)});
  const results=cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,fixtureHash:hash(c.fixture??{}),caseHash:hash(c),status:level==='quick'?'completed':'model_failure',elapsedSeconds:1,strictSuccess:level==='quick',functionalSuccess:level==='quick',budget:{...c.budget,...budget},framework:'reference',frameworkVersion:null,model:identity?.manifest.adapter.model??'fixture',adapter:identity?.manifest.adapter.kind??'fixture',isolation:c.mode==='agent'?isolation:null,stats:{iterations:2,toolCalls:1},...(c.version===AGENTIC_PROTOCOL?syntheticAgenticEvidence(c,2):{})}));
  for(const r of results)await onResult?.(r);
  return {level,results,summary:{attempted:results.length,measured:results.length,strictSuccessRate:level==='quick'?1:0,correctTasksPerMinute:level==='quick'?60:0,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}};
 };
 try{
  const config={...f.config,benchmark:{taskTimeoutMs:30000},limits:{...f.config.limits,maxRuntimeMs:3600000,maxJobMs:3600000},domainStudy:{enabled:true,resume:true,tier:'agentic',policy:'all-completed',maxCases:27,maxDurationMs:1800000}};
  const go=cfg=>runScheduledWorkflow({config:cfg,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory,backendFactory:factory,perf,suite,coverageIdentity});
  const first=await go(config);assert.equal(first.results[0].status,'completed');
  const cohortId=identity.cohortId;
  const second=await go({...config,profile:{id:'agentic-exact-coverage-reuse'},coverageOnly:true,coverageExpectedCohort:cohortId});assert.equal(second.results[0].status,'completed');
  assert.equal(calls.filter(x=>x==='performance').length,1);assert.equal(calls.filter(x=>x.level==='quick').length,1);
  const cov=calls.filter(x=>x.level==='coverage-resume-v1');assert.equal(cov.length,2);assert.equal(new Set(cov.flatMap(x=>x.ids)).size,54);
  const batches=f.store.list({kind:'plan',payloadKind:'coverage-batch'});assert.equal(batches.length,2);
  const full=batches.find(r=>r.payload.coverageReport.complete);assert.equal(full.payload.coverageReport.scorecard.rating,50);
  const partial=batches.find(r=>!r.payload.coverageReport.complete);assert.equal(partial.payload.coverageReport.scorecard.rating,null);
 }finally{await clean(f)}
});

test('scripted native SSE adapter calibration distinguishes delivered task, final formatting and plain-text tools',async()=>{
 const f=await fixture();
 const {OpenAIBackend}=await import('../../src/enhanced/runtime.js');
 const {runSuite}=await import('../../src/enhanced/agent.js');
 const {AGENTIC_PROTOCOL,buildAgenticCases}=await import('../../src/enhanced/agentic-rating.js');
 const cases=['mathematics','science','office'].map(d=>buildAgenticCases().find(c=>c.category===d)),X='a'.repeat(64);
 const iso={verified:true,adapter:'rootless-podman',imageId:'sha256:'+X,memoryMiB:256,cpus:1,maxPids:64};
 const sandbox=()=>({
  verify:async()=>iso,
  createWorkspace:async files=>{const dir=await fs.mkdtemp(path.join(tmpdir(),'badgr-native-calibration-'));for(const [name,value] of Object.entries(files))await fs.writeFile(path.join(dir,name),value);return dir;},
  cleanup:dir=>fs.rm(dir,{recursive:true,force:true}),
  execute:async(dir,name,args)=>{
   if(name==='inspect_json')return {ok:true,result:JSON.parse(await fs.readFile(path.join(dir,args.path),'utf8'))};
   if(name==='write_file'){await fs.writeFile(path.join(dir,args.path),args.content);return {ok:true,result:'written'};}
   throw Error('Unexpected scripted operation');
  }
 });
 const requestLog=[];
 const scriptedFetch=async(url,request)=>{
  assert.match(String(url),/127\.0\.0\.1:8080\/v1\/chat\/completions$/);
  const body=JSON.parse(request.body),mission=cases.find(c=>c.prompt===body.messages.find(x=>x.role==='user')?.content);
  assert(mission);assert.equal(body.stream,true);assert(body.tools.some(t=>t.function.name==='inspect_json'));assert(body.tools.some(t=>t.function.name==='write_file'));
  const history=body.messages.filter(m=>m.role==='tool');
  requestLog.push({case:mission.category,turn:history.length});
  const chunks=[],emit=(delta,finish_reason=null)=>chunks.push({choices:[{delta,finish_reason}]});
  if(mission.category==='office')emit({content:'{"name":"inspect_json","arguments":{"path":"agenda.json"}}'},'stop');
  else if(history.length<2){
   const name=history.length===0?'inspect_json':'write_file';
   const args=JSON.stringify(history.length===0?{path:Object.keys(mission.fixture)[0]}:{path:'answer.json',content:JSON.stringify(mission.expected.jsonFiles['answer.json'])});
   // A real native stream splits function arguments across SSE deltas.
   emit({tool_calls:[{index:0,id:'call-'+history.length,type:'function',function:{name,arguments:args.slice(0,9)}}]});
   emit({tool_calls:[{index:0,function:{arguments:args.slice(9)}}]},'tool_calls');
  }else emit({content:mission.category==='mathematics'?'DONE':'Done.'},'stop');
  chunks.push({choices:[],usage:{prompt_tokens:31,completion_tokens:9}});
  return new Response(chunks.map(c=>'data: '+JSON.stringify(c)+'\n\n').join('')+'data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
 };
 let backend;
 const factory=()=>{backend=new OpenAIBackend({kind:'llama.cpp-cpu',model:'fixture',baseURL:'http://127.0.0.1:8080',fetchImpl:scriptedFetch});
  backend.load=async()=>{backend.child={pid:123,exitCode:null,signalCode:null,kill(){throw Error('unexpected fixture termination')}};return {managed:true}};
  backend.stats=async()=>({residency:'cpu-reported'});
  backend.unload=async()=>{backend.child=null;return {ok:true}};
  return backend;
 };
 let calibration;
 // Keep the existing scheduled fixture's Quick result synthetic. The calibration
 // itself passes through the same scheduled backendAdapter, real native SSE
 // decoder, reference runSuite, actual rubric and isolated temporary fixture FS.
 const suite=async({cases:quickCases,onResult,adapter,budget,signal})=>{
  calibration=await runSuite({level:AGENTIC_PROTOCOL,cases,adapter,budget,signal,sandbox:sandbox()});
  const results=quickCases.map(c=>({id:c.id,status:'completed',strictSuccess:true}));
  for(const x of results)await onResult?.(x);
  return {results,summary:{measured:results.length,strictSuccessRate:1,correctTasksPerMinute:20,disabled:0,infrastructureFailures:0,cancelled:0,timeouts:0}};
 };
 try{
  const result=await runScheduledWorkflow({config:f.config,home:f.home,store:f.store,dryRun:false,preflight:safePreflight,thermal:safeThermal,memorySample:safeMemory,sandboxFactory:sandbox,backendFactory:factory,perf:async()=>({summary:{infrastructureFailures:0},trials:[]}),suite});
  assert.equal(result.results[0].status,'completed');
  assert.deepEqual(calibration.results.map(x=>({strict:x.strictSuccess,functional:x.functionalSuccess,earned:x.agenticRubric.earned,tools:x.stats.successfulCalls,required:x.checks.requiredTools,format:x.checks.final})),[
   {strict:true,functional:true,earned:4,tools:2,required:true,format:true},
   {strict:false,functional:true,earned:4,tools:2,required:true,format:false},
   {strict:false,functional:false,earned:0,tools:0,required:false,format:false}
  ]);
  assert.deepEqual(calibration.agenticScorecard.diagnostics,{measured:3,nativeToolUsed:2,requiredToolsCompleted:2,formatCompliant:1,workspaceSafe:3});
  assert.equal(calibration.agenticScorecard.rating,null);
  assert.equal(calibration.agenticScorecard.criteria.earned,8);
  assert.deepEqual(requestLog.map(x=>x.turn),[0,1,2,0,1,2,0]);
 }finally{await backend?.unload();await clean(f)}
});
