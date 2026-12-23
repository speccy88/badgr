import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBackend } from '../../src/enhanced/runtime.js';
import { runMlxNative } from '../../src/enhanced/mlx-native.js';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
test('managed MLX chooses explicit default, rejects arbitrary cache roster (mock protocol only)',{skip:process.platform==='win32'},async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'badgr-mlx-fixture-'));
 try{
  await writeFile(path.join(dir,'config.json'),'{}');
  const binary=fileURLToPath(new URL('./mlx-fixture.mjs',import.meta.url));
  const backend=createBackend({kind:'mlx',binary,modelPath:dir,model:'fixture'});
  const data=await backend.load();
  try{
    assert.equal(data.model,'default_model');
    assert.equal((await backend.generate({messages:[{role:'user',content:'fixture'}]})).text,'fixture');
  }finally{await backend.unload();}
  await writeFile(path.join(dir,'tokenizer_config.json'),'{"auto_map":{"AutoTokenizer":"bad"}}');
  await assert.rejects(()=>backend.load(), e=>e.code==='unsafe_model');
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('native MLX summary excludes non-matching generation lengths (fixture only)',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'badgr-mlx-native-fixture-'));
 try{
 const result=await runMlxNative({modelPath:dir,execImpl:async(_binary,args,opts)=>{
   assert.equal(opts.env.HF_HUB_OFFLINE,'1');
   return {stdout:JSON.stringify({kind:'mlx-native',trials:[{
      warmup:true,matchedTokenLengths:true,promptTokensPerSecond:100000, generationTokensPerSecond:100000
   },{warmup:false,matchedTokenLengths:false,promptTokensPerSecond:2,generationTokensPerSecond:2},
   {warmup:false,matchedTokenLengths:true,promptTokensPerSecond:20,generationTokensPerSecond:10}]})};
 }});
 assert.equal(result.summary.completed,2);assert.equal(result.summary.matchedTokenLengths,1);
 assert.equal(result.summary.generationTokensPerSecond.median,10);
 }finally{await rm(dir,{recursive:true,force:true});}
});
