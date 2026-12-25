import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {openStore} from '../../src/enhanced/store.js';
import {runScheduledWorkflow} from '../../src/enhanced/scheduled-workflow.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createBackend} from '../../src/enhanced/runtime.js';
import {startupCollector,nativeStartupDiagnostic,sanitizeStartupDiagnostic,startupFailureRecord,sanitizeStartupFailureRecord,startupCooldown,activeStartupCooldown,effectiveStartupLaunchConfig} from '../../src/enhanced/startup-diagnostics.js';
const ARCH="0.01.158.628 E llama_model_load: error loading model: unknown model architecture: 'gemma4'\n";
const ver='8680 (abcdef123)';
function d(log=ARCH,opts={}){
 const capture=startupCollector();for(const chunk of Buffer.from(log))capture.observe(Buffer.from([chunk]));if(opts.closed!==false)capture.end();
 return nativeStartupDiagnostic({collector:capture,engineFamily:'llama.cpp',engineVersion:ver,child:{exitCode:1,signalCode:null},elapsedMs:42,...opts});
}
test('native explicit arch category, no raw output or variable architecture retained',()=>{
 const evidence=d(ARCH+"llama_model_load_from_file_impl: failed to load model\n/private/customer/password ghp_123456789abcdef\n");
 assert.equal(evidence.rule,'llama-model-unknown-architecture');assert.equal(evidence.category,'engine-reported-unsupported-architecture');assert.equal(evidence.deterministicCandidate,true);
 const raw=JSON.stringify(evidence);for(const s of ['gemma4','/private','password','ghp_'])assert(!raw.includes(s));
 assert.deepEqual(sanitizeStartupDiagnostic({...evidence,rawLog:'private-token'}),evidence);
});
test('unknown substring, model metadata and stdout-style messages are not unsupported evidence',()=>{
 for(const text of ["metadata: unknown model architecture: 'gemma4'\n","llama_model_loader: - kv 23: text: unknown model architecture: 'gemma4'\n","W llama_model_load: error loading model: unknown model architecture: 'gemma4'\n","llama_model_load: error loading model: unknown model architecture: ''\n"]){const x=d(text);assert.notEqual(x.category,'engine-reported-unsupported-architecture');assert.equal(x.deterministicCandidate,false);}
});
test('template/parser/library/ABI/resource/model categories are distinct, not inferred unsupported',()=>{
 for(const [log,category] of [["srv    load_model: chat template parsing error: at /private/path sk-proj-abcdef123456\n",'chat-template-parser'],['gguf_init_from_file_impl: invalid magic number: BAD\n','artifact-parser'],['dyld[1234]: Library not loaded: /Users/example/libbad.dylib\n','runtime-library-abi'],['dyld[1234]: Symbol not found: _symbol\n','runtime-library-abi'],['llama_model_load: error loading model: unable to allocate CUDA0 buffer\n','resource-allocation'],['llama_model_load: error loading model: missing tensor private.path\n','model-load']]){const x=d(log);assert.equal(x.category,category);assert(!JSON.stringify(x).includes('/private'));assert(!JSON.stringify(x).includes('/Users'));}
});
test('mixed/incomplete/oversized capture, signals/status and cancellation cannot determine architecture',()=>{
 const mixed=d(ARCH+'llama_model_load: error loading model: unable to allocate CUDA0 buffer\n');assert.equal(mixed.category,'unknown');assert.equal(mixed.deterministicCandidate,false);
 for(const x of [d(ARCH,{closed:false}),d('x'.repeat(9000)+ARCH),d(ARCH,{child:{exitCode:null,signalCode:'SIGABRT'}}),d(ARCH,{child:{exitCode:0,signalCode:null}}),d(ARCH,{code:'cancelled'}),d(ARCH,{code:'timeout'}),d(ARCH,{engineVersion:'8680 /private/key'})])assert.equal(x.deterministicCandidate,false);
 assert.equal(d('',{spawnError:'ENOENT',child:null}).category,'native-spawn');
 assert.equal(d('',{spawnError:'/tmp/secret',child:null}).spawnCode,'OTHER');
});
const sha='a'.repeat(64),key='b'.repeat(64),runtime='llama.cpp-metal',cfg=effectiveStartupLaunchConfig({gpuLayers:99},{runtime,contextTokens:4096,fitPolicy:'safe-fit'});
const failure=startupFailureRecord(d(),{artifactSha:sha,runtime,launchConfig:cfg,hardwareVersion:ver});
const now=Date.parse('2026-12-24T12:00:00Z');
function row(id,at,changes={}){return {id,at:new Date(at).toISOString(),kind:'plan',payload:{kind:'scheduled-result',scheduled:true,completed:false,stage:'load',automationIdentity:key,artifactId:'sha256:'+sha,engineEvidence:null,reportIds:[],startupFailure:failure,memorySafety:{kind:runtime,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,processSamples:1,swapoutDelta:0,pageoutDelta:0},...changes}};}
function store(rows){return {get:id=>rows.find(r=>r.id===id),listScheduledAutomation:()=>rows};}
function cooldown(rows){return startupCooldown({store:store(rows),key,lifecycleId:'latest',artifactSha:sha,runtime,engineVersion:ver,now});}
test('only repeated same exact measured-clean deterministic group gets limited cooldown; distinct versions and configs unaffected',()=>{
 const current=row('latest',now),prior=row('prior',now-1000);assert.equal(cooldown([current]),null);
 const p=cooldown([current,prior]);assert(p);assert.equal(p.quarantined,false);assert.equal(p.measured,false);
 assert(activeStartupCooldown(p,{artifactSha:sha,runtime,engineVersion:ver,launchConfig:cfg,now}));
 for(const [a,r,v,c,t] of [[sha,runtime,'8681 (abcdef123)',cfg,now],[sha,runtime,ver,{...cfg,gpuLayers:98},now],['c'.repeat(64),runtime,ver,cfg,now],[sha,'llama.cpp-cpu',ver,cfg,now],[sha,runtime,ver,cfg,now+12*3600000]])assert(!activeStartupCooldown(p,{artifactSha:a,runtime:r,engineVersion:v,launchConfig:c,now:t}));
 for(const changes of [{startupFailure:{...failure,configurationDigest:'d'.repeat(64)}},{startupFailure:{...failure,engineVersion:'8681'}},{reportIds:['quality']},{memorySafety:{...prior.payload.memorySafety,processSamples:0}},{memorySafety:{...prior.payload.memorySafety,breach:{type:'memory'}}},{memorySafety:{...prior.payload.memorySafety,killRequested:true}},{memorySafety:{...prior.payload.memorySafety,cleanup:{attempted:true,confirmed:false}}}])assert.equal(cooldown([current,row('prior',now-1000,changes)]),null);
 assert.equal(cooldown([row('newer',now,{completed:true}),current,prior]),null);
 assert.deepEqual(sanitizeStartupFailureRecord({...failure,rawLog:'secret'}),failure);
});
test('actual owned synthetic child exits before readiness, exact safe evidence persists after unload', {skip:process.platform==='win32'},async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-startup-'));
 const model=path.join(root,'fixture.gguf');await fs.writeFile(model,'not a real model, fixture only');
 const backend=createBackend({kind:'llama.cpp',modelPath:model,config:{contextTokens:128},binary:process.execPath,model:'fixture',startTimeoutMs:3000,execImpl:async(file,args)=>({stdout:args[0]==='--version'?'version: '+ver:'--host --port --api-key --ctx-size --alias --parallel',stderr:''}),spawnImpl:()=>spawn(process.execPath,['-e',`process.stderr.write(${JSON.stringify(ARCH+'Private /Users/test/key\n')});process.exitCode=17`],{stdio:['ignore','pipe','pipe']}),fetchImpl:async()=>{throw Error('fixture server never ready');}});
 try{await assert.rejects(()=>backend.load(),e=>e.code==='launch_failed'&&e.details.startupFailure.exitCode===17&&e.details.startupFailure.rule==='llama-model-unknown-architecture');const evidence=backend.startupFailureEvidence();assert.equal(evidence.exitCode,17);assert.equal(evidence.captureComplete,true);assert.equal(backend.child,null);assert(!JSON.stringify(evidence).includes('/Users/test'));}finally{await backend.unload();await fs.rm(root,{recursive:true,force:true});}
});

