import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {downloadHfGguf} from '../../src/enhanced/hf-download.js';
import {createHash} from 'node:crypto';
import {openStore,envelope} from '../../src/enhanced/store.js';
import {configureAutomation,getAutomationStatus,previewAutomation,runAutomation,watchAutomation} from '../../src/enhanced/automation.js';
import {enhancedCli} from '../../src/enhanced/cli.js';
import {contextStudyFixture,contextGuardFixture} from './helpers/context-study-fixture.js';
const hw={platform:'linux',architecture:'x64',cpu:{model:'Synthetic CPU'},memory:{totalBytes:16*2**30,availableBytes:12*2**30},gpus:[],runtimes:{'llama.cpp-cpu':{available:true,version:'fixture-v1',cpu:true}},disk:{freeBytes:100*2**30}};
const why=r=>JSON.stringify({status:r?.status,reason:r?.reason,results:r?.results?.map(x=>({id:x.id,status:x.status,reason:x.reason}))});
const hash=b=>createHash('sha256').update(b).digest('hex');
const model=(name,buffer,file=null)=>({id:name,repo:'fixture/'+name,revision:'a'.repeat(40),source:file?'local':'huggingface',installed:!!file,format:'gguf',complete:true,weightBytes:buffer.length,files:[{path:file??name+'.gguf',sizeBytes:buffer.length,sha256:file?null:hash(buffer)}],quantization:'Q4_K_M',shape:{architecture:'llama',layers:4,hiddenSize:256,attentionHeads:4,kvHeads:2,keyHeadDim:64,valueHeadDim:64,contextLength:8192}});
const buffers={a:Buffer.from('GGUF fixture A'),b:Buffer.from('GGUF fixture B')};
async function exchange(fn){
 const home=mkdtempSync(join(tmpdir(),'badgr-automation-test-'));let store;
 try{store=await openStore(home);await fn(home,store);}finally{store?.close();rmSync(home,{recursive:true,force:true});}
}
function fixtureDeps(store,variants){
 let executions=0,downloads=0,probes=0;
 const deps={detect:async()=>hw,discover:async()=>({variants,errors:[],incomplete:false}),sandboxChoice:async()=> 'fixture-image',verifySandbox:async()=>{probes++},
  download:async({destinationRoot,filename,sha256})=>{downloads++;const file=join(destinationRoot,filename),b=buffers[filename[0]];assert.equal(hash(b),sha256);writeFileSync(file,b,{flag:'wx'});return{output:file,downloadedBytes:b.length,reused:false};},
  execute:async({config})=>{
   executions++;const c=config.candidates[0],id=c.id,rate=id==='b'?1:.75,artifactId='sha256:'+c.sha256,scheduleRunId='fixture-run-'+executions;
   const agent=envelope('agent',{kind:'run',level:'quick',model:c.modelName,artifactId,automationIdentity:config.automationIdentity,scheduleRunId,summary:{measured:4,attempted:4,strictSuccessRate:rate,correctTasksPerMinute:2}});
   store.add(agent);
   const result=envelope('plan',{kind:'scheduled-result',automationIdentity:config.automationIdentity,artifactId,scheduleRunId,completed:true,reportIds:[agent.id],memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}}});store.add(result);
   return {results:[{status:'completed',resultId:result.id}]};
  }};
 return {deps,counters:()=>({executions,downloads,probes})};
}
test('autonomous managed downloads are archived, deleted only after successful tests and never downloaded again',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',maxCandidates:2}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a),model('b',buffers.b)]);
 const r=await runAutomation({home,store,deps});assert.equal(r.status,'completed',why(r));assert.equal(r.results.length,2);assert.ok(r.archiveId);
 assert.equal(r.best.model,'fixture/b');assert.equal(getAutomationStatus({home,store}).completed,2);
 assert.equal(getAutomationStatus({home,store}).ownedArtifacts,0);assert.equal(fs.existsSync(join(home,'managed-models','a.gguf')),false);
 assert.deepEqual(counters(),{executions:2,downloads:2,probes:1});
 assert.equal((await runAutomation({home,store,deps})).status,'not-due');
 await runAutomation({home,store,deps,force:true});
 assert.deepEqual(counters(),{executions:2,downloads:2,probes:1});
 assert.ok(getAutomationStatus({home,store}).archives.length>=2);
}));
test('keep-best retains the strongest completed owned artifact while preserving installed models',()=>exchange(async(home,store)=>{
 const root=join(home,'existing');mkdirSync(root);const local=join(root,'a.gguf');writeFileSync(local,buffers.a);
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-best',maxCandidates:2,modelRoots:[root]}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a,local),model('b',buffers.b)]);
 const r=await runAutomation({home,store,deps});
 assert.equal(r.status,'completed',why(r));assert.equal(r.best.model,'fixture/b');
 assert.ok(fs.existsSync(local));assert.ok(fs.existsSync(join(home,'managed-models','b.gguf')));
 await runAutomation({home,store,deps,force:true});assert.equal(counters().executions,2);
 assert.equal(counters().downloads,1);
 assert.ok(fs.existsSync(local));
}));
test('disabled, no-candidates, preview, cadence and matching historical results remain safe',()=>exchange(async(home,store)=>{
 const root=join(home,'existing');mkdirSync(root);const local=join(root,'a.gguf');writeFileSync(local,buffers.a);
 configureAutomation({home,updates:{modelRoots:[root],localOnly:true}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a,local)]);
 assert.equal((await runAutomation({home,store,deps})).status,'disabled');
 assert.equal((await runAutomation({home,store,deps,dryRun:true})).status,'preview');assert.equal(store.countSummary().catalogSnapshots,0);
 const catalog=await previewAutomation({home,store,refresh:true,deps});assert.equal(catalog.candidates[0].eligible,true);assert.equal(catalog.candidates[0].model,'a.gguf');assert.equal(catalog.candidates[0].id,'a');
 // Same artifact, benchmark profile, model test scope, hardware and runtime version.
 const old=envelope('agent',{kind:'run',level:'quick',model:'fixture/a',artifactId:'sha256:'+hash(buffers.a),runtimeKind:'llama.cpp-cpu',hardware:hw,profileConfig:{budget:{context:4096,maxTokens:256,timeoutMs:60000,requestTimeoutMs:30000},launchConfig:{gpuLayers:0,contextTokens:4096},seed:42},summary:{measured:4,attempted:4,strictSuccessRate:1,correctTasksPerMinute:2,timeouts:0}});
 store.add(old);
 const r=await runAutomation({home,store,deps,modelId:'a'});assert.equal(r.results[0].status,'skipped',why(r));assert.equal(counters().executions,0);assert.ok(fs.existsSync(local));
 configureAutomation({home,updates:{enabled:true}});
 const empty=fixtureDeps(store,[]);
 const nothing=await runAutomation({home,store,deps:empty.deps,force:true});
 assert.equal(nothing.status,'completed');assert.equal(empty.counters().probes,0);
}));
test('flag-only CLI settings and status, no user JSON, and watch only runs when enabled and due',()=>exchange(async(home,store)=>{
 let output,err;
 assert.equal(await enhancedCli(['automation-config','--home',home,'--enabled','true','--interval-hours','12','--retention','keep-best','--local-only','true'],{say:s=>output=JSON.parse(s),err:s=>err=s}),0,err);
 assert.equal(output.intervalHours,12);assert.equal(output.retention,'keep-best');
 assert.equal(await enhancedCli(['automation-status','--home',home],{say:s=>output=JSON.parse(s)}),0);assert.equal(output.settings.localOnly,true);
 let called=0;const c=new AbortController();await watchAutomation({home,store,signal:c.signal,run:async()=>{called++;c.abort();return {status:'completed'};}});assert.equal(called,1);
 configureAutomation({home,updates:{enabled:false}});
 const d=new AbortController();await watchAutomation({home,store,signal:d.signal,run:async()=>{throw Error('must not run')},wait:async()=>d.abort()});
}));

test('inference-only preference uses a separate identity and ranks comparable generation measurements only',()=>exchange(async(home,store)=>{
 const root=join(home,'existing');mkdirSync(root);const local=join(root,'a.gguf');writeFileSync(local,buffers.a);
 configureAutomation({home,updates:{enabled:true,modelRoots:[root],benchmarkMode:'inference'}});
 const {deps}=fixtureDeps(store,[model('a',buffers.a,local)]);
 deps.sandboxChoice=()=>{throw Error('must not choose sandbox')};
 deps.verifySandbox=()=>{throw Error('must not verify sandbox')};
 deps.execute=async({config})=>{
  assert.equal(config.benchmarkMode,'inference');
  const perf=envelope('performance',{kind:'run',comparable:true,summary:{completed:3,generationTokensPerSecond:{median:42}}});store.add(perf);
  const result=envelope('plan',{kind:'scheduled-result',benchmarkMode:'inference',automationIdentity:config.automationIdentity,completed:true,reportIds:[perf.id]});store.add(result);
  return {results:[{status:'completed',resultId:result.id}]};
 };
 const r=await runAutomation({home,store,deps});assert.equal(r.status,'completed',why(r));assert.equal(r.best.generationTokensPerSecond,42);assert.equal(r.best.strictSuccessRate,null);assert.equal(r.best.qualityEvaluated,false);
 configureAutomation({home,updates:{benchmarkMode:'agent'}});
 const agent=fixtureDeps(store,[model('a',buffers.a,local)]);const ar=await runAutomation({home,store,deps:agent.deps,force:true});
 assert.equal(ar.status,'completed',why(ar));assert.equal(ar.best.benchmarkMode,'agent');assert.equal(getAutomationStatus({home,store}).completed,2);
}));

test('store paginates archived run records beyond a page and excludes trial rows',()=>exchange(async(home,store)=>{
 const rows=Array.from({length:31},(_,i)=>envelope('performance',{kind:i%2===0?'run':'trial',model:'fixture'},{id:'page-'+String(i).padStart(2,'0'),at:new Date(Date.UTC(2026,0,1,0,i)).toISOString()}));
 store.ingest(rows);
 const first=store.list({runsOnly:true,limit:10,offset:0}),second=store.list({runsOnly:true,limit:10,offset:10});
 assert.equal(first.length,10);assert.equal(second.length,6);assert.ok([...first,...second].every(r=>r.payload.kind==='run'));assert.equal(new Set([...first,...second].map(r=>r.id)).size,16);
 assert.deepEqual(store.get(first[0].id),first[0]);assert.throws(()=>store.list({offset:-1}),/Offset/);
}));

test('keep-best removes earlier weaker owned weights, preserves best archive, never evicts unknown files',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-best',maxCandidates:2}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a),model('b',buffers.b)]);
 const r=await runAutomation({home,store,deps});
 assert.equal(r.best.model,'fixture/b');assert.equal(r.status,'completed',why(r));
 assert.equal(fs.existsSync(join(home,'managed-models','a.gguf')),false);assert.equal(fs.existsSync(join(home,'managed-models','b.gguf')),true);
 assert.equal(getAutomationStatus({home,store}).completed,2);
 await runAutomation({home,store,deps,force:true});assert.equal(counters().downloads,2);assert.equal(counters().executions,2);
}));
test('same local path changed content creates new exact identity and distinct results, no preexisting deletion',()=>exchange(async(home,store)=>{
 const root=join(home,'existing');mkdirSync(root);const local=join(root,'a.gguf');writeFileSync(local,buffers.a);
 configureAutomation({home,updates:{enabled:true,retention:'delete-after-test',modelRoots:[root],localOnly:true}});
 const variant=model('a',buffers.a,local);
 const {deps,counters}=fixtureDeps(store,[variant]);
 const first=await runAutomation({home,store,deps});
 writeFileSync(local,buffers.b);
 const second=await runAutomation({home,store,deps,force:true});
 assert.equal(counters().executions,2,why(first)+' / '+why(second));assert.equal(getAutomationStatus({home,store}).completed,2);
 assert.deepEqual(fs.readFileSync(local),buffers.b);
}));

test('automatic selection tests the highest capacity eligible candidate, not the first or smallest',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,maxCandidates:1,retention:'delete-after-test'}});
 const small={...model('a',buffers.a),totalParameters:10,downloads:1_000_000};
 const strong={...model('b',buffers.b),totalParameters:100,downloads:10_000};
 const {deps,counters}=fixtureDeps(store,[small,strong]);
 const r=await runAutomation({home,store,deps});
 assert.equal(r.status,'completed',why(r));assert.equal(r.results[0].model,'fixture/b');assert.equal(r.results[0].selection.policy,'quality-first-exploration-v4');
 assert.equal(counters().executions,1);assert.equal(counters().downloads,1);
}));

test('automatic screening rejects imatrix and undersized non-weight artifacts',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,maxCandidates:1}});
 const aux={...model('a',buffers.a),totalParameters:9_000_000_000,files:[{path:'model.imatrix.gguf',sha256:hash(buffers.a),sizeBytes:buffers.a.length}]};
 const good={...model('b',buffers.b)};
 const {deps,counters}=fixtureDeps(store,[aux,good]);
 const p=await previewAutomation({home,store,refresh:true,deps});assert.equal(p.candidates.find(x=>x.id==='a').eligible,false);
 const r=await runAutomation({home,store,deps});assert.equal(r.results[0].id,'b');assert.equal(counters().downloads,1);
}));

test('manual force resumes only an interrupted immutable candidate with an exact prefix; ordinary force respects backoff',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-all'}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 let requests=0;
 deps.download=async options=>{
  requests++;assert.equal(options.resume,true);
  if(requests===1){
   const p=await downloadHfGguf({...options,dryRun:true});
   mkdirSync(dirname(p.output),{recursive:true});
   writeFileSync(join(dirname(p.output),'.resume-'+options.sha256),buffers.a.subarray(0,8));
   throw Object.assign(Error('Download cancelled or timed out'),{downloadedBytes:8,resumedBytes:0,partialPreserved:true});
  }
  return downloadHfGguf({...options,fetchImpl:async(_url,opts)=>{
   assert.equal(opts.headers.range,'bytes=8-');
   return new Response(buffers.a.subarray(8),{status:206,headers:{'content-range':'bytes 8-'+(buffers.a.length-1)+'/'+buffers.a.length,'content-length':String(buffers.a.length-8)}});
  }});
 };
 const interrupted=await runAutomation({home,store,deps});assert.equal(interrupted.status,'partial-or-blocked');assert.equal(interrupted.downloadedBytes,8);
 await runAutomation({home,store,deps,force:true});assert.equal(requests,1);
 await runAutomation({home,store,deps,modelId:'a'});assert.equal(requests,1);
 const resumed=await runAutomation({home,store,deps,modelId:'a',force:true});
 assert.equal(resumed.status,'completed',why(resumed));assert.equal(resumed.downloadedBytes,buffers.a.length-8);assert.equal(resumed.results[0].resumedBytes,8);assert.equal(counters().executions,1);
 await runAutomation({home,store,deps,force:true,modelId:'a'});assert.equal(requests,2);assert.equal(counters().executions,1);
}));

test('automation preference switches safe fit to maximum capacity without altering immutable identity',()=>exchange(async(home,store)=>{
 const bytes=Math.round(5.6*2**30);
 const model={id:'large',repo:'fixture/large',revision:'a'.repeat(40),source:'huggingface',format:'gguf',complete:true,weightBytes:bytes,files:[{path:'large-Q4_K_M.gguf',sizeBytes:bytes,sha256:'a'.repeat(64)}],quantization:'Q4_K_M',shape:{architecture:'llama',contextLength:32768,layers:32,attentionHeads:32,kvHeads:4,keyHeadDim:64,valueHeadDim:64,vocabSize:32768}};
 const hardware={...hw,gpus:[{vendor:'nvidia',freeBytes:7.6*2**30,totalBytes:8*2**30}],memory:{totalBytes:8*2**30,availableBytes:4*2**30},runtimes:{'llama.cpp-cuda':{available:true,version:'fixture-v1',hybrid:true}}};
 const deps={detect:async()=>hardware,diskFree:async()=>hardware.disk.freeBytes,discover:async()=>({variants:[model],errors:[]})};
 configureAutomation({home,updates:{runtime:'llama.cpp-cuda',allowDownloads:true}});
 const safe=await previewAutomation({home,store,refresh:true,deps});
 assert.equal(safe.candidates[0].eligible,false);
 configureAutomation({home,updates:{fitPolicy:'maximum-capacity'}});
 const max=await previewAutomation({home,store,deps});
 assert.equal(max.candidates[0].fit.allowed,true);
 // The older GPU fit result remains valid, but this near-host-sized file
 // requires independent fresh host loading headroom before admission.
 assert.equal(max.candidates[0].eligible,false);assert.equal(max.candidates[0].hostLoading.category,'prelaunch-host-loading-headroom');
 hardware.memory.availableBytes=7.5*2**30;
 const recovered=await previewAutomation({home,store,deps});
 assert.equal(recovered.candidates[0].eligible,true);
 assert.equal(recovered.candidates[0].fit.policy,'maximum-capacity');
 assert.equal(safe.scope,max.scope);assert.equal(max.scope,recovered.scope);
}));

test('memory and SSD budgets are operator preferences; SSD is opt-in, fingerprinted and dispatched separately',()=>exchange(async(home,store)=>{
 const root=join(home,'existing');mkdirSync(root);const local=join(root,'a.gguf');writeFileSync(local,buffers.a);
 const cache=join(root,'fixture.ngram');writeFileSync(cache,'static test cache');
 configureAutomation({home,updates:{enabled:true,modelRoots:[root],benchmarkMode:'agent',maxMemoryGiB:8}});
 assert.equal(getAutomationStatus({home,store}).settings.ssdMode,'off');
 assert.throws(()=>configureAutomation({home,updates:{maxMemoryGiB:0}}),/Invalid maxMemoryGiB/);
 assert.throws(()=>configureAutomation({home,updates:{ssdMode:'ngram-cache'}}),/explicitly selected/);
 const {deps}=fixtureDeps(store,[model('a',buffers.a,local)]);
 deps.engineCapabilities=async()=>({static:true,dynamic:true});
 const plain=await previewAutomation({home,store,refresh:true,deps});
 configureAutomation({home,updates:{ssdMode:'ngram-cache',ssdCachePath:cache,maxSsdGiB:.01}});
 const optim=await previewAutomation({home,store,refresh:true,deps});
 assert.notEqual(plain.scope,optim.scope);assert.equal(optim.ssdCacheSha256,hash('static test cache'));
 const original=deps.execute;
 deps.execute=async args=>{
  assert.equal(args.config.limits.maxMemoryBytes,8*2**30);
  assert.equal(args.config.candidates[0].backend.optimization.staticSha256,optim.ssdCacheSha256);
  assert.equal(args.config.candidates[0].backend.optimization.maxBytes,Math.floor(.01*2**30));
  return original(args);
 };
 const r=await runAutomation({home,store,deps,force:true});
 assert.equal(r.results[0].status,'completed',why(r));assert.equal(fs.readFileSync(cache,'utf8'),'static test cache');
 writeFileSync(cache,'changed static test cache');
 const changed=await previewAutomation({home,store,refresh:true,deps});assert.notEqual(changed.scope,optim.scope);
}));

