import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBackend, streamObjects, supportedLaunchKnobs, buildLaunchArgs } from '../../src/enhanced/runtime.js';

const sse=(items)=>new Response(items.map(i=>'data: '+JSON.stringify(i)+'\r\n\r\n').join('')+'data: [DONE]\r\n\r\n');
const ndjson=items=>new Response(items.map(i=>JSON.stringify(i)).join('\n')+'\n');
const res=obj=>new Response(JSON.stringify(obj),{headers:{'content-type':'application/json'}});
test('OpenAI streamed content, fragmented tool call, genuine usage and null native phase timings',async()=>{
  const api=createBackend({kind:'openai',model:'test',fetchImpl:async (url,opts)=>{
    if(url.endsWith('/models'))return res({data:[{id:'test'}]});
    assert.equal(opts.redirect,'error');
    const body=JSON.parse(opts.body);
    assert.equal(body.stream,true);assert.equal(body.max_tokens,8);
    return sse([
      {choices:[{delta:{content:'Hi ',tool_calls:[{index:0,id:'call_1',function:{name:'python',arguments:'{"x":'}}]}}]},
      {choices:[{delta:{content:'Alex',tool_calls:[{index:0,function:{arguments:'3}'}}]}}]},
      {choices:[{delta:{},finish_reason:'tool_calls'}]},
      {choices:[],usage:{prompt_tokens:9,completion_tokens:4}}
    ]);
  }});
  await api.load();const out=await api.generate({messages:[{role:'user',content:'hi'}],maxTokens:8});
  assert.equal(out.text,'Hi Alex');
  assert.equal(out.toolCalls[0].function.arguments,'{"x":3}');
  assert.equal(out.usage.outputTokens,4);assert.equal(out.metrics.generationTokensPerSecond,null);
  assert.ok(out.metrics.endToEndOutputTokensPerSecond>0);assert.ok(out.metrics.ttftMs>=0);
});
test('llama.cpp reported timings use actual counters',async()=>{
  const api=createBackend({kind:'llama.cpp',model:'local',fetchImpl:async()=>sse([
    {choices:[{delta:{content:'ok'}}]},
    {choices:[{delta:{},finish_reason:'stop'}],timings:{prompt_n:20,prompt_ms:40,predicted_n:4,predicted_ms:200}}
  ])});
  const r=await api.generate({messages:[{role:'user',content:'test'}]});
  assert.equal(r.metrics.promptTokensPerSecond,500);assert.equal(r.metrics.generationTokensPerSecond,20);
  assert.equal(r.usage.outputTokens,4);
});
test('missing token accounting remains unknown',async()=>{
  const api=createBackend({model:'local',fetchImpl:async()=>sse([{choices:[{delta:{content:'many words maybe'}}]},{choices:[{delta:{},finish_reason:'stop'}]}])});
  const r=await api.generate({messages:[{role:'user',content:'test'}]});
  assert.equal(r.usage.outputTokens,null);
  assert.equal(r.metrics.endToEndOutputTokensPerSecond,null);
});
test('truncated stream and malformed NDJSON fail explicitly',async()=>{
  const api=createBackend({model:'local',fetchImpl:async()=>sse([{choices:[{delta:{content:'partial'}}]}])});
  await assert.rejects(()=>api.generate({messages:[{role:'user',content:'test'}]}),e=>e.code==='protocol_error');
  await assert.rejects(async()=>{for await(const i of streamObjects(new Response('not json\n'),'ndjson'))void i;},e=>e.code==='protocol_error');
});
test('SSE supports fragmented UTF-8, CRLF, multiline data',async()=>{
  const bytes=new TextEncoder().encode('data: {"x":\r\ndata: "é"}\r\n\r\n');
  const body=new ReadableStream({start(c){for(const b of bytes)c.enqueue(new Uint8Array([b]));c.close();}});
  const rows=[];for await(const r of streamObjects(new Response(body),'sse'))rows.push(r);
  assert.deepEqual(rows,[{x:'é'}]);
});
test('unknown endpoint and cloud model refused, redirects prohibited',async()=>{
  assert.throws(()=>createBackend({baseURL:'https://example.com'}),e=>e.code==='unsafe_endpoint');
  assert.throws(()=>createBackend({baseURL:'http://127.0.0.1.example.com'}),e=>e.code==='unsafe_endpoint');
  const calls=[];
  const o=createBackend({kind:'ollama',model:'x:cloud',fetchImpl:async(...args)=>{calls.push(args);return res({});}});
  await assert.rejects(()=>o.load(),e=>e.code==='unsupported');assert.equal(calls.length,0);
});
test('Ollama NDJSON tools/usage/native timing and owned unload',async()=>{
  let loaded=false,unloaded=false;
  const o=createBackend({kind:'ollama',model:'qwen:test',allowUnload:true,fetchImpl:async (url,opts)=>{
    if(url.endsWith('/api/tags'))return res({models:[{name:'qwen:test'},{name:'remote',remote_host:'external'}]});
    if(url.endsWith('/api/version'))return res({version:'test'});
    if(url.endsWith('/api/ps'))return res({models:loaded?[{name:'qwen:test',size:8000,size_vram:4000,context_length:4096}]:[]});
    if(url.endsWith('/api/generate')){unloaded=true;return res({done:true});}
    const body=JSON.parse(opts.body);assert.equal(body.options.num_ctx,4096);loaded=true;
    return ndjson([
      {message:{content:'ok',tool_calls:[{function:{name:'read',arguments:{path:'a'}}}]}},
      {done:true,done_reason:'stop',prompt_eval_count:12,eval_count:3,prompt_eval_duration:100000000,eval_duration:250000000,load_duration:25000000,total_duration:500000000}
    ]);
  }});
  await o.load();const r=await o.generate({messages:[{role:'user',content:'test'}],config:{contextTokens:4096}});
  assert.equal(r.metrics.generationTokensPerSecond,12);assert.equal(r.metrics.promptTokensPerSecond,120);
  assert.deepEqual(JSON.parse(r.toolCalls[0].function.arguments),{path:'a'});
  assert.equal((await o.stats()).residency,'hybrid-reported');assert.equal((await o.unload()).ok,true);assert.ok(unloaded);
});
test('Ollama refuses to unload an already loaded model',async()=>{
  const o=createBackend({kind:'ollama',model:'qwen:test',allowUnload:true,fetchImpl:async url=>{
    if(url.endsWith('/api/tags'))return res({models:[{name:'qwen:test'}]});
    if(url.endsWith('/api/version'))return res({version:'1'});
    if(url.endsWith('/api/ps'))return res({models:[{name:'qwen:test'}]});
    throw Error('must not be called');
  }});
  await o.load();assert.equal((await o.unload()).ok,false);
});
test('only installed launch flags are accepted, flash-attn old vs new',()=>{
  const help=' -c, --ctx-size N\n -ngl, --n-gpu-layers N\n -fa, --flash-attn on|off|auto\n --no-mmap ';
  assert.deepEqual(supportedLaunchKnobs('llama.cpp',help),['contextTokens','gpuLayers','flashAttention','noMmap']);
  assert.deepEqual(buildLaunchArgs('llama.cpp',help,{contextTokens:4096,gpuLayers:0,flashAttention:'off',noMmap:false}),['--ctx-size','4096','--n-gpu-layers','0','--flash-attn','off']);
  assert.throws(()=>buildLaunchArgs('llama.cpp',help,{batchSize:10}),e=>e.code==='unsupported_parameter');
  assert.deepEqual(buildLaunchArgs('llama.cpp','-fa, --flash-attn Enable Flash Attention',{flashAttention:'on'}),['--flash-attn']);
});
test('upstream adapter does not replace borrowed runtime model',async()=>{
  let called=false;
  const b=createBackend({kind:'llama.cpp',model:'b',allowManagedLoad:true,runtime:{baseUrl:'http://127.0.0.1:1',load:async()=>{called=true},loadedModels:async()=>[{name:'a'}]}});
  await assert.rejects(()=>b.load(),e=>e.code==='resource_busy');assert.equal(called,false);
});
