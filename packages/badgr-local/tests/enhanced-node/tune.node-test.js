import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describe,wilson,mcnemar,holm,benchmarkBackend,tuneBackend } from '../../src/enhanced/tune.js';
import { translateBenchRows } from '../../src/enhanced/llama-bench.js';

test('known descriptive stats and exact paired test',()=>{
  assert.equal(describe([1,2,3,4]).median,2.5);assert.ok(Math.abs(describe([1,2,3,4]).sd-Math.sqrt(5/3))<1e-9);
  assert.ok(Math.abs(wilson(5,10).low-0.236593)<1e-5);
  assert.deepEqual(mcnemar([true,true,true,true,false],[false,false,false,false,false]),{nDiscordant:4,onlyA:4,onlyB:0,p:0.125});
  assert.deepEqual(holm([.01,.04,.03]),[.03,.06,.06]);
});
const fake=(config={})=>({
  kind:'fake',model:'mock-only',
  async probe(){return {tunable:['threads']};},
  async load(){return {managed:false,loadMs:null};},
  async generate(req){const result=req.messages[0].content==='a'?'A':'B';return {text:result,usage:{promptTokens:1,outputTokens:1},metrics:{generationTokensPerSecond:config.threads??1,ttftMs:8,elapsedMs:9}};},
  async stats(){return {residency:'unknown'};},
  async unload(){return {ok:true};}
});
const fixtures=[{id:'a',messages:[{role:'user',content:'a'}],validate:r=>r.text==='A'}];
const heldOut=[{id:'b',messages:[{role:'user',content:'b'}],validate:r=>r.text==='B'}];
test('matched actual runner schema (mock backend means this is a unit test only)',async()=>{
  const r=await benchmarkBackend(fake(),{prompts:fixtures,repetitions:2,warmups:1});
  assert.equal(r.summary.strictCorrect,2);assert.equal(r.summary.trials,2);
  assert.equal(r.warmupResults.length,1);assert.equal(r.summary.generationTokensPerSecond.median,1);
  assert.ok(r.summary.correctTasksPerMinute>0);
});
test('successive halving keeps all rows and validates independent holdout',async()=>{
  const r=await tuneBackend({backendFactory:fake,grid:{threads:[1,4,2]},prompts:fixtures,heldOut,repetitions:3});
  assert.equal(r.recommendation.config.threads,4);
  assert.equal(r.validation.summary.strictCorrect,3);
  assert.ok(r.stages[0].reports.length===3);
  assert.equal(r.recommendation.heldOutValidated,true);
});
test('unsupported tune knobs fail before inference',async()=>{
  await assert.rejects(()=>tuneBackend({backendFactory:fake,grid:{gpuLayers:[0,10]}}),e=>e.code==='unsupported_parameter');
});
test('native pp and tg counters stay separate',()=>{
  const rows=translateBenchRows([{n_prompt:512,n_gen:0,avg_ts:500,stddev_ts:1,samples_ts:[499,501]},{n_prompt:0,n_gen:128,avg_ts:40},{n_prompt:128,n_gen:128,avg_ts:70}]);
  assert.equal(rows.length,2);assert.equal(rows[0].test,'pp512');assert.equal(rows[1].test,'tg128');assert.equal(rows[1].rateTokensPerSecond,40);
  assert.equal(rows[0].actualResidency,'unknown');
});