test('balanced research skips an exactly observed legacy baseline and archives distinct held-out workloads',()=>exchange(async(home,store)=>{
 const root=join(home,'existing');mkdirSync(root);const local=join(root,'a.gguf');writeFileSync(local,buffers.a);
 configureAutomation({home,updates:{enabled:true,modelRoots:[root],localOnly:true}});
 const {deps}=fixtureDeps(store,[model('a',buffers.a,local)]);
 const configs=[];
 deps.researchHelp=async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N';
 deps.execute=async({config})=>{
  const c=config.candidates[0]; configs.push(c.backend.config);
  const profileConfig={runtimeKind:c.backend.kind,launchConfig:{...c.backend.config,contextTokens:4096},budget:{context:4096,maxTokens:256,timeoutMs:60000,requestTimeoutMs:30000},seed:42};
  const agent=envelope('agent',{kind:'run',level:'quick',model:c.modelName,artifactId:'sha256:'+c.sha256,profileConfig,summary:{measured:4,attempted:4,strictSuccessRate:.75,correctTasksPerMinute:2}});
  store.add(agent);let reportIds=[agent.id];
  if(config.promotion.enabled){
   assert.equal(config.promotion.maxStandardCases,8);assert.equal(config.promotion.minQuickSuccess,.75);assert.equal(config.limits.maxJobMs,900000);
   const h=envelope('agent',{kind:'run',level:'standard-heldout-screening',requestedCases:8,completedCases:8,caseIds:Array.from({length:8},(_,i)=>'case-'+i),profileConfig,summary:{measured:8,attempted:8,strictSuccessRate:.75,correctTasksPerMinute:3}});
   store.add(h);reportIds.push(h.id);
  }
  const result=envelope('plan',{kind:'scheduled-result',benchmarkMode:'agent',automationIdentity:config.automationIdentity,completed:true,reportIds});store.add(result);
  return {results:[{status:'completed',resultId:result.id}]};
 };
 const baseline=await runAutomation({home,store,deps});assert.equal(baseline.results[0].status,'completed',why(baseline));
 configureAutomation({home,updates:{researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:3,promotionMode:'heldout',promotionCases:8,maxJobMinutes:15}});
 const r1=await runAutomation({home,store,deps,force:true});assert.equal(r1.results[0].configuration.id,'batch-256-128');
 const r2=await runAutomation({home,store,deps,force:true});assert.equal(r2.results[0].configuration.id,'batch-512-256');
 assert.equal(r2.bestHeldout[0].matchedCases,8);assert.equal(r2.bestHeldout[0].candidates,2);
 assert.equal(r2.bestHeldout[0].comparative,true);
 await runAutomation({home,store,deps,force:true});assert.equal(configs.length,3);
 assert.equal(getAutomationStatus({home,store}).completed,3);assert.ok(fs.existsSync(local));
}));

test('owned model survives unfinished configuration group and is deleted only when the group is exhausted',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:2}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 deps.researchHelp=async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N';
 const download=deps.download;deps.download=async(o)=>{const file=join(o.destinationRoot,o.filename);return fs.existsSync(file)?{output:file,downloadedBytes:0,reused:true}:download(o);};
 const first=await runAutomation({home,store,deps});assert.equal(first.results[0].status,'completed',why(first));assert.ok(fs.existsSync(join(home,'managed-models','a.gguf')));
 const second=await runAutomation({home,store,deps,force:true});assert.equal(second.results[0].status,'completed',why(second));assert.ok(!fs.existsSync(join(home,'managed-models','a.gguf')));
 await runAutomation({home,store,deps,force:true});assert.equal(counters().executions,2);assert.equal(counters().downloads,1);
}));

test('optional AI ranking reorders only eligible public artifacts and archives safe advisory metadata',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,aiResearch:true,aiModel:'gpt-6.2-sol',aiDailyCallLimit:1}});
 const ineligible=model('oversize',buffers.a);ineligible.weightBytes=20*2**30;
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a),model('b',buffers.b),ineligible]);
 let calls=0;deps.rankResearch=async(o)=>{
  calls++;assert.equal(o.enabled,true);assert.equal(o.model,'gpt-6.2-sol');assert.equal(o.timeoutMs,15000);assert.equal(o.maxOutputTokens,768);
  assert.equal(o.candidates.length,2);assert.ok(o.candidates.every(c=>c.eligible&&!c.installed&&c.id!=='oversize'));
  return {candidates:[o.candidates.find(c=>c.id==='b'),o.candidates.find(c=>c.id==='a')],decision:{source:'openai-responses',model:o.model,usage:{totalTokens:20},reason:'validated-advisory-ranking',selected:[{id:'b',reason:'near-capacity',action:'benchmark'}]}};
 };
 const preview=await runAutomation({home,store,deps,dryRun:true});assert.equal(preview.status,'preview');assert.equal(calls,0);
 const run=await runAutomation({home,store,deps});assert.equal(run.results[0].id,'b');assert.equal(run.aiDecision.source,'openai-responses');assert.equal(run.aiDecision.usage.totalTokens,20);assert.equal(calls,1);assert.equal(counters().executions,1);
 assert.equal(getAutomationStatus({home,store}).archives[0].aiDecision.model,'gpt-6.2-sol');
 // Previously completed b is not considered for ranking again. Only one
 // eligible artifact remains, so the adviser is never called unnecessarily.
 const next=await runAutomation({home,store,deps,force:true});assert.equal(next.results[0].id,'a');assert.equal(next.aiDecision.reason,'insufficient-eligible-candidates');assert.equal(calls,1);
}));
test('invalid or unavailable AI cannot fabricate or mutate a deterministic selection',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,aiResearch:true}});
 const {deps}=fixtureDeps(store,[model('a',buffers.a),model('b',buffers.b)]);
 let deterministic;const preview=await runAutomation({home,store,deps,dryRun:true});deterministic=preview.candidates.find(c=>c.eligible).id;
 deps.rankResearch=async(o)=>({candidates:[{...o.candidates[0],id:'fabricated'},o.candidates[1]],decision:{source:'openai-responses'}});
 const run=await runAutomation({home,store,deps});assert.equal(run.aiDecision.source,'deterministic-fallback');assert.equal(run.results[0].id,deterministic);
}));

test('autonomous balanced research recovers an exact interrupted partial across rotated catalog lanes after normal backoff',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-all',intervalHours:1}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 const nowState={value:Date.now()};const now=()=>nowState.value;
 let requests=0;deps.download=async options=>{
  requests++;assert.equal(options.sha256,hash(buffers.a));
  if(requests===1){
   const d=await downloadHfGguf({...options,dryRun:true});mkdirSync(dirname(d.output),{recursive:true});writeFileSync(join(dirname(d.output),'.resume-'+options.sha256),buffers.a.subarray(0,8));
   throw Object.assign(Error('Download cancelled or timed out'),{downloadedBytes:8,partialPreserved:true});
  }
  return downloadHfGguf({...options,fetchImpl:async(_url,opts)=>{
   assert.equal(opts.headers.range,'bytes=8-');return new Response(buffers.a.subarray(8),{status:206,headers:{'content-range':'bytes 8-'+(buffers.a.length-1)+'/'+buffers.a.length,'content-length':String(buffers.a.length-8)}});
  }});
 };
 const interrupted=await runAutomation({home,store,deps,now});assert.equal(interrupted.status,'partial-or-blocked');assert.equal(requests,1);
 configureAutomation({home,updates:{researchMode:'balanced',maxResearchConfigs:1}});
 deps.researchHelp=async()=> '--n-gpu-layers N';
 // New search lane no longer returns A. Normal cadence/backoff is respected.
 deps.discover=async()=>({variants:[model('b',buffers.b)],errors:[],incomplete:false});
 nowState.value+=2*3600000;
 const result=await runAutomation({home,store,deps,now});
 assert.equal(result.status,'completed',why(result));assert.equal(result.results[0].id,'a');assert.equal(result.results[0].resumedBytes,8);
 assert.equal(requests,2);assert.equal(counters().executions,1);
 assert.ok(!result.results.some(x=>x.id==='b'&&x.status==='completed'));
}));

test('actual flag parser accepts every native research and hosted opt-in preference',()=>exchange(async(home,store)=>{
 let output,err;
 const flags=['--research-mode','balanced','--research-knobs','cache','--max-research-configs','5','--promotion-mode','heldout','--promotion-cases','12','--promotion-min-strict','0.8','--promotion-min-correct-per-minute','2','--max-job-minutes','15','--ai-research','true','--ai-model','gpt-6.2-sol','--ai-daily-call-limit','0','--ai-judge','true','--ai-judge-model','gpt-6.3-astra','--ai-judge-cases','2'];
 assert.equal(await enhancedCli(['automation-config','--home',home,...flags],{say:s=>output=JSON.parse(s),err:s=>err=s}),0,err);
 assert.equal(output.researchMode,'balanced');assert.equal(output.researchKnobs,'cache');assert.equal(output.maxResearchConfigs,5);
 assert.equal(output.promotionMode,'heldout');assert.equal(output.promotionCases,12);assert.equal(output.promotionMinStrict,.8);assert.equal(output.promotionMinCorrectPerMinute,2);assert.equal(output.maxJobMinutes,15);
 assert.equal(output.aiResearch,true);assert.equal(output.aiModel,'gpt-6.2-sol');assert.equal(output.aiDailyCallLimit,0);assert.equal(output.aiJudge,true);assert.equal(output.aiJudgeModel,'gpt-6.3-astra');assert.equal(output.aiJudgeCases,2);
}));

test('adaptive hosted policy dispatches an allowed lane only, persists separate quota, and falls back to measured feedback',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,policyMode:'openai',policyDailyCallLimit:1,policyModel:'gpt-6.3-astra'}});
 const data={a:Buffer.from('GGUF fixture A'),b:Buffer.from('GGUF fixture B'),c:Buffer.from('GGUF fixture C'),d:Buffer.from('GGUF fixture D')};
 const variant=(id,params)=>({...model(id,data[id]),totalParameters:params});
 const {deps,counters}=fixtureDeps(store,[variant('a',10),variant('b',100)]);
 deps.download=async o=>{const file=join(o.destinationRoot,o.filename);const b=data[o.filename[0]];assert.equal(hash(b),o.sha256);writeFileSync(file,b,{flag:'wx'});return{output:file,downloadedBytes:b.length,reused:false};};
 let calls=0;
 deps.planPolicy=async o=>{
  calls++;assert.equal(o.enabled,true);assert.equal(o.model,'gpt-6.3-astra');assert.equal(o.lanes.length,2);
  assert.ok(o.lanes.every(l=>l.prevalidated&&l.available));
  assert.ok(!JSON.stringify(o.summary).includes('fixture/'));
  const lane=o.lanes.find(l=>l.id==='other-family');assert.ok(lane);
  return{actions:[{laneId:lane.id,action:lane.action,rationale:'exploration-value'}],decision:{source:'openai-responses',reason:'validated-advisory-policy',model:o.model,usage:{totalTokens:42},observations:o.summary.observations.length}};
 };
 const fixedPreview=await runAutomation({home,store,deps,dryRun:true});assert.equal(calls,0);assert.equal(fixedPreview.candidates.find(c=>c.eligible).id,'b');
 const r=await runAutomation({home,store,deps});assert.equal(r.results[0].id,'a');assert.equal(r.results[0].policyLane,'other-family');assert.equal(r.policyDecision.source,'openai-responses');assert.equal(r.policyDecision.usage.totalTokens,42);
 assert.equal(getAutomationStatus({home,store}).policyDaily.calls,1);assert.equal(calls,1);
 deps.discover=async()=>({variants:[variant('c',10),variant('d',100)],errors:[],incomplete:false});
 const r2=await runAutomation({home,store,deps,force:true});assert.equal(r2.status,'completed');assert.equal(r2.policyDecision.source,'deterministic-feedback');assert.equal(r2.policyDecision.reason,'daily-policy-call-limit');assert.equal(r2.policyDecision.observations,1);assert.equal(calls,1);assert.equal(counters().executions,2);
 assert.ok(getAutomationStatus({home,store}).archives[0].policyDecision);
}));

test('simulated near-reserve disk blocks new acquisition during partial backoff; due partial resumes and reports remaining bytes',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-all',intervalHours:.01,maxPendingDownloads:2}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 let free=2*2**30+100,requests=0;const t={value:Date.now()},now=()=>t.value;
 deps.diskFree=async()=>free;
 deps.download=async o=>{
  requests++;assert.equal(o.sha256,hash(buffers.a));
  if(requests===1){const d=await downloadHfGguf({...o,dryRun:true});mkdirSync(dirname(d.output),{recursive:true});writeFileSync(join(dirname(d.output),'.resume-'+o.sha256),buffers.a.subarray(0,8));throw Object.assign(Error('Download cancelled or timed out'),{downloadedBytes:8,partialPreserved:true});}
  assert.equal(o.minDiskBytes,2*2**30);return downloadHfGguf({...o,fetchImpl:async(_url,opts)=>{assert.equal(opts.headers.range,'bytes=8-');return new Response(buffers.a.subarray(8),{status:206,headers:{'content-range':'bytes 8-'+(buffers.a.length-1)+'/'+buffers.a.length,'content-length':String(buffers.a.length-8)}})}});
 };
 assert.equal((await runAutomation({home,store,deps,now,force:true})).status,'partial-or-blocked');
 deps.discover=async()=>({variants:[model('b',buffers.b)],errors:[],incomplete:false});
 // B fits the underlying filesystem by itself, but not while preserving A.
 free=2*2**30+buffers.b.length+1;
 const waited=await runAutomation({home,store,deps,now,force:true});assert.equal(requests,1);
 assert.match(waited.reason,/Waiting for an incomplete download/);assert.equal(waited.acquisition.pendingCount,1);
 assert.equal(waited.acquisition.pendingRemainingBytes,buffers.a.length-8);assert.equal(counters().executions,0);
 t.value+=3600000;
 const resumed=await runAutomation({home,store,deps,now,force:true});assert.equal(resumed.status,'completed',why(resumed));assert.equal(resumed.results[0].id,'a');assert.equal(resumed.results[0].resumedBytes,8);assert.equal(requests,2);assert.equal(resumed.acquisitionAfter.pendingCount,0);
}));

test('explicit prelaunch stabilization deferral retains verified artifact, honors ordinary backoff, and retries exact configuration only when due',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,researchMode:'balanced',maxResearchConfigs:1,intervalHours:.01,retention:'delete-after-test'}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 deps.researchHelp=async()=> '--n-gpu-layers N';
 const execute=deps.execute;let invocations=0;
 deps.execute=async o=>{
  invocations++;
  if(invocations>1)return execute(o);
  const row=envelope('plan',{kind:'scheduled-result',automationIdentity:o.config.automationIdentity,completed:false,reportIds:[],stage:'memory-stabilization',failure:'Prelaunch resources did not stabilize',resourceDeferral:{category:'prelaunch-resource-stabilization',reason:'host-swap-outs-changing',runtimeStarted:false},stabilization:{status:'deferred',swapCounterChanges:3}});store.add(row);
  return{results:[{status:'failed',resultId:row.id}]};
 };
 let transfers=0,output;
 deps.download=async o=>{const r=await downloadHfGguf({...o,fetchImpl:async()=>{transfers++;return new Response(buffers.a,{headers:{'content-length':String(buffers.a.length)}})}});output=r.output;return r;};
 const t={value:Date.now()},now=()=>t.value;
 const first=await runAutomation({home,store,deps,now});assert.equal(first.status,'partial-or-blocked');assert.equal(first.results[0].resourceDeferral.runtimeStarted,false);assert.ok(fs.existsSync(output));
 await runAutomation({home,store,deps,now,force:true,modelId:'a'});assert.equal(invocations,1);assert.equal(transfers,1);
 t.value+=3600000;
 const next=await runAutomation({home,store,deps,now,force:true});assert.equal(next.status,'completed');assert.equal(next.results[0].status,'completed');assert.equal(invocations,2);assert.equal(transfers,1);assert.equal(counters().executions,1);
}));

test('one extra guarded owned CUDA attempt after archived global-only swap breach and incomplete isolated perf observation; never third attempt',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,researchMode:'balanced',maxResearchConfigs:1,intervalHours:.01,retention:'keep-all',runtime:'llama.cpp-cuda'}});
 const {deps}=fixtureDeps(store,[model('a',buffers.a)]);
 deps.detect=async()=>({...hw,gpus:[{vendor:'nvidia',totalBytes:8*2**30,freeBytes:7*2**30}],runtimes:{'llama.cpp-cuda':{available:true,version:'fixture-v1',hybrid:true}}});
 deps.researchHelp=async()=> '--n-gpu-layers N';
 let calls=0,transfers=0,output;
 deps.download=async o=>{const r=await downloadHfGguf({...o,fetchImpl:async()=>{transfers++;return new Response(buffers.a,{headers:{'content-length':String(buffers.a.length)}})}});output=r.output;return r;};
 deps.execute=async o=>{
  calls++;const identity=o.config.automationIdentity,artifactId='sha256:'+hash(buffers.a),scheduleRunId='fixture-run-'+calls;
  const perf=envelope('performance',{kind:'run',automationIdentity:identity,artifactId,scheduleRunId,summary:{completed:1},comparable:false});store.add(perf);
  const memorySafety={kind:'llama.cpp-cuda',breach:{code:'host_swap_pressure',phase:'inference'},residency:'gpu-reported-full',strictCudaEvidence:{state:'verified'},peakSwapBytes:0,swapoutDelta:24,processSamples:10,killRequested:true,killAccepted:true,cleanup:{attempted:true,confirmed:true},devicePeakBytes:3*2**30,peakRssBytes:4*2**30,ceilingBytes:8*2**30,minHostAvailableBytes:4*2**30,hostReserveBytes:2*2**30,minGpuFreeBytes:4*2**30,gpuReserveBytes:768*2**20};
  const row=envelope('plan',{kind:'scheduled-result',automationIdentity:identity,artifactId,scheduleRunId,completed:false,stage:'performance',failure:'Host swap-outs increased during guarded workflow',reportIds:[perf.id],memorySafety});store.add(row);
  return{results:[{status:'failed',resultId:row.id}]};
 };
 const t={value:Date.now()},now=()=>t.value;
 const first=await runAutomation({home,store,deps,now});assert.equal(first.status,'partial-or-blocked');assert.equal(calls,1);assert.ok(fs.existsSync(output));
 await runAutomation({home,store,deps,now,modelId:'a',force:true});assert.equal(calls,1);
 t.value+=3600000;
 const second=await runAutomation({home,store,deps,now,force:true});assert.equal(second.status,'partial-or-blocked');assert.equal(second.results[0].retryKind,'global-swap-only-second-attempt');assert.equal(calls,2);assert.equal(transfers,1);
 t.value+=3600000;await runAutomation({home,store,deps,now,force:true});assert.equal(calls,2);assert.ok(fs.existsSync(output));
}));

