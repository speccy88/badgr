import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hostLoadEvidence,applyHostLoadRanking,preserveHostLoadOrder,verifyAdaptiveContentionRisk,CONTENTION_MAX_AGE_MS} from '../../src/enhanced/host-load-ranking.js';
import {configurationScope,researchArtifactKey} from '../../src/enhanced/config-research.js';
import {stableHash} from '../../src/enhanced/store.js';
const G=2**30, now=Date.parse('2026-01-01T00:00:00Z'),at=new Date(now).toISOString(),
 hardware={platform:'linux',runtimes:{'llama.cpp-cuda':{version:'1 (fixture)'}}},runtime='llama.cpp-cuda',scopeFor=h=>stableHash(h),scope=scopeFor(hardware),
 settings={researchMode:'balanced',binary:'fixture-server',fitPolicy:'maximum-capacity',maxMemoryGiB:8,benchmarkMode:'agent'};
function fixture(options={}){
 const profile=options.hardware??hardware,config=options.settings??settings,localScope=scopeFor(profile);
 const state={attempts:{},owned:{}}, rows={};
 const add=(ch,bytes,configId,kind,extra={})=>{
  const sha=ch.repeat(64),launchConfig={gpuLayers:10000,...(configId==='q8'?{cacheTypeK:'q8_0'}:configId==='batch'?{batchSize:256}:configId==='flash'?{flashAttention:'on'}:{})},configuration={id:configId,launchConfig},s=configurationScope(localScope,{binary:config.binary,version:profile.runtimes[runtime].version,fitPolicy:config.fitPolicy,configuration}),key=researchArtifactKey(s,sha),id='record-'+ch+'-'+configId;
  state.owned[sha]={sha256:sha,size:bytes,sourceVariant:{source:'huggingface',repo:'fixture/'+ch,baseModel:'fixture/'+ch,revision:'f'.repeat(40),weightBytes:bytes,files:[{sizeBytes:bytes,sha256:sha}]}};
  state.attempts[key]={workloadScope:localScope,scope:s,sha256:sha,configuration,status:kind==='success'?'completed':'failed',archiveIds:[id],finishedAt:at};
  const memorySafety={kind:runtime,ceilingBytes:8*G,cleanup:{attempted:true,confirmed:true},processSamples:6,peakSwapBytes:0,baselineSwapouts:50,swapoutDelta:0,peakGpuProcessBytes:2*G,devicePeakBytes:2*G,minHostAvailableBytes:3*G,hostReserveBytes:G,minGpuFreeBytes:4*G,gpuReserveBytes:256*2**20,
   ...(kind==='success'?{breach:null,residency:'gpu-reported-full',strictCudaEvidence:{state:'verified'}}:{residency:null,killRequested:true,killAccepted:true,breach:{phase:'loading',code:kind==='swap'?'host_swap_pressure':'telemetry_unavailable'},swapoutDelta:kind==='swap'?123:0,telemetryDiagnostics:{lastFailedSample:{phase:'loading',sampleElapsedMs:2000,sampleDeadlineMs:1400,pendingSources:['linux-host-memory']}}})};
  const row={id,at,kind:'plan',payload:{kind:'scheduled-result',automationIdentity:key,artifactId:'sha256:'+sha,benchmarkMode:config.benchmarkMode,hardware:profile,completed:kind==='success',stage:kind==='success'?'quick':'load',reportIds:kind==='success'?['performance','agent']:[],engineEvidence:kind==='success'?{version:profile.runtimes[runtime].version,variantLabel:config.binary}:null,memorySafety}};
  Object.assign(row.payload,extra);rows[key]=[row];return row;
 };
 const store={listScheduledAutomation:key=>rows[key]??[],get:id=>Object.values(rows).flat().find(r=>r.id===id)};
 const read=(overrides={})=>hostLoadEvidence({state,store,hardware:profile,runtime,scope:localScope,settings:config,scopeFor,now,...overrides});
 return {add,read,store,scope:localScope};
}
const c=(id,bytes,sha,other={})=>({id,bytes,eligible:true,variant:{baseModel:'fixture/'+sha},selection:{artifactIdentity:'sha256:'+sha.repeat(64)},...other});
test('simulated matched archive: repeat host pressure prefers promising near-envelope models over huge and tiny, without admission override',()=>{
 const f=fixture();f.add('a',3.5*G,'base','success');f.add('a',3.5*G,'q8','success');f.add('b',5.5*G,'base','timeout');f.add('b',5.5*G,'q8','timeout');f.add('b',5.5*G,'batch','swap');
 const e=f.read();assert.equal(e.observations.length,5);assert.deepEqual(e.counts,{guardedSuccess:2,telemetryDeadline:2,confirmedGlobalSwap:1,corroboratedArtifacts:1,corroboratedConfigurations:3});assert.equal(e.successfulMaxBytes,3.5*G);assert.equal(e.repeatedPressureMinBytes,5.5*G);assert.equal(e.exploration,false);
 const large=c('large-strong',5.7*G,'c'),tiny=c('tiny',.7*G,'d'),mid=c('mid-strong',3.6*G,'e'),blocked=c('blocked',12*G,'f',{eligible:false}),repeat=c('repeat',5.5*G,'b'),alternate=c('alternate quant',3.8*G,'g',{variant:{baseModel:'fixture/b'}});
 const ranked=applyHostLoadRanking([large,tiny,mid,alternate,repeat,blocked],e,settings.fitPolicy);
 assert.equal(ranked[0],mid);assert.equal(ranked[1],alternate);assert.equal(ranked.at(-2),repeat);assert.equal(blocked.eligible,false);
 assert.equal(large.eligible,true);assert.equal(e.admissionOverride,false);assert.equal(preserveHostLoadOrder([repeat,large,mid,tiny,alternate,blocked])[0],mid);
});
test('maximum exploration lane remains available and never alters acquired progress; safe mode prefers observed envelope',()=>{
 const f=fixture();f.add('a',3.5*G,'base','success');f.add('a',3.5*G,'q8','success');f.add('b',5.5*G,'base','timeout');f.add('b',5.5*G,'q8','timeout');f.add('b',5.5*G,'batch','swap');f.add('b',5.5*G,'flash','swap');f.add('a',3.5*G,'flash','success');
 const e=f.read();assert.equal(e.exploration,true);
 const owned=c('owned',5.8*G,'h',{acquired:{owned:true}}),large=c('large',5.7*G,'c'),mid=c('mid',3.6*G,'e');
 assert.deepEqual(applyHostLoadRanking([owned,large,mid],e,'maximum-capacity').map(x=>x.id),['owned','large','mid']);
 assert.deepEqual(applyHostLoadRanking([owned,large,mid],e,'safe-fit').map(x=>x.id),['owned','mid','large']);
});
test('ignore wrong hardware, binary, context scope, own swap, unconfirmed cleanup, non-host timeout, and stale evidence',()=>{
 const f=fixture();f.add('a',3.5*G,'base','success');f.add('b',5.5*G,'base','timeout');
 const b=f.add('b',5.5*G,'q8','timeout');b.payload.memorySafety.telemetryDiagnostics.lastFailedSample.pendingSources=['nvidia-global-memory'];
 assert.equal(f.read().status,'telemetry-deadlines-diagnostic-only');
 b.payload.memorySafety.telemetryDiagnostics.lastFailedSample.pendingSources=['linux-host-memory'];
 assert.equal(f.read().status,'telemetry-deadlines-diagnostic-only');
 const swap=f.add('b',5.5*G,'batch','swap');assert.equal(f.read().status,'matched-guarded-operating-envelope');
 swap.payload.memorySafety.baselineSwapouts=null;assert.equal(f.read().status,'telemetry-deadlines-diagnostic-only');swap.payload.memorySafety.baselineSwapouts=50;
 assert.equal(f.read({settings:{...settings,binary:'different-binary'}}).observations.length,0);
 assert.equal(f.read({scope:'other-context'}).observations.length,0);
 assert.equal(f.read({now:now+31*86400000}).observations.length,0);
 swap.payload.memorySafety.cleanup.confirmed=false;
 b.payload.hardware={...hardware,changed:true};assert.equal(f.read().status,'telemetry-deadlines-diagnostic-only');b.payload.hardware=hardware;
 b.payload.memorySafety.peakSwapBytes=1;assert.equal(f.read().status,'telemetry-deadlines-diagnostic-only');b.payload.memorySafety.peakSwapBytes=0;
 b.payload.memorySafety.cleanup.confirmed=false;assert.equal(f.read().status,'telemetry-deadlines-diagnostic-only');
});

