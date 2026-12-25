import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {groupWeightFiles,groupVariants,discoverModels,discoverHfRepo,discoverLocalModels,discoverOllamaManifests,fetchRemoteGgufHeader,nextLink,discoverHuggingFace} from '../../src/enhanced/discovery.js';
import {parseGgufBuffer,fromGguf} from '../../src/enhanced/gguf.js';
import {estimateCompatibility,kvEstimate,estimateContextLadder,compareMeasuredFootprint,buildOverheadCalibration,predictCalibratedFootprint,GIB} from '../../src/enhanced/compatibility.js';
import {parseNvidia,parseLinuxMem,parseMacVm,parseLlamaDevices,parseLlamaVersion,detectHardware} from '../../src/enhanced/hardware.js';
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
 const r=await discoverHfRepo('test/model',{fetchImpl});assert.equal(r.revision,SHA);assert.equal(r.variants[0].weightBytes,198);assert.equal(r.variants[0].baseModel,null);assert.equal(r.variants[0].repositoryMetadataScope,'artifact-only');assert.equal(r.variants[0].shape.metadataComplete,false);assert.equal(r.variants[0].totalParameters,null);assert.equal(r.variants[0].license,'apache-2.0');assert.equal(r.variants[0].publisher,'test');assert.equal(r.variants[0].urls.length,2);assert.ok(r.variants[0].urls[0].includes(SHA));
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

