import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateFitPolicy,fitReserves} from '../../src/enhanced/fit-policy.js';
import {fromGguf,parseGgufBuffer} from '../../src/enhanced/gguf.js';
const GIB=2**30,MIB=2**20;
const gpu={vendor:'nvidia',freeBytes:7.6*GIB,totalBytes:8*GIB,unified:false};
const hw={platform:'linux',memory:{totalBytes:8*GIB,availableBytes:4*GIB,unified:false},gpus:[gpu],runtimes:{'llama.cpp-cuda':{available:true,hybrid:true},'llama.cpp-cpu':{available:true,cpu:true}}};
const model={format:'gguf',complete:true,weightBytes:5.6*GIB,shape:{architecture:'llama',contextLength:32768,layers:32,attentionHeads:32,kvHeads:4,keyHeadDim:64,valueHeadDim:64,vocabSize:32768}};
const run=(m=model,h=hw,p={})=>evaluateFitPolicy(m,h,{runtime:'llama.cpp-cuda',contextTokens:4096,...p});
test('higher-capacity synthetic 27B-class compressed model can pass exact estimate while safe coarse reserve refuses it',()=>{
 const safe=run(),max=run(model,hw,{fitPolicy:'maximum-capacity'});
 assert.equal(safe.allowed,false);assert.equal(max.allowed,true);
 assert.equal(max.placement,'fully-gpu-resident');assert.ok(max.requiredBytes<=max.usableBytes);
 assert.equal(max.reserveBytes,256*MIB);assert.equal(max.hostReserveBytes,GIB);
 // Tiny model remains eligible in both modes.
 assert.equal(run({...model,weightBytes:.4*GIB}).allowed,true);
});
test('maximum policy never pools GPU and RAM, accepts no missing or unsupported shape, and never exceeds native context',()=>{
 const max={fitPolicy:'maximum-capacity'};
 assert.equal(run({...model,weightBytes:8*GIB},hw,max).allowed,false);
 assert.equal(run(model,{...hw,gpus:[gpu,gpu]},max).allowed,false);
 assert.equal(run(model,{...hw,memory:{...hw.memory,availableBytes:512*MIB}},max).allowed,false);
 assert.equal(run({...model,shape:{...model.shape,vocabSize:null}},hw,max).allowed,false);
 assert.equal(run({...model,shape:{...model.shape,contextLength:1024}},hw,max).allowed,false);
 assert.equal(run({...model,shape:{...model.shape,kvHeads:null,attentionHeads:null}},hw,max).allowed,false);
 assert.equal(run(model,{...hw,runtimes:{'llama.cpp-cuda':{available:true,supportedArchitectures:['other']}}},max).allowed,false);
 assert.equal(run(model,{...hw,gpus:[{...gpu,freeBytes:null}]},max).allowed,false);
});
test('explicit host and device reserves never get silently reduced, safe remains default',()=>{
 assert.deepEqual(fitReserves('safe-fit'),{ramReserveBytes:2*GIB,gpuReserveBytes:768*MIB});
 assert.deepEqual(fitReserves('maximum-capacity',{minRamBytes:2*GIB,minVramBytes:GIB}),{ramReserveBytes:2*GIB,gpuReserveBytes:GIB});
 assert.equal(run(model,hw,{fitPolicy:'maximum-capacity',minVramBytes:GIB}).allowed,false);
 assert.throws(()=>fitReserves('anything'),/Invalid model fit policy/);
});
test('CPU and unified Apple memory remain separate placement checks',()=>{
 const unified={platform:'darwin',memory:{unified:true,totalBytes:16*GIB,availableBytes:11*GIB},gpus:[],runtimes:{'llama.cpp-metal':{available:true,unified:true}}};
 assert.equal(run(model,unified,{runtime:'llama.cpp-metal',fitPolicy:'maximum-capacity'}).allowed,true);
 assert.equal(run(model,{...unified,platform:'linux'},{runtime:'llama.cpp-metal',fitPolicy:'maximum-capacity'}).allowed,false);
 assert.equal(run(model,hw,{runtime:'llama.cpp-cpu',fitPolicy:'maximum-capacity'}).allowed,false);
});
const u32=n=>{const x=Buffer.alloc(4);x.writeUInt32LE(n);return x;};
const u64=n=>{const x=Buffer.alloc(8);x.writeBigUInt64LE(BigInt(n));return x;};
const str=s=>Buffer.concat([u64(Buffer.byteLength(s)),Buffer.from(s)]);
test('GGUF vocabulary token cardinality read without retaining private vocabulary payload',()=>{
 const data=Buffer.concat([Buffer.from('GGUF'),u32(3),u64(1),u64(2),str('general.architecture'),u32(8),str('llama'),str('tokenizer.ggml.tokens'),u32(9),u32(8),u64(3),str('zero'),str('one'),str('two')]);
 const parsed=parseGgufBuffer(data);
 assert.equal(parsed.complete,true);assert.equal(fromGguf(parsed).vocabSize,3);
 assert.equal(parsed.kv['tokenizer.ggml.tokens'],undefined);
});

test('explicit memory ceiling never expands actual free memory and rejects otherwise fitting artifacts',()=>{
 const unrestricted=run(model,hw,{fitPolicy:'maximum-capacity'});
 assert.equal(unrestricted.allowed,true);
 const bounded=run(model,hw,{fitPolicy:'maximum-capacity',maxMemoryBytes:4*GIB});
 assert.equal(bounded.allowed,false);
 assert.equal(bounded.usableBytes,4*GIB);
 assert.match(bounded.reason,/memory ceiling/);
 const larger=run(model,hw,{fitPolicy:'maximum-capacity',maxMemoryBytes:16*GIB});
 assert.equal(larger.usableBytes,unrestricted.usableBytes);
 assert.equal(run(model,hw,{fitPolicy:'maximum-capacity',maxMemoryBytes:8*GIB}).allowed,true);
});
