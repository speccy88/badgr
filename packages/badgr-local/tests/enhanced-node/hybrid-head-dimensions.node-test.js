import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fromConfig,fromGguf} from '../../src/enhanced/gguf.js';
import {kvEstimate} from '../../src/enhanced/compatibility.js';
import {comparePinnedShape} from '../../src/enhanced/resumable-header.js';

const pattern=Array.from({length:42},(_,i)=>i%6!==5);
const config={model_type:'gemma4',num_hidden_layers:42,hidden_size:2560,num_attention_heads:8,num_key_value_heads:2,num_global_key_value_heads:2,head_dim:256,global_head_dim:512,max_position_embeddings:131072,vocab_size:262144,sliding_window:512,layer_types:pattern.map(x=>x?'sliding_attention':'full_attention')};
const metadata={complete:true,kv:{'general.architecture':'gemma4','gemma4.block_count':42,'gemma4.embedding_length':2560,'gemma4.attention.head_count':8,'gemma4.attention.head_count_kv':Array(42).fill(2),'gemma4.attention.key_length':512,'gemma4.attention.value_length':512,'gemma4.attention.key_length_swa':256,'gemma4.attention.value_length_swa':256,'gemma4.context_length':131072,'gemma4.vocab_size':262144,'gemma4.attention.sliding_window':512,'gemma4.attention.sliding_window_pattern':pattern}};
const gguf=fromGguf(metadata);
test('Gemma4 config and exact GGUF agree on separate dims and per-layer KV heads',()=>{
 const shape=fromConfig(config);
 assert.equal(shape.keyHeadDim,512);assert.equal(shape.keyHeadDimSwa,256);
 assert.equal(gguf.valueHeadDim,512);assert.equal(gguf.valueHeadDimSwa,256);
 assert.deepEqual(comparePinnedShape(shape,gguf),[]);
 const expected=(35*256+7*512)*2*4*4096;
 assert.equal(kvEstimate(gguf,{contextTokens:4096}).bytes,expected);
 assert.equal(kvEstimate(shape,{contextTokens:4096}).bytes,expected);
 assert.equal(kvEstimate(gguf,{contextTokens:4096,respectSlidingWindow:true}).bytes,35*256*2*4*512+7*512*2*4*4096);
});
test('Missing layer map conservatively uses larger head dims; missing global dims fails closed',()=>{
 assert.equal(kvEstimate({...gguf,slidingWindowPattern:null},{contextTokens:4096}).bytes,42*512*2*4*4096);
 assert.equal(kvEstimate(fromConfig({...config,global_head_dim:undefined}),{contextTokens:4096}).bytes,null);
 assert.equal(kvEstimate({...gguf,keyHeadDimSwa:null},{contextTokens:4096}).bytes,null);
 assert.deepEqual(comparePinnedShape({...fromConfig(config),keyHeadDim:128},gguf),['keyHeadDim']);
});
test('Legacy model-config only: reconcile old SWA pair; do not suppress header or unrelated conflicts',()=>{
 const pin={...fromConfig(config),keyHeadDim:256,valueHeadDim:256,keyHeadDimSwa:undefined,valueHeadDimSwa:undefined,headDimensionSemantics:undefined,kvHeads:2};
 assert.deepEqual(comparePinnedShape(pin,gguf),[]);
 assert.deepEqual(comparePinnedShape({...pin,metadataSource:'gguf-header'},gguf),['keyHeadDim','valueHeadDim']);
 assert.ok(comparePinnedShape({...pin,layers:40},gguf).includes('layers'));
 assert.ok(comparePinnedShape({...pin,keyHeadDim:128},gguf).includes('keyHeadDim'));
 assert.ok(comparePinnedShape({...pin,layerTypes:Array(42).fill('full')},gguf).includes('slidingWindowPattern'));
 assert.ok(comparePinnedShape(pin,{...gguf,kvHeads:[4,...Array(41).fill(2)]}).includes('kvHeads'));
});

test('Immutable base-model-config provenance has exactly the same legacy SWA semantics',()=>{
 const pin={architecture:'gemma4',layers:42,hiddenSize:2560,attentionHeads:8,kvHeads:2,keyHeadDim:256,valueHeadDim:256,contextLength:131072,vocabSize:262144,slidingWindow:512,layerTypes:pattern.map(x=>x?'sliding':'full'),experts:null,activeExperts:null,quantization:null,metadataSource:'base-model-config@'+'a'.repeat(40),totalParameters:7463013674};
 assert.deepEqual(comparePinnedShape(pin,gguf),[]);
 assert.deepEqual(comparePinnedShape({...pin,metadataSource:'base-model-config@'+'b'.repeat(64)},gguf),[]);
 for(const metadataSource of ['base-model-config','base-model-config@main','base-model-config@'+'a'.repeat(39),'base-model-config@'+'a'.repeat(41),'gguf-header','gguf-owned-header','gguf-resumable-prefix',undefined]){
  assert.deepEqual(comparePinnedShape({...pin,metadataSource},gguf),['keyHeadDim','valueHeadDim']);
 }
 assert.deepEqual(comparePinnedShape({...pin,metadataComplete:true},gguf),['keyHeadDim','valueHeadDim']);
 assert.deepEqual(comparePinnedShape(pin,{...gguf,metadataComplete:false}),['keyHeadDim','valueHeadDim']);
 assert.ok(comparePinnedShape(pin,{...gguf,keyHeadDimSwa:128}).includes('keyHeadDim'));
 assert.ok(comparePinnedShape({...pin,layerTypes:Array(42).fill('full')},gguf).includes('slidingWindowPattern'));
 assert.ok(comparePinnedShape({...pin,contextLength:8192},gguf).includes('contextLength'));
});
