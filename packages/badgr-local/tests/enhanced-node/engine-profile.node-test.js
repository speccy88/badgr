import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {engineRegistry,validateEngineProfile,installedEngineCapabilities,strictCudaDeviceArgs,strictCudaResidency} from '../../src/enhanced/engine-profile.js';
import {prepareSsdOptimization} from '../../src/enhanced/ssd-optimization.js';
import {createBackend} from '../../src/enhanced/runtime.js';
const help='--spec-type [none|ngram-cache]\n--lookup-cache-static FNAME\n--lookup-cache-dynamic FNAME\n--cache-disk PATH\n--cache-disk-max-size N';
const capabilities=installedEngineCapabilities(validateEngineProfile('llama.cpp',{id:'llama.cpp'},undefined,{managed:true}).engine,help);
const fixture=fileURLToPath(new URL('./engine-fixture.mjs',import.meta.url));
const validLog='offloaded 4/4 layers to GPU\nCUDA0 model buffer size = 128.00 MiB\nCPU_Mapped model buffer size = 8.00 MiB\nCPU compute buffer size = 1.00 MiB\nCUDA0 KV buffer size = 16.00 MiB';
const pythonAvailable=spawnSync('python3',['-I','-S','-c','import resource; print(resource.RLIMIT_FSIZE)']).status===0;
async function scratch(fn){const dir=await fs.mkdtemp(path.join(tmpdir(),'badgr-engine-test-'));try{await fn(dir);}finally{await fs.rm(dir,{recursive:true,force:true});}}
test('capabilities derive from advertised enum/flag combinations, not broad engine assumptions',()=>{
 assert.equal(capabilities.optimizations.ngramCache.static,true);assert.equal(capabilities.optimizations.ngramCache.dynamic,true);
 assert.equal(capabilities.optimizations.diskPromptCache.advertised,true);assert.equal(capabilities.optimizations.diskPromptCache.enabled,false);
 assert.equal(installedEngineCapabilities({id:'llama.cpp'},'--lookup-cache-static FNAME').optimizations.ngramCache.static,false);
 assert.equal(installedEngineCapabilities({id:'mlx-lm'},help).optimizations.ngramCache.dynamic,false);
 assert.ok(engineRegistry().roadmap.sushi.source.includes('beamivalice'));
 assert.throws(()=>createBackend({kind:'llama.cpp',modelPath:fixture,engineProfile:{id:'sushi'}}),/unavailable/);
 assert.throws(()=>createBackend({kind:'openai',baseURL:'http://127.0.0.1:8080',model:'fixture',optimization:{mode:'ngram-cache'}}),/owned llama.cpp/);
 assert.throws(()=>createBackend({kind:'llama.cpp',modelPath:fixture,optimization:{mode:'ngram-cache',args:['--cpu-moe']}}),/arbitrary flags/);
});
test('strict CUDA requires one named CUDA device and complete GPU allocation evidence',()=>{
 assert.deepEqual(strictCudaDeviceArgs('--device NAME\n--n-gpu-layers N\n--fit on|off\n--lazy-mode on|off','Available devices:\n  CUDA0: synthetic',{}),['--device','CUDA0','--fit','off','--lazy-mode','off']);
 assert.deepEqual(strictCudaDeviceArgs('--device NAME\n--gpu-layers N\n-lv, --verbosity, --log-verbosity N','Available devices:\n CUDA0: synthetic',{}),['--device','CUDA0','--log-verbosity','4']);
 assert.throws(()=>strictCudaDeviceArgs('--device NAME\n--n-gpu-layers N','CUDA0: startup log',{}),/exactly one/);
 assert.throws(()=>strictCudaDeviceArgs('--device NAME\n--n-gpu-layers N','Available devices:\n CUDA0: A\n CUDA1: B',{}),/exactly one/);
 assert.equal(strictCudaResidency(validLog).state,'verified');
 assert.equal(strictCudaResidency(validLog.replace('4/4','3/4')).state,'rejected');
 assert.equal(strictCudaResidency(validLog.replace('CUDA0 KV','CPU KV')).state,'rejected');
 assert.equal(strictCudaResidency(validLog+'\nCUDA_Host model buffer size = 1.00 MiB').state,'rejected');
 assert.equal(strictCudaResidency('offloaded 4/4 layers to GPU').state,'unknown');
});
test('static cache copies exact source SHA into bounded owned directory, never modifies original',()=>scratch(async root=>{
 const original=path.join(root,'input.cache');const bytes=Buffer.from('synthetic ngram cache only');await fs.writeFile(original,bytes);
 const sha=createHash('sha256').update(bytes).digest('hex'),directory=path.join(root,'ssd');
 const opts={mode:'ngram-cache',directory,maxBytes:4096,staticCachePath:original,staticSha256:sha};
 const stage=await prepareSsdOptimization(opts,capabilities);const copied=stage.args.at(-1);
 assert.deepEqual(await fs.readFile(copied),bytes);assert.equal(stage.info().sourceSha256,sha);assert.equal(stage.info().ramResidentLookup,true);
 assert.equal(stage.info().hardFileCap,false);assert.equal(stage.info().mode,'ssd-sourced-static-ngram');
 await assert.rejects(prepareSsdOptimization(opts,capabilities),/locked/);
 const r=await stage.close();assert.equal(r.cleaned,true);assert.deepEqual(await fs.readdir(directory),[]);assert.deepEqual(await fs.readFile(original),bytes);
 await assert.rejects(prepareSsdOptimization({...opts,staticSha256:'a'.repeat(64)},capabilities),/SHA-256 mismatch/);
 assert.deepEqual(await fs.readdir(directory),[]);
 assert.deepEqual(await fs.readFile(original),bytes);
}));
test('dynamic write cap is enforced by real process-local POSIX limit, stage removed afterward',{skip:!pythonAvailable||process.platform==='win32'},()=>scratch(async root=>{
 const stage=await prepareSsdOptimization({mode:'ngram-cache',directory:path.join(root,'ssd'),maxBytes:4096},capabilities);
 const target=stage.args.at(-1);assert.equal((await fs.stat(target)).size,0);assert.equal(stage.info().persistenceObserved,false);const wrapped=stage.wrap(process.execPath,['-e','require("fs").writeFileSync(process.argv[1],Buffer.alloc(8192))',target]);
 const child=spawnSync(wrapped.binary,wrapped.args,{cwd:stage.cwd,stdio:'ignore'});
 assert.notEqual(child.status,0);assert.ok((await fs.stat(target)).size<=4096);
 assert.equal((await stage.sample()).hardFileCap,true);
 const result=await stage.close();assert.equal(result.cleaned,true);assert.equal(result.persistenceObserved,true);assert.equal(result.persistedBytes,4096);assert.deepEqual(await fs.readdir(path.join(root,'ssd')),[]);
}));
test('strict managed runtime fails on partial/spilled readiness and verifies valid fixture process; no data claims',{skip:process.platform==='win32'},()=>scratch(async root=>{
 for(const model of ['partial','spill']){
  const backend=createBackend({kind:'llama.cpp-cuda',binary:fixture,modelPath:fixture,model,strictGpu:true,config:{contextTokens:4096,gpuLayers:99},startTimeoutMs:3000});
  await assert.rejects(backend.load(),e=>e.code==='unsafe_residency');assert.equal(backend.child,null);
 }
 let spawned=null;const input=path.join(root,'static.cache');await fs.writeFile(input,'synthetic bytes');
 const backend=createBackend({kind:'llama.cpp-cuda',binary:fixture,modelPath:fixture,model:'full',strictGpu:true,config:{contextTokens:4096,gpuLayers:99},optimization:{mode:'ngram-cache',directory:path.join(root,'ssd'),maxBytes:4096,staticCachePath:input},onChildSpawn:child=>{spawned=child.pid;},startTimeoutMs:3000});
 try{
  const r=await backend.load();assert.equal(r.residency,'gpu-reported-full');assert.equal(r.engine.version,'1234 (synthetic-fixture)');assert.ok(spawned);
  assert.ok(r.command.args.includes('--lookup-cache-static'));assert.equal((await backend.stats()).optimization.bytes,15);assert.equal((await backend.stats()).strictCudaEvidence.state,'verified');
  const u=await backend.unload();assert.equal(u.ok,true);assert.equal(u.optimization.cleaned,true);assert.deepEqual(await fs.readdir(path.join(root,'ssd')),[]);
  assert.equal(await fs.readFile(input,'utf8'),'synthetic bytes');
 }finally{await backend.unload();}
}));