test('rotated remote catalog incomplete GGUF shape recovers from exact partial header and fully verifies pinned transfer before mock benchmark',()=>exchange(async(home,store)=>{
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
 const str=x=>{const b=Buffer.from(x);return Buffer.concat([u64(b.length),b]);};
 const fields=[['general.architecture','llama'],['llama.block_count',4],['llama.embedding_length',256],['llama.attention.head_count',4],['llama.attention.head_count_kv',2],['llama.attention.key_length',64],['llama.attention.value_length',64],['llama.context_length',8192],['llama.vocab_size',256]];
 const header=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(fields.length),...fields.flatMap(([k,v])=>[str(k),u32(typeof v==='string'?8:4),typeof v==='string'?str(v):u32(v)])]);
 const full=Buffer.concat([header,Buffer.alloc(1024)]),sha=hash(full),prefixSize=header.length+16;
 const a={...model('a',full),shape:{architecture:'llama',layers:4,hiddenSize:256,attentionHeads:4,kvHeads:2,keyHeadDim:64,valueHeadDim:64,contextLength:8192,vocabSize:256,metadataComplete:false,metadataSource:'gguf-header'}};
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.01,researchMode:'off'}});
 const {deps,counters}=fixtureDeps(store,[a]);let requests=0;
 deps.download=async o=>{
  requests++;assert.equal(o.sha256,sha);
  if(requests===1){const d=await downloadHfGguf({...o,dryRun:true});mkdirSync(dirname(d.output),{recursive:true});writeFileSync(join(dirname(d.output),'.resume-'+sha),full.subarray(0,prefixSize));throw Object.assign(Error('Download cancelled or timed out'),{downloadedBytes:prefixSize,partialPreserved:true});}
  return downloadHfGguf({...o,fetchImpl:async(_url,opts)=>{assert.equal(opts.headers.range,'bytes='+prefixSize+'-');return new Response(full.subarray(prefixSize),{status:206,headers:{'content-range':'bytes '+prefixSize+'-'+(full.length-1)+'/'+full.length,'content-length':String(full.length-prefixSize)}})}});
 };
 const t={value:Date.now()},now=()=>t.value;
 const first=await runAutomation({home,store,deps,now});assert.equal(first.status,'partial-or-blocked');assert.equal(requests,1);
 configureAutomation({home,updates:{fitPolicy:'maximum-capacity',researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:2,retention:'delete-after-test'}});
 deps.discover=async()=>({variants:[model('b',buffers.b)],errors:[],incomplete:false});deps.researchHelp=async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N';
 t.value+=3600000;
 const preview=await runAutomation({home,store,deps,now,dryRun:true,force:true});
 const recovered=preview.candidates.find(c=>c.id==='a');assert.ok(recovered?.eligible,recovered?.reason);assert.equal(recovered.variant.shape.metadataSource,'gguf-resumable-prefix');assert.equal(recovered.variant.shape.metadataComplete,true);assert.equal(recovered.acquired.prefixHeader.publisherShaVerified,false);assert.equal(recovered.acquired.prefixHeader.provisional,true);
 const resumed=await runAutomation({home,store,deps,now,force:true});assert.equal(resumed.status,'completed',why(resumed));assert.equal(resumed.results[0].id,'a');assert.equal(resumed.results[0].resumedBytes,prefixSize);assert.equal(counters().executions,1);assert.equal(requests,2);
 // The .resume file has disappeared after publication; the stored descriptor
 // still carries prior provisional metadata. Reconcile from the exact owned
 // complete model, not a nonexistent prefix, then full hash before dispatch.
 const ownedPreview=await runAutomation({home,store,deps,now,dryRun:true,force:true}),ownedCandidate=ownedPreview.candidates.find(c=>c.id==='a');
 assert.ok(ownedCandidate?.eligible,ownedCandidate?.reason);assert.equal(ownedCandidate.variant.shape.metadataSource,'gguf-owned-header');assert.equal(ownedCandidate.acquired.owned,true);assert.equal(ownedCandidate.acquired.ownedHeader.publisherRevalidationRequired,true);
 const next=await runAutomation({home,store,deps,now,force:true});assert.equal(next.status,'completed');assert.equal(next.results[0].id,'a');assert.equal(next.results[0].configuration.id,'batch-256-128');assert.equal(next.results[0].ownedHeader.publisherShaVerified,true);assert.equal(counters().executions,2);assert.equal(requests,2);assert.equal(next.retentionActions[0].status,'deleted');assert.equal(getAutomationStatus({home,store}).ownedArtifacts,0);
}));

async function terminalGroupFixture({cleanupConfirmed=true,retention='delete-after-test',lateHistoricalIntent=false,lowRescan=false,lateCoverageHold=false,lateDual=false}={}){
 return exchange(async(home,store)=>{
  configureAutomation({home,updates:{enabled:true,allowDownloads:true,researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:2,intervalHours:.01,retention}});
  const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]),execute=deps.execute;
  deps.researchHelp=async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N';
  let output,requests=0,runs=0;
  deps.download=async o=>{const d=await downloadHfGguf({...o,fetchImpl:async()=>{requests++;return new Response(buffers.a,{headers:{'content-length':String(buffers.a.length)}})}});output=d.output;return d;};
  deps.execute=async o=>{
   runs++;
   if(runs===1)return execute(o);
   const key=o.config.automationIdentity,artifactId='sha256:'+hash(buffers.a),scheduleRunId='terminal-failure-fixture';
   const result=envelope('plan',{kind:'scheduled-result',automationIdentity:key,artifactId,scheduleRunId,completed:false,stage:'load',failure:'Host swap-outs increased during guarded workflow',reportIds:[],memorySafety:{kind:'llama.cpp-cuda',breach:{code:'host_swap_pressure',phase:'loading'},cleanup:{attempted:true,confirmed:cleanupConfirmed},peakSwapBytes:0}});store.add(result);
   return{results:[{status:'failed',resultId:result.id}]};
  };
  const t={value:Date.now()},now=()=>t.value;
  const first=await runAutomation({home,store,deps,now});assert.equal(first.results[0].status,'completed',why(first));assert.ok(fs.existsSync(output));
  const second=await runAutomation({home,store,deps,now,force:true});assert.equal(second.results[0].status,'failed');assert.ok(fs.existsSync(output));
  const pending=await runAutomation({home,store,deps,now,force:true});assert.ok(fs.existsSync(output));assert.equal(runs,2);
  if(retention==='delete-after-test')assert.equal(pending.retentionActions[0].reason,'pending-retry-or-deferral');
  t.value+=3600000;
  let lateInserted=false;
  if(lateDual){const add=store.add;store.add=row=>{const ok=add(row);if(row.payload.kind==='owned-retention-decision'&&!lateInserted){lateInserted=true;assert(fs.existsSync(join(home,'run.lock'))&&fs.existsSync(join(home,'schedule','run.lock')));add(envelope('plan',{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}));}return ok;};}
  if(lateHistoricalIntent){
   const add=store.add;store.add=row=>{const ok=add(row);if(row.payload.kind==='owned-retention-decision'&&!lateInserted){lateInserted=true;add(envelope('plan',{kind:'domain-reacquisition-intent-v1',planId:'orphan',artifactId:'sha256:'+hash(buffers.a)}));}return ok;};
  }
  if(lowRescan){
   const local=join(home,'b.gguf');writeFileSync(local,buffers.b);
   configureAutomation({home,updates:{modelRoots:[home]}});
   deps.diskFree=async()=>2*2**30+240*2**20;
   let scans=0;deps.discover=async o=>{assert.equal(o.huggingFace,false);scans++;return{variants:[model('b',buffers.b,local)],errors:[],incomplete:false}};
   deps.execute=async o=>{runs++;assert.equal(o.config.candidates[0].id,'b');return execute(o)};
   const done=await runAutomation({home,store,deps,now});
   assert.equal(scans,2);assert.equal(fs.existsSync(output),false);assert.equal(runs,3);assert.equal(requests,1);
   assert.equal(done.results[0].id,'b');const link=store.get(done.results[0].catalogDescriptorId);assert.equal(link.payload.variants[0].id,'b');assert.equal(link.payload.verifiedSha256,hash(buffers.b));return;
  }
  if(lateCoverageHold){
   const {holdOpenPayload}=await import('../../src/enhanced/coverage-completion-hold.js'),{stableHash}=await import('../../src/enhanced/store.js');
   const actual=JSON.parse(fs.readFileSync(join(home,'automation-state.json'))),[baselineKey,baseline]=Object.entries(actual.attempts).find(([,x])=>x.status==='completed');
   const add=store.add;store.add=row=>{const ok=add(row);if(row.payload.kind==='owned-retention-decision'&&!lateInserted){lateInserted=true;const choice={artifactSha:hash(buffers.a),cohortId:'c'.repeat(64),baselineKey,manifest:{fixtureProtocol:'domain-scorecard-v1'},expires:t.value+3600000,known:9,expected:27,quality:{quickStrict:0,quickCorrectPerMinute:0}};add(envelope('plan',holdOpenPayload(choice,{scope:baseline.workloadScope,sourceDigest:'d'.repeat(64),now:t.value,studyPolicy:'all-completed'})));}return ok;};
  }
  const done=await runAutomation({home,store,deps,now,force:true});
  assert.equal(runs,2);assert.equal(requests,1);
  if(lateDual){assert(lateInserted);assert(fs.existsSync(output));assert.equal(done.retentionActions[0].status,'retained');return;}
  if(lateCoverageHold){assert(lateInserted);assert(fs.existsSync(output));assert.equal(done.retentionActions[0].reason,'bounded-exact-partial-domain-completion-hold');assert.equal(done.coverageCompletion.status,'retained-ambiguous-or-unpublished-hold');return;}
  if(lateHistoricalIntent){assert(lateInserted);assert.ok(fs.existsSync(output));assert.equal(done.retentionActions[0].reason,'historical-domain-intent-unresolved');return;}
  if(cleanupConfirmed&&retention==='delete-after-test'){
   assert.equal(fs.existsSync(output),false);assert.equal(done.retentionActions[0].status,'deleted');assert.equal(done.retentionActions[0].guardedCompleted,1);
   assert.deepEqual(done.retentionActions[0].configurations.map(c=>c.status),['guarded-completed','terminal-failure']);
   assert.equal(getAutomationStatus({home,store}).ownedArtifacts,0);
   assert.ok(store.list({kind:'plan',payloadKind:'scheduled-result'}).some(x=>x.payload.completed===true));
   assert.ok(store.list({kind:'plan',payloadKind:'scheduled-result'}).some(x=>x.payload.completed===false));
  }else{
   assert.ok(fs.existsSync(output));assert.equal(getAutomationStatus({home,store}).ownedArtifacts,1);
   if(!cleanupConfirmed&&retention==='delete-after-test')assert.equal(done.retentionActions[0].reason,'failed-runtime-cleanup-unconfirmed');
  }
  assert.equal(counters().executions,1);
 });
}
test('terminal final configuration failure releases exact guarded-success owned model only after normal cooldown',()=>terminalGroupFixture());
test('low disk re-scans local roots after ordinary terminal retention and links actual local dispatch',()=>terminalGroupFixture({lowRescan:true}));
test('fresh historical block after retention intent prevents unlink despite earlier safe phase snapshot',()=>terminalGroupFixture({lateHistoricalIntent:true}));
test('archive-first coverage hold appearing after retention intent prevents unlink even while opt-out',()=>terminalGroupFixture({lateCoverageHold:true}));
test('terminal failure with unconfirmed child cleanup never releases owned model',()=>terminalGroupFixture({cleanupConfirmed:false}));
test('keep-best retains its selected owned model even when configuration group terminal',()=>terminalGroupFixture({retention:'keep-best'}));

async function allFailedGroup({enable=true,retention='delete-after-test',unknownCleanup=false}={}){
 return exchange(async(home,store)=>{
  configureAutomation({home,updates:{enabled:true,allowDownloads:true,researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:2,intervalHours:.01,retention,deleteTerminalFailures:enable}});
  const {deps}=fixtureDeps(store,[model('a',buffers.a)]);deps.researchHelp=async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N';
  let file,runs=0,transfers=0;
  deps.download=async o=>{const d=await downloadHfGguf({...o,fetchImpl:async()=>{transfers++;return new Response(buffers.a,{headers:{'content-length':String(buffers.a.length)}})}});file=d.output;return d;};
  deps.execute=async o=>{
   runs++;
   const artifactId='sha256:'+hash(buffers.a),scheduleRunId='failure-'+runs,key=o.config.automationIdentity;
   const row=envelope('plan',{kind:'scheduled-result',automationIdentity:key,artifactId,scheduleRunId,completed:false,stage:'load',failure:'Required memory telemetry failed',reportIds:[],memorySafety:{kind:'llama.cpp-cuda',breach:{code:'telemetry_unavailable',phase:'loading'},cleanup:{attempted:true,confirmed:!(unknownCleanup&&runs===1)}}});store.add(row);
   return {results:[{status:'failed',resultId:row.id}]};
  };
  const t={value:Date.now()},now=()=>t.value;
  const a=await runAutomation({home,store,deps,now});assert.equal(a.results[0].status,'failed');assert.ok(fs.existsSync(file));
  t.value+=3600000;
  const b=await runAutomation({home,store,deps,now,force:true});assert.equal(b.results[0].status,'failed');assert.ok(fs.existsSync(file));assert.equal(runs,2);assert.equal(transfers,1);
  const blocked=await runAutomation({home,store,deps,now,force:true});assert.ok(fs.existsSync(file));assert.equal(runs,2);
  if(retention==='delete-after-test')assert.equal(blocked.retentionActions[0].reason,'pending-retry-or-deferral');
  t.value+=3600000;
  const done=await runAutomation({home,store,deps,now,force:true});
  assert.equal(runs,2);assert.equal(transfers,1);
  const decisions=store.list({kind:'plan',payloadKind:'owned-retention-decision'});
  if(enable&&retention==='delete-after-test'&&!unknownCleanup){
   assert.ok(!fs.existsSync(file));const proof=done.retentionActions[0];assert.equal(proof.status,'deleted');assert.equal(proof.guardedCompleted,0);assert.equal(proof.failureEvidence.length,2);
   assert.equal(decisions.length,1);assert.equal(decisions[0].payload.noScore,true);assert.equal(decisions[0].payload.status,'verified-terminal-pending-unlink');
   assert.ok(decisions[0].payload.failureEvidence.every(e=>e.category==='telemetry_unavailable'&&e.cleanupConfirmed));
   assert.equal(getAutomationStatus({home,store}).best,null);
  }else{
   assert.ok(fs.existsSync(file));assert.equal(decisions.length,0);
   if(retention==='delete-after-test'&&!enable&&!unknownCleanup)assert.equal(done.retentionActions[0].reason,'no-completed-guarded-benchmark');
   if(retention==='delete-after-test'&&unknownCleanup)assert.equal(done.retentionActions[0].reason,'failed-runtime-cleanup-unconfirmed');
  }
 });
}
test('explicit all-terminal-failure deletion archives exact categorical proof before reclaim, no score',()=>allFailedGroup());
test('default policy retains all-failed model',()=>allFailedGroup({enable:false}));
test('all-failed deletion never removes model with unknown cleanup',()=>allFailedGroup({unknownCleanup:true}));
test('explicit all-failure cleanup is inactive under keep-best',()=>allFailedGroup({retention:'keep-best'}));

test('exact owned reuse still requires full publisher SHA even if prior ownership metadata seems to match a changed file',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:2,retention:'keep-all'}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 deps.researchHelp=async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N';
 let output,transfers=0;
 deps.download=async o=>{const d=await downloadHfGguf({...o,fetchImpl:async()=>{transfers++;return new Response(buffers.a,{headers:{'content-length':String(buffers.a.length)}})}});output=d.output;return d;};
 const first=await runAutomation({home,store,deps});assert.equal(first.status,'completed',why(first));
 const changed=Buffer.from(buffers.a);changed[changed.length-1]^=1;writeFileSync(output,changed);
 // Simulate a misleading prior metadata cache that agrees with changed inode
 // timestamps; the content digest must still be independently revalidated.
 const stateFile=join(home,'automation-state.json'),state=JSON.parse(fs.readFileSync(stateFile,'utf8'));
 const {exactStat,metadataIdentity}=await import('../../src/enhanced/file-identity.js');Object.assign(state.owned[hash(buffers.a)],metadataIdentity(await exactStat(o=>fs.promises.lstat(output,o))));writeFileSync(stateFile,JSON.stringify(state));
 const second=await runAutomation({home,store,deps,force:true});assert.equal(second.status,'partial-or-blocked');
 assert.match(second.results[0].reason,/checksum mismatch/);assert.equal(counters().executions,1);assert.equal(transfers,1);assert.deepEqual(fs.readFileSync(output),changed);
}));
test('opt-in staged model promotion retains only exact owned artifact, ordinary discovery continues, and study does not replace winner',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',researchMode:'balanced',researchKnobs:'all',maxResearchConfigs:1,maxCandidates:1,stagedStudy:true,maxContextTokens:4096,maxRunMinutes:10,stagedStudyMinutes:4}});
 const {deps}=fixtureDeps(store,[model('a',buffers.a),model('b',buffers.b)]);
 deps.researchHelp=async()=> '--n-gpu-layers N\n--ctx-size N';
 let ordinary=0,studies=0,downloads=0;const normalExecute=deps.execute;
 deps.download=async opts=>{downloads++;const p=await downloadHfGguf({...opts,dryRun:true});mkdirSync(dirname(p.output),{recursive:true});writeFileSync(p.output,buffers[opts.filename[0]],{flag:'wx'});return {output:p.output,downloadedBytes:buffers[opts.filename[0]].length,reused:false};};
 deps.execute=async req=>{
  const config=req.config;if(!config.benchmark.study){ordinary++;return normalExecute(req);}
  studies++;const c=config.candidates[0],artifactId='sha256:'+c.sha256,scheduleRunId='staged-'+studies;
  if(studies===1){
   assert.equal(config.benchmark.study.kind,'context');
   const report=envelope('plan',{kind:'scheduled-study',automationIdentity:config.automationIdentity,artifactId,scheduleRunId,studyIdentity:config.benchmark.study.identity,workload:config.benchmark.study.workload,matched:true,repetitions:1,strictSuccessRate:1,report:contextStudyFixture(config.benchmark.study.contextStudy)});store.add(report);
   const result=envelope('plan',{kind:'scheduled-result',automationIdentity:config.automationIdentity,artifactId,scheduleRunId,completed:true,reportIds:[report.id],memorySafety:contextGuardFixture(c.backend.kind)});store.add(result);return{executed:1,results:[{status:'completed',resultId:result.id}]};
  }
  assert.equal(config.benchmark.study.kind,'sampling');
  // Explicitly unsupported / incomplete with confirmed owned cleanup.
  const result=envelope('plan',{kind:'scheduled-result',automationIdentity:config.automationIdentity,artifactId,scheduleRunId,completed:false,reportIds:[],memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}}});store.add(result);return{executed:1,results:[{status:'failed',resultId:result.id}]};
 };
 const r1=await runAutomation({home,store,deps});assert.equal(ordinary,1);assert.equal(studies,1);assert.equal(downloads,1);assert.ok(r1.stagedStudy.active);assert.equal(r1.stagedStudy.active.results.length,1);assert.equal(getAutomationStatus({home,store}).ownedArtifacts,1);
 const r2=await runAutomation({home,store,deps,force:true});assert.equal(ordinary,2);assert.equal(studies,2);assert.equal(downloads,2);assert.equal(r2.stagedStudy.active,null);assert.equal(r2.stagedStudy.history.at(-1).reason,'study-lifecycle-incomplete');assert.ok(r2.best?.model);assert.equal(r2.best.benchmarkMode,'agent');assert.equal(getAutomationStatus({home,store}).ownedArtifacts,0);
}));
test('verified canonical managed public counterpart suppresses only exact local alias, including rotated discovery',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-all',researchMode:'balanced',researchKnobs:'all',maxResearchConfigs:1}});
 const publicModel=model('a',buffers.a),{deps}=fixtureDeps(store,[publicModel]);
 deps.researchHelp=async()=> '--ctx-size N\n--n-gpu-layers N';
 let ownedPath;
 deps.download=async opts=>{const p=await downloadHfGguf({...opts,dryRun:true});mkdirSync(dirname(p.output),{recursive:true});writeFileSync(p.output,buffers.a,{flag:'wx'});ownedPath=p.output;return {output:p.output,downloadedBytes:buffers.a.length,reused:false};};
 const r=await runAutomation({home,store,deps});assert.equal(r.results[0].status,'completed');assert.ok(ownedPath);
 const copiedPath=join(home,'copied.gguf');writeFileSync(copiedPath,buffers.a);const linkPath=join(home,'link.gguf');fs.symlinkSync(ownedPath,linkPath);
 const aliases=[model('exact-local',buffers.a,ownedPath),model('separate-copy',buffers.a,copiedPath),model('symlink-local',buffers.a,linkPath)];
 deps.discover=async()=>({variants:aliases,errors:[],incomplete:false});
 const preview=await previewAutomation({home,store,refresh:true,deps});
 assert.ok(preview.candidates.some(c=>c.id==='a'&&c.acquired?.owned));assert.ok(!preview.candidates.some(c=>c.id==='exact-local'));assert.ok(preview.candidates.some(c=>c.id==='separate-copy'));assert.ok(preview.candidates.some(c=>c.id==='symlink-local'));
 assert.equal(preview.suppressedManagedAliases.length,1);assert.equal(preview.suppressedManagedAliases[0].sha256,hash(buffers.a));assert.equal(preview.suppressedManagedAliases[0].identity,'exact-canonical-owned-file');
 // Changed mtime invalidates exact ownership; never suppress an unverified alias.
 fs.utimesSync(ownedPath,new Date(),new Date(Date.now()+60000));
 const changed=await previewAutomation({home,store,refresh:true,deps});assert.ok(changed.candidates.some(c=>c.id==='exact-local'));assert.equal(changed.suppressedManagedAliases.length,0);
}));

