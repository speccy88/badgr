import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ENGINE_CATALOG_SEED as catalog} from '../../src/enhanced/engine-catalog-seed.js';

const requested = [
  'ggml-org/llama.cpp','ikawrakow/ik_llama.cpp','LostRuins/koboldcpp',
  'turboderp-org/exllamav3','EricLBuehler/mistral.rs','mlc-ai/mlc-llm','microsoft/BitNet',
  'ml-explore/mlx','ml-explore/mlx-lm','jundot/omlx','beamivalice/sushi','incoai/splash',
  'waybarrios/vllm-mlx','Neywa-Labs/mlx-vlm','exo-explore/exo','vllm-project/vllm',
  'sgl-project/sglang','deepseek-ai/DeepInfer','NVIDIA/TensorRT-LLM','InternLM/lmdeploy',
  'JustVugg/colibri','kvcache-ai/ktransformers','peonist-ai/halogen-flash-server',
  'ollama/ollama','mudler/LocalAI','mostlygeek/llama-swap','tinygrad/tinygrad',
  'huggingface/candle','microsoft/onnxruntime-genai','pytorch/executorch',
  'google-ai-edge/LiteRT-LM','mlc-ai/web-llm','flashinfer-ai/flashinfer','LMCache/LMCache'
];
const exactDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(s) && Number.isFinite(new Date(s).valueOf());
const tokens = a => Array.isArray(a) && a.every(x => typeof x === 'string' && /^[A-Za-z0-9@][A-Za-z0-9/@._-]*$/.test(x));
const byId = id => catalog.engines.find(e => e.id === id);

test('all requested projects and independent additions are immutable documented candidates only', () => {
  assert.equal(catalog.schemaVersion,1);
  assert.equal(catalog.engines.length,39);
  assert.equal(new Set(catalog.engines.map(e => e.id)).size,39);
  assert.equal(new Set(catalog.engines.filter(e=>e.repository).map(e=>e.repository)).size,38);
  for (const r of [...requested,'Liquid4All/lfm3-metal','ARahim3/mlx-dspark','OpenNMT/CTranslate2','meta-models/muse-inference'])
    assert(catalog.engines.some(e=>e.repository===r),r);
  for (const e of catalog.engines) {
    assert.equal(e.status,'documented');
    assert(Object.isFrozen(e) && Object.isFrozen(e.declared) && Object.isFrozen(e.sources));
    assert(!Object.hasOwn(e,'launchAuthorized') && !Object.hasOwn(e,'command') && !Object.hasOwn(e,'benchmark'));
    for(const field of ['aliases','executables','packages','underlyingEngines']) assert(tokens(e[field]),e.id);
    for(const field of ['platforms','architectures','backends','formats','optimizations']) assert(tokens(e.declared[field]),e.id);
    assert(e.notes.length>0 && e.notes.length<900);
    assert(e.sources.length>=1 && e.sources.length<=8);
    for(const s of e.sources){
      const url = new URL(s.url);assert.equal(url.protocol,'https:');
      assert(!url.username&&!url.password&&!url.hash);
      assert.equal(s.reviewedAt,'2026-12-25');assert(s.claim.length>0 && s.claim.length<300);
    }
  }
  assert.throws(()=>{catalog.engines[0].declared.platforms.push('unexpected');},TypeError);
});

test('every project uses exact pinned primary evidence, release date is not commit date',()=>{
  for(const e of catalog.engines.filter(e=>e.repository)){
    const u=e.upstream;assert(/^[0-9a-f]{40}$/.test(u.revision),e.id);
    assert(exactDate(u.commitDate),e.id);
    assert.equal(typeof u.archived,'boolean');
    assert(e.sources.some(s=>s.url.startsWith('https://github.com/'+e.repository+'/blob/'+u.revision+'/README')),e.id);
    assert(e.sources.some(s=>s.url===u.latestRelease.url));
    if(u.latestRelease.tag)assert.equal(u.latestRelease.status,'tag-observed');
    else assert.equal(u.latestRelease.status,'no-latest-tag-resolved');
    if(u.latestRelease.publishedAt){
      assert(exactDate(u.latestRelease.publishedAt));assert(u.latestRelease.tag);
      assert(e.sources.some(s=>s.url==='https://api.github.com/repos/'+e.repository+'/releases/latest'));
    }
  }
  assert.equal(catalog.engines.filter(e=>e.upstream?.latestRelease.tag).length,30);
  assert.equal(catalog.engines.filter(e=>e.upstream?.latestRelease.publishedAt).length,7);
  assert.equal(byId('openai-compatible').upstream,null);
});

test('wrappers, forks, frameworks, kernels, caches and transport never masquerade as independent engine',()=>{
  for (const e of catalog.engines) for(const id of e.underlyingEngines)assert(byId(id),e.id+' -> '+id);
  for (const id of ['ollama','koboldcpp','ik-llama.cpp','bitnet.cpp','omlx','vllm-mlx','mlx-vlm','web-llm','mlx-dspark','muse-inference'])
    assert.equal(byId(id).independence,'derived',id);
  for (const id of ['localai','llama-swap','exo'])assert.equal(byId(id).independence,'orchestration',id);
  for (const id of ['mlx','tinygrad','candle','executorch','flashinfer','lmcache'])assert.equal(byId(id).independence,'component',id);
  assert.equal(byId('openai-compatible').independence,'transport');
  for (const id of ['llama.cpp','mlx-lm','mistral.rs','ctranslate2','sushi','lfm3-metal'])assert.equal(byId(id).independence,'native',id);
});

test('documented constraints, disputed licensing and unknowns remain explicit',()=>{
  assert.match(byId('ctranslate2').notes,/AVX\/AVX2\/AVX512/);
  assert.match(byId('mistral.rs').notes,/prebuilts exclude Turing SM75/);
  assert.match(byId('lfm3-metal').notes,/Apple10\+/);
  assert.equal(byId('lfm3-metal').upstream.license,null);
  assert.equal(byId('halogen-flash-server').upstream.licenseState,'special-review-required');
  assert.equal(byId('tensorrt-llm').upstream.licenseState,'special-review-required');
  assert.match(byId('deepinfer').notes,/SM100/);
  assert.match(byId('ik-llama.cpp').notes,/AVX-only/);
  assert.match(byId('sushi').notes,/zero-MLX/);
  assert.match(byId('colibri').notes,/strict full discrete residency/);
});