test('Ollama on-disk manifests: validate blob length and digest paths, never read outside root', async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-ollama-test-'));
 try{
  const dir=path.join(root,'manifests','registry.ollama.ai','library','tiny'),blobs=path.join(root,'blobs');
  await fs.mkdir(dir,{recursive:true});await fs.mkdir(blobs);
  const digest='sha256:'+('b'.repeat(64)),data=gguf(),blob=path.join(blobs,digest.replace(':','-'));
  await fs.writeFile(blob,data);
  const layer={mediaType:'application/vnd.ollama.image.model',digest,size:data.length},manifest={schemaVersion:2,layers:[layer]};
  await fs.writeFile(path.join(dir,'latest'),JSON.stringify(manifest));
  await fs.writeFile(path.join(dir,'broken'),JSON.stringify({...manifest,layers:[{...layer,size:data.length+1}]}));
  const result=await discoverOllamaManifests([root]);
  assert.equal(result.variants.length,2);
  assert.equal(result.variants.find(v=>v.tag==='latest').shape.architecture,'llama');
  assert.equal(result.variants.find(v=>v.tag==='latest').complete,true);
  assert.equal(result.variants.find(v=>v.tag==='broken').complete,false);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('separate K/V cache types and measured-footprint scope checks',()=>{
 assert.equal(kvEstimate(model,{cacheTypeK:'f16',cacheTypeV:'q8_0'}).bytes,GIB*(2+34/32)/4);
 const e=estimateCompatibility(model,hw,{runtime:'llama.cpp-cuda',contextTokens:4096});
 assert.ok(e.totalRange.lowerBytes<e.totalBytes&&e.totalRange.upperBytes>e.totalBytes);
 const o={metric:'dedicated-gpu-memory-delta',contextTokens:4096,concurrency:1,residency:'fully-gpu-resident',baselineBytes:100,peakBytes:5*GIB+100,samplingIntervalMs:2000};
 const c=compareMeasuredFootprint(e,o);assert.equal(c.comparable,true);assert.equal(c.observedDeltaBytes,5*GIB);assert.equal(c.observedPeakIsLowerBound,true);
 assert.equal(compareMeasuredFootprint(e,{...o,contextTokens:512}).comparable,false);
 assert.equal(compareMeasuredFootprint(e,{...o,metric:'resident-set-size'}).comparable,false);
});

test('group all quantizations by original model, keep revisions and publishers',()=>{
 const rows=[{id:'x',baseModel:'org/base',repo:'a/m',quantization:'Q4_K_M',format:'gguf',weightBytes:1},{id:'y',baseModel:'org/base',repo:'b/m',quantization:'INT4',format:'mlx',weightBytes:2},{id:'z',baseModel:'org/other',repo:'b/x',quantization:'INT4',format:'mlx',weightBytes:3}];
 const g=groupVariants(rows);
 assert.equal(g.length,2);assert.equal(g[0].variants.length,2);assert.deepEqual(g[0].quantizations,['Q4_K_M','INT4']);
});

test('calibration retains scope, refuses extrapolation by default, enables explicitly diagnostic predictions',()=>{
 const scope={artifactId:'fixture@revision',runtimeId:'test-build',hardwareId:'fixture-GPU',cacheTypeK:'f16',cacheTypeV:'f16',flashAttention:false,batchSize:512,microbatch:512,concurrency:1};
 const estimate=estimateCompatibility(model,hw,{runtime:'llama.cpp-cuda',contextTokens:4096});
 const observation={metric:'dedicated-gpu-memory-delta',contextTokens:4096,concurrency:1,residency:'fully-gpu-resident',baselineBytes:1,peakBytes:5*GIB+1,samplingIntervalMs:180};
 const c=buildOverheadCalibration(scope,[{scope,estimate,observation}]);assert.equal(c.status,'diagnostic-only');
 const test=estimateCompatibility(model,hw,{runtime:'llama.cpp-cuda',contextTokens:8192});
 assert.equal(predictCalibratedFootprint(test,c,scope).available,false);
 const p=predictCalibratedFootprint(test,c,scope,{diagnosticExtrapolation:true});assert.equal(p.available,true);assert.equal(p.status,'diagnostic-extrapolation');assert.equal(p.usableAsLaunchGuarantee,false);
 assert.equal(predictCalibratedFootprint(test,c,{...scope,flashAttention:true},{diagnosticExtrapolation:true}).available,false);
 assert.throws(()=>buildOverheadCalibration(scope,[{scope:{...scope,flashAttention:true},estimate,observation}]),/mismatched/);
});

test('llama-server version and accelerator list distinguish actual devices from logs',async()=>{
 const log='\nmetal_init: initializing\nversion: 8680 (15f786e65)\nbuilt with clang';
 const devices='metal_init: MTL0 registered\nAvailable devices:\n  BLAS: Accelerate\n  MTL0: Apple GPU (16 GiB)\n';
 assert.equal(parseLlamaVersion(log),'8680 (15f786e65)');
 assert.equal(parseLlamaVersion('metal_init: MTL0 registered'),null);
 assert.deepEqual(parseLlamaDevices(devices),{cuda:false,metal:true,vulkan:false,rocm:false});
 assert.equal(parseLlamaDevices('Metal0: setup log'),null);
 assert.equal(parseLlamaDevices('Available devices:\n  BLAS: Accelerate\n  Metal0: GPU').metal,true);
 assert.equal(parseLlamaDevices('Available devices:\n  BLAS: Accelerate\nmetal_init: CUDA registered').cuda,false);
 assert.equal(parseLlamaDevices('Available devices:\n  CUDA0: NVIDIA GPU\n  Vulkan1: example').cuda,true);
 const osModule={platform:()=> 'darwin',arch:()=> 'arm64',cpus:()=>[{model:'Generic Apple CPU'}],totalmem:()=>16*GIB,freemem:()=>12*GIB,release:()=> 'test'};
 const h=await detectHardware({osModule,statfs:async()=>({bavail:500,bsize:4096}),exec:async(file,args)=>{
   if(file==='llama-server'&&args[0]==='--version')return log;
   if(file==='llama-server'&&args[0]==='--list-devices')return devices;
   throw Error('fixture unavailable');
 }});
 assert.equal(h.runtimes['llama.cpp-metal'].available,true);
 assert.equal(h.runtimes['llama.cpp-metal'].version,'8680 (15f786e65)');
 assert.equal(h.runtimes['llama.cpp-cpu'].version,'8680 (15f786e65)');
 assert.equal(h.runtimes['llama.cpp-cuda'].available,false);
});