async function coverageResumeFixture({hold=false,balanced=false,releaseMode='complete',fairness=false,initialBest=false}={}){return exchange(async(home,store)=>{
 const {coverageManifest,runCoverageBatch,hardwareProfile}=await import('../../src/enhanced/coverage-resume.js');
 const {finalizeCoverageBatch}=await import('../../src/enhanced/coverage-finalization.js');
 const {stableHash}=await import('../../src/enhanced/store.js');
 const X='a'.repeat(64),rev='a'.repeat(40),runtime='llama.cpp-cpu';
 const hardware={...hw,source:'detected',release:'fixture',cpu:{...hw.cpu,logicalCores:4},memory:{...hw.memory,unified:false}};
 const files=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:X,gitBlob:rev}],sourceProof={protocol:'verified-git-closure-v1',commit:rev,files,closureDigest:stableHash(files)};
 const sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+X,memoryMiB:256,cpus:1,maxPids:64};
 const guard={kind:runtime,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:100,peakRssBytes:100,ceilingBytes:200,hostReserveBytes:50,gpuReserveBytes:0,minHostAvailableBytes:100,processSamples:4,sampleIntervalMs:200,residency:'cpu'};
 let downloads=0,ordinary=0,reuse=0,otherOrdinary=0,otherDownloads=0,seen=[],identity,t=Date.now(),source=sourceProof;
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:initialBest?'keep-best':hold?'delete-after-test':'keep-all',intervalHours:.05,...(balanced?{researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:1}:{}),maxCandidates:1,domainStudy:true,domainResume:true,domainCases:9,domainMinutes:10,...(hold?{domainStudyPolicy:'all-completed'}:{}),promotionMode:'heldout',promotionCases:9}});
 const variant=model('a',buffers.a),other=model('b',buffers.b);let variants=initialBest?[other]:[variant];
 const deps={detect:async()=>hardware,discover:async()=>({variants,errors:[],incomplete:false}),verifyRunnerSource:async()=>source,researchHelp:async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N',sandboxChoice:async()=>'fixture-image',verifySandbox:async()=>sandbox,
  download:async options=>{const data=options.filename===other.files[0].path?buffers.b:buffers.a;if(data===buffers.b)otherDownloads++;else downloads++;const p=await downloadHfGguf({...options,dryRun:true});mkdirSync(dirname(p.output),{recursive:true});writeFileSync(p.output,data,{flag:'wx'});return {output:p.output,downloadedBytes:data.length,reused:false};},
  execute:async({config})=>{
   const c=config.candidates[0],adapter={kind:runtime,model:c.modelName},artifactId='sha256:'+c.sha256,scheduleRunId='fixture-'+(ordinary+reuse+otherOrdinary+1);
   const record=(kind,payload)=>{const r=envelope(kind,{...payload,scheduled:true,scheduleRunId,artifactId,automationIdentity:config.automationIdentity});store.add(r);return r.id};
   const reportIds=[];
   if(c.id==='b'){
    assert(!config.coverageOnly);otherOrdinary++;
    reportIds.push(record('agent',{kind:'run',level:'quick',requestedCases:4,completedCases:4,summary:{measured:4,attempted:4,strictSuccessRate:1,correctTasksPerMinute:10,infrastructureFailures:0,disabled:0,cancelled:0,timeouts:0}}));
    const lifecycleId=record('plan',{kind:'scheduled-result',completed:true,failure:null,reportIds,memorySafety:guard,engineEvidence:{version:'fixture-v1'},hardware});
    return {executed:1,results:[{status:'completed',resultId:lifecycleId}]};
   }
   if(!config.coverageOnly){
    ordinary++;
    assert.equal(config.domainStudy.resume,true);
    for(const [level,n] of [['quick',4],['standard-heldout-screening',9]])reportIds.push(record('agent',{kind:'run',level,requestedCases:n,completedCases:n,caseIds:Array.from({length:n},(_,i)=>level+i),summary:{measured:n,attempted:n,strictSuccessRate:hold?0:1,correctTasksPerMinute:hold?0:10,infrastructureFailures:0,disabled:0,cancelled:0,timeouts:0}}));
    identity=coverageManifest({protocol:'domain-scorecard-v1',artifactSha256:c.sha256,revision:c.revision,instance:X,engine:{executable:X,version:'fixture-v1',libraries:[]},hardware:hardwareProfile(hardware,runtime),launchConfig:c.backend.config,actualConfig:{...c.backend.config,contextTokens:config.benchmark.contextTokens},args:['-m','fixture'],sandbox,budget:{context:config.benchmark.contextTokens,maxTokens:768,timeoutMs:60000,requestTimeoutMs:30000},adapter,runnerHashes:Object.fromEntries(['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'].map(k=>[k,X])),residency:'cpu',runnerSourceProof:sourceProof});
   }else{
    reuse++;assert.equal(config.coverageExpectedCohort,identity.cohortId);assert.equal(c.modelPath.includes('managed-models'),true);assert.equal(config.domainStudy.resume,true);
    assert.equal(downloads,1);
    if(releaseMode==='failed'){const life=record('plan',{kind:'scheduled-result',completed:false,failure:'exact-cohort mismatch',reportIds:[],memorySafety:guard,engineEvidence:{version:'fixture-v1'},hardware});return{executed:1,results:[{status:'failed',resultId:life}]};}
   }
   const result=await runCoverageBatch({identity,store,adapter,sandbox,batchCap:9,maxStudyMs:300000,record,suite:async({cases})=>{
    // The ordinary job stops after one observation; reuse only fills untouched IDs.
    const attempted=config.coverageOnly||hold?cases:cases.slice(0,1);
    for(const item of attempted){assert(!seen.includes(item.id));seen.push(item.id);}
    return {results:attempted.map(item=>({id:item.id,version:item.version,category:item.category,mode:item.mode,seed:item.seed,budget:identity.manifest.budget,model:adapter.model,adapter:adapter.kind,framework:'reference',frameworkVersion:null,fixtureHash:hash(Buffer.from(JSON.stringify(item.fixture))),isolation:item.mode==='agent'?sandbox:null,status:hold?'model_failure':'completed',strictSuccess:!hold,elapsedSeconds:2}))};
   }});
   const batchId=record('plan',result);reportIds.push(batchId);
   const lifecycleId=record('plan',{kind:'scheduled-result',completed:true,failure:null,reportIds,memorySafety:guard,engineEvidence:{version:'fixture-v1'},hardware});
   const finalization=await finalizeCoverageBatch({store,batchId,lifecycleId,verifySource:async()=>sourceProof});assert(finalization);record('plan',finalization);
   return {executed:1,results:[{status:'completed',resultId:lifecycleId}]};
  }};
 if(initialBest){const leading=await runAutomation({home,store,deps,now:()=>t});assert.equal(leading.status,'completed',why(leading));assert.equal(otherOrdinary,1);assert.equal(leading.best.sha256,hash(buffers.b));variants=[variant];t+=6*60000;}
 const r=await runAutomation({home,store,deps,now:()=>t});
 if(hold){
  const readState=()=>JSON.parse(fs.readFileSync(join(home,'automation-state.json'))),sha=hash(buffers.a),first=readState();
  assert.equal(r.status,'completed',why(r));assert.equal(downloads,1);assert.equal(ordinary,1);assert(first.coverageCompletion?.active,JSON.stringify(r.retentionActions));assert.equal(first.coverageCompletion.active.cohortId,identity.cohortId);assert.equal(first.coverageCompletion.active.known,9);assert.equal(first.coverageCompletion.active.quality.quickStrict,0);assert.equal(first.owned[sha].deletedAt,undefined);assert(fs.existsSync(first.owned[sha].file));
  if(releaseMode==='stale'){source={...sourceProof,commit:'c'.repeat(40)};t+=6*60000;const stopped=await runAutomation({home,store,deps,now:()=>t});assert.equal(readState().coverageCompletion.active,null);assert.equal(stopped.coverageCompletion.reason,'runner-source-changed');assert.equal(seen.length,balanced?9:18);return;}
  if(['orphan-disabled','orphan-disabled-unknown','forged-released','invalid-active'].includes(releaseMode)){
   const interrupted=readState(),h=interrupted.coverageCompletion.active;
   if(releaseMode==='forged-released'){
    interrupted.coverageCompletion.active=null;
    interrupted.coverageCompletion.used[h.key]={...interrupted.coverageCompletion.used[h.key],status:'released',releaseArchiveId:'fabricated-release',releaseArchiveDigest:'f'.repeat(64),reason:'cohort-completed',finishedAt:t};
   }else if(releaseMode==='invalid-active')interrupted.coverageCompletion.active.archiveDigest='f'.repeat(64);
   else delete interrupted.coverageCompletion;
   if(releaseMode==='orphan-disabled-unknown')interrupted.coverageReuse[h.cohortId]={artifactSha:sha,status:'unknown-cleanup',terminal:true,pending:null,calls:1};
   writeFileSync(join(home,'automation-state.json'),JSON.stringify(interrupted));
   configureAutomation({home,updates:{domainStudy:false,domainResume:false}});
   const observedBefore=seen.length;t+=6*60000;
   const stopped=await runAutomation({home,store,deps,now:()=>t}),after=readState();
   assert.equal(seen.length,observedBefore);assert.equal(downloads,1);assert.equal(ordinary,1);
   if(releaseMode==='orphan-disabled'){
    assert.equal(after.coverageCompletion.active,null);assert.equal(stopped.coverageCompletion.reason,'domain-completion-disabled');
    const released=after.coverageCompletion.used[h.key];assert.equal(released.status,'released');assert.equal(store.get(released.releaseArchiveId).payload.holdDigest,h.archiveDigest);
    assert(after.owned[sha].deletedAt);assert.equal(fs.existsSync(first.owned[sha].file),false);
   }else{
    assert(!after.owned[sha].deletedAt);assert(fs.existsSync(first.owned[sha].file));
    if(releaseMode==='orphan-disabled-unknown')assert.equal(after.coverageCompletion.active.cohortId,h.cohortId);
    else assert.match(stopped.coverageCompletion.status,/retained.*ambiguous/);
    assert.equal(store.list({kind:'plan',payloadKind:'coverage-completion-release-v1'}).length,0);
   }
   return;
  }
  if(releaseMode==='failed'){t+=6*60000;const stopped=await runAutomation({home,store,deps,now:()=>t});assert.equal(readState().coverageCompletion.active,null);assert.equal(stopped.coverageCompletion.reason,'cohort-unmatched');assert.equal(seen.length,9);return;}
  if(releaseMode==='expired'){t+=49*3600000;const stopped=await runAutomation({home,store,deps,now:()=>t});assert.equal(readState().coverageCompletion.active,null);assert.equal(stopped.coverageCompletion.reason,'completion-expired');return;}
  const proofRecord=store.get(first.coverageCompletion.active.archiveId);assert.equal(proofRecord.payload.cohortId,identity.cohortId);
  if(releaseMode==='orphan'){
   // Simulate interruption after append of the exact new hold, before its
   // state pointer was published. No runtime/acquisition is invented.
   const orphanState=readState();delete orphanState.coverageCompletion;writeFileSync(join(home,'automation-state.json'),JSON.stringify(orphanState));
  }
  for(let i=0;i<7&&(readState().coverageCompletion?.active||releaseMode==='orphan'&&i===0);i++){
   // After the first dedicated hold batch, the following cycle remains an
   // ordinary opportunity. Introduce a new independent candidate then.
   if(fairness&&reuse===1)variants=[other];
   t+=6*60000;const cycle=await runAutomation({home,store,deps,now:()=>t});assert.equal(cycle.status,'completed',why(cycle));
   if(fairness&&otherOrdinary){assert.equal(cycle.historicalDomainCadence.decision,'ordinary-slot');assert.equal(cycle.results[0].id,'b');}
  }
  if(fairness){assert.equal(otherOrdinary,1);assert.equal(otherDownloads,1);}
  if(initialBest){assert.equal(otherOrdinary,1);assert.equal(otherDownloads,1);assert.equal(readState().best.sha256,hash(buffers.b));assert(!readState().owned[hash(buffers.b)].deletedAt);}

  assert.equal(seen.length,27);assert.equal(new Set(seen).size,27);assert.equal(ordinary,1);assert.equal(downloads,1);assert.equal(reuse,2);assert.equal(readState().coverageCompletion.active,null);
  t+=6*60000;await runAutomation({home,store,deps,now:()=>t});assert(readState().owned[sha].deletedAt);assert.equal(fs.existsSync(first.owned[sha].file),false);assert.equal(Object.keys(readState().coverageCompletion.used).length,1);assert.equal(store.list({kind:'plan',payloadKind:'coverage-completion-hold-v1'}).length,1);return;
 }
 assert.equal(r.status,'completed',r.reason);assert.equal(downloads,1);assert.equal(ordinary,1);assert.equal(reuse,1);assert.equal(seen.length,10);assert.equal(r.coverageReuse.status,'partial');
 const next=await runAutomation({home,store,deps,force:true});
 assert.equal(next.status,'completed',next.reason);assert.equal(downloads,1);assert.equal(ordinary,1);assert.equal(reuse,1); // one-hour reuse backoff
});}

test('automatic domain resume after ordinary admission reuses retained canonical artifact once without acquisition or baseline replay',()=>coverageResumeFixture());
test('delete-after-test exact partial hold completes 27 unique observed cases and then releases ordinary artifact',()=>coverageResumeFixture({hold:true}));
test('balanced terminal group exact partial hold completes without repeated ordinary configuration',()=>coverageResumeFixture({hold:true,balanced:true}));
test('active exact hold does not starve ordinary discovery between dedicated slots',()=>coverageResumeFixture({hold:true,balanced:true,fairness:true}));
test('keep-best retains leading artifact while weaker terminal partial receives one bounded hold',()=>coverageResumeFixture({hold:true,balanced:true,initialBest:true}));
test('stale runner source releases hold without cross-cohort reuse',()=>coverageResumeFixture({hold:true,balanced:true,releaseMode:'stale'}));
test('expired hold releases without inventing missing scorecard cases',()=>coverageResumeFixture({hold:true,balanced:true,releaseMode:'expired'}));
test('terminal exact-cohort failed reuse releases hold without pretending full coverage',()=>coverageResumeFixture({hold:true,balanced:true,releaseMode:'failed'}));
test('restart recovers archive-first orphan exact hold and never repeats its opportunity',()=>coverageResumeFixture({hold:true,balanced:true,releaseMode:'orphan'}));
test('archive-first orphan is recovered even after opt-out and exact release permits original nonbalanced cleanup',()=>coverageResumeFixture({hold:true,releaseMode:'orphan-disabled'}));
test('archive-first orphan after opt-out with unknown cleanup stays retained',()=>coverageResumeFixture({hold:true,balanced:true,releaseMode:'orphan-disabled-unknown'}));
test('forged used release cannot hide open hold or authorize nonbalanced cleanup',()=>coverageResumeFixture({hold:true,releaseMode:'forged-released'}));
test('invalid active hold pointer after opt-out blocks removal',()=>coverageResumeFixture({hold:true,balanced:true,releaseMode:'invalid-active'}));

test('EAGLE3 architecture is static draft-only; no standalone download and no fabricated benchmark',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',benchmarkMode:'inference'}});
 const draft=model('a',buffers.a);
 draft.shape={...draft.shape,architecture:'eagle3'};draft.baseModel='amazon/GPT-OSS-20B-P-EAGLE';
 const target={...model('b',buffers.b),repo:'fixture/Eagle-target-name'};
 const {deps,counters}=fixtureDeps(store,[draft,target]);
 const preview=await previewAutomation({home,store,refresh:true,deps});
 const d=preview.candidates.find(x=>x.id==='a'),t=preview.candidates.find(x=>x.id==='b');
 assert.equal(d.eligible,false);assert.equal(d.modelRole.role,'speculative-draft');assert.equal(t.eligible,true);
 const manual=await runAutomation({home,store,deps,modelId:'a',force:true});
 assert.equal(counters().downloads,0);assert.equal(counters().executions,0);
 assert.equal(manual.staticModelRoleRejections.length,1);
 assert.equal(manual.staticModelRoleRejections[0].measured,false);assert.equal(manual.staticModelRoleRejections[0].runtimeStarted,false);
 assert.equal(getAutomationStatus({home,store}).completed,0);
}));

test('late draft-only role from real workflow guard is archived as static rejection, not benchmark failure',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',benchmarkMode:'inference'}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 deps.execute=async()=>({results:[],guardStops:[{category:'static-standalone-role-incompatible',measured:false,runtimeStarted:false,reason:'EAGLE3 requires separate target',modelRole:{schema:1,architecture:'eagle3',role:'speculative-draft',standaloneEligible:false,reason:'EAGLE3 requires separate target'}}]});
 const result=await runAutomation({home,store,deps});
 assert.equal(counters().downloads,1);assert.equal(result.results[0].status,'skipped');assert.equal(result.results[0].measured,false);
 assert.equal(result.results[0].runtimeStarted,false);assert.equal(store.get(result.results[0].archiveIds[0]).payload.kind,'static-model-role-rejection');
 assert.equal(getAutomationStatus({home,store}).completed,0);
 assert.ok(fs.existsSync(join(home,'managed-models','a.gguf')));
}));

