// SPDX-License-Identifier: Apache-2.0
// Exact Dory2 architecture estimate from pinned public Q4 header and the
// NVIDIA-reviewed c7a20095 source. This pure estimator does not itself
// verify a native build or authorize loading a Dory2 model.
const MIB=2**20;
export const DORY2_SOURCE_COMMIT='c7a2009584dce855eb7dece379010e89f1ceb521';
export const DORY2_Q4_PIN=Object.freeze({repo:'netprojects/Nemotron-Labs-Dory2.0-4B-GGUF',baseModel:'nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16',revision:'5f4c3ff3cbfacf3e965e1728b6901357b083245f',filename:'Nemotron-Labs-Dory2.0-4B-Q4_K_M.gguf',sha256:'8213078d65d599a17607644bca1a70f336d62f21f4a09152c0ccb309f787229c',weightBytes:2776273856});
export const DORY2_DEFAULT_TEST=Object.freeze({doryLoops:2,doryKvMode:'last_loop'});
export const DORY2_TEST_CONTEXT=2048;
const PATTERN='M-M-M*-M-M-M*-M-M-M*-M-M-M*-M-M-M*-M-M-M-M*-M-M-M-M-';
const known=Object.freeze({layers:52,hiddenSize:3072,attentionHeads:24,kvHeads:8,keyHeadDim:128,valueHeadDim:128,contextLength:262144,vocabSize:131072,doryInputLayers:14,doryRecurrentLayers:24,doryOutputLayers:14,doryDefaultLoops:4,doryLayerPattern:PATTERN,doryDefaultKvMode:'per_loop',doryMaxLoops:4,dorySsmConvKernel:4,dorySsmInnerSize:3072,dorySsmStateSize:64,dorySsmTimeStepRank:96,dorySsmGroupCount:8,dorySsmHouseholderCount:3});
export function dory2ArtifactPin(model){
 const p=DORY2_Q4_PIN,sha=model?.artifactSha??model?.files?.[0]?.sha256;
 if(sha!==p.sha256||model.revision!==p.revision||model.weightBytes!==p.weightBytes||model.repo!==undefined&&model.repo!==p.repo||model.baseModel!=null&&!(model.baseModel===p.baseModel||Array.isArray(model.baseModel)&&model.baseModel.length===1&&model.baseModel[0]===p.baseModel)||model.files&&(!Array.isArray(model.files)||model.files.length!==1||model.files[0].path!==p.filename||model.files[0].sha256!==p.sha256||model.files[0].sizeBytes!==p.weightBytes))return null;
 return p;
}
export function validateDory2Launch({doryLoops,doryKvMode}={}){
 if(!Number.isInteger(doryLoops)||doryLoops<1||doryLoops>4||!['per_loop','last_loop'].includes(doryKvMode))throw Error('Dory2 requires explicit loop count 1–4 and exact per_loop/last_loop cache mode');
 return {doryLoops,doryKvMode};
}
export function dory2OverrideArgs(config,help){
 const {doryLoops,doryKvMode}=validateDory2Launch(config);
 if(typeof help!=='string'||!/(?:^|[\s,])--override-kv(?=[\s,=]|$)/m.test(help))throw Error('Selected Dory2 engine does not advertise metadata override');
 // No raw keys, user argument strings, shell or arbitrary metadata.
 return ['--override-kv','dory2.num_loops=int:'+doryLoops+',dory2.recurrent_kv_cache_mode=str:'+doryKvMode];
}
export function dory2EffectiveOverrideEvidence(log,config){
 const {doryLoops,doryKvMode}=validateDory2Launch(config);
 if(typeof log!=='string'||log.length>16*2**20)return {verified:false,reason:'native-override-log-unavailable'};
 const loops=[...log.matchAll(/^.*Using metadata override \(\s*int\s*\) 'dory2\.num_loops' = (\d+)\s*$/gm)].map(x=>Number(x[1]));
 const modes=[...log.matchAll(/^.*Using metadata override \(\s*str\s*\) 'dory2\.recurrent_kv_cache_mode' = ([^\r\n]+?)\s*$/gm)].map(x=>x[1]);
 const invalid=/Bad metadata override type for key 'dory2\.(?:num_loops|recurrent_kv_cache_mode)'/.test(log);
 // The pinned loader dumps original GGUF metadata separately and explicitly
 // warns that overrides do not apply to that dump. Never parse the dump as proof.
 if(invalid||!loops.length||!modes.length||loops.some(x=>x!==doryLoops)||modes.some(x=>x!==doryKvMode))return {verified:false,reason:'native-effective-override-not-proven'};
 return {verified:true,source:'pinned-native-loader-applied-metadata-override',sourceCommit:DORY2_SOURCE_COMMIT,doryLoops,doryKvMode};
}
export function dory2KvEstimate(model,{contextTokens,concurrency,cacheTypeK,cacheTypeV,doryLoops,doryKvMode}={}){
 const fail=reason=>({bytes:null,reason}),s=model?.shape??model;
 if(!dory2ArtifactPin(model))return fail('Dory2 requires the exact pinned reviewed Q4 artifact');
 if(s?.architecture!=='dory2'||s.metadataComplete!==true||!['gguf-header','gguf-owned-header','gguf-resumable-prefix'].includes(s.metadataSource)||Object.entries(known).some(([k,v])=>s[k]!==v))return fail('Dory2 requires complete authoritative exact physical layer pattern and GDP state dimensions');
 try{validateDory2Launch({doryLoops,doryKvMode});}catch{return fail('Dory2 explicit loop and recurrent cache mode required');}
 if(!Number.isSafeInteger(contextTokens)||contextTokens<1||contextTokens>s.contextLength||concurrency!==1||cacheTypeK!=='f16'||cacheTypeV!=='f16')return fail('Dory2 accounting currently requires bounded one sequence and F16 attention cache');
 const counts=chars=>({attention:[...chars].filter(x=>x==='*').length,gdp:[...chars].filter(x=>x==='M').length,mlp:[...chars].filter(x=>x==='-').length});
 const input=counts(PATTERN.slice(0,14)),shared=counts(PATTERN.slice(14,38)),output=counts(PATTERN.slice(38));
 const virtualLayers=14+24*doryLoops+14,attentionLayers=input.attention+shared.attention*(doryKvMode==='last_loop'?1:doryLoops)+output.attention,gdpLayers=input.gdp+shared.gdp*doryLoops+output.gdp;
 const alignedTokens=Math.ceil(contextTokens/256)*256,attentionBytes=attentionLayers*alignedTokens*8*(128*2+128*2);
 // Pinned src/models/dory2.cpp: conv_dim=m*inner+(m+1)*hk*sk;
 // n_embd_r=(d_cov-1)*conv_dim; GDP graph state is sk*sv*hv=sk*inner.
 // F32 recurrent state even when K/V cache is F16; it is per virtual GDP layer.
 const convolutionValues=(4-1)*(3*3072+(3+1)*8*64),matrixValues=64*3072;
 const recurrentStateBytes=gdpLayers*(convolutionValues+matrixValues)*4;
 // Extra full recurrent copy plus conservative separate 128MiB hybrid/loop
 // scratch allowance; generic runtime/logits overhead also remains.
 const recurrentReserveBytes=recurrentStateBytes,hybridScratchBytes=128*MIB;
 return {bytes:attentionBytes+recurrentStateBytes+recurrentReserveBytes+hybridScratchBytes,attentionBytes,recurrentStateBytes,recurrentReserveBytes,hybridScratchBytes,virtualLayers,attentionLayers,gdpLayers,convolutionValues,matrixValues,doryLoops,doryKvMode,fullLayers:attentionLayers,slidingLayers:0,recurrentLayers:gdpLayers,assumptions:['Pinned Dory2 shared physical weights; explicit virtual computation and per-loop GDP state','Last-loop shares recurrent attention only, never GDP/convolution','Conservative full context 256-token alignment, extra recurrent copy and 128MiB scratch allowance; not measured allocation'],estimateOnly:true};
}