test('deadline-only evidence never changes exact/family/size ranking even with unproven counters or swap on unrelated artifact',()=>{
 const f=fixture();f.add('a',3.5*G,'base','success');
 const t=f.add('b',5.5*G,'base','timeout');t.payload.memorySafety.swapoutDelta=9024; // timeout, not a confirmed guard swap breach
 f.add('b',5.5*G,'q8','timeout');f.add('b',5.5*G,'batch','timeout');
 let e=f.read();assert.equal(e.status,'telemetry-deadlines-diagnostic-only');assert.equal(e.counts.confirmedGlobalSwap,0);assert.equal(e.repeatedPressureMinBytes,null);
 const candidates=[c('strong-large',5.8*G,'c'),c('same-family',5.6*G,'b'),c('mid',3.6*G,'e')];
 assert.deepEqual(applyHostLoadRanking(candidates,e,'maximum-capacity'),candidates);assert.ok(candidates.every(x=>!x.selection.hostLoad));
 f.add('d',5.8*G,'base','swap');e=f.read();assert.equal(e.counts.confirmedGlobalSwap,1);assert.equal(e.counts.corroboratedArtifacts,0);
 assert.deepEqual(applyHostLoadRanking(candidates,e,'safe-fit'),candidates);
 f.add('b',5.5*G,'flash','swap');e=f.read();assert.equal(e.status,'matched-guarded-operating-envelope');assert.equal(e.evidenceQuality,'weak-local-corroboration-not-causal-memory-proof');assert.deepEqual(e.corroboratedArtifacts.map(x=>[x.confirmedGlobalSwapConfigurations,x.telemetryDeadlineConfigurations]),[[1,3]]);
 assert.equal(applyHostLoadRanking(candidates,e,'maximum-capacity')[0].id,'mid');
});