test('owned static pre-dispatch blocker survives crash intent; two committed headroom samples re-admit, never duplicate measured work',()=>exchange(async(home,store)=>{
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
 const str=x=>{const b=Buffer.from(x);return Buffer.concat([u64(b.length),b]);};
 const fields=[['general.architecture','llama'],['llama.block_count',4],['llama.embedding_length',256],['llama.attention.head_count',4],['llama.attention.head_count_kv',2],['llama.attention.key_length',64],['llama.attention.value_length',64],['llama.context_length',8192],['llama.vocab_size',256]];
 const header=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(fields.length),...fields.flatMap(([k,v])=>[str(k),u32(typeof v==='string'?8:4),typeof v==='string'?str(v):u32(v)])]),full=Buffer.concat([header,Buffer.alloc(1024)]),sha=hash(full);
 const a=model('a',full);a.shape={...a.shape,vocabSize:256,metadataComplete:true,metadataSource:'gguf-header'};
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,fitPolicy:'maximum-capacity',maxMemoryGiB:.25,retention:'keep-all'}});
 const managed=join(home,'managed-models');mkdirSync(managed,{mode:0o700});
 const plan=await downloadHfGguf({repo:a.repo,revision:a.revision,filename:a.files[0].path,sizeBytes:full.length,sha256:sha,destinationRoot:managed,maxDownloadBytes:full.length,minDiskBytes:0,resume:true,dryRun:true});
 mkdirSync(dirname(plan.output),{recursive:true,mode:0o700});writeFileSync(plan.output,full,{mode:0o600});
 const {exactStat,metadataIdentity}=await import('../../src/enhanced/file-identity.js');
 const stateFile=join(home,'automation-state.json'),state={schema:1,lastStartedAt:null,lastFinishedAt:null,nextDueAt:null,failures:0,attempts:{},owned:{[sha]:{file:plan.output,sha256:sha,size:full.length,...metadataIdentity(await exactStat(o=>fs.promises.lstat(plan.output,o))),sourceVariant:a}},best:null,lastCycleId:null};
 writeFileSync(stateFile,JSON.stringify(state));
 const {deps,counters}=fixtureDeps(store,[a]);let t=Date.now(),now=()=>t;
 const first=await runAutomation({home,store,deps,now,force:true});
 assert.equal(first.admissionDecisions[0].state,'blocked');assert.equal(counters().executions,0);
 let saved=JSON.parse(fs.readFileSync(stateFile));assert.ok(store.get(saved.admissionEvidence[sha].archiveId));
 configureAutomation({home,updates:{maxMemoryGiB:8}});
 t+=20000;
 const positive=await runAutomation({home,store,deps,now,force:true});
 assert.equal(positive.admissionDecisions[0].state,'observing');assert.equal(counters().executions,0);
 // Simulated crash after the write-ahead intent and before final archive/state
 // publication: discard favorable samples rather than admitting from them.
 saved=JSON.parse(fs.readFileSync(stateFile));saved.admissionEvidence[sha]={...saved.admissionEvidence[sha],pending:true,archiveId:null};writeFileSync(stateFile,JSON.stringify(saved));
 t+=20000;
 const recovered=await runAutomation({home,store,deps,now,force:true});
 assert.equal(recovered.admissionDecisions[0].state,'observing');assert.equal(counters().executions,0);
 t+=20000;
 const readmitted=await runAutomation({home,store,deps,now,force:true});
 assert.equal(readmitted.admissionDecisions[0].state,'readmitted');assert.equal(counters().executions,1);assert.equal(counters().downloads,0);
 t+=20000;await runAutomation({home,store,deps,now,force:true});assert.equal(counters().executions,1);
 assert.ok(fs.existsSync(plan.output));
}));

test('practical promotion scopes do not reuse prior quick archives or mix six/twelve case plans',()=>exchange(async(home,store)=>{
 const {deps}=fixtureDeps(store,[]);
 const old=(await previewAutomation({home,store,deps})).scope;
 configureAutomation({home,updates:{promotionMode:'heldout',promotionCases:6}});
 assert.equal((await previewAutomation({home,store,deps})).scope,old);
 configureAutomation({home,updates:{promotionProtocol:'practical-heldout-v2'}});
 const six=(await previewAutomation({home,store,deps})).scope;assert.notEqual(six,old);
 configureAutomation({home,updates:{promotionCases:12}});
 const twelve=(await previewAutomation({home,store,deps})).scope;assert.notEqual(twelve,six);
 configureAutomation({home,updates:{promotionProtocol:'badgr.synthetic.v1'}});
 assert.equal((await previewAutomation({home,store,deps})).scope,old);
}));
test('CLI selects practical v2 with a balanced cap and keeps ordinary v1 unchanged',()=>exchange(async(home)=>{
 let output,err;
 const io={say:s=>output=JSON.parse(s),err:s=>err=s};
 assert.equal(await enhancedCli(['automation-config','--home',home,'--promotion-mode','heldout','--promotion-protocol','practical-heldout-v2','--promotion-cases','6'],io),0,err);
 assert.equal(output.promotionProtocol,'practical-heldout-v2');assert.equal(output.promotionCases,6);
 assert.notEqual(await enhancedCli(['automation-config','--home',home,'--promotion-cases','8'],io),0);
 assert.equal(await enhancedCli(['automation-config','--home',home,'--promotion-protocol','badgr.synthetic.v1','--promotion-cases','8'],io),0,err);assert.equal(output.promotionProtocol,'badgr.synthetic.v1');
}));

async function cachePressureFixture({lateHistoricalIntent=false,lowRescan=false,lateCoverageHold=false,lateDual=false}={}){return exchange(async(home,store)=>{
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
 const str=x=>{const b=Buffer.from(x);return Buffer.concat([u64(b.length),b]);};
 const fields=[['general.architecture','eagle3'],['eagle3.block_count',4],['eagle3.embedding_length',256],['eagle3.attention.head_count',4],['eagle3.attention.head_count_kv',2],['eagle3.attention.key_length',64],['eagle3.attention.value_length',64],['eagle3.context_length',8192],['eagle3.vocab_size',256]];
 const h=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(fields.length),...fields.flatMap(([k,v])=>[str(k),u32(typeof v==='string'?8:4),typeof v==='string'?str(v):u32(v)])]);
 const block=Buffer.alloc(2**20,42),dig=createHash('sha256').update(h);for(let i=0;i<129;i++)dig.update(block);const sha=dig.digest('hex'),bytes=h.length+129*2**20;
 const draft={...model('draft',Buffer.from('placeholder')),weightBytes:bytes,files:[{path:'draft.gguf',sizeBytes:bytes,sha256:sha}],shape:{architecture:'eagle3',layers:4,hiddenSize:256,attentionHeads:4,kvHeads:2,keyHeadDim:64,valueHeadDim:64,contextLength:8192,vocabSize:256,metadataComplete:true,metadataSource:'gguf-header'}};
 const target=model('b',buffers.b);
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-all',ownedCachePolicy:'retain'}});
 const managed=join(home,'managed-models');mkdirSync(managed,{mode:0o700});
 const plan=await downloadHfGguf({repo:draft.repo,revision:draft.revision,filename:'draft.gguf',sha256:sha,sizeBytes:bytes,destinationRoot:managed,maxDownloadBytes:bytes,minDiskBytes:0,resume:true,dryRun:true});
 mkdirSync(dirname(plan.output),{recursive:true,mode:0o700});const fd=fs.openSync(plan.output,'wx',0o600);try{fs.writeSync(fd,h);for(let i=0;i<129;i++)fs.writeSync(fd,block);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 const {exactStat,metadataIdentity}=await import('../../src/enhanced/file-identity.js');
 const stateFile=join(home,'automation-state.json'),own={file:plan.output,sha256:sha,size:bytes,...metadataIdentity(await exactStat(o=>fs.promises.lstat(plan.output,o))),sourceVariant:draft,cacheEvictionEligible:true};
 const seed={schema:1,lastStartedAt:null,lastFinishedAt:null,nextDueAt:null,failures:0,attempts:{},owned:{[sha]:own},best:null,lastCycleId:null};
 writeFileSync(stateFile,JSON.stringify(seed));
 const {deps,counters}=fixtureDeps(store,[draft,target]);
 if(lowRescan){
  const local=join(home,'local.gguf');writeFileSync(local,buffers.b);
  const remote={...target,weightBytes:32.5*2**20,files:[{...target.files[0],sizeBytes:32.5*2**20}]};
  configureAutomation({home,updates:{ownedCachePolicy:'evict-reacquirable',modelRoots:[home],intervalHours:.05}});
  deps.diskFree=async()=>2*2**30+32*2**20+(fs.existsSync(plan.output)?0:bytes);
  let scans=0;
  deps.discover=async o=>{if(o.huggingFace)return{variants:[draft,remote],errors:[],incomplete:false};scans++;return{variants:[model('local',buffers.b,local)],errors:[],incomplete:false}};
  await previewAutomation({home,store,refresh:true,deps});
  const result=await runAutomation({home,store,deps});
  // Strict cache eviction deliberately remains POSIX-only; Windows lacks a
  // verified delete-by-handle primitive. There must be no fake reclaim or
  // second scan when eviction is denied, but ordinary eligible local work
  // must still run and archive its own exact fresh descriptor.
  if(process.platform==='win32'){
   assert.equal(scans,1);assert.equal(fs.existsSync(plan.output),true);
   const retainedDigest=createHash('sha256');let retainedBytes=0;
   for await(const chunk of fs.createReadStream(plan.output)){retainedBytes+=chunk.length;retainedDigest.update(chunk)}
   assert.equal(retainedBytes,bytes);assert.equal(retainedDigest.digest('hex'),sha);
   assert.equal(result.cacheEvictionActions[0].status,'retained');
   assert.equal(result.cacheEvictionActions[0].reason,'strict-identity-or-checksum-verification-failed');
  }else{
   assert.equal(scans,2);assert.equal(fs.existsSync(plan.output),false,JSON.stringify(result.cacheEvictionActions));
   assert.equal(result.cacheEvictionActions[0].status,'deleted');
  }
  assert.equal(counters().executions,1);assert.equal(counters().downloads,0);
  assert.equal(result.results[0].id,'local');const descriptor=store.get(result.results[0].catalogDescriptorId).payload;assert.equal(descriptor.variants[0].id,'local');assert.equal(descriptor.verifiedSha256,hash(buffers.b));return;
 }
 // Simulated disk gauge, keyed to actual path existence. No real host
 // filesystem pressure is created. The proof and unlink act on actual fixture.
 deps.diskFree=async()=>2*2**30+(fs.existsSync(plan.output)?0:bytes);
 const retained=await runAutomation({home,store,deps,force:true});assert.equal(counters().downloads,0);assert.ok(fs.existsSync(plan.output));assert.equal(retained.cacheEvictionActions.length,0);
 configureAutomation({home,updates:{ownedCachePolicy:'evict-reacquirable'}});
 // Legacy/unmarked files are never promoted to eviction authority by a setting.
 let state=JSON.parse(fs.readFileSync(stateFile));state.owned[sha].cacheEvictionEligible=false;writeFileSync(stateFile,JSON.stringify(state));
 await runAutomation({home,store,deps,force:true});assert.equal(counters().downloads,0);assert.ok(fs.existsSync(plan.output));
 // Insufficient total reclaim and scheduler lock contention do not unlink.
 state=JSON.parse(fs.readFileSync(stateFile));state.owned[sha].cacheEvictionEligible=true;writeFileSync(stateFile,JSON.stringify(state));
 deps.diskFree=async()=>1*2**30;await runAutomation({home,store,deps,force:true});assert.ok(fs.existsSync(plan.output));assert.equal(counters().downloads,0);
 deps.diskFree=async()=>2*2**30+(fs.existsSync(plan.output)?0:bytes);
 const {acquireLock}=await import('../../src/enhanced/store.js'),releaseSchedule=acquireLock(join(home,'schedule'));
 try{await runAutomation({home,store,deps,force:true});assert.ok(fs.existsSync(plan.output));assert.equal(counters().downloads,0);}finally{releaseSchedule();}
 // A best model and any active/unknown runtime attempt are protected.
 state=JSON.parse(fs.readFileSync(stateFile));state.owned[sha].cacheEvictionEligible=true;state.best={sha256:sha};writeFileSync(stateFile,JSON.stringify(state));
 await runAutomation({home,store,deps,force:true});assert.ok(fs.existsSync(plan.output));assert.equal(counters().downloads,0);
 state=JSON.parse(fs.readFileSync(stateFile));state.best=null;state.attempts.active={sha256:sha,status:'running'};writeFileSync(stateFile,JSON.stringify(state));
 await runAutomation({home,store,deps,force:true});assert.ok(fs.existsSync(plan.output));assert.equal(counters().downloads,0);
 state=JSON.parse(fs.readFileSync(stateFile));delete state.attempts.active;writeFileSync(stateFile,JSON.stringify(state));
 // An interrupted intent is uncertain, not a second unlink permission.
 state=JSON.parse(fs.readFileSync(stateFile));state.owned[sha].cacheEvictionEligible=true;state.owned[sha].cacheEviction={phase:'intent',intentId:'fixture-interrupted'};writeFileSync(stateFile,JSON.stringify(state));
 const interrupted=await runAutomation({home,store,deps,force:true});assert.ok(fs.existsSync(plan.output));assert.equal(interrupted.cacheEvictionActions[0].status,'retained-uncertain');
 // Test fixture only: reset interrupted intent as a separate, fresh verified
 // case. Production never clears it automatically.
 state=JSON.parse(fs.readFileSync(stateFile));delete state.owned[sha].cacheEviction;writeFileSync(stateFile,JSON.stringify(state));
 let lateInserted=false;
 if(lateDual){const add=store.add;store.add=row=>{const ok=add(row);if(row.payload.kind==='owned-cache-eviction-intent'&&!lateInserted){lateInserted=true;assert(fs.existsSync(join(home,'run.lock'))&&fs.existsSync(join(home,'schedule','run.lock')));add(envelope('plan',{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}));}return ok;};}
 if(lateHistoricalIntent){
  const add=store.add;store.add=row=>{const ok=add(row);if(row.payload.kind==='owned-cache-eviction-intent'&&!lateInserted){lateInserted=true;add(envelope('plan',{kind:'domain-reacquisition-intent-v1',planId:'orphan',artifactId:'sha256:'+sha}));}return ok;};
 }
 if(lateCoverageHold){
  const {holdOpenPayload}=await import('../../src/enhanced/coverage-completion-hold.js');
  const add=store.add;store.add=row=>{const ok=add(row);if(row.payload.kind==='owned-cache-eviction-intent'&&!lateInserted){lateInserted=true;const now=Date.now();add(envelope('plan',holdOpenPayload({artifactSha:sha,cohortId:'c'.repeat(64),baselineKey:'e'.repeat(64),manifest:{fixtureProtocol:'domain-scorecard-v1'},expires:now+3600000,known:9,expected:27,quality:{quickStrict:0,quickCorrectPerMinute:0}},{scope:'d'.repeat(64),sourceDigest:'f'.repeat(64),now,studyPolicy:'all-completed'})));}return ok;};
 }
 const completed=await runAutomation({home,store,deps,force:true});
 if(lateDual){assert(lateInserted);assert(fs.existsSync(plan.output));assert.equal(counters().downloads,0);assert.equal(completed.cacheEvictionActions[0].status,'retained-or-uncertain');return;}
 if(lateCoverageHold){assert(lateInserted);assert(fs.existsSync(plan.output));assert.equal(counters().downloads,0);assert.equal(completed.cacheEvictionActions[0].status,'retained-or-uncertain');assert.equal(completed.coverageCompletion.status,'retained-ambiguous-or-unpublished-hold');return;}
 if(lateHistoricalIntent){assert(lateInserted);assert.ok(fs.existsSync(plan.output));assert.equal(counters().downloads,0);assert.equal(completed.cacheEvictionActions[0].status,'retained-or-uncertain');return;}
 assert.equal(fs.existsSync(plan.output),false,JSON.stringify(completed.cacheEvictionActions));
 assert.equal(completed.cacheEvictionActions[0].status,'deleted');
 const ev=completed.cacheEvictionActions[0],intent=store.get(ev.intentId),disposition=store.get(ev.completedId);
 assert.equal(intent.payload.publisherShaVerified,true);assert.equal(intent.payload.measured,false);
 assert.equal(disposition.payload.status,'path-absent-verified');assert.ok(disposition.payload.observedFreeBytesDelta>0);
 assert.equal(counters().downloads,1);assert.equal(counters().executions,1);
 state=JSON.parse(fs.readFileSync(stateFile));assert.equal(state.owned[sha].cacheEviction.phase,'completed');assert.equal(state.owned[hash(buffers.b)].cacheEvictionEligible,true);
 assert.equal(Object.values(state.attempts).some(x=>x.sha256===sha&&x.status==='completed'),false);
});}
test('opt-in cache pressure only evicts future marked draft after digest+intent and actual path absence; retained default and interrupted state fail closed',{skip:process.platform==='win32'},()=>cachePressureFixture());
test('new historical intent after cache eviction intent prevents unlink despite safe phase snapshot',{skip:process.platform==='win32'},()=>cachePressureFixture({lateHistoricalIntent:true}));
test('archive-first coverage hold after strict cache intent prevents POSIX unlink',{skip:process.platform==='win32'},()=>cachePressureFixture({lateCoverageHold:true}));

test('static-cap cache eviction re-admits exact immutable descriptor only after material policy change and independent cycles', {skip:process.platform==='win32'},()=>exchange(async(home,store)=>{
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
 const str=x=>{const b=Buffer.from(x);return Buffer.concat([u64(b.length),b]);};
 const fields=[['general.architecture','llama'],['llama.block_count',4],['llama.embedding_length',256],['llama.attention.head_count',4],['llama.attention.head_count_kv',2],['llama.attention.key_length',64],['llama.attention.value_length',64],['llama.context_length',8192],['llama.vocab_size',256]];
 const h=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(fields.length),...fields.flatMap(([k,v])=>[str(k),u32(typeof v==='string'?8:4),typeof v==='string'?str(v):u32(v)])]);
 const block=Buffer.alloc(2**20,43),dig=createHash('sha256').update(h);for(let i=0;i<129;i++)dig.update(block);const sha=dig.digest('hex'),bytes=h.length+129*2**20;
 const cap={...model('cap',Buffer.from('placeholder')),weightBytes:bytes,files:[{path:'cap.gguf',sizeBytes:bytes,sha256:sha}]};cap.shape={...cap.shape,vocabSize:256,metadataComplete:true,metadataSource:'gguf-header'};
 const target=model('b',buffers.b);target.shape={...target.shape,vocabSize:256,metadataComplete:true,metadataSource:'gguf-header'};
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-all',fitPolicy:'maximum-capacity',maxMemoryGiB:1.08,ownedCachePolicy:'evict-reacquirable'}});
 const managed=join(home,'managed-models');mkdirSync(managed,{mode:0o700});
 const plan=await downloadHfGguf({repo:cap.repo,revision:cap.revision,filename:'cap.gguf',sha256:sha,sizeBytes:bytes,destinationRoot:managed,maxDownloadBytes:bytes,minDiskBytes:0,resume:true,dryRun:true});
 mkdirSync(dirname(plan.output),{recursive:true,mode:0o700});const fd=fs.openSync(plan.output,'wx',0o600);try{fs.writeSync(fd,h);for(let i=0;i<129;i++)fs.writeSync(fd,block);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 const {exactStat,metadataIdentity}=await import('../../src/enhanced/file-identity.js');
 const stateFile=join(home,'automation-state.json'),own={file:plan.output,sha256:sha,size:bytes,...metadataIdentity(await exactStat(o=>fs.promises.lstat(plan.output,o))),sourceVariant:cap,cacheEvictionEligible:true};
 writeFileSync(stateFile,JSON.stringify({schema:1,lastStartedAt:null,lastFinishedAt:null,nextDueAt:null,failures:0,attempts:{},owned:{[sha]:own},best:null,lastCycleId:null}));
 const {deps,counters}=fixtureDeps(store,[cap,target]);let t=Date.now(),now=()=>t;
 deps.diskFree=async()=>2*2**30+(fs.existsSync(plan.output)?0:bytes);
 const first=await runAutomation({home,store,deps,now,force:true});
 assert.equal(first.cacheEvictionActions[0]?.category,'static-memory-policy',JSON.stringify(first.cacheEvictionActions));
 assert.equal(fs.existsSync(plan.output),false);assert.equal(counters().downloads,1,JSON.stringify(first));
 // Same cap/revision is not eligible to be reacquired.
 deps.diskFree=async()=>20*2**30;t+=20000;
 let reacquired=0;deps.download=async o=>{assert.equal(o.sha256,sha);reacquired++;throw Error('Synthetic transfer stopped before payload');};
 await runAutomation({home,store,deps,now,force:true});assert.equal(reacquired,0);
 configureAutomation({home,updates:{maxMemoryGiB:8}});t+=20000;
 const observe=await runAutomation({home,store,deps,now,force:true});assert.equal(observe.admissionDecisions.find(x=>x.artifactId==='sha256:'+sha).state,'observing');assert.equal(reacquired,0);
 t+=20000;const readmit=await runAutomation({home,store,deps,now,force:true});assert.equal(readmit.admissionDecisions.find(x=>x.artifactId==='sha256:'+sha).state,'readmitted');assert.equal(reacquired,1);
 assert.equal(counters().executions,1); // only original target; no model load in interrupted reacquisition
}));

