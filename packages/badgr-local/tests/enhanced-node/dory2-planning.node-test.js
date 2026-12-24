import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DORY2_Q4_PIN,DORY2_DEFAULT_TEST,dory2ArtifactPin,dory2OverrideArgs,dory2EffectiveOverrideEvidence,dory2KvEstimate} from '../../src/enhanced/dory2-planning.js';
import {parseGgufBuffer,fromGguf} from '../../src/enhanced/gguf.js';
import {kvEstimate,estimateCompatibility,GIB} from '../../src/enhanced/compatibility.js';
import {evaluateFitPolicy} from '../../src/enhanced/fit-policy.js';
import {comparePinnedShape} from '../../src/enhanced/resumable-header.js';
import {planConfigurations,configurationScope} from '../../src/enhanced/config-research.js';
import {buildLaunchArgs} from '../../src/enhanced/runtime.js';

const p=DORY2_Q4_PIN, pattern='M-M-M*-M-M-M*-M-M-M*-M-M-M*-M-M-M*-M-M-M-M*-M-M-M-M-';
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b},str=s=>Buffer.concat([u64(Buffer.byteLength(s)),Buffer.from(s)]);
const kv={'general.architecture':'dory2','dory2.block_count':52,'dory2.embedding_length':3072,'dory2.context_length':262144,'dory2.vocab_size':131072,'dory2.attention.head_count':24,'dory2.attention.head_count_kv':8,'dory2.attention.key_length':128,'dory2.attention.value_length':128,'dory2.input_layer_count':14,'dory2.recurrent_layer_count':24,'dory2.output_layer_count':14,'dory2.num_loops':4,'dory2.layer_pattern':pattern,'dory2.recurrent_kv_cache_mode':'per_loop','dory2.loop_conditioning.max_loops':4,'dory2.ssm.conv_kernel':4,'dory2.ssm.inner_size':3072,'dory2.ssm.state_size':64,'dory2.ssm.time_step_rank':96,'dory2.ssm.group_count':8,'dory2.ssm.householder_count':3};
function header(values=kv){const rows=Object.entries(values).map(([k,v])=>Buffer.concat([str(k),...(typeof v==='string'?[u32(8),str(v)]:[u32(4),u32(v)])]));return Buffer.concat([Buffer.from('GGUF'),u32(3),u64(0),u64(rows.length),...rows]);}
function model(values=kv){return {format:'gguf',complete:true,weightBytes:p.weightBytes,repo:p.repo,baseModel:p.baseModel,revision:p.revision,files:[{path:p.filename,sha256:p.sha256,sizeBytes:p.weightBytes}],shape:fromGguf(parseGgufBuffer(header(values)))};}
const opts={contextTokens:2048,concurrency:1,cacheTypeK:'f16',cacheTypeV:'f16',...DORY2_DEFAULT_TEST};
const runtime='llama.cpp-cuda', hw={platform:'linux',memory:{totalBytes:8*GIB,availableBytes:6*GIB,unified:false},gpus:[{vendor:'nvidia',totalBytes:8*GIB,freeBytes:8*GIB}],runtimes:{[runtime]:{available:true,version:'arbitrary claimed dory2'}}};

