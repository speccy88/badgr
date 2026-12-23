import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {groupWeightFiles,discoverModels,discoverHfRepo,discoverLocalModels,fetchRemoteGgufHeader,nextLink,discoverHuggingFace} from '../../src/enhanced/discovery.js';
import {parseGgufBuffer,fromGguf} from '../../src/enhanced/gguf.js';
import {estimateCompatibility,kvEstimate,estimateContextLadder,GIB} from '../../src/enhanced/compatibility.js';
import {parseNvidia,parseLinuxMem,parseMacVm,detectHardware} from '../../src/enhanced/hardware.js';
const SHA='a'.repeat(40);
const io=(path,size=99)=>({path,size,type:'file'});
const file=(name,size=99)=>({path:name,sizeBytes:size});
const baseShape={architecture:'llama',layers:32,hiddenSize:4096,attentionHeads:32,kvHeads:8,keyHeadDim:128,valueHeadDim:128,contextLength:131072};
const hw={memory:{totalBytes:16*GIB,availableBytes:12*GIB},gpus:[{name:'Example',vendor:'nvidia',freeBytes:8*GIB}],runtimes:{'llama.cpp-cuda':{available:true,supportedArchitectures:['llama'],hybrid:true},'llama.cpp-cpu':{available:true,supportedArchitectures:['llama']}}};
const model={id:'example',format:'gguf',weightBytes:4*GIB,shape:baseShape,complete:true};
test('GGUF split grouping, incomplete parts, unknown quant, companion exclusion',()=>{
 const g=groupWeightFiles([file('Q5_K_M/model-Q5_K_M-00002-of-00002.gguf',22),file('Q5_K_M/model-Q5_K_M-00001-of-00002.gguf',11),file('model-IQ2_XXS-00001-of-00003.gguf'),file('thing-TQ1_0.gguf'),file('thing-MXFP4.gguf'),file('mmproj-F16.gguf'),file('foo.gguf')]);
 const q=g.find(v=>v.quantization==='Q5_K_M');assert.equal(q.weightBytes,33);assert.equal(q.complete,true);assert.equal(q.files[0].part,1);
 const x=g.find(v=>v.quantization==='IQ2_XXS');assert.equal(x.complete,false);assert.deepEqual(x.missingParts,[2,3]);assert.equal(x.weightBytes,null);assert.equal(g.length,5);
 assert.equal(g.find(v=>v.stem==='foo.gguf').quantization,null);
 assert.equal(groupWeightFiles([file('x-Q4_K_S-00001-of-00001.gguf')],{treeComplete:false})[0].complete,false);
});
test('native MLX shards and safetensors distinct',()=>{
 const raw=[file('model-00001-of-00002.safetensors'),file('model-00002-of-00002.safetensors')];
 assert.equal(groupWeightFiles(raw,{repo:'mlx-community/Test',config:{quantization:{bits:4}}})[0].format,'mlx');
 assert.equal(groupWeightFiles(raw,{repo:'test/Test',config:{quantization_config:{quant_method:'gptq',bits:4}}})[0].format,'safetensors');
});
test('KV cache GQA and concurrency; SWA only explicit; unknown recurrent',()=>{
 assert.equal(kvEstimate(model,{contextTokens:8192}).bytes,GIB);
 assert.equal(kvEstimate(model,{contextTokens:8192,concurrency:2}).bytes,2*GIB);
 assert.equal(kvEstimate({...model,shape:{...baseShape,slidingWindow:4096}},{contextTokens:8192,respectSlidingWindow:true}).bytes,GIB);
 assert.equal(kvEstimate({...model,shape:{...baseShape,layerTypes:Array(32).fill('sliding'),slidingWindow:4096}},{contextTokens:8192,respectSlidingWindow:true}).bytes,GIB/2);
 assert.equal(kvEstimate({...model,shape:{...baseShape,layerTypes:['unknown']}},{contextTokens:8192}).bytes,null);
 assert.equal(kvEstimate({...model,shape:{...baseShape,architecture:'mamba'}},{contextTokens:8192}).bytes,null);
 assert.equal(kvEstimate(model,{cacheType:'q8_0'}).bytes,GIB*34/64);
});
test('architecture-aware placement and explicit unknown runtime',()=>{
 const cuda=estimateCompatibility(model,hw,{runtime:'llama.cpp-cuda',contextTokens:4096});
 assert.equal(cuda.status,'fully-gpu-resident');assert.equal(cuda.source,'estimated');assert.equal(cuda.weightsBytes,4*GIB);
 const hybrid=estimateCompatibility({...model,weightBytes:9*GIB},hw,{runtime:'llama.cpp-cuda',contextTokens:4096});assert.equal(hybrid.status,'hybrid-gpu-cpu');
 const cpu=estimateCompatibility(model,hw,{runtime:'llama.cpp-cpu',contextTokens:4096});assert.equal(cpu.placement,'cpu-only');
 const noRuntime=estimateCompatibility(model,{...hw,runtimes:{'llama.cpp-cuda':{available:true}}},{runtime:'llama.cpp-cuda'});assert.equal(noRuntime.status,'insufficient-information');assert.equal(noRuntime.placement,'fully-gpu-resident');
 const out=estimateCompatibility({...model,format:'mlx'},hw,{runtime:'llama.cpp-cuda'});assert.equal(out.status,'unsupported-runtime');
 const unknown=estimateCompatibility({...model,shape:{architecture:'llama'}},hw,{runtime:'llama.cpp-cuda'});assert.equal(unknown.totalBytes,null);assert.equal(unknown.status,'insufficient-information');
 assert.equal(estimateCompatibility(model,hw,{runtime:'llama.cpp-cuda',contextTokens:262144}).status,'unsupported-context');
 assert.equal(estimateContextLadder(model,hw,{runtime:'llama.cpp-cuda'}).length,6);
});
test('GPU budget never silently uses missing/free total or multi-GPU sum',()=>{
 const multi={...hw,gpus:[{vendor:'nvidia',freeBytes:3*GIB},{vendor:'nvidia',freeBytes:3*GIB}]};
 assert.equal(estimateCompatibility(model,multi,{runtime:'llama.cpp-cuda'}).placement,'hybrid-gpu-cpu');
 const uni={memory:{totalBytes:16*GIB,availableBytes:14*GIB,unified:true},gpus:[],runtimes:{mlx:{available:true,supportedArchitectures:['llama']}}};
 assert.equal(estimateCompatibility({...model,format:'mlx'},uni,{runtime:'mlx'}).placement,'fully-unified-memory-resident');
 assert.equal(estimateCompatibility({...model,weightBytes:50*GIB},hw,{runtime:'llama.cpp-cuda'}).status,'insufficient-memory');
});
test('NVIDIA and OS memory parsers retain measured 0 and unknown',()=>{
 const [g]=parseNvidia('RTX, 8192, 0, 8192, 590, 40, [N/A], 2, 16, P8');assert.equal(g.freeBytes,8*GIB);assert.equal(g.usedBytes,0);assert.equal(g.powerW,null);assert.equal(g.pcieWidth,16);
 assert.equal(parseLinuxMem('MemTotal: 2048 kB\nMemAvailable: 0 kB\n').availableBytes,0);
 assert.equal(parseMacVm('Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 10.\nPages inactive: 20.\nPages speculative: 5.\nPages purgeable: 2.\n'),35*16384);
});
test('HF image metadata pagination and pinned split artifact URLs',async()=>{
 const fetchImpl=async url=>{
  if(url.endsWith('?blobs=true'))return new Response(JSON.stringify({id:'test/model',sha:SHA,tags:['gguf','base_model:quantized:test/base','license:apache-2.0'],gguf:{architecture:'llama',total:3e9}}));
  if(url.includes('/tree/')&&!url.includes('cursor=2'))return new Response(JSON.stringify([io('model-Q4_K_M-00001-of-00002.gguf')]),{headers:{link:'<https://huggingface.co/api/models/test/model/tree/'+SHA+'?cursor=2>; rel="next"'}});
  if(url.includes('/tree/')&&url.includes('cursor=2'))return new Response(JSON.stringify([io('model-Q4_K_M-00002-of-00002.gguf')]));
  throw new Error(url);
 };
 const r=await discoverHfRepo('test/model',{fetchImpl});assert.equal(r.revision,SHA);assert.equal(r.variants[0].weightBytes,198);assert.equal(r.variants[0].baseModel,'test/base');assert.equal(r.variants[0].urls.length,2);assert.ok(r.variants[0].urls[0].includes(SHA));
 assert.throws(()=>nextLink('<https://evil.invalid/api/models>; rel="next"'),/untrusted/);
});
test('HF listing discovers low-popularity day-zero release, bounded rate limit retry',async()=>{
 let loops=0;const fetchImpl=async url=>{
   if(url.includes('/api/models?')){if(!loops++)return new Response('',{status:429,headers:{'retry-after':'1'}});return new Response(JSON.stringify([{id:'new/one',likes:0,downloads:0}]));}
   if(url.endsWith('?blobs=true'))return new Response(JSON.stringify({sha:SHA,tags:['gguf'],gguf:{architecture:'llama'}}));
   if(url.includes('/tree/'))return new Response(JSON.stringify([io('model-Q2_K.gguf')]));
   throw Error(url);
 };
 const r=await discoverHuggingFace({formats:['gguf'],fetchImpl,wait:async()=>{},maxRepos:2});assert.equal(loops,2);assert.equal(r.variants.length,1);assert.equal(r.variants[0].repo,'new/one');
});
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
const u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;};
const str=s=>Buffer.concat([u64(Buffer.byteLength(s)),Buffer.from(s)]);
const gguf=()=>Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(4),str('general.architecture'),u32(8),str('llama'),str('llama.block_count'),u32(4),u32(32),str('llama.attention.head_count_kv'),u32(4),u32(8),str('llama.context_length'),u32(4),u32(8192)]);
test('GGUF bounded parser and secure range requests',async()=>{
 const b=gguf();const h=parseGgufBuffer(b);assert.equal(h.complete,true);assert.equal(fromGguf(h).kvHeads,8);
 assert.throws(()=>parseGgufBuffer(Buffer.from('BAD!')),/invalid GGUF magic/);
 const r=await fetchRemoteGgufHeader('test/model',SHA,'model.gguf',{fetchImpl:async(_url,opts)=>{assert.ok(opts.headers.Range.startsWith('bytes=0-'));return new Response(b,{status:206,headers:{'content-range':'bytes 0-'+(b.length-1)+'/100000'}});}});assert.equal(r.complete,true);
 await assert.rejects(fetchRemoteGgufHeader('test/model',SHA,'model.gguf',{fetchImpl:async()=>new Response(b,{status:200})}),/Range/);
});
test('local cache metadata, dedup links inside root, ignore external symlinks and incomplete weights',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-test-'));const dir=path.join(root,'models--test--model','snapshots',SHA);try{
 await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,'model-Q4_K_M.gguf'),gguf());
 await fs.writeFile(path.join(dir,'bad-Q2_K.gguf'),'not gguf');await fs.symlink('/etc/hosts',path.join(dir,'bad2-Q4_K_M.gguf'));
 const r=await discoverLocalModels([root]);assert.equal(r.variants.length,2);const good=r.variants.find(v=>v.quantization==='Q4_K_M');assert.equal(good.revision,SHA);assert.equal(good.installed,true);assert.equal(good.shape.layers,32);
 assert.equal(r.variants.find(v=>v.quantization==='Q2_K').installed,false);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('provider plugin and offline operation',async()=>{
 const r=await discoverModels({huggingFace:false,providers:{sample:async()=>[model]}});assert.equal(r.variants[0].source,'sample');assert.equal(r.incomplete,false);
});