test('two distinct confirmed post-stable pre-residency global swap breaches inform weak cross-artifact ranking, not a permanent ban',()=>{
 const f=fixture(),stabilization={status:'stable',samples:12,stableWindowMs:10000,swapCounterChanges:0,minHostAvailableBytes:5_740_000_000,minGpuFreeBytes:8_164_000_000};
 const a=f.add('a',6.2*G,'base','swap',{stabilization}),b=f.add('b',6.1*G,'base','swap',{stabilization});
 Object.assign(a.payload.memorySafety,{peakRssBytes:2_841_300_992,peakGpuProcessBytes:94_371_840,minHostAvailableBytes:5_492_326_400,swapoutDelta:54,processSamples:27});
 Object.assign(b.payload.memorySafety,{peakRssBytes:2_852_065_280,peakGpuProcessBytes:94_371_840,minHostAvailableBytes:5_482_819_584,swapoutDelta:38,processSamples:28});
 const e=f.read();
 assert.equal(e.status,'matched-distinct-artifact-loading-risk');assert.equal(e.crossArtifactPressure.distinctArtifacts,2);
 assert.equal(e.crossArtifactPressure.permanentExclusion,false);assert.equal(e.crossArtifactPressure.admissionOverride,false);
 assert.equal(e.crossArtifactPressure.observations.find(x=>x.globalSwapoutDeltaPages===54).peakHostRssBytes,2_841_300_992);
 const big=c('big',6.3*G,'c'),moderate=c('moderate',4.3*G,'d'),owned=c('owned',6.3*G,'e',{acquired:{owned:true}});
 const ranked=applyHostLoadRanking([owned,big,moderate],e,'maximum-capacity');
 assert.deepEqual(ranked.map(x=>x.id),['owned','moderate','big']);assert.ok(ranked.every(x=>x.eligible));
 b.payload.stabilization={...stabilization,swapCounterChanges:1};
 assert.equal(f.read().crossArtifactPressure,null);
 b.payload.stabilization=stabilization;b.payload.memorySafety.peakSwapBytes=1;
 assert.equal(f.read().crossArtifactPressure,null);
});