test('near-host-sized CUDA model is deferred before network acquisition despite estimated VRAM fit, no benchmark score',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,fitPolicy:'maximum-capacity',runtime:'llama.cpp-cuda',maxMemoryGiB:8}});
 const bytes=6_200_000_000,large={...model('a',buffers.a),weightBytes:bytes,files:[{path:'a.gguf',sizeBytes:bytes,sha256:'a'.repeat(64)}]};large.shape={...large.shape,vocabSize:256,metadataComplete:true,metadataSource:'gguf-header'};
 const {deps,counters}=fixtureDeps(store,[large]);
 deps.detect=async()=>({...hw,memory:{totalBytes:8*2**30,availableBytes:5_720_000_000,unified:false,source:'/proc/meminfo'},gpus:[{vendor:'nvidia',totalBytes:8*2**30,freeBytes:8*2**30,unified:false}],runtimes:{'llama.cpp-cuda':{available:true,version:'fixture-v1',gpu:true}}});
 const preview=await previewAutomation({home,store,refresh:true,deps});
 assert.equal(preview.candidates[0].fit.allowed,true);
 assert.equal(preview.candidates[0].eligible,false);
 assert.equal(preview.candidates[0].hostLoading.category,'prelaunch-host-loading-headroom');
 const r=await runAutomation({home,store,deps,force:true});
 assert.equal(counters().downloads,0);assert.equal(counters().executions,0);assert.equal(r.hostLoadingDeferrals.length,1);
 assert.equal(r.hostLoadingDeferrals[0].runtimeStarted,false);assert.equal(r.hostLoadingDeferrals[0].measured,false);
 assert.equal(getAutomationStatus({home,store}).completed,0);
 const manual=await runAutomation({home,store,deps,modelId:'a',force:true});assert.equal(counters().downloads,0);assert.equal(manual.hostLoadingDeferrals.length,1);
 assert.throws(()=>configureAutomation({home,updates:{cudaLoadMarginMiB:256}}),/Invalid cudaLoadMarginMiB/);
 const saved=configureAutomation({home,updates:{cudaLoadMarginMiB:1024}});assert.equal(saved.cudaLoadMarginMiB,1024);
}));
test('opt-in practical-only dispatch reserves retained best once, never repeats ordinary work or downloads',()=>exchange(async(home,store)=>{
 const {buildQuickProof,finalizeQuickProof}=await import('../../src/enhanced/quick-baseline-proof.js');
 const {buildCases,DEFAULT_BUDGET}=await import('../../src/enhanced/fixtures/suites.js');
 const {hardwareProfile}=await import('../../src/enhanced/coverage-resume.js');
 const {stableHash}=await import('../../src/enhanced/store.js');
 const runtime='llama.cpp-cpu',X='a'.repeat(64),REV='a'.repeat(40),hardware={...hw,source:'detected',release:'fixture',cpu:{...hw.cpu,logicalCores:4},memory:{...hw.memory,unified:false}};
 const files=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:X,gitBlob:REV}],sourceProof={protocol:'verified-git-closure-v1',commit:REV,files,closureDigest:stableHash(files)};
 const sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+X,memoryMiB:256,cpus:1,maxPids:64},caseHash=c=>hash(Buffer.from(JSON.stringify(c)));
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-best',maxCandidates:1,practicalFollowup:true,practicalFollowupCases:6,maxRunMinutes:30}});
 const {deps}=fixtureDeps(store,[model('a',buffers.a)]);let downloads=0,actualFile;
 deps.download=async args=>{downloads++;const plan=await downloadHfGguf({...args,dryRun:true});actualFile=plan.output;mkdirSync(dirname(actualFile),{recursive:true});writeFileSync(actualFile,buffers.a,{flag:'wx'});return{output:actualFile,downloadedBytes:buffers.a.length,reused:false}};
 deps.detect=async()=>hardware;deps.verifyRunnerSource=async()=>sourceProof;
 let ordinary=0,followups=0;
 deps.execute=async({config})=>{
  if(config.practicalFollowup){followups++;assert.equal(config.practicalFollowup,config.automationIdentity);assert(!config.captureQuickBaselineProof);const state=JSON.parse(fs.readFileSync(join(home,'automation-state.json'),'utf8'));assert.equal(state.practicalFollowups[config.practicalFollowup].status,'reserved');assert.equal(state.owned[hash(buffers.a)].deletedAt,undefined);return {executed:0,results:[]};}
  ordinary++;assert(config.captureQuickBaselineProof);const c=config.candidates[0],scheduleRunId='fixture-baseline',common={scheduled:true,artifactId:'sha256:'+c.sha256,scheduleRunId,automationIdentity:config.automationIdentity,hardware};
  const budget={...DEFAULT_BUDGET,context:4096,maxTokens:256,timeoutMs:60000,requestTimeoutMs:30000},launchConfig={...c.backend.config,contextTokens:4096},seed=42,cases=buildCases('quick',seed);
  const execution={artifactSha256:c.sha256,revision:c.revision,instance:X,engine:{executable:X,version:'fixture-v1',libraries:[]},hardware:hardwareProfile(hardware,runtime),launchConfig,actualConfig:launchConfig,args:['--ctx-size','4096'],runnerHashes:{'agent.js':X},sandbox,budget,adapter:{kind:runtime,model:c.modelName,framework:'reference',frameworkVersion:null},residency:'cpu',runnerSourceProof:sourceProof,quickRawHashes:Object.fromEntries(cases.map(c=>[c.id,caseHash(c)]))};
  const trials=cases.map(c=>envelope('agent',{...common,kind:'trial',level:'quick',runId:'quick-fixture',trial:{id:c.id,version:c.version,seed:c.seed,category:c.category,mode:c.mode,adapter:runtime,model:execution.adapter.model,framework:'reference',frameworkVersion:null,budget,caseHash:caseHash(c),status:'completed',strictSuccess:true,elapsedSeconds:3,isolation:c.mode==='agent'?sandbox:null}}));
  const q=envelope('agent',{...common,kind:'run',level:'quick',runId:'quick-fixture',framework:'reference',frameworkVersion:null,requestedCases:4,completedCases:4,caseIds:cases.map(c=>c.id),profileConfig:{runtimeKind:runtime,launchConfig,budget,seed},summary:{attempted:4,measured:4,timeouts:0,disabled:0,cancelled:0,infrastructureFailures:0,strictSuccesses:4,strictSuccessRate:1,elapsedSeconds:12,correctTasksPerMinute:20}});
  const proof=envelope('plan',{...common,...buildQuickProof({execution,run:q,trialRows:trials})});const life=envelope('plan',{...common,kind:'scheduled-result',completed:true,reportIds:[q.id,proof.id],engineEvidence:{version:'fixture-v1'},memorySafety:{kind:runtime,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:2**20,peakRssBytes:2**20,processSamples:4,minHostAvailableBytes:8*2**30,hostReserveBytes:2*2**30,ceilingBytes:8*2**30,sampleIntervalMs:200,sampleTimeoutMs:1400,residency:'cpu'}});
  for(const r of [...trials,q,proof,life])store.add(r);store.add(envelope('plan',{...common,...finalizeQuickProof({proofRow:proof,lifecycle:life,sourceProof,store})}));
  return {executed:1,results:[{status:'completed',resultId:life.id}]};
 };
 const first=await runAutomation({home,store,deps});assert.equal(first.status,'completed',why(first));assert.equal(first.practicalFollowup?.status,'not-admitted');assert.equal(ordinary,1);assert.equal(followups,1);assert.equal(downloads,1);assert.equal(first.best.sha256,hash(buffers.a));
 await runAutomation({home,store,deps,force:true});assert.equal(ordinary,1);assert.equal(followups,1);assert.equal(downloads,1);assert(fs.existsSync(actualFile));
}));
test('interrupted practical reservation with no cleanup proof blocks new runtime and retention work',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',practicalFollowup:false}});
 const identity='f'.repeat(64);
 const state={schema:1,lastStartedAt:null,lastFinishedAt:null,nextDueAt:null,failures:0,attempts:{},owned:{},best:null,lastCycleId:null,practicalFollowups:{[identity]:{identity,status:'reserved',artifactSha:'d'.repeat(64),baselineFinalizationId:'fixture-proof',cap:6,deadline:Date.now()+10000}}};
 writeFileSync(join(home,'automation-state.json'),JSON.stringify(state),{mode:0o600});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 const r=await runAutomation({home,store,deps,force:true});assert.equal(r.status,'partial-or-blocked');assert.match(r.reason,/cleanup is unverified/);assert.equal(counters().downloads,0);assert.equal(counters().executions,0);
 const saved=JSON.parse(fs.readFileSync(join(home,'automation-state.json'),'utf8'));assert.equal(saved.practicalFollowups[identity].status,'unknown-cleanup');assert.equal(saved.practicalFollowups[identity].measured,null);
 assert.equal((await runAutomation({home,store,deps,force:true})).status,'partial-or-blocked');assert.equal(counters().downloads,0);
}));
test('practical follow-up preference defaults off and rejects incompatible protocol or cap',()=>exchange(async(home,store)=>{
 let out,err;const io={say:s=>out=JSON.parse(s),err:s=>err=s};
 assert.equal(await enhancedCli(['automation-status','--home',home],io),0,err);assert.equal(out.settings.practicalFollowup,false);
 assert.equal(await enhancedCli(['automation-config','--home',home,'--practical-followup','true','--practical-followup-cases','12'],io),0,err);assert(out.practicalFollowup);assert.equal(out.practicalFollowupCases,12);
 assert.notEqual(await enhancedCli(['automation-config','--home',home,'--practical-followup-cases','9'],io),0);
 assert.notEqual(await enhancedCli(['automation-config','--home',home,'--promotion-protocol','practical-heldout-v2','--promotion-cases','6'],io),0);
 assert.equal(await enhancedCli(['automation-config','--home',home,'--practical-followup','false'],io),0,err);assert.equal(out.practicalFollowup,false);
}));

test('exact recent cross-artifact contention holds Nexus-like download, reports smaller candidate and permits fresh recovery after expiry',()=>exchange(async(home,store)=>{
 const G=2**30,hardware={...hw,memory:{totalBytes:8*G,availableBytes:5_940_000_000,unified:false,source:'/proc/meminfo'},gpus:[{name:'fixture RTX',vendor:'nvidia',totalBytes:8*G,freeBytes:8*G,unified:false}],runtimes:{'llama.cpp-cuda':{available:true,version:'fixture-v1',gpu:true}}};
 const descriptor=(name,bytes,ch)=>{const v=model(name,buffers.a);return {...v,weightBytes:bytes,files:[{path:name+'.gguf',sizeBytes:bytes,sha256:ch.repeat(64)}],shape:{...v.shape,vocabSize:256,metadataComplete:true,metadataSource:'gguf-header'}};};
 const nexus=descriptor('nexus',4_373_000_000,'c'),smaller=descriptor('smaller',3_200_000_000,'d');
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,runtime:'llama.cpp-cuda',fitPolicy:'maximum-capacity',researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:2}});
 const {deps,counters}=fixtureDeps(store,[nexus,smaller]);deps.detect=async()=>hardware;deps.diskFree=async()=>100*G;deps.researchHelp=async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N';
 const initial=await previewAutomation({home,store,refresh:true,deps});assert.equal(initial.candidates.find(c=>c.id==='nexus').eligible,true,initial.candidates.find(c=>c.id==='nexus').reason);
 const {configurationScope,researchArtifactKey}=await import('../../src/enhanced/config-research.js');
 const t=Date.now(),at=new Date(t).toISOString();
 const state={schema:1,lastStartedAt:null,lastFinishedAt:null,nextDueAt:null,failures:0,attempts:{},owned:{},best:null,lastCycleId:null};
 for(const [name,bytes,ch,pages] of [['qwen',6_254_000_000,'a',54],['ministral',6_059_000_000,'b',38]]){
  const v=descriptor(name,bytes,ch),sha=v.files[0].sha256,configuration={id:'baseline',baseline:true,launchConfig:{gpuLayers:10000,contextTokens:4096}},scope=configurationScope(initial.scope,{binary:'llama-server',version:'fixture-v1',fitPolicy:'maximum-capacity',configuration}),key=researchArtifactKey(scope,sha);
  const life=envelope('plan',{kind:'scheduled-result',automationIdentity:key,artifactId:'sha256:'+sha,benchmarkMode:'agent',hardware,completed:false,stage:'load',reportIds:[],stabilization:{status:'stable',samples:12,stableWindowMs:10000,swapCounterChanges:0,minHostAvailableBytes:5_740_000_000,minGpuFreeBytes:8_164_000_000},memorySafety:{kind:'llama.cpp-cuda',ceilingBytes:8*G,cleanup:{attempted:true,confirmed:true},processSamples:27,peakSwapBytes:0,baselineSwapouts:50,swapoutDelta:pages,peakGpuProcessBytes:94_371_840,peakRssBytes:2_841_300_992,minHostAvailableBytes:5_492_326_400,residency:null,killRequested:true,killAccepted:true,breach:{phase:'loading',code:'host_swap_pressure'}}},{at});
  store.add(life);state.owned[sha]={sha256:sha,size:bytes,sourceVariant:v,deletedAt:at};
  state.attempts[key]={scope,workloadScope:initial.scope,sha256:sha,configuration,status:'failed',archiveIds:[life.id],finishedAt:at};
 }
 writeFileSync(join(home,'automation-state.json'),JSON.stringify(state));
 const preview=await runAutomation({home,store,deps,now:()=>t+1000,force:true,dryRun:true});
 const held=preview.candidates.find(c=>c.id==='nexus');assert.equal(held.fit.allowed,true);assert.equal(held.eligible,false,held.reason);assert.equal(held.hostLoading.minimumWeightFraction,.50);
 assert.equal(preview.candidates.find(c=>c.id==='smaller').eligible,true);
 const manual=await runAutomation({home,store,deps,now:()=>t+1000,force:true,modelId:'nexus'});
 assert.equal(counters().downloads,0);assert.equal(counters().executions,0);assert.equal(manual.hostLoadingDeferrals.length,1);
 assert.ok(manual.hostLoadingSummary.eligibleExamples.some(c=>c.id==='smaller'));assert.equal(manual.adaptiveHostContention.causation,'unattributed-global-host-swap');
 const expired=await runAutomation({home,store,deps,now:()=>t+24*3600000+1000,force:true,dryRun:true});
 assert.equal(expired.candidates.find(c=>c.id==='nexus').eligible,true);
}));
test('domain measurement policy is opt-in and validates enum',()=>exchange(async(home)=>{
 let out,err;const io={say:s=>out=JSON.parse(s),err:s=>err=s};
 assert.equal(await enhancedCli(['automation-status','--home',home],io),0,err);assert.equal(out.settings.domainStudyPolicy,'promoted');
 assert.equal(await enhancedCli(['automation-config','--home',home,'--domain-study','true','--domain-study-policy','all-completed'],io),0,err);assert.equal(out.domainStudyPolicy,'all-completed');
 assert.notEqual(await enhancedCli(['automation-config','--home',home,'--domain-study-policy','invalid'],io),0);
}));

test('verified no-child prelaunch deferral rotates retained artifact behind a new independently admitted candidate, then expires without duplicate downloads',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,researchMode:'balanced',maxResearchConfigs:1,intervalHours:.25,retention:'keep-all'}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);deps.researchHelp=async()=> '--n-gpu-layers N';
 let transfers=0,calls=[],variants=[model('a',buffers.a)],first=true;
 deps.discover=async()=>({variants,errors:[],incomplete:false});
 deps.download=async o=>downloadHfGguf({...o,fetchImpl:async()=>{transfers++;const b=buffers[o.filename[0]];return new Response(b,{headers:{'content-length':String(b.length)}})}});
 const execute=deps.execute;const t={value:Date.now()},now=()=>t.value;
 deps.execute=async o=>{
  const c=o.config.candidates[0];calls.push(c.id);
  if(!first)return execute(o);first=false;
  const row=envelope('plan',{kind:'scheduled-result',scheduled:true,automationIdentity:o.config.automationIdentity,artifactId:'sha256:'+c.sha256,completed:false,reportIds:[],stage:'memory-stabilization',failure:'Prelaunch resources did not stabilize',hardware:hw,memorySafety:null,resourceDeferral:{category:'prelaunch-resource-stabilization',reason:'host-swap-outs-changing',runtimeStarted:false},stabilization:{status:'deferred',swapCounterChanges:3}},{at:new Date(now()).toISOString()});store.add(row);
  return {results:[{status:'failed',resultId:row.id}]};
 };
 const failed=await runAutomation({home,store,deps,now});assert.equal(failed.results[0].resourceDeferral.runtimeStarted,false);assert.equal(failed.results[0].resourceRotation.measured,false);const saved=Object.values(JSON.parse(fs.readFileSync(join(home,'automation-state.json'),'utf8')).attempts)[0];assert.equal(saved.resourceRotation.archiveId,failed.results[0].resourceRotation.archiveId);
 variants=[model('a',buffers.a),model('b',buffers.b)];t.value+=16*60000;
 const next=await runAutomation({home,store,deps,now,force:true});assert.equal(next.status,'completed',why(next));assert.equal(next.resourceRotation.find(c=>c.id==='a')?.active,true);assert.deepEqual(calls,['a','b']);assert.equal(transfers,2);
 t.value+=60*60000;
 const last=await runAutomation({home,store,deps,now,force:true});assert.equal(last.status,'completed',why(last));assert.deepEqual(calls,['a','b','a']);assert.equal(transfers,2);assert.equal(counters().executions,2);
}));

