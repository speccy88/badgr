import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {listEngineAdapters,enginePlatformInventory,probeEngineAdapter} from '../../src/enhanced/engine-platform.js';
import {createMemoryWatchdog} from '../../src/enhanced/memory-watchdog.js';
const seed={schemaVersion:1,engines:[{id:'fixture-engine',displayName:'Fixture engine',executables:['fixture-engine'],packages:['fixture-engine'],declared:{backends:['cuda'],formats:['safetensors']}}]};
const help='-m, --model FILE model GGUF file\n--device LIST device options (none for CPU only)\n--gpu-layers N\n--ctx-size N\n--flash-attn VALUE\n--cache-type-k TYPE\n--no-kv-offload\n--no-op-offload\n--spec-type ngram-cache\n--lookup-cache-static FILE\n--lookup-cache-dynamic FILE\n';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
test('declaration candidates remain disabled and read-only installed names are hints, not backend capability evidence',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-inventory-'));
 try{const name='fixture-engine'+(process.platform==='win32'?'.exe':'');await fs.writeFile(path.join(root,name),'not an executable argument contract',{mode:0o700});const data=await enginePlatformInventory({catalog:seed,pathValue:root});
  const item=data.records.find(x=>x.engineId==='fixture-engine');assert.equal(item.adapterKind,'none');assert.equal(item.admission.state,'blocked');assert.equal(item.capabilities.backends.state,'unknown');assert.equal(item.availability,'installation-hint');assert.equal(item.execution.measurementScope,'none-metadata-only');
  assert.ok(listEngineAdapters({catalog:seed}).find(x=>x.engineId==='llama.cpp').guardedBackends.includes('llama.cpp-cuda'));
  await assert.rejects(enginePlatformInventory({catalog:{schemaVersion:1,engines:[{...seed.engines[0],executables:['../evil']}]},pathValue:''}),/Invalid/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('explicit exact executable probe uses only typed metadata commands, stable capability digest, no vendor assumptions or admission',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-probe-'));
 try{const binary=path.join(root,'selected-engine'),bytes=Buffer.from('selected exact fixture bytes');await fs.writeFile(binary,bytes,{mode:0o700});const expectedSha256=hash(bytes),calls=[];
  const execImpl=async(file,args,opts)=>{calls.push([file,args,opts]);const flag=args[0];return {stdout:flag==='--version'?'version: 1234 (abcdef1)':flag==='--help'?help:'Available devices:\n  Vulkan0: fixture gpu\n  ROCm0: fixture gpu\n',stderr:''};};
  const first=await probeEngineAdapter('llama.cpp',{binary,expectedSha256,execImpl}),second=await probeEngineAdapter('llama.cpp',{binary,expectedSha256,execImpl});
  assert.equal(first.availability,'probe-verified');assert.equal(first.identity.executableDigest,expectedSha256);assert.equal(first.identity.probeDigest,second.identity.probeDigest);assert.deepEqual(first.capabilities.backends.values,['cpu','rocm','vulkan']);assert.deepEqual(first.capabilities.formats.values,['gguf']);assert.ok(first.capabilities.optimizations.values.includes('ngram-cache-static'));assert.equal(first.admission.state,'unverified');assert.equal(first.implementationFamily,'llama.cpp');
  assert.deepEqual(calls.map(c=>c[1]),[['--version'],['--help'],['--list-devices'],['--version'],['--help'],['--list-devices']]);assert.ok(calls.every(c=>c[2].env.OPENAI_API_KEY===undefined&&c[2].env.BADGR_OPENAI_API_KEY===undefined));
  const missing=await probeEngineAdapter('llama.cpp',{binary,expectedSha256:'e'.repeat(64),execImpl});assert.equal(missing.admission.reason,'pin-mismatch');assert.equal(calls.length,6);
  const disabled=await probeEngineAdapter('fixture-engine',{catalog:seed,binary,expectedSha256,execImpl});assert.equal(disabled.admission.state,'blocked');assert.equal(calls.length,6);
  await assert.rejects(probeEngineAdapter('llama.cpp',{binary:'llama-server',expectedSha256,execImpl}),/absolute/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('changed executable or failed device probe cannot produce verified capability or start second probe',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-mutation-'));
 try{const binary=path.join(root,'test'),bytes=Buffer.from('before');await fs.writeFile(binary,bytes);let count=0;
  const row=await probeEngineAdapter('llama.cpp',{binary,expectedSha256:hash(bytes),execImpl:async()=>{count++;await fs.writeFile(binary,'changed now');return {stdout:'version: 1234'};}});
  assert.equal(row.availability,'probe-failed');assert.equal(row.capabilities.backends.state,'unknown');assert.equal(count,1);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('MLX watchdog is admitted only on real Darwin arm64, not by spoofed platform argument',()=>{
 const available=process.platform==='darwin'&&process.arch==='arm64';
 if(available)assert.equal(typeof createMemoryWatchdog({kind:'mlx-lm',getChild:()=>null}).verifyLoaded,'function');
 else assert.throws(()=>createMemoryWatchdog({kind:'mlx-lm',platform:'darwin',getChild:()=>null}),/Unsupported/);
 assert.throws(()=>createMemoryWatchdog({kind:'mlx-lm',platform:'linux',getChild:()=>null}),/Unsupported/);
});

test('typed managed bridge uses actual existing scheduler dry-run, fixed exact pin and model identity, no writes or launch',async()=>{
 const {prepareManagedEngineWorkflow,benchmarkManagedEngine}=await import('../../src/enhanced/engine-platform.js');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-prepare-')),home=path.join(root,'private');
 const selection={engineId:'llama.cpp',backend:'cuda',binary:path.join(root,'server'),expectedSha256:'a'.repeat(64),artifact:{sha256:'b'.repeat(64),revision:'c'.repeat(40),format:'gguf',quantization:'Q4_K_M',modelPath:path.join(root,'model.gguf'),modelName:'fixture'},modelRoot:root,configuration:{batchSize:128,flashAttention:'on'},workload:{mode:'inference',contextTokens:2048,maxTokens:128,seed:42,requestTimeoutMs:30000,taskTimeoutMs:60000}};
 try{
  const p=prepareManagedEngineWorkflow(selection,{home});assert.equal(p.config.enabled,false);assert.equal(p.config.fitPolicy,'safe-fit');assert.equal(p.config.allowDownloads,false);assert.equal(p.config.candidates[0].backend.expectedExecutableSha256,selection.expectedSha256);assert.equal(p.config.candidates[0].backend.config.gpuLayers,10000);
  const reversed={...selection,configuration:{flashAttention:'on',batchSize:128}};assert.equal(p.profileDigest,prepareManagedEngineWorkflow(reversed,{home}).profileDigest);
  const maximal=prepareManagedEngineWorkflow({...selection,fitPolicy:'maximum-capacity'},{home});assert.equal(maximal.config.fitPolicy,'maximum-capacity');assert.notEqual(maximal.profileDigest,p.profileDigest);assert.equal(maximal.config.limits.minRamBytes,p.config.limits.minRamBytes);assert.equal(maximal.config.limits.minVramBytes,p.config.limits.minVramBytes);assert.equal(maximal.config.candidates[0].backend.config.microbatchSize,512);assert.equal(maximal.config.candidates[0].backend.config.cacheTypeK,'f16');
  const report=await benchmarkManagedEngine(selection,{home,dryRun:true});assert.equal(report.workflow.dryRun,true);assert.equal(report.workflow.executed,0);assert.equal(report.workflow.limits.maxRuntimeMs,900000);assert.equal(report.workflow.limits.maxJobMs,600000);assert.equal(report.workflow.decisions[0].action,'benchmark-local');await assert.rejects(fs.stat(home),{code:'ENOENT'});
  for(const changed of [{...selection,engineId:'fixture-engine'},{...selection,configuration:{rawArgs:'--unsafe'}},{...selection,admission:{state:'verified'}},{...selection,fitPolicy:'auto'},{...selection,fitPolicy:'maximum-capacity',limits:{minRamBytes:1}},{...selection,limits:{minDiskBytes:0}},{...selection,artifact:{...selection.artifact,modelPath:path.resolve(root,'../outside.gguf')}}])assert.throws(()=>prepareManagedEngineWorkflow(changed,{home}));
  await assert.rejects(benchmarkManagedEngine(selection,{home,dryRun:false}),/code-owned admission ticket/);await assert.rejects(benchmarkManagedEngine(selection,{home,dryRun:false,execute:true}),/code-owned admission ticket/);await assert.rejects(benchmarkManagedEngine({...selection,admission:{state:'verified'}},{home,dryRun:false,execute:true}));
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('optional scheduler executable pin fails closed on changed file before preflight',async()=>{
 const {pinnedScheduledExecutable}=await import('../../src/enhanced/scheduled-workflow.js');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-schedule-pin-'));
 try{const binary=path.join(root,'fixture'),bytes=Buffer.from('original fixture');await fs.writeFile(binary,bytes);const c={backend:{binary,expectedExecutableSha256:hash(bytes)}};
  const proof=await pinnedScheduledExecutable(c);assert.equal(proof.sha256,c.backend.expectedExecutableSha256);assert.equal((await pinnedScheduledExecutable(c,{previous:proof})).sha256,proof.sha256);
  await fs.writeFile(binary,'different bytes');await assert.rejects(pinnedScheduledExecutable(c,{previous:proof}),/changed/);await assert.rejects(pinnedScheduledExecutable(c),/mismatch/);assert.equal(await pinnedScheduledExecutable({backend:{binary}}),null);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('real CLI inventory, disabled selected engine, managed scheduler preview and research default-off entrypoints',async()=>{
 const {execFile}=await import('node:child_process'),{promisify}=await import('node:util'),{fileURLToPath}=await import('node:url');
 const cli=fileURLToPath(new URL('../../bin/badgr-local.js',import.meta.url)),run=promisify(execFile),root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-cli-')),home=path.join(root,'private');
 try{
  const result=JSON.parse((await run(process.execPath,[cli,'enhance','engine-platform','--home',home],{timeout:15000,maxBuffer:2*2**20})).stdout);
  assert.ok(result.records.length>=39);assert.ok(result.records.every(x=>x.availability!=='probe-verified'&&x.admission.state!=='verified'));
  const disabled=await run(process.execPath,[cli,'enhance','engine-probe','--engine','splash','--binary',path.join(root,'never-run'),'--sha256','a'.repeat(64)],{timeout:10000}).then(()=>null,e=>e);
  assert.equal(disabled.code,2);assert.equal(JSON.parse(disabled.stdout).admission.state,'blocked');
  const file=path.join(root,'plan.json'),selection={engineId:'llama.cpp',backend:'cpu',binary:path.join(root,'server'),expectedSha256:'a'.repeat(64),artifact:{sha256:'b'.repeat(64),revision:null,format:'gguf',quantization:'Q4_K_M',modelPath:path.join(root,'model.gguf'),modelName:'fixture'},modelRoot:root,workload:{mode:'inference',contextTokens:2048,maxTokens:128,seed:42,requestTimeoutMs:30000,taskTimeoutMs:60000}};await fs.writeFile(file,JSON.stringify(selection));
  const plan=JSON.parse((await run(process.execPath,[cli,'enhance','engine-managed-plan','--home',home,'--config',file,'--dry-run'],{timeout:15000})).stdout);assert.equal(plan.workflow.executed,0);assert.equal(plan.prepared.config.candidates[0].backend.config.gpuLayers,0);
  await fs.writeFile(file,JSON.stringify({settings:{enabled:false}}));const research=JSON.parse((await run(process.execPath,[cli,'enhance','engine-research-plan','--home',home,'--config',file,'--dry-run'],{timeout:15000})).stdout);assert.equal(research.launchAuthorized,false);assert.equal(research.reason,'opt-in-disabled');
  await assert.rejects(fs.stat(home),{code:'ENOENT'});
  const archived=await run(process.execPath,[cli,'enhance','engine-probe','--home',home,'--engine','splash','--binary',path.join(root,'never-run'),'--sha256','a'.repeat(64),'--archive'],{timeout:10000}).then(()=>null,e=>e);
  assert.equal(archived.code,2);const cap=JSON.parse(archived.stdout);assert.match(cap.archiveId,/^engine-capability-/);
  const archive=JSON.parse((await run(process.execPath,[cli,'enhance','engine-archive','--home',home],{timeout:10000})).stdout);assert.equal(archive.local.length,0);assert.equal(archive.capabilities.length,1);assert.equal(archive.capabilities[0].admissionState,'blocked');assert.equal(archive.capabilities[0].measurementScope,'none-metadata-only');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('actual private dashboard exposes read-only engine inventory and demonstration mode never inspects host',async()=>{
 const {createDashboard}=await import('../../src/enhanced/dashboard.js'),root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-dashboard-'));let live,demo;
 try{
  live=await createDashboard({dir:path.join(root,'live'),port:0});const res=await fetch(live.url+'/api/engines');assert.equal(res.status,200);const data=await res.json();assert.ok(data.records.length>=39);assert.ok(data.records.every(x=>x.capabilities.backends.state==='unknown'));
  assert.equal((await fetch(live.url+'/engine-ui.js')).status,200);assert.match(await fetch(live.url+'/').then(r=>r.text()),/Inference engines/);assert.equal((await fetch(live.url+'/api/engines',{method:'POST'})).status,405);
  demo=await createDashboard({dir:path.join(root,'demo'),port:0,demo:true});const d=await fetch(demo.url+'/api/engines').then(r=>r.json());assert.deepEqual(d.records,[]);assert.match(d.notice,/does not inspect/);const discoveryResponse=await fetch(live.url+'/api/engine-discovery');assert.equal(discoveryResponse.status,200);const discovery=await discoveryResponse.json();assert.equal(discovery.status,'not-observed');assert.equal(discovery.candidateCount,0);assert.equal((await fetch(demo.url+'/api/engine-discovery').then(r=>r.json())).status,'demonstration-disabled');
 }finally{await live?.close();await demo?.close();await fs.rm(root,{recursive:true,force:true});}
});

test('existing inference fixture descriptor is exact and read-only',async()=>{const {scheduledInferenceWorkloadDescriptor}=await import('../../src/enhanced/scheduled-workflow.js'),d=scheduledInferenceWorkloadDescriptor();assert.equal(d.protocol,'badgr.automation-inference.v1');assert.equal(d.expectedCases,3);assert.equal(d.repetitions,1);assert.equal(d.warmups,1);assert.equal(d.maxOutputTokens,128);assert.match(d.promptsDigest,/^[a-f0-9]{64}$/);assert.ok(Object.isFrozen(d));});

test('one-cycle discovery is explicit, bounded, cached and honors same lock/cadence; default status never requests network',async()=>{
 const {engineDiscoveryStatus,runEngineDiscoveryCycle}=await import('../../src/enhanced/engine-discovery-cycle.js'),{acquireLock}=await import('../../src/enhanced/store.js');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-cycle-')),home=path.join(root,'private');let calls=0,release;
 const fetchImpl=async()=>{calls++;return new Response('{}',{status:404});},now=Date.parse('2026-12-25T00:00:00Z');
 try{
  assert.equal((await engineDiscoveryStatus({home,now})).status,'not-observed');
  assert.equal((await runEngineDiscoveryCycle({home,now,fetchImpl})).executed,false);assert.equal(calls,0);await assert.rejects(fs.stat(home),{code:'ENOENT'});
  assert.equal((await runEngineDiscoveryCycle({home,now,enabled:true,dryRun:true,fetchImpl})).executed,false);assert.equal(calls,0);
  const first=await runEngineDiscoveryCycle({home,now,enabled:true,dryRun:false,options:{maxRequests:1,intervalMinutes:60,releaseChecks:0,pinChecks:0},fetchImpl});
  assert.equal(first.executed,true);assert.equal(calls,1);assert.equal(first.due,false);assert.equal(first.candidateCount,0);
  const later=await runEngineDiscoveryCycle({home,now:now+1000,enabled:true,dryRun:false,fetchImpl});assert.equal(later.reason,'cadence-not-due');assert.equal(calls,1);
  release=acquireLock(home);await assert.rejects(runEngineDiscoveryCycle({home,now:now+61*60000,enabled:true,dryRun:false,fetchImpl}),/lock exists/i);assert.equal(calls,1);
 }finally{release?.();await fs.rm(root,{recursive:true,force:true});}
});

test('pinned probe rejects ambiguous or malformed device/engine version reports without exposing raw fixture strings',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-pinned-structure-'));
 try{
  const binary=path.join(root,'selected'),bytes=Buffer.from('pinned structure test'),expectedSha256=hash(bytes);await fs.writeFile(binary,bytes,{mode:0o700});
  const probe=(deviceText,versionText='version: 1234 (abcdef1)',helpText=help)=>probeEngineAdapter('llama.cpp',{binary,expectedSha256,execImpl:async(_file,[flag])=>({stdout:flag==='--version'?versionText:flag==='--help'?helpText:deviceText,stderr:''})});
  const cases=[
   ['Available devices:\n CUDA: fixture secret','version: 1234 (abcdef1)'],
   ['Available devices:\n CUDA0:','version: 1234 (abcdef1)'],
   ['Available devices:\n CUDA01: ambiguous','version: 1234 (abcdef1)'],
   ['Available devices:\n CUDA0: one\n cuda0: second','version: 1234 (abcdef1)'],
   ['Available devices:\n MTL0: one\n Metal0: alias','version: 1234 (abcdef1)'],
   ['Available devices:\n CUDA0: one\n Available devices:\n CUDA1: second','version: 1234 (abcdef1)'],
   ['Available devices:\n (none)\n CUDA0: contradictory','version: 1234 (abcdef1)'],
   ['Available devices:\n CUDA0: one\n\n CUDA1: after list break','version: 1234 (abcdef1)'],
   ['Available devices:\n CUDA0: one','version: 1234 (abcdef1)\nversion: 1235 (abcdef2)'],
   ['Available devices:\n CUDA0: one','version: 1234 (private user fixture)'],
   ['Available devices:\n CUDA0: one','version: 1234 '+ 'x'.repeat(200)],
  ];
  for(const [dev,ver] of cases){const r=await probe(dev,ver);assert.equal(r.availability,'probe-failed');assert.equal(r.admission.state,'blocked');assert.equal(r.identity.probeDigest,null);assert.deepEqual(r.capabilities.backends,{state:'unknown',values:[],evidence:[]});assert(!JSON.stringify(r).includes('fixture secret'));}
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('pinned v2 structure recognizes actual indexed aliases, binds roster not transient descriptions, and keeps CPU evidence separate',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-pinned-roster-'));
 try{
  const binary=path.join(root,'selected'),bytes=Buffer.from('pinned roster fixture'),expectedSha256=hash(bytes);await fs.writeFile(binary,bytes,{mode:0o700});
  const probe=(deviceText,versionText='version: 8680 (15f786e65)',helpText=help)=>probeEngineAdapter('llama.cpp',{binary,expectedSha256,execImpl:async(_file,[flag])=>({stdout:flag==='--version'?versionText:flag==='--help'?helpText:deviceText,stderr:''})});
  const a=await probe('startup log\nAvailable devices:\n  CUDA0: private-description 999 MiB free\n  MTL0: fixture\n  Vulkan2: fixture\n  HIP1: fixture\n  BLAS: Accelerate\n'),
        b=await probe('Available devices:\n  BLAS: different description\n  ROCm1: other\n  Metal0: other\n  Vulkan2: other\n  CUDA0: private-description 123 MiB free\n'),
        c=await probe('Available devices:\n  BLAS: Accelerate\n  ROCm1: other\n  Metal0: other\n  Vulkan2: other\n  CUDA1: other\n');
  assert.equal(a.availability,'probe-verified');assert.equal(a.admission.state,'unverified');assert.equal(a.provenance,'pinned-executable-capability-advertisement-v2');
  assert.deepEqual(a.capabilities.backends.values,['cpu','cuda','metal','rocm','vulkan']);assert.equal(a.identity.probeDigest,b.identity.probeDigest);assert.notEqual(a.identity.probeDigest,c.identity.probeDigest);
  assert(!JSON.stringify(a).includes('private-description'));assert(!JSON.stringify(a).includes('999 MiB'));assert(!JSON.stringify(a).includes('CUDA0'));assert(!JSON.stringify(a).includes('Accelerate'));
  for(const dev of ['Available devices:\n  (none)\n','Available devices:\n','Available devices:\n  BLAS: Accelerate\n']){const r=await probe(dev);assert.equal(r.availability,'probe-verified');assert.deepEqual(r.capabilities.backends.values,['cpu']);}
  const unrelated=help.replace('--device LIST device options (none for CPU only)','--device LIST devices\n--split-mode none');
  const cpuUnproven=await probe('Available devices:\n  (none)', 'version: 8680 (15f786e65)',unrelated);assert.equal(cpuUnproven.capabilities.backends.state,'unknown');
  const unknown=await probe('Available devices:\n  SYCL0: fixture accelerator','version: 8680 (15f786e65)',unrelated);assert.equal(unknown.capabilities.backends.state,'unknown');assert.equal(unknown.admission.state,'unverified');assert(!JSON.stringify(unknown).includes('SYCL0'));
  const wrapped=await probe('Available devices:\n  MTL0: Apple M2 (16 GiB)','1.1.0-dev (build 1, commit c7a2009)',help.replace('--device LIST device options (none for CPU only)','--device LIST comma separated devices\n    (none = no offloading)'));
  assert.equal(wrapped.identity.version,'1.1.0-dev (build 1, commit c7a2009)');assert.deepEqual(wrapped.capabilities.backends.values,['cpu','metal']);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