test('known build 8680 refuses dynamic persistence, but static cache remains independent',()=>scratch(async root=>{
 const old={...capabilities,version:'8680 (15f786e65)'};
 const target=path.join(root,'ssd');
 await assert.rejects(prepareSsdOptimization({mode:'ngram-cache',directory:target,maxBytes:4096},old),/does not implement dynamic n-gram persistence/);
 await assert.rejects(fs.stat(target),/ENOENT/);
 const source=path.join(root,'static.cache');await fs.writeFile(source,'fictional cache input');
 const stage=await prepareSsdOptimization({mode:'ngram-cache',directory:target,maxBytes:4096,staticCachePath:source},old);
 assert.equal(stage.args.includes('--lookup-cache-static'),true);
 assert.equal(stage.args.includes('--lookup-cache-dynamic'),false);
 const final=await stage.close();assert.equal(final.cleaned,true);assert.equal(final.persistenceObserved,null);
}));
test('empty cold cache format is initialized but zero written bytes cannot claim actual persistence',{skip:!pythonAvailable||process.platform==='win32'},()=>scratch(async root=>{
 const stage=await prepareSsdOptimization({mode:'ngram-cache',directory:path.join(root,'ssd'),maxBytes:4096},capabilities);
 const target=stage.args.at(-1);assert.equal((await fs.stat(target)).size,0);
 const final=await stage.close();assert.equal(final.cleaned,true);assert.equal(final.persistedBytes,0);assert.equal(final.persistenceObserved,false);assert.match(final.persistenceReason,/not demonstrated/);
}));