async function historicalReacquisitionFixture({interrupt=false,cleanup=false,guardFail=false,starvation=false,ineligible=false,cancel=false,balanced=false,lateDualTransfer=false,lateDualRetention=false}={}){return exchange(async(home,store)=>{
 const {coverageManifest,runCoverageBatch,hardwareProfile}=await import('../../src/enhanced/coverage-resume.js'),{finalizeCoverageBatch}=await import('../../src/enhanced/coverage-finalization.js'),{loadDomainBackfillReservation,verifyDomainBackfillLink}=await import('../../src/enhanced/domain-backfill.js'),{stableHash}=await import('../../src/enhanced/store.js');
 const X='a'.repeat(64),rev='a'.repeat(40),runtime='llama.cpp-cpu',hardware={...hw,source:'detected',release:'fixture',cpu:{...hw.cpu,logicalCores:4},memory:{...hw.memory,unified:false}};
 const files=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:X,gitBlob:rev}],sourceProof={protocol:'verified-git-closure-v1',commit:rev,files,closureDigest:stableHash(files)};
 const sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+X,memoryMiB:256,cpus:1,maxPids:64},guard={kind:runtime,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:100,peakRssBytes:100,ceilingBytes:8*2**30,hostReserveBytes:50,gpuReserveBytes:0,minHostAvailableBytes:100,processSamples:4,sampleIntervalMs:200,sampleTimeoutMs:1000,residency:'cpu'};
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b},str=x=>{const b=Buffer.from(x);return Buffer.concat([u64(b.length),b]);};
 const fields=[['general.architecture','llama'],['llama.block_count',4],['llama.embedding_length',256],['llama.attention.head_count',4],['llama.attention.head_count_kv',2],['llama.attention.key_length',64],['llama.attention.value_length',64],['llama.context_length',8192],['llama.vocab_size',256]];
 const bytes=cleanup?Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(fields.length),...fields.flatMap(([k,v])=>[str(k),u32(typeof v==='string'?8:4),typeof v==='string'?str(v):u32(v)]),Buffer.alloc(1024)]):buffers.a;
 const variant=model('a',bytes);if(cleanup)variant.shape={...variant.shape,vocabSize:256,metadataComplete:true,metadataSource:'gguf-header'};
 let ordinary=0,domain=0,transfers=0,output,variants=[variant];const cancellation=new AbortController();
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',ownedCachePolicy:cleanup?'evict-reacquirable':'retain',maxCandidates:1,...(balanced?{researchMode:'balanced',maxResearchConfigs:1}:{})}});
 const deps={researchHelp:async()=> '--n-gpu-layers N',detect:async()=>hardware,discover:async()=>({variants,errors:[],incomplete:false}),verifyRunnerSource:async()=>sourceProof,sandboxChoice:async()=>'fixture-image',verifySandbox:async()=>sandbox,
  download:async options=>{
   transfers++;if(transfers===2&&(interrupt||cancel)){if(cancel)cancellation.abort();throw Error('fixture interrupted download');}
   const body=options.filename==='b.gguf'?buffers.b:bytes;const d=await downloadHfGguf({...options,fetchImpl:async()=>new Response(body,{headers:{'content-length':String(body.length)}})});output=d.output;
   return d;
  },execute:async({config})=>{
   const c=config.candidates[0],artifactId='sha256:'+c.sha256,scheduleRunId='fixture-'+(ordinary+domain+1),reportIds=[],adapter={kind:runtime,model:c.modelName};
   const record=(kind,payload)=>{const r=envelope(kind,{...payload,scheduled:true,scheduleRunId,artifactId,automationIdentity:config.automationIdentity,hardware});store.add(r);return r.id};
   const budget={context:4096,maxTokens:768,timeoutMs:30000,requestTimeoutMs:30000};
   if(!config.coverageOnly){ordinary++;
    reportIds.push(record('agent',{kind:'run',level:'quick',requestedCases:4,completedCases:4,summary:{measured:4,attempted:4,strictSuccessRate:1,correctTasksPerMinute:10,infrastructureFailures:0,disabled:0,cancelled:0,timeouts:0},profileConfig:{runtimeKind:runtime,launchConfig:{...c.backend.config,contextTokens:4096},budget}}));
    if(c.id==='b')reportIds.push(record('agent',{kind:'run',level:'domain-scorecard-v1',requestedCases:9,completedCases:9,summary:{measured:9,attempted:9}}));
   }else{domain++;assert.equal(config.domainBackfill,true);assert.equal(transfers,2);assert.equal(fs.existsSync(output),true);
    const link=await loadDomainBackfillReservation({home,identity:config.automationIdentity,candidate:c,store,hardware,now:Date.now()});
    const identity=coverageManifest({protocol:'domain-scorecard-v1',artifactSha256:c.sha256,revision:c.revision,instance:X,engine:{executable:X,version:'fixture-v1',libraries:[]},hardware:hardwareProfile(hardware,runtime),launchConfig:c.backend.config,actualConfig:{...c.backend.config,contextTokens:4096},args:['-m','fixture'],sandbox,budget,adapter,runnerHashes:Object.fromEntries(['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js'].map(k=>[k,X])),residency:'cpu',runnerSourceProof:sourceProof});
    assert(verifyDomainBackfillLink(store,link,identity.manifest));
    if(guardFail){const id=record('plan',{kind:'scheduled-result',completed:false,failure:'fixture memory guard',reportIds:[],memorySafety:{...guard,breach:{code:'host_swap_pressure'},cleanup:{attempted:true,confirmed:true}}});return {executed:1,results:[{status:'failed',resultId:id}]};}
    const batch=await runCoverageBatch({identity,store,adapter,sandbox,batchCap:9,maxStudyMs:300000,record,suite:async({cases})=>({results:cases.map(item=>({id:item.id,version:item.version,category:item.category,mode:item.mode,seed:item.seed,budget:identity.manifest.budget,model:adapter.model,adapter:adapter.kind,framework:'reference',frameworkVersion:null,fixtureHash:hash(Buffer.from(JSON.stringify(item.fixture))),isolation:item.mode==='agent'?sandbox:null,status:'completed',strictSuccess:true,elapsedSeconds:2}))})});
    reportIds.push(record('plan',{...batch,domainBackfill:link}));
   }
   const lifecycleId=record('plan',{kind:'scheduled-result',completed:true,failure:null,reportIds,engineEvidence:{version:'fixture-v1'},memorySafety:ineligible&&ordinary===1&&!config.coverageOnly?{...guard,sampleTimeoutMs:null}:guard});
   if(config.coverageOnly){const finalized=await finalizeCoverageBatch({store,batchId:reportIds[0],lifecycleId,verifySource:async()=>sourceProof});assert(finalized);record('plan',finalized);}
   return {executed:1,results:[{status:'completed',resultId:lifecycleId}]};
 }};
 const first=await runAutomation({home,store,deps});assert.equal(first.status,'completed',why(first)); assert.equal(ordinary,1);assert.equal(fs.existsSync(output),false);
 const old=JSON.parse(fs.readFileSync(join(home,'automation-state.json'),'utf8')),oldAttempts=stableHash(old.attempts);
 assert.equal(old.owned[hash(bytes)].deletedAt!==undefined,true);
 configureAutomation({home,updates:{retention:cleanup?'delete-after-test':'keep-all',domainStudy:true,domainStudyPolicy:'all-completed',domainResume:true,domainBackfill:true,domainBackfillReacquire:true,domainCases:9,domainMinutes:15}});
 if(starvation||ineligible||cancel)variants=[variant,model('b',buffers.b)];
 if(lateDualTransfer||lateDualRetention){const add=store.add;store.add=row=>{const ok=add(row);if(row.payload.kind===(lateDualTransfer?'domain-reacquisition-intent-v1':'domain-reacquisition-retention-intent')){assert(fs.existsSync(join(home,'run.lock'))&&fs.existsSync(join(home,'schedule','run.lock')));add(envelope('plan',{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}));}return ok;};}
 const second=await runAutomation({home,store,deps,force:true,...(cancel?{signal:cancellation.signal}:{})});
 const state=JSON.parse(fs.readFileSync(join(home,'automation-state.json'),'utf8'));
 if(lateDualTransfer||lateDualRetention){assert.equal(second.domainReacquisition.status,'unresolved');assert.equal(transfers,lateDualTransfer?1:2);assert.equal(domain,lateDualTransfer?0:1);assert.equal(fs.existsSync(output),lateDualRetention);return;}
 if(ineligible){assert.equal(second.historicalDomainCadence.decision,'ordinary-fallback');assert.equal(second.results[0].id,'b');assert.equal(transfers,2);assert.equal(ordinary,2);assert.equal(domain,0);assert.equal(Object.keys(state.domainReacquisitions??{}).length,0);return;}
 assert.equal(stableHash(state.attempts),oldAttempts);assert.equal(transfers,2,JSON.stringify(second.domainReacquisition));assert.equal(ordinary,1);
 if(interrupt||guardFail||cancel){assert.equal(second.domainReacquisition.status,'unresolved');assert.equal(domain,guardFail?1:0);if(guardFail)assert.equal(fs.existsSync(output),true);assert.equal(Object.values(state.domainReacquisitions)[0].phase,'unresolved');}
 else{assert.equal(second.domainReacquisition.status,'completed-domain-only',JSON.stringify(second.domainReacquisition));assert.equal(second.domainReacquisition.domainMeasured,9);assert.equal(domain,1);assert.equal(Object.values(state.domainReacquisitions)[0].phase,'completed');if(cleanup){assert.equal(fs.existsSync(output),false);assert.equal(second.domainReacquisition.retained,false);assert.equal(store.list({kind:'plan',payloadKind:'domain-reacquisition-retention-completed'}).length,1);}else assert.equal(fs.existsSync(output),true);}
 if(starvation||cancel){
  assert.equal(second.historicalDomainCadence.ordinal,1);assert.equal(second.historicalDomainCadence.historicalSlot,true);
  assert.equal(second.historicalDomainCadence.decision,interrupt||cancel?'historical-unresolved-slot':'historical-reacquisition-slot');
  assert.equal(second.results.length,0);assert.equal(state.attempts[Object.keys(state.attempts)[0]].status,'completed');
  if(!interrupt&&!cancel){
   const cadenceCount=store.list({kind:'plan',payloadKind:'historical-domain-cadence-v1'}).length;
   await runAutomation({home,store,deps,force:true,modelId:'a'});assert.equal(store.list({kind:'plan',payloadKind:'historical-domain-cadence-v1'}).length,cadenceCount);
   const third=await runAutomation({home,store,deps,force:true});assert.equal(third.historicalDomainCadence.ordinal,2);assert.equal(third.historicalDomainCadence.decision,'ordinary-slot');assert.equal(third.results[0].id,'b');assert.equal(ordinary,2);assert.equal(domain,1);assert.equal(transfers,3);}
  return;
 }
 // Even after toggling off, unresolved intent blocks ordinary path and never repeats.
 configureAutomation({home,updates:{domainBackfillReacquire:false}});
 await runAutomation({home,store,deps,force:true});assert.equal(transfers,2);assert.equal(ordinary,1);assert.equal(domain,interrupt?0:1);if(guardFail){assert.equal(fs.existsSync(output),true);assert.equal(JSON.parse(fs.readFileSync(join(home,'automation-state.json'),'utf8')).owned[hash(bytes)].deletedAt,undefined);}
});}
test('opt-in historical domain reacquisition executes a separate exact guarded domain lane once', {skip:process.platform!=='linux'},()=>historicalReacquisitionFixture());
test('interrupted historic reacquisition blocks all future same-artifact acquisition even after opt-out', {skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({interrupt:true}));

test('finalized domain-only reacquisition honors authorized exact retention unlink and never repeats', {skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({cleanup:true}));

test('unresolved guard after historical transfer retains exact bytes and blocks future ordinary use', {skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({guardFail:true}));

test('historical reacquisition preference defaults off and cannot enable without explicit domain and download policy',()=>exchange(async(home,store)=>{
 assert.equal(getAutomationStatus({home,store}).settings.domainBackfillReacquire,false);
 assert.throws(()=>configureAutomation({home,updates:{domainBackfillReacquire:true}}),/requires explicit retained backfill/);
 const p=configureAutomation({home,updates:{domainStudy:true,domainStudyPolicy:'all-completed',domainResume:true,domainBackfill:true,domainBackfillReacquire:true,allowDownloads:true}});
 assert.equal(p.domainBackfillReacquire,true);assert.throws(()=>configureAutomation({home,updates:{allowDownloads:false}}),/requires explicit retained backfill/);
}));

test('fingerprinted local alias with unknown advertised SHA cannot bypass unresolved reacquisition even by manual force',()=>exchange(async(home,store)=>{
 const root=join(home,'existing');mkdirSync(root);const local=join(root,'different-name.gguf');writeFileSync(local,buffers.a);
 configureAutomation({home,updates:{enabled:true,modelRoots:[root]}});
 const sha=hash(buffers.a),intent=envelope('plan',{kind:'domain-reacquisition-intent-v1',artifactId:'sha256:'+sha,planId:'orphan-fixture',fixtureProtocol:'domain-scorecard-v1',measured:false,runtimeStarted:false});store.add(intent);
 const {deps,counters}=fixtureDeps(store,[model('alias',buffers.a,local)]);
 const outcome=await runAutomation({home,store,deps,force:true,modelId:'alias'});
 assert.equal(outcome.results[0].status,'skipped');assert.match(outcome.results[0].reason,/verified artifact SHA/);
 assert.equal(counters().executions,0);assert.equal(counters().downloads,0);
 assert.equal(Object.keys(JSON.parse(fs.readFileSync(join(home,'automation-state.json'),'utf8')).attempts).length,0);assert.deepEqual(fs.readFileSync(local),buffers.a);
}));

test('maxCandidates=1 fair historical slot prevents ordinary discovery starvation and next cycle returns to ordinary', {skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({starvation:true}));
test('historical slot with no independently eligible old guard falls back to ordinary candidate', {skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({ineligible:true}));
test('cancelled historical transfer intent consumes reserved slot; no second ordinary candidate or duplicate acquisition', {skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({cancel:true}));

test('balanced complete ordinary history cannot delete freshly reacquired unresolved guard-failed bytes under delete-after-test now or after opt-out',{skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({balanced:true,cleanup:true,guardFail:true}));

test('disk-pressure catalog scan proves historical archive only per phase, not per irrelevant candidate',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-all',ownedCachePolicy:'evict-reacquirable'}});
 const variants=Array.from({length:2000},(_,i)=>model('fixture-'+i,Buffer.from('GGUF synthetic candidate '+i)));
 const {deps,counters}=fixtureDeps(store,variants);deps.diskFree=async()=>2*2**30;
 let intentReads=0;const prior=store.list;store.list=(o={})=>{if(o.payloadKind==='domain-reacquisition-intent-v1')intentReads++;return prior(o);};
 const cycle=await runAutomation({home,store,deps,force:true});
 assert.equal(counters().downloads,0);assert.equal(counters().executions,0);
 assert(cycle.cacheEvictionActions?.some(a=>a.status==='no-reclaim'),why(cycle));
 assert(intentReads<=8,'unexpected per-candidate history scans: '+intentReads);
}));

test('historical intent created after discovery and sandbox verification blocks ordinary transfer before attempt mutation',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'keep-all'}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 deps.verifySandbox=async()=>{store.add(envelope('plan',{kind:'domain-reacquisition-intent-v1',planId:'orphan',artifactId:'sha256:'+hash(buffers.a)}));};
 const cycle=await runAutomation({home,store,deps,force:true});
 assert.equal(counters().downloads,0);assert.equal(counters().executions,0);
 assert.match(cycle.results[0].reason,/Historical domain ownership unresolved before acquisition/);
 const state=JSON.parse(fs.readFileSync(join(home,'automation-state.json')));assert.equal(Object.keys(state.attempts).length,0);
}));

test('unattended low-disk no-work: cached immutable public candidates, fresh local scan, compact cadence, natural recovery',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,retention:'delete-after-test'}});
 const variant={...model('a',buffers.a),weightBytes:512*2**20,files:[{...model('a',buffers.a).files[0],sizeBytes:512*2**20}]};
 const {deps,counters}=fixtureDeps(store,[variant]);let low=false,nowMs=Date.now(),requests=[];
 deps.diskFree=async()=>2*2**30+(low?209*2**20:4*2**30);
 deps.discover=async o=>{requests.push(o.huggingFace);return {variants:o.huggingFace?[variant]:[],errors:[],incomplete:false}};
 // Start with a real archive (preview is user-invoked); no downloads.
 await previewAutomation({home,store,refresh:true,deps});
 const catalogCount=store.countSummary().catalogSnapshots;low=true;
 const r=await runAutomation({home,store,deps,now:()=>nowMs});
 assert.equal(r.diskBlocked.kind,'disk-reserve-no-work');assert.equal(r.diskBlocked.blockedCandidates,1);
 assert.equal(Date.parse(r.nextDueAt)-nowMs,30*60000);assert.equal(r.catalogReuse.reusedCatalog,true);
 assert.equal(store.countSummary().catalogSnapshots,catalogCount);assert.equal(counters().downloads,0);assert.equal(counters().executions,0);
 assert.equal(store.get(r.archiveId).payload.measured,false);assert.equal(store.get(r.archiveId).payload.diskBlocked.measured,false);
 assert.equal((await runAutomation({home,store,deps,now:()=>nowMs+3*60000})).status,'not-due');
 nowMs+=30*60000;const repeat=await runAutomation({home,store,deps,now:()=>nowMs});
 assert.equal(repeat.diskBlocked.kind,'disk-reserve-no-work');assert.equal(store.countSummary().catalogSnapshots,catalogCount);assert.deepEqual(requests,[true,false,false]);
 low=false;nowMs+=30*60000;deps.discover=async o=>{requests.push(o.huggingFace);return{variants:[model('a',buffers.a)],errors:[],incomplete:false}};
 const recovered=await runAutomation({home,store,deps,now:()=>nowMs});assert.equal(recovered.status,'completed',why(recovered));assert.equal(counters().downloads,1);assert.equal(counters().executions,1);assert.equal(requests.at(-1),true);
}));
test('unattended critical headroom creates no state or archive and does not discover; unknown is not claimed disk denial',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);let free=2*2**30;deps.diskFree=async()=>free;let calls=0;const d=deps.discover;deps.discover=async o=>{calls++;return d(o)};
 const r=await runAutomation({home,store,deps});assert.equal(r.status,'blocked');assert.equal(r.archiveId,null);assert.equal(r.diskBlocked.kind,'disk-write-headroom');assert.equal(calls,0);assert.equal(fs.existsSync(join(home,'automation-state.json')),false);assert.equal(store.countSummary().catalogSnapshots,0);
 free=null;const unknown=await runAutomation({home,store,deps});assert.equal(unknown.diskBlocked,undefined);assert.equal(counters().downloads,0);
}));
test('low disk with no cached catalog probes local roots without full archive and never suppresses eligible local work',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,modelRoots:[home]}});
 const {deps,counters}=fixtureDeps(store,[]);deps.diskFree=async()=>2*2**30+209*2**20;let nowMs=Date.now(),requests=[];
 deps.discover=async o=>{requests.push(o.huggingFace);return{variants:[],errors:[],incomplete:false}};
 const missing=await runAutomation({home,store,deps,now:()=>nowMs});assert.equal(missing.diskBlocked.kind,'disk-low-no-cached-public-catalog');assert.equal(missing.diskBlocked.blockedCandidates,null);assert.equal(store.countSummary().catalogSnapshots,0);
 const local=join(home,'a.gguf');writeFileSync(local,buffers.a);deps.discover=async o=>{requests.push(o.huggingFace);return{variants:[model('a',buffers.a,local)],errors:[],incomplete:false}};
 nowMs+=30*60000;const launched=await runAutomation({home,store,deps,now:()=>nowMs});assert.equal(launched.status,'completed',why(launched));assert.equal(counters().executions,1);assert.equal(counters().downloads,0);assert.deepEqual(requests,[false,false]);assert.equal(launched.diskBlocked,undefined);assert.equal(fs.existsSync(local),true);assert.equal(store.get(launched.results[0].catalogDescriptorId).payload.lowDiskDispatchDescriptor,true);
}));
test('low disk permits exact owned artifact, does not force re-download or delete',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,retention:'keep-all'}});
 const a=model('a',buffers.a),sha=a.files[0].sha256,managed=join(home,'managed-models');mkdirSync(managed,{mode:0o700});
 const plan=await downloadHfGguf({repo:a.repo,revision:a.revision,filename:a.files[0].path,sizeBytes:a.weightBytes,sha256:sha,destinationRoot:managed,maxDownloadBytes:a.weightBytes,minDiskBytes:0,resume:true,dryRun:true});
 mkdirSync(dirname(plan.output),{recursive:true,mode:0o700});writeFileSync(plan.output,buffers.a,{mode:0o600});
 const {exactStat,metadataIdentity}=await import('../../src/enhanced/file-identity.js');
 writeFileSync(join(home,'automation-state.json'),JSON.stringify({schema:1,lastStartedAt:null,lastFinishedAt:null,nextDueAt:null,failures:0,attempts:{},owned:{[sha]:{file:plan.output,sha256:sha,size:a.weightBytes,...metadataIdentity(await exactStat(o=>fs.promises.lstat(plan.output,o))),sourceVariant:a}},best:null,lastCycleId:null}));
 const {deps,counters}=fixtureDeps(store,[]);deps.diskFree=async()=>2*2**30+209*2**20;
 const r=await runAutomation({home,store,deps});assert.equal(r.status,'completed',why(r));assert.equal(counters().executions,1);assert.equal(counters().downloads,0);assert.equal(r.diskBlocked,undefined);assert.equal(fs.existsSync(plan.output),true);assert.equal(r.results[0].downloadedBytes,0);
}));

