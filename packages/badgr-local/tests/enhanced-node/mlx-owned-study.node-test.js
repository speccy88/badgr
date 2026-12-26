import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {previewOwnedMlxStudy,runOwnedMlxStudy,exerciseMlxStudyFixture} from '../../src/enhanced/mlx-owned-study.js';
import {enhancedCli} from '../../src/enhanced/cli.js';
const G=2**30,home='/Volumes/External/automation',hash=x=>x.repeat(64);
const config={modelIdentity:{repository:'owner/model',revision:'a'.repeat(40)},native:{manualOptIn:true,python:'/Volumes/External/venv/bin/python',pythonRealPath:'/usr/local/bin/python3.12',pythonSha256:hash('b'),venvPath:'/Volumes/External/venv',runtimeClosureFile:'/Volumes/External/closure.json',runtimeClosureSha256:hash('c'),expectedVersions:{platform:'darwin-arm64',python:'3.12.10',mlx:'0.32.1',mlxLm:'0.31.3'},modelPath:'/Volumes/External/model',storageRoot:'/Volumes/External/runtime-private',model:'model-synthetic',contextTokens:2048,storageVolume:'/Volumes/External',volumeUuid:'11111111-2222-3333-4444-555555555555',artifactManifest:[{name:'tokenizer_config.json',sha256:hash('d'),bytes:10},{name:'config.json',sha256:hash('e'),bytes:12},{name:'model.safetensors',sha256:hash('f'),bytes:1000}]}};
const id=previewOwnedMlxStudy(config,{home}).identity;
const load={managed:true,kind:'mlx-lm',engineId:'mlx-lm',adapterKind:'managed',residency:'unified-native',nativeMetalVerified:true,device:'mlx.core.gpu',format:'mlx-safetensors',artifactManifestDigest:id.artifactManifestDigest,artifactBytes:id.artifactBytes,runtimeClosureDigest:id.runtimeClosureDigest,model:config.native.model,versions:id.versions,config:{contextTokens:id.contextTokens},loadMs:900,modelMetadata:{modelType:'qwen3',quantizationBits:4,groupSize:64,quantizationMode:'affine',modelContextTokens:4096,vocabSize:151936}};
const terminal={ok:true,managed:true,guardPassed:true,anchorReleaseConfirmed:true,storageBreach:null,storageKillRequested:false,memorySafety:{kind:'mlx-lm',ceilingBytes:8*G,hostReserveBytes:2*G,residency:'unified-native',breach:null,killRequested:false,cleanup:{attempted:true,confirmed:true},processSamples:12,baselineSwapouts:2,baselinePageouts:3,swapoutDelta:0,pageoutDelta:0,peakPhysicalFootprintBytes:G,devicePeakBytes:G,minHostAvailableBytes:4*G,minPressureFreePercent:35},storageSafety:{failed:false,uuidFresh:true,heldRoot:true,heldStorage:true,fullUuidChecks:4}};
function mock({earlySeed=null,missingRateSeed=null,wrongIdentity=false,failedSeed=null,unload=terminal,badLoad=false}={}){
 const calls=[];
 return {calls,async load(model,{signal}){calls.push(['load',model]);assert(signal instanceof AbortSignal);return badLoad?{...load,nativeMetalVerified:false}:load;},async benchmark(r){calls.push(['benchmark',r.seed]);assert(r.signal instanceof AbortSignal);assert.equal(r.promptTokens,512);assert.equal(r.maxTokens,128);if(r.seed===failedSeed)throw Error('script failure');
 const n=r.seed===earlySeed?5:128,t=1000+r.seed,rate=r.seed===missingRateSeed?null:80+r.seed/100;
 return {residency:'unified-native',text:'',toolCalls:[],usage:{promptTokens:512,outputTokens:n,reasoningTokens:null},finishReason:n===128?'length':'stop',metrics:{promptEvalTokens:512,outputEvalTokens:n,elapsedMs:t,ttftMs:40,ttftDefinition:'first MLX-LM stream_generate packet at native worker; model load excluded',timingsSource:'MLX-LM GenerationResponse native counters and TPS',promptTokensPerSecond:1000,generationTokensPerSecond:rate,endToEndOutputTokensPerSecond:n/(t/1000),matchedTokenLengths:n===128,mlxReportedPeakMemoryGB:.75,allocatorPeakScope:'MLX session aggregate, not whole-machine memory'},provenance:{engineId:'mlx-lm',artifactManifestDigest:wrongIdentity?hash('9'):id.artifactManifestDigest,runtimeClosureDigest:id.runtimeClosureDigest,versions:id.versions,mode:'benchmark',guardFinalizationPending:true,configuration:{contextTokens:id.contextTokens,seed:r.seed,temperature:r.temperature,topP:r.top_p,topK:r.top_k,minP:r.min_p,maxTokens:r.maxTokens}}};},async unload(){calls.push(['unload']);if(unload instanceof Error)throw unload;return unload;}};
}
test('pure preview exact pins, fixed seed roster, no private path/UUID exposed, invalid model/config refused',()=>{
 const p=previewOwnedMlxStudy(config,{home});assert.equal(p.launchAuthorized,false);assert.equal(p.measured,null);assert.equal(p.rankEligible,false);assert.deepEqual(p.requests.map(r=>r.seed),[42,43,44,45]);assert.equal(p.requests.filter(r=>r.warmup).length,1);assert.equal(p.identity.artifactManifestDigest,createHash('sha256').update(JSON.stringify([...config.native.artifactManifest].sort((a,b)=>a.name.localeCompare(b.name)))).digest('hex'));
 assert.ok(!JSON.stringify(p).includes('/Volumes/'));assert.ok(!JSON.stringify(p).includes(config.native.volumeUuid));
 for(const c of [{...config,native:{...config.native,manualOptIn:false}},{...config,native:{...config.native,contextTokens:512}},{...config,native:{...config.native,pythonSha256:'bad'}},{...config,native:{...config.native,artifactManifest:[...config.native.artifactManifest,config.native.artifactManifest[0]]}},{...config,native:{...config.native,hostReserve:0}}])assert.throws(()=>previewOwnedMlxStudy(c,{home}));
 assert.throws(()=>previewOwnedMlxStudy(config,{home:'/tmp/internal'}));assert.throws(()=>previewOwnedMlxStudy(config,{home:config.native.modelPath}));
});
test('scripted lifecycle: one owned load, warmup and 3 native requests, one explicit final cleanup; never physical evidence',async()=>{
 const b=mock(),r=await exerciseMlxStudyFixture({config,home,backend:b});
 assert.deepEqual(b.calls,[['load',config.native.model],['benchmark',42],['benchmark',43],['benchmark',44],['benchmark',45],['unload']]);
 assert.equal(r.status,'synthetic-fixture-not-physical');assert.equal(r.evidenceClass,'scripted-fixture-not-physical');assert.equal(r.rankEligible,false);assert.equal(r.publicationEligible,false);
 assert.equal(r.summary.observed,3);assert.equal(r.summary.lengthMatched,3);assert.equal(r.summary.warmupsObserved,1);assert.equal(r.summary.metrics.generationTokensPerSecond.distribution.n,3);assert.equal(r.terminal.peakPhysicalFootprintBytes,G);assert.equal(r.summary.modelAllocatorPeakMemoryGB,.75);assert.equal(r.quality,null);
});
test('early EOS retained but excluded from length-matched metrics; missing native rate never inferred',async()=>{
 const b=mock({earlySeed:43,missingRateSeed:44}),r=await exerciseMlxStudyFixture({config,home,backend:b});
 assert.equal(r.summary.observed,3);assert.equal(r.summary.earlyEOS,1);assert.equal(r.summary.lengthMatched,2);assert.equal(r.samples[1].actualOutputTokens,5);assert.equal(r.samples[1].lengthMatched,false);
 assert.equal(r.summary.metrics.generationTokensPerSecond.coverage.observed,1);assert.equal(r.summary.metrics.generationTokensPerSecond.distribution.n,1);assert.equal(r.summary.metrics.ttftMs.distribution.n,2);
});
test('failed guard, pageout, unverified storage, missing cleanup, changed model and request failure expose no native metric',async()=>{
 const variants=[{unload:{...terminal,guardPassed:false}},{unload:{...terminal,memorySafety:{...terminal.memorySafety,pageoutDelta:1}}},{unload:{...terminal,storageSafety:{...terminal.storageSafety,uuidFresh:false}}},{unload:{...terminal,anchorReleaseConfirmed:false}},{unload:Error('cleanup unavailable')},{wrongIdentity:true},{badLoad:true},{failedSeed:44}];
 for(const options of variants){const b=mock(options),r=await exerciseMlxStudyFixture({config,home,backend:b});assert.equal(r.summary,null);assert.equal(r.load,null);assert.ok(r.samples.every(s=>s.status==='unmeasured'&&!Object.hasOwn(s,'metrics')));assert.equal(b.calls.at(-1)[0],'unload');}
});
test('actual CLI dry-run remains preview-only; Linux execute refusal does not touch nonexistent external home or constructor',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'mlx-study-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'config.json');await writeFile(file,JSON.stringify(config));
 const printed=[],io={say:x=>printed.push(JSON.parse(x)),err:()=>{}};
 assert.equal(await enhancedCli(['mlx-owned-study','--config',file,'--home',home,'--dry-run'],io),0);
 assert.equal(printed.at(-1).launchAuthorized,false);
 assert.equal(await enhancedCli(['mlx-owned-study','--config',file,'--home',home],io),1);
 if(process.platform!=='darwin'||process.arch!=='arm64'||process.getuid?.()===0){
  assert.equal(await enhancedCli(['mlx-owned-study','--config',file,'--home',home,'--execute'],io),2);
  assert.equal(printed.at(-1).status,'unsupported-platform');assert.equal(printed.at(-1).summary,null);assert.equal(printed.at(-1).archiveStatus,'not-written');
  const r=await runOwnedMlxStudy({config,home});assert.equal(r.status,'unsupported-platform');
 }
});