test('actual scheduled failed load archives startup proof and no score, without raw stderr',{skip:process.platform==='win32'},async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-startup-scheduled-'));const models=path.join(root,'models'),home=path.join(root,'private');await fs.mkdir(models);
 const modelPath=path.join(models,'fixture.gguf'),content=Buffer.from('GGUF synthetic protocol fixture; no real model');
 await fs.writeFile(modelPath,content);const sha256=createHash('sha256').update(content).digest('hex'),store=await openStore(home);
 let owned;
 try{
 const config={enabled:true,automationIdentity:key,stabilization:{stableMs:1000,maxWaitMs:4000,intervalMs:200},benchmarkMode:'inference',modelRoots:[models],candidates:[{id:'fixture',modelPath,modelName:'fixture',sha256,backend:{kind:'llama.cpp-cpu',binary:process.execPath,config:{gpuLayers:0}}}],limits:{maxCandidates:1,maxRuntimeMs:60000,maxJobMs:50000},benchmark:{maxTokens:16,requestTimeoutMs:3000,taskTimeoutMs:5000}};
 const hw={source:'TEST ONLY',runtimes:{'llama.cpp-cpu':{version:ver}}};
 const result=await runScheduledWorkflow({config,home,store,dryRun:false,preflight:async()=>({allowed:true,hardware:hw}),thermal:async()=>true,memorySample:async({pid,platform})=>({hostAvailableBytes:32*2**30,swapouts:100,...(platform==='darwin'?{pressureFreePercent:60,pageouts:50,...(pid?{physicalFootprintBytes:2**20,peakPhysicalFootprintBytes:2**20}:{physicalProbeVerified:true})}:pid?{rssBytes:2**20,peakRssBytes:2**20,swapBytes:0}:{})}),backendFactory:opts=>(owned=createBackend({...opts,execImpl:async(file,args)=>({stdout:args[0]==='--version'?'version: '+ver:'--host --port --api-key --ctx-size --alias --parallel --device --no-kv-offload --no-op-offload --n-gpu-layers',stderr:''}),spawnImpl:()=>spawn(process.execPath,['-e',`setTimeout(()=>{process.stderr.write(${JSON.stringify(ARCH+'/Users/secret/secretkey\n')});process.exitCode=19},500)`],{stdio:['ignore','pipe','pipe']}),fetchImpl:async()=>{throw Error('fixture not ready')}}))});
 const row=store.list({kind:'plan',payloadKind:'scheduled-result',limit:10})[0]?.payload;
 assert.equal(result.executed,1);assert(row);assert.equal(row.completed,false);assert.equal(row.stage,'load');assert.equal(row.engineEvidence,null);assert.deepEqual(row.reportIds,[]);assert.equal(row.startupFailure.exitCode,19);assert.equal(row.startupFailure.rule,'llama-model-unknown-architecture');assert.equal(row.startupFailure.artifactSha256,sha256);assert.equal(row.startupFailure.hardwareVersionMatched,true);assert.equal(row.memorySafety.cleanup.confirmed,true);assert.equal(owned.child,null);assert(!JSON.stringify(row.startupFailure).includes('/Users/secret'));assert.equal(store.list({kind:'performance'}).length,0);
 }finally{await owned?.unload();store.close();await fs.rm(root,{recursive:true,force:true});}
});