test('low disk re-scans local roots after verified POSIX reclaim or retains on Windows and links selected local descriptor',()=>cachePressureFixture({lowRescan:true}));
test('low disk archives actual selected descriptor even when policy chooses beyond pre-ranking 100',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,aiResearch:true,retention:'keep-all'}});
 const bytes=new Map(Array.from({length:110},(_,i)=>['candidate'+i,Buffer.from('GGUF fixture beyond cap '+i)]));
 const candidates=[...bytes].map(([id,b])=>model(id,b));
 const {deps,counters}=fixtureDeps(store,candidates);deps.diskFree=async()=>2*2**30+240*2**20;
 deps.discover=async o=>({variants:o.huggingFace?candidates:[],errors:[],incomplete:false});
 await previewAutomation({home,store,refresh:true,deps});
 let chosen;
 deps.rankResearch=async ({candidates:list})=>{assert(list.length>100);chosen=list.at(-1).id;return{candidates:[list.at(-1),...list.slice(0,-1)],decision:{source:'openai-responses',model:'gpt-6.2-sol',usage:{},selected:[chosen]}}};
 deps.download=async o=>{assert.equal(o.filename,chosen+'.gguf');const b=bytes.get(chosen);return downloadHfGguf({...o,fetchImpl:async()=>new Response(b,{headers:{'content-length':String(b.length)}})})};
 const r=await runAutomation({home,store,deps});assert.equal(r.status,'completed',why(r));assert.equal(r.results[0].id,chosen);assert.equal(counters().executions,1);
 const record=store.get(r.results[0].catalogDescriptorId);assert(record);assert.equal(record.payload.variants.length,1);assert.equal(record.payload.variants[0].id,chosen);
 const {stableHash}=await import('../../src/enhanced/store.js');assert.equal(record.payload.descriptorDigest,stableHash(record.payload.variants[0]));
 assert(Object.values(JSON.parse(fs.readFileSync(join(home,'automation-state.json'))).attempts).some(x=>x.id===chosen&&x.catalogDescriptorId===record.id));
}));
test('headroom drops between fresh low-disk preview and selected dispatch: no descriptor write or runtime',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,modelRoots:[home]}});
 const local=join(home,'a.gguf');writeFileSync(local,buffers.a);
 const {deps,counters}=fixtureDeps(store,[]);let free=2*2**30+240*2**20;
 deps.diskFree=async()=>free;
 deps.discover=async()=>{free=2*2**30;return{variants:[model('a',buffers.a,local)],errors:[],incomplete:false}};
 const r=await runAutomation({home,store,deps});assert.equal(r.status,'blocked');assert.equal(r.archiveId,null);assert.equal(r.diskBlocked.kind,'disk-write-headroom');assert.equal(counters().executions,0);assert.equal(counters().downloads,0);assert.equal(store.countSummary().catalogSnapshots,0);assert.match(r.results[0].reason,/Insufficient current disk headroom/);
}));
test('historical orphan appended during low-disk exact descriptor blocks subsequent state mutation',()=>exchange(async(home,store)=>{
  configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05}});
  const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);deps.diskFree=async()=>2*2**30+240*2**20;
  deps.discover=async o=>({variants:o.huggingFace?[model('a',buffers.a)]:[],errors:[],incomplete:false});
  await previewAutomation({home,store,refresh:true,deps});
  const add=store.add;let inserted=false;
  store.add=row=>{const ok=add(row);if(row.payload.lowDiskDispatchDescriptor&&!inserted){inserted=true;add(envelope('plan',{kind:'domain-reacquisition-intent-v1',planId:'late-orphan',artifactId:'sha256:'+hash(buffers.a)}))}return ok};
  const cycle=await runAutomation({home,store,deps});assert(inserted);assert.equal(counters().downloads,0);assert.equal(counters().executions,0);assert.match(cycle.results[0].reason,/unresolved after dispatch provenance/);assert.equal(Object.keys(JSON.parse(fs.readFileSync(join(home,'automation-state.json'))).attempts).length,0);
}));
test('historical orphan appended during local low-disk exact descriptor blocks prelaunch state mutation',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,modelRoots:[home]}});
 const local=join(home,'a.gguf');writeFileSync(local,buffers.a);
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a,local)]);deps.diskFree=async()=>2*2**30+240*2**20;
 const add=store.add;let inserted=false;
 store.add=row=>{const ok=add(row);if(row.payload.lowDiskDispatchDescriptor&&!inserted){inserted=true;add(envelope('plan',{kind:'domain-reacquisition-intent-v1',planId:'late-local-orphan',artifactId:'sha256:'+hash(buffers.a)}))}return ok};
 const cycle=await runAutomation({home,store,deps});assert(inserted);assert.equal(counters().executions,0);assert.match(cycle.results[0].reason,/unresolved after dispatch provenance/);assert.equal(Object.keys(JSON.parse(fs.readFileSync(join(home,'automation-state.json'))).attempts).length,0);assert.equal(fs.existsSync(local),true);
}));
test('existing low-disk descriptor does not bypass new headroom check after actual transfer',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,retention:'delete-after-test'}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);let free=2*2**30+240*2**20,output;
 deps.diskFree=async()=>free;deps.discover=async o=>({variants:o.huggingFace?[model('a',buffers.a)]:[],errors:[],incomplete:false});
 await previewAutomation({home,store,refresh:true,deps});
 deps.download=async o=>{const result=await downloadHfGguf({...o,fetchImpl:async()=>new Response(buffers.a,{headers:{'content-length':String(buffers.a.length)}})});output=result.output;free=2*2**30;return result};
 const r=await runAutomation({home,store,deps});assert(output);assert.equal(fs.existsSync(output),true);assert.equal(counters().executions,0);assert.match(r.results[0].reason,/Insufficient current disk headroom/);assert(r.results[0].catalogDescriptorId);
 const state=JSON.parse(fs.readFileSync(join(home,'automation-state.json')));assert(state.owned[hash(buffers.a)]);const attempt=Object.values(state.attempts)[0];assert.equal(attempt.resourceDeferred,true);assert.equal(attempt.catalogDescriptorId,r.results[0].catalogDescriptorId);assert(!('pendingVariant'in attempt));assert.equal(attempt.partialPreserved,false);assert.equal(Object.values(state.attempts).some(a=>a.status==='running'||a.status==='completed'),false);
}));
for(const research of [false,true])test('unattended normal-headroom acquisition retains exact verified bytes, categorical no-child deferral and safe recovery '+(research?'balanced':'ordinary'),()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,retention:'keep-all',...(research?{researchMode:'balanced',researchKnobs:'batch',maxResearchConfigs:1}:{})}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);let free=10*2**30,output,transfers=0,t=Date.now();
 deps.diskFree=async()=>free;deps.researchHelp=async()=> '--n-gpu-layers N\n--batch-size N\n--ubatch-size N';
 deps.download=async o=>{transfers++;const result=await downloadHfGguf({...o,fetchImpl:async()=>new Response(buffers.a,{headers:{'content-length':String(buffers.a.length)}})});output=result.output;free=2*2**30+1*2**20;return result};
 const r=await runAutomation({home,store,deps,now:()=>t});
 assert(output&&fs.existsSync(output));assert.equal(counters().executions,0);assert(r.diskDispatchDeferral);assert.equal(r.diskDispatchDeferral.measured,false);assert.equal(r.diskDispatchDeferral.runtimeStarted,false);assert.match(r.results[0].reason,/Insufficient current disk headroom/);
 const sha=hash(buffers.a),state=JSON.parse(fs.readFileSync(join(home,'automation-state.json'))),attempt=Object.values(state.attempts)[0];
 assert(state.owned[sha]);assert.equal(attempt.status,'failed');assert.equal(attempt.resourceDeferred,true);assert.equal(attempt.resourceDeferral.category,'prelaunch-disk-write-headroom');assert.equal(attempt.resourceDeferral.runtimeStarted,false);assert.equal(attempt.measured,false);assert.equal(attempt.partialPreserved,false);assert(!('pendingVariant'in attempt));assert(!attempt.memorySafety);assert(!attempt.archiveIds);
 assert.equal(r.results[0].retainedOwned,true);assert.equal(Date.parse(r.nextDueAt)-t,30*60000);assert.equal(Date.parse(attempt.retryAt)-t,30*60000);
 assert.equal((await runAutomation({home,store,deps,now:()=>t+3*60000})).status,'not-due');
 t+=30*60000;free=10*2**30;
 const recovered=await runAutomation({home,store,deps,now:()=>t});assert.equal(recovered.status,'completed',why(recovered));assert.equal(counters().executions,1);assert.equal(transfers,1);assert(fs.existsSync(output));
 const next=JSON.parse(fs.readFileSync(join(home,'automation-state.json')));assert.deepEqual(next.owned[sha],state.owned[sha]);assert.equal(Object.values(next.attempts)[0].status,'completed');assert(!Object.values(next.attempts).some(a=>a.reason==='Interrupted acquisition before publication'||a.partialPreserved===true||a.pendingVariant));
}));

test('orphan quarantine retirement blocks the whole automation cycle before discovery, acquisition or runtime',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true}});
 store.add(envelope('plan',{kind:'domain-quarantine-retirement-intent-v1',planId:'a'.repeat(64),artifactId:'sha256:'+hash(buffers.a)}));
 const deps={detect:async()=>{throw Error('must not detect')},discover:async()=>{throw Error('must not discover')},download:async()=>{throw Error('must not download')},execute:async()=>{throw Error('must not execute')}};
 const result=await runAutomation({home,store,deps,force:true});assert.equal(result.status,'blocked');assert.match(result.reason,/retirement is unresolved/);
 assert.equal(store.list({kind:'plan',payloadKind:'automation-cycle'}).length,0);
}));


test('unattended projected 63MiB margin defers without eviction and naturally recovers; manual retains original reserve',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,retention:'keep-all',ownedCachePolicy:'evict-reacquirable'}});
 const a=model('a',buffers.a),{deps,counters}=fixtureDeps(store,[a]);let t=Date.now(),free=2*2**30+a.weightBytes+63*2**20;
 deps.diskFree=async()=>free;
 await previewAutomation({home,store,refresh:true,deps});
 const r=await runAutomation({home,store,deps,now:()=>t});
 assert.equal(r.diskBlocked.kind,'operational-transfer-headroom-no-work');assert.equal(r.diskBlocked.blockedCandidates,1);
 assert.equal(r.diskBlocked.measured,false);assert.equal(counters().downloads,0);assert.equal(counters().executions,0);assert.equal(r.cacheEvictionActions.length,0);
 assert.equal(Date.parse(r.nextDueAt)-t,30*60000);
 const manual=await previewAutomation({home,store,deps});assert.equal(manual.candidates[0].eligible,true);
 t+=30*60000;free=2*2**30+a.weightBytes+220*2**20;
 const original=deps.download;deps.download=async o=>{assert.equal(o.minDiskBytes,2*2**30+200*2**20);return original(o)};
 const recovered=await runAutomation({home,store,deps,now:()=>t});assert.equal(recovered.status,'completed',why(recovered));assert.equal(counters().downloads,1);assert.equal(counters().executions,1);
}));
test('fresh post-intent projected decline restores prior attempt without network or inherited acquiring state',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,retention:'keep-all'}});
 const a=model('a',buffers.a),{deps,counters}=fixtureDeps(store,[a]);let t=Date.now(),drops=true;
 deps.diskFree=async()=>{let acquiring=false;try{acquiring=Object.values(JSON.parse(fs.readFileSync(join(home,'automation-state.json'))).attempts).some(a=>a.status==='acquiring')}catch{};return 2*2**30+a.weightBytes+(drops&&acquiring?63:300)*2**20};
 const r=await runAutomation({home,store,deps,now:()=>t});assert.equal(r.diskBlocked.kind,'operational-transfer-headroom-no-work');assert.equal(counters().downloads,0);assert.equal(counters().executions,0);assert.equal(Object.keys(JSON.parse(fs.readFileSync(join(home,'automation-state.json'))).attempts).length,0);
 drops=false;t+=30*60000;const resumed=await runAutomation({home,store,deps,now:()=>t});assert.equal(resumed.status,'completed',why(resumed));assert.equal(counters().downloads,1);assert.equal(counters().executions,1);
}));


test('projected allowance can reject a full-sized transfer while current free disk is not low',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,intervalHours:.05,retention:'keep-all',ownedCachePolicy:'evict-reacquirable'}});
 const a=model('a',buffers.a),size=512*2**20,variant={...a,weightBytes:size,files:[{...a.files[0],sizeBytes:size}]};
 const {deps,counters}=fixtureDeps(store,[variant]);const t=Date.now();deps.diskFree=async()=>2*2**30+size+63*2**20;
 const r=await runAutomation({home,store,deps,now:()=>t});assert.equal(r.catalogReuse.lowDiskDiscovery,false);assert.equal(r.diskBlocked.kind,'operational-transfer-headroom-no-work');assert.equal(r.diskBlocked.maximumProjectedUnreservedBytes,63*2**20);assert.equal(Date.parse(r.nextDueAt)-t,30*60000);assert.equal(counters().downloads,0);assert.equal(counters().executions,0);assert.equal(r.cacheEvictionActions.length,0);assert.equal(store.get(r.archiveId).payload.measured,false);
}));

test('late dual orphan after terminal research intent retains fixture',()=>terminalGroupFixture({lateDual:true}));
test('late dual orphan after cache pressure intent retains fixture',{skip:process.platform==='win32'},()=>cachePressureFixture({lateDual:true}));
test('late dual orphan after historical transfer intent prevents network transfer',{skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({lateDualTransfer:true}));
test('late dual orphan after historical cleanup intent retains acquired fixture',{skip:process.platform!=='linux'},()=>historicalReacquisitionFixture({cleanup:true,lateDualRetention:true}));
test('ordinary acquisition and immediate retention take both locks; late dual orphan prevents deletion',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test'}});
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]),download=deps.download,execute=deps.execute;
 deps.download=async o=>{assert(fs.existsSync(join(home,'run.lock'))&&fs.existsSync(join(home,'schedule','run.lock')));return download(o);};
 deps.execute=async o=>{assert(!fs.existsSync(join(home,'schedule','run.lock')));const ret=await execute(o);store.add(envelope('plan',{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}));return ret;};
 deps.deleteOwned=async()=>{assert.fail('must never unlink while orphan dual receipt exists');};
 await runAutomation({home,store,deps});assert.equal(counters().executions,1);assert(fs.existsSync(join(home,'managed-models','a.gguf')));assert(!fs.existsSync(join(home,'schedule','run.lock')));
}));
test('ordinary immediate retention defers rather than bypassing busy scheduler lock',()=>exchange(async(home,store)=>{
 const {acquireLock}=await import('../../src/enhanced/store.js');configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test'}});
 const {deps}=fixtureDeps(store,[model('a',buffers.a)]),execute=deps.execute;let release;
 deps.execute=async o=>{const ret=await execute(o);release=acquireLock(join(home,'schedule'));return ret;};
 deps.deleteOwned=async()=>{assert.fail('must never unlink while scheduler lock exists');};
 try{await runAutomation({home,store,deps});assert(fs.existsSync(join(home,'managed-models','a.gguf')));}finally{release?.();}
}));
test('orphan pre-existing dual receipt blocks ordinary acquisition without transfer',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test'}});
 store.add(envelope('plan',{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}));
 const {deps,counters}=fixtureDeps(store,[model('a',buffers.a)]);
 await runAutomation({home,store,deps});assert.equal(counters().downloads,0);assert.equal(counters().executions,0);
}));
test('late orphan during actual immediate owned-file identity check vetoes unlink under both locks',t=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test'}});
 const {deps}=fixtureDeps(store,[model('a',buffers.a)]),execute=deps.execute,output=join(home,'managed-models','a.gguf');
 // Mock exactly the promise module used by production, not an accessor on fs.
 // Match the actual canonical file's native identity, preserving Win32 bigint
 // file IDs and POSIX alias correctness. No mock of the production veto itself.
 let armed=false,inserted=false,target,lockedIdentityChecks=0;const native=fsp.lstat;
 const mock=t.mock.method(fsp,'lstat',async(file,...options)=>{
  const value=await native(file,...options);
  if(armed&&!inserted&&fs.existsSync(join(home,'schedule','run.lock'))){
   const observed=typeof value.ino==='bigint'?value:await native(file,{bigint:true});
   lockedIdentityChecks++;
   if(observed.dev===target.dev&&observed.ino===target.ino&&observed.size===target.size){
    inserted=true;assert(fs.existsSync(join(home,'run.lock')));store.add(envelope('plan',{kind:'dual-rating-reservation-proof-v1',dispatchId:'d'.repeat(64)}));
   }
  }
  return value;
 });
 deps.execute=async o=>{const ret=await execute(o);target=await native(await fsp.realpath(output),{bigint:true});armed=true;return ret;};
 try{const result=await runAutomation({home,store,deps});assert(inserted,JSON.stringify({armed,lockedIdentityChecks,outputExists:fs.existsSync(output),status:result.status,reason:result.reason,results:result.results.map(x=>({status:x.status,reason:x.reason,retentionWarning:x.retentionWarning})),retentionActions:result.retentionActions}));assert.deepEqual(fs.readFileSync(output),buffers.a);}finally{mock.mock.restore();}
}));

test('static unsupported immutable GGUF filename cannot consume ordinary acquisition slot or repeat as failed model',()=>exchange(async(home,store)=>{
 configureAutomation({home,updates:{enabled:true,allowDownloads:true,retention:'delete-after-test',maxCandidates:1}});
 const badBuffer=Buffer.concat([Buffer.from('GGUF'),Buffer.alloc(128)]),badSha=hash(badBuffer);
 const bad={...model('bad',badBuffer),repo:'geoffmunn/Qwen3-8B-f16',revision:'c'.repeat(40),totalParameters:100,files:[{path:'Qwen3-8B-f16-imatrix:Q2_K.gguf',sizeBytes:badBuffer.length,sha256:badSha}]};
 const a=model('a',buffers.a),b=model('b',buffers.b);
 const {deps,counters}=fixtureDeps(store,[bad,a,b]);
 const pre=await previewAutomation({home,store,refresh:true,deps});
 const c=pre.candidates.find(x=>x.id==='bad');assert.equal(c.eligible,false);assert.match(c.reason,/filename unsupported/);
 assert.equal(c.filenameRejection.category,'static-ordinary-gguf-filename-unsupported');assert.equal(c.filenameRejection.measured,false);
 assert.ok(pre.candidates.filter(x=>x.eligible).length>=2);
 const first=await runAutomation({home,store,deps,force:true});assert.equal(first.status,'completed',why(first));assert.equal(first.results.length,1);assert.notEqual(first.results[0].id,'bad');
 assert.equal(first.staticFilenameRejections[0].artifactId,'sha256:'+badSha);assert.equal(first.staticFilenameRejections[0].runtimeStarted,false);
 const second=await runAutomation({home,store,deps,force:true});assert.equal(second.status,'completed',why(second));assert.equal(second.results.length,1);assert.notEqual(second.results[0].id,'bad');
 assert.notEqual(first.results[0].id,second.results[0].id);assert.equal(counters().downloads,2);assert.equal(counters().executions,2);
 const state=JSON.parse(fs.readFileSync(join(home,'automation-state.json'),'utf8'));assert.ok(!Object.values(state.attempts).some(x=>x.sha256===badSha));
 assert.equal(store.list({kind:'plan',limit:100}).filter(x=>x.payload.kind==='scheduled-result').length,2);
}));
