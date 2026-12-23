import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createBackend } from '../../src/enhanced/runtime.js';
import { runLlamaBench } from '../../src/enhanced/llama-bench.js';
const fixture=fileURLToPath(new URL('./fixture-server.mjs',import.meta.url));

test('owned subprocess loopback launch, random key, real HTTP protocol and verified cleanup (fixture, not LLM)',{skip:process.platform==='win32'},async()=>{
 const backend=createBackend({kind:'llama.cpp-cpu',binary:fixture,modelPath:fixture,model:'fixture',config:{contextTokens:4096},startTimeoutMs:5000});
 const load=await backend.load();
 try{
   assert.equal(load.residency,'cpu-configured-weights-reported');
   assert.ok(load.command.args.includes('--device'));assert.ok(load.command.args.includes('--no-kv-offload'));assert.ok(load.command.args.includes('--no-op-offload'));
   assert.equal(load.config.gpuLayers,0);
   assert.ok(load.command.args.includes('<runtime-generated-key>'));
   const denied=await fetch(backend.v1+'/models');assert.equal(denied.status,401);await denied.body.cancel();
   const r=await backend.generate({messages:[{role:'user',content:'test'}]});
   assert.equal(r.text,'fixture');assert.equal(r.usage.outputTokens,1);
 }finally{
   const pid=backend.child.pid;
   await backend.unload();
   assert.equal(backend.child,null);
   assert.throws(()=>process.kill(pid,0),e=>e.code==='ESRCH');
 }
});
test('native benchmark runner separates actual row fields without fabricating residency (fixture only)',async()=>{
 const r=await runLlamaBench({binary:'fixture',modelPath:fixture,gpuLayers:0,helpText:'-ngl N',execImpl:async(bin,args)=>{
  assert.ok(args.includes('512'));assert.ok(args.includes('128'));assert.ok(args.includes('json'));
  return {stdout:JSON.stringify([{n_prompt:512,n_gen:0,avg_ts:100},{n_prompt:0,n_gen:128,avg_ts:20}])};
 }});
 assert.equal(r.tests[0].rateTokensPerSecond,100);assert.equal(r.tests[1].rateTokensPerSecond,20);
 assert.equal(r.tests[0].actualResidency,'unknown');
});
test('native CPU never equates zero GPU layers with no GPU compute',async()=>{
 await assert.rejects(()=>runLlamaBench({binary:'fixture',modelPath:fixture,backend:'cpu',helpText:'-ngl N',execImpl:async()=>{throw Error('must not execute');}}),e=>e.code==='unsupported_parameter');
 const r=await runLlamaBench({binary:'fixture',modelPath:fixture,backend:'cpu',flashAttention:'off',cacheTypeK:'q8_0',
   helpText:'-ngl N\n-dev NAME\n-nkvo 0|1\n-nopo 0|1\n-fa 0|1\n-ctk TYPE',
   execImpl:async(bin,args)=>{
     for(const [flag,val] of [['-ngl','0'],['-dev','none'],['-nkvo','1'],['-nopo','1'],['-fa','0'],['-ctk','q8_0']])assert.equal(args[args.indexOf(flag)+1],val);
     return {stdout:JSON.stringify([{n_prompt:512,n_gen:0,avg_ts:100},{n_prompt:0,n_gen:128,avg_ts:20}])};
 }});
 assert.equal(r.settings.cpuOffloadsDisabled,true);
 assert.equal(r.tests[0].actualResidency,'unknown');
});
