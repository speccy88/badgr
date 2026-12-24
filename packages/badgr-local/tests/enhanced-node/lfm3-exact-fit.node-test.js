import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseGgufBuffer,fromGguf,fromConfig} from '../../src/enhanced/gguf.js';
import {kvEstimate,estimateCompatibility,GIB} from '../../src/enhanced/compatibility.js';
import {evaluateFitPolicy} from '../../src/enhanced/fit-policy.js';
import {comparePinnedShape} from '../../src/enhanced/resumable-header.js';
import {lfm3CapabilityIdentity,verifiedLfm3Capability,pinnedLfm3Artifact,lfm3ArtifactModality,detectLfm3Capability} from '../../src/enhanced/lfm3-capability.js';
const text={sha:'3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4',revision:'cd0c74c575b5c416f3011b5b4c298077f26ca8c2',repo:'LiquidAI/LFM3-1.7B-GGUF',name:'LFM3-1.7B-Q4_K_M.gguf',context:262144};
const vl={sha:'56dac2e192ff0d9ab8507f4f1aeb4aed0463449bbbefaac79497f041c95f21eb',revision:'1add221a5ea6c047fcf1eaaf2d247939d7cf8849',repo:'LiquidAI/LFM3-VL-2B-GGUF',name:'LFM3-VL-2B-Q4_K_M.gguf',context:128000};
const heads=[0,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0,4,0],swa=Array.from({length:24},(_,i)=>[4,8,12,16,20].includes(i)),types=heads.map((n,i)=>n===0?'conv':swa[i]?'sliding_attention':'full_attention');
const version='1.2.0-dev (build 13688, commit 29bf7a1b2)',exe='0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',lib='c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858';
const capability=lfm3CapabilityIdentity({version,executableSha256:exe,librarySha256:lib});
const runtime='llama.cpp-cuda',hw={platform:'linux',memory:{totalBytes:8*GIB,availableBytes:6*GIB,unified:false},gpus:[{vendor:'nvidia',totalBytes:8*GIB,freeBytes:7.5*GIB}],runtimes:{[runtime]:{available:true,version,lfm3ArchitectureEvidence:capability}}};
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;},str=s=>Buffer.concat([u64(Buffer.byteLength(s)),Buffer.from(s)]);
function header(p){
 const m={'general.architecture':'lfm3','lfm3.block_count':24,'lfm3.embedding_length':2048,'lfm3.context_length':p.context,'lfm3.attention.head_count':16,'lfm3.attention.head_count_kv':heads,'lfm3.attention.key_length':128,'lfm3.attention.value_length':128,'lfm3.attention.sliding_window_pattern':swa,'lfm3.attention.sliding_window':256,'lfm3.shortconv.l_cache':7,'lfm3.vocab_size':128000};
 const vals=Object.entries(m).map(([k,v])=>Buffer.concat([str(k),...(typeof v==='string'?[u32(8),str(v)]:Array.isArray(v)?[u32(9),u32(typeof v[0]==='boolean'?7:4),u64(v.length),...v.map(x=>typeof x==='boolean'?Buffer.from([Number(x)]):u32(x))]:[u32(4),u32(v)])]));
 return Buffer.concat([Buffer.from('GGUF'),u32(3),u64(0),u64(vals.length),...vals]);
}
function model(p=text){const shape=fromGguf(parseGgufBuffer(header(p)));return {format:'gguf',complete:true,weightBytes:1099627808,repo:p.repo,revision:p.revision,files:[{path:p.name,sha256:p.sha,sizeBytes:1099627808}],shape};}
test('exact observed complete LFM3 header preserves shortconv and per-layer hybrid layout, F16 full-context upper bound',()=>{
 const m=model(),s=m.shape,e=kvEstimate(m,{contextTokens:2048});
 assert.equal(s.metadataComplete,true);assert.equal(s.shortconvCacheLength,7);assert.deepEqual(s.kvHeads,heads);
 assert.equal(s.layerTypes.filter(t=>t==='recurrent').length,13);
 assert.equal(e.attentionBytes,46137344);assert.equal(e.recurrentStateBytes,638976);assert.equal(e.recurrentReserveBytes,638976);assert.equal(e.hybridScratchBytes,64*2**20);
 assert.equal(e.bytes,e.attentionBytes+2*e.recurrentStateBytes+e.hybridScratchBytes);
 assert.equal(kvEstimate(m,{contextTokens:2049}).attentionBytes,11*2304*2048);
 assert.equal(kvEstimate(m,{contextTokens:2048,cacheType:'q8_0'}).bytes,null);
 assert.equal(kvEstimate(m,{contextTokens:2048,concurrency:2}).bytes,null);
});
test('official exact two Q4 artifacts and verified native b13688 identity admit only bounded guarded text scope',()=>{
 for(const p of [text,vl]){
  const m=model(p),fit=evaluateFitPolicy(m,hw,{runtime,contextTokens:2048,fitPolicy:'maximum-capacity',maxMemoryBytes:8*GIB});
  assert.equal(fit.allowed,true);assert(fit.requiredBytes<8*GIB);assert.equal(fit.estimate.runtime.architectureEvidence.artifact.modality,p===text?'text':'text-only-decoder');
  assert(pinnedLfm3Artifact(m));assert.equal(lfm3ArtifactModality('f'.repeat(64),undefined),null);assert.equal(lfm3ArtifactModality(p.sha,p.revision),p===text?'text':'text-only-decoder');
  assert.equal(evaluateFitPolicy(m,hw,{runtime,contextTokens:2048,fitPolicy:'safe-fit',maxMemoryBytes:GIB}).allowed,false);
 }
 for(const altered of [{...model(),revision:'x'.repeat(40)},{...model(),weightBytes:20},{...model(),files:[{...model().files[0],sha256:'a'.repeat(64)}]}])assert.equal(estimateCompatibility(altered,hw,{runtime}).status,'unsupported-runtime');
 assert.equal(estimateCompatibility(model(),{...hw,runtimes:{[runtime]:{available:true,version}}},{runtime}).status,'unsupported-runtime');
 assert.equal(lfm3CapabilityIdentity({version:'13688 arbitrary fork',executableSha256:exe,librarySha256:lib}),null);
 assert.equal(lfm3CapabilityIdentity({version,executableSha256:exe,librarySha256:'e'.repeat(64)}),null);
 assert(verifiedLfm3Capability(capability));assert(!verifiedLfm3Capability({...capability,source:'forged'}));
});
test('incomplete, mismatched metadata and Dory2 never receive guessed dense KV estimate',()=>{
 const m=model();
 for(const change of [{metadataComplete:false},{shortconvCacheLength:null},{shortconvCacheLength:6},{layerTypes:null},{kvHeads:4},{kvHeads:heads.map((v,i)=>i===0?4:v)},{slidingWindowPattern:null},{keyHeadDim:64}])assert.equal(kvEstimate({...m,shape:{...m.shape,...change}}).bytes,null);
 assert.equal(kvEstimate({...m,shape:{...m.shape,architecture:'dory2'}}).bytes,null);
 const pin=fromConfig({model_type:'lfm3',num_hidden_layers:24,hidden_size:2048,num_attention_heads:16,num_key_value_heads:4,head_dim:128,max_position_embeddings:text.context,vocab_size:128000,layer_types:types,conv_L_cache:7,sliding_window:256});
 assert.equal(kvEstimate({shape:pin}).bytes,null);assert.deepEqual(comparePinnedShape(pin,m.shape),[]);
 assert(comparePinnedShape({...pin,shortconvCacheLength:8},m.shape).includes('shortconvCacheLength'));
});
test('unknown or noncanonical runtime binary does not invoke ldd or claim architecture',async()=>{
 assert.equal(await detectLfm3Capability({binary:'llama-server',version,platform:'linux',architecture:'x64',cuda:true,exec:()=>assert.fail()}),null);
 assert.equal(await detectLfm3Capability({binary:'/bin/true',version,platform:'linux',architecture:'x64',cuda:true,exec:()=>assert.fail()}),null);
});