test('exact physical header, two loops last-loop and per-loop attention differ without sharing GDP state',()=>{
 const m=model(),s=m.shape;assert.equal(s.metadataComplete,true);assert.equal(s.doryLayerPattern.length,52);
 assert.equal(s.dorySsmHouseholderCount,3);assert(dory2ArtifactPin(m));
 const a=kvEstimate(m,opts),b=dory2KvEstimate(m,{...opts,doryKvMode:'per_loop'});
 assert.equal(a.virtualLayers,76);assert.equal(a.gdpLayers,34);assert.equal(a.attentionLayers,6);assert.equal(b.attentionLayers,9);
 assert.equal(a.attentionBytes,50331648);assert.equal(b.attentionBytes,75497472);assert.equal(a.recurrentStateBytes,31334400);assert.equal(a.recurrentStateBytes,b.recurrentStateBytes);
 assert.equal(a.convolutionValues,33792);assert.equal(a.matrixValues,196608);assert.equal(a.recurrentReserveBytes,a.recurrentStateBytes);
 assert.equal(a.bytes,a.attentionBytes+2*a.recurrentStateBytes+128*2**20);assert.equal(a.estimateOnly,true);
 assert.equal(dory2KvEstimate(m,{...opts,contextTokens:2049}).attentionBytes,6*2304*8*512);
 const c=dory2KvEstimate(m,{...opts,doryLoops:4});assert.equal(c.virtualLayers,124);assert.equal(c.gdpLayers,56);assert.equal(c.attentionLayers,6);
});
test('mismatched source, incomplete or conflicting layer shape, unsupported cache/concurrency and missing typed choices deny numerical estimate',()=>{
 const m=model();
 for(const altered of [{...m,revision:'x'.repeat(40)},{...m,repo:'other/model'},{...m,baseModel:'other/base'},{...m,files:[{...m.files[0],sha256:'f'.repeat(64)}]},{...m,shape:{...m.shape,metadataComplete:false}},{...m,shape:{...m.shape,metadataSource:'model-config'}},model({...kv,'dory2.ssm.state_size':32})])assert.equal(dory2KvEstimate(altered,opts).bytes,null);
 for(const o of [{doryLoops:0},{doryLoops:'2'},{doryLoops:5},{doryKvMode:'last-loop'},{cacheTypeK:'q8_0'},{concurrency:2},{contextTokens:262145},{doryLoops:undefined}])assert.equal(dory2KvEstimate(m,{...opts,...o}).bytes,null);
 assert(comparePinnedShape(m.shape,model({...kv,'dory2.ssm.state_size':32}).shape).includes('dorySsmStateSize'));
 const missing={...kv};delete missing['dory2.ssm.householder_count'];assert(comparePinnedShape(m.shape,model(missing).shape).includes('dorySsmHouseholderCount'));
});
test('typed argument and exact applied native log proof; original GGUF dump is never applied proof',()=>{
 const c=DORY2_DEFAULT_TEST,help='--override-kv KEY=TYPE:VALUE';
 assert.deepEqual(dory2OverrideArgs(c,help),['--override-kv','dory2.num_loops=int:2,dory2.recurrent_kv_cache_mode=str:last_loop']);
 assert.throws(()=>dory2OverrideArgs(c,'--override-kv-fake'));assert.throws(()=>dory2OverrideArgs({...c,doryLoops:'2,arbitrary=int:1'},help));
 const log="validate_override: Using metadata override (  int) 'dory2.num_loops' = 2\nvalidate_override: Using metadata override (  str) 'dory2.recurrent_kv_cache_mode' = last_loop";
 assert(dory2EffectiveOverrideEvidence(log,c).verified);
 for(const x of ["dory2.num_loops = 2\ndory2.recurrent_kv_cache_mode = last_loop",log.replace(' = 2',' = 3'),log.replace('last_loop','per_loop'),log+"\nvalidate_override: Using metadata override (  int) 'dory2.num_loops' = 4",log+"\nBad metadata override type for key 'dory2.num_loops'",log+"\nvalidate_override: Using metadata override (  str) 'dory2.recurrent_kv_cache_mode' = bogus"])assert.equal(dory2EffectiveOverrideEvidence(x,c).verified,false);
});
test('advisory numbers never admit Dory2 without separately verified native build or apply override to generic adapter',()=>{
 const m=model(),fit=evaluateFitPolicy(m,hw,{runtime,...opts,fitPolicy:'maximum-capacity',maxMemoryBytes:8*GIB});
 assert.equal(fit.allowed,false);assert.equal(estimateCompatibility(m,hw,{runtime,...opts}).status,'unsupported-runtime');
 for(const researchKnobs of ['all','context','taguchi']){
  const rows=planConfigurations({model:m,hardware:hw,runtime,help:'--override-kv',settings:{researchMode:'balanced',researchKnobs,fitPolicy:'maximum-capacity',contextTokens:2048,maxMemoryGiB:8}});
  assert.equal(rows.length,1);assert.equal(rows[0].eligible,false);assert.equal(rows[0].launchConfig.doryKvMode,'last_loop');
  const key=configurationScope('x',{configuration:rows[0]});assert.notEqual(key,configurationScope('x',{configuration:{...rows[0],launchConfig:{...rows[0].launchConfig,doryLoops:3}}}));
 }
 assert.throws(()=>buildLaunchArgs('llama.cpp','--override-kv',DORY2_DEFAULT_TEST),/separately verified native runtime/);
 assert.throws(()=>buildLaunchArgs('mlx','--override-kv',DORY2_DEFAULT_TEST),/separately verified native runtime/);
});
import {dory2ExpectedBuild,dory2CapabilityIdentity,verifiedDory2Capability,detectDory2Capability,dory2NativeLoadEvidence,issueDory2VerifiedArtifactReceipt,revalidateDory2ArtifactReceipt} from '../../src/enhanced/dory2-capability.js';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const expected=dory2ExpectedBuild(),capability=dory2CapabilityIdentity(expected);
const nativeHw={...hw,runtimes:{[runtime]:{available:true,version:expected.version,dory2ArchitectureEvidence:capability}}};
const help='--override-kv KEY=TYPE:VALUE,...\n--parallel N\n--n-gpu-layers N\n--ctx-size N\n--cache-type-k TYPE\n--cache-type-v TYPE';
const launch={gpuLayers:10000,contextTokens:2048,cacheTypeK:'f16',cacheTypeV:'f16',...DORY2_DEFAULT_TEST};
test('exact native closure identity admits only pinned two-loop last-loop full CUDA F16 plan with explicit max capacity',()=>{
 assert(verifiedDory2Capability(capability));assert.equal(expected.libraries.length,8);
 assert.equal(dory2CapabilityIdentity({...expected,executableSha256:'f'.repeat(64)}),null);assert.equal(dory2CapabilityIdentity({...expected,libraryManifestDigest:'f'.repeat(64)}),null);assert.equal(dory2CapabilityIdentity({...expected,version:'1.1.0-dev c7a2009 arbitrary'}),null);
 assert.equal(verifiedDory2Capability({...capability,unknown:true}),false);
 const m=model(),fit=evaluateFitPolicy(m,nativeHw,{runtime,...opts,fitPolicy:'maximum-capacity',maxMemoryBytes:8*GIB});assert.equal(fit.allowed,true);assert(fit.requiredBytes<8*GIB);
 for(const altered of [{doryLoops:3},{doryKvMode:'per_loop'},{doryLoops:undefined},{cacheTypeK:'q8_0'},{contextTokens:4096},{maxMemoryBytes:GIB}])assert.equal(evaluateFitPolicy(m,nativeHw,{runtime,...opts,fitPolicy:'maximum-capacity',maxMemoryBytes:8*GIB,...altered}).allowed,false);
 const settings={researchMode:'balanced',researchKnobs:'all',fitPolicy:'maximum-capacity',contextTokens:2048,maxMemoryGiB:8,ssdMode:'off',maxResearchConfigs:1};
 const plans=planConfigurations({model:m,hardware:nativeHw,runtime,help,settings});assert.equal(plans.length,1);assert.equal(plans[0].eligible,true);assert.deepEqual(plans[0].launchConfig,{gpuLayers:10000,...DORY2_DEFAULT_TEST,cacheTypeK:'f16',cacheTypeV:'f16'});
 for(const altered of [{researchMode:'off'},{fitPolicy:'safe-fit'},{ssdMode:'ngram-cache'}])assert.equal(planConfigurations({model:m,hardware:nativeHw,runtime,help,settings:{...settings,...altered}})[0].eligible,false);
 assert.equal(planConfigurations({model:m,hardware:nativeHw,runtime,help:'--override-kv',settings})[0].eligible,false);
});
test('typed native argument construction requires exact capability, single parallel flag and bounded config',()=>{
 const args=buildLaunchArgs('llama.cpp',help,launch,{dory2Capability:capability});
 assert.deepEqual(args.slice(-2),['--override-kv','dory2.num_loops=int:2,dory2.recurrent_kv_cache_mode=str:last_loop']);
 for(const c of [{doryLoops:4},{doryKvMode:'per_loop'},{gpuLayers:1},{cacheTypeV:'q8_0'},{contextTokens:undefined},{contextTokens:4096}])assert.throws(()=>buildLaunchArgs('llama.cpp',help,{...launch,...c},{dory2Capability:capability}));
 assert.throws(()=>buildLaunchArgs('llama.cpp',help.replace('--parallel N',''),launch,{dory2Capability:capability}));assert.throws(()=>buildLaunchArgs('llama.cpp',help,launch,{dory2Capability:{...capability,libraryManifestDigest:'0'.repeat(64)}}));
 assert.throws(()=>buildLaunchArgs('mlx',help,launch,{dory2Capability:capability}));
});
test('native load requires positive CUDA RS as well as CUDA model/KV and exact applied override; missing/host/mismatch deny',()=>{
 const overrides="validate_override: Using metadata override (  int) 'dory2.num_loops' = 2\nvalidate_override: Using metadata override (  str) 'dory2.recurrent_kv_cache_mode' = last_loop";
 const residency='load_tensors: offloaded 77/77 layers to GPU\nload_tensors: CUDA0 model buffer size = 2750.00 MiB\nllama_kv_cache: CUDA0 KV buffer size = 48.00 MiB\nllama_memory_recurrent: CUDA0 RS buffer size = 29.88 MiB\n';
 const good=overrides+'\n'+residency;
 assert.equal(dory2NativeLoadEvidence(good,launch).state,'verified');
 assert.equal(dory2NativeLoadEvidence(good.replace('CUDA0 RS','CPU RS'),launch).state,'rejected');
 assert.equal(dory2NativeLoadEvidence(good+'llama_memory_recurrent: CUDA_Host RS buffer size = 0.25 MiB\n',launch).state,'rejected');
 assert.equal(dory2NativeLoadEvidence(good.replace('77/77','76/77'),launch).state,'rejected');
 for(const log of [residency,overrides,good.replace(/llama_memory_recurrent:.*\n/,''),good.replace(' = 2',' = 3'),good.replace('last_loop','per_loop'),good.replace('29.88','0.00')])assert.notEqual(dory2NativeLoadEvidence(log,launch).state,'verified');
 assert.equal(dory2NativeLoadEvidence(good,{...launch,doryLoops:4}).state,'rejected');
});
test('wrong real binary cannot invoke ldd or grant Dory capability, JSON receipt cannot authorize runtime',async()=>{
 const home=await mkdtemp(path.join(tmpdir(),'badgr-fake-dory-'));
 try{const binary=path.join(home,'llama-server');await writeFile(binary,Buffer.alloc(30872));let calls=0;
  const proof=await detectDory2Capability({binary,version:expected.version,platform:'linux',architecture:'x64',cuda:true,exec:async()=>{calls++;return '';}});
  assert.equal(proof,null);assert.equal(calls,0);
  assert.equal(issueDory2VerifiedArtifactReceipt({actual:binary,size:30872},{sha256:p.sha256,revision:p.revision}),null);
  assert.equal(await revalidateDory2ArtifactReceipt({},binary),false);assert.equal(await revalidateDory2ArtifactReceipt(null,binary),false);
 }finally{await rm(home,{recursive:true,force:true});}
});
import {createHash} from 'node:crypto';
import {openStore} from '../../src/enhanced/store.js';
import {runScheduledWorkflow} from '../../src/enhanced/scheduled-workflow.js';
test('scheduler refuses typed Dory launch for a different fully hashed file even with permissive synthetic preflight',async()=>{
 const home=await mkdtemp(path.join(tmpdir(),'badgr-dory-schedule-'));let store,launches=0;
 try{
  store=await openStore(home);const file=path.join(home,'wrong.gguf'),bytes=Buffer.from('GGUF wrong artifact');await writeFile(file,bytes);
  const config={enabled:true,benchmarkMode:'inference',fitPolicy:'maximum-capacity',modelRoots:[home],benchmark:{contextTokens:2048},limits:{maxModelBytes:8*GIB,maxMemoryBytes:8*GIB,maxRuntimeMs:60000,maxJobMs:50000},candidates:[{id:'wrong',revision:p.revision,sha256:createHash('sha256').update(bytes).digest('hex'),modelPath:file,modelName:'wrong',backend:{kind:'llama.cpp-cuda',binary:'/not-used',config:launch}}]};
  const r=await runScheduledWorkflow({config,home,store,dryRun:false,preflight:async()=>({allowed:true,hardware:nativeHw}),thermal:async()=>true,backendFactory:()=>{launches++;throw Error('unexpected launch')}});
  assert.equal(launches,0);assert.notEqual(r.results?.[0]?.status,'completed');
  assert(store.list({kind:'plan',limit:10}).some(x=>x.payload.kind==='scheduled-result'&&x.payload.failure==='Dory2 exact artifact receipt unavailable after full SHA verification'&&x.payload.reportIds.length===0),JSON.stringify({result:r,records:store.list({kind:'plan',limit:10}).map(x=>({kind:x.payload.kind,failure:x.payload.failure,stage:x.payload.stage}))}));
 }finally{store?.close();await rm(home,{recursive:true,force:true});}
});