test('recent adaptive risk requires independent exact archive, matched safety scope, own swap zero and bounded 24h age',()=>{
 const profile={...hardware,architecture:'x64',cpu:{model:'fixture'},memory:{totalBytes:8*G,availableBytes:5.94e9,unified:false},gpus:[{name:'fixture RTX',vendor:'nvidia',totalBytes:8*G}]};
 const config={...settings,contextTokens:4096},f=fixture({hardware:profile,settings:config});
 const stable={status:'stable',samples:12,stableWindowMs:10000,swapCounterChanges:0,minHostAvailableBytes:5_740_000_000,minGpuFreeBytes:8_164_000_000};
 const q=f.add('a',6.254e9,'base','swap',{stabilization:stable}),m=f.add('b',6.059e9,'base','swap',{stabilization:stable});
 for(const [row,pages] of [[q,54],[m,38]])Object.assign(row.payload.memorySafety,{peakRssBytes:2_841_300_992,peakGpuProcessBytes:94_371_840,minHostAvailableBytes:5_492_326_400,swapoutDelta:pages,processSamples:27});
 const evidence=f.read(),risk=evidence.adaptiveContentionRisk;
 const args={store:f.store,hardware:profile,runtime,binary:config.binary,benchmarkMode:'agent',fitPolicy:config.fitPolicy,contextTokens:4096,maxMemoryBytes:8*G,scope:f.scope,now};
 assert.ok(risk);assert.equal(risk.causation,'unattributed-global-host-swap');assert.equal(Date.parse(risk.expiresAt),now+CONTENTION_MAX_AGE_MS);
 const verified=verifyAdaptiveContentionRisk(risk,args);assert.equal(verified.verified,true);assert.equal(verified.minimumWeightFraction,.50);assert.equal(verified.minimumStableWindowMs,30000);
 for(const changes of [{now:now+CONTENTION_MAX_AGE_MS},{binary:'other'},{contextTokens:8192},{maxMemoryBytes:7*G},{scope:'other-scope'},{hardware:{...profile,memory:{...profile.memory,totalBytes:32*G}}}]){
  assert.equal(verifyAdaptiveContentionRisk(risk,{...args,...changes}).verified,false);
 }
 assert.equal(verifyAdaptiveContentionRisk({...risk,observations:[risk.observations[0],risk.observations[0]]},args).verified,false);
 assert.equal(verifyAdaptiveContentionRisk({...risk,observations:[{...risk.observations[0],configuration:{launchConfig:{gpuLayers:0}}},risk.observations[1]]},args).verified,false);
 m.payload.memorySafety.peakSwapBytes=1;assert.equal(verifyAdaptiveContentionRisk(risk,args).verified,false);m.payload.memorySafety.peakSwapBytes=0;
 m.payload.stabilization={...stable,swapCounterChanges:1};assert.equal(verifyAdaptiveContentionRisk(risk,args).verified,false);m.payload.stabilization=stable;
 assert.equal(f.read({now:now+CONTENTION_MAX_AGE_MS+1}).adaptiveContentionRisk,null);
});
