import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {optimizationScope,inspectOptimizationPlan,optimizationResearchCatalog} from '../../src/enhanced/engine-optimization-evidence.js';
import {candidateIdentity, planEngineResearch, enginePareto, engineRegressions, previewEngineResearchSchedule,nativeEngineConfigurationPreview} from '../../src/enhanced/multi-engine-research.js';
const G=2**30,H=x=>x.repeat(64),NOW=Date.parse('2026-12-24T22:00:00Z');
const hardware={digest:H('1'),placement:'cuda',availableHostBytes:6*G,availableDeviceBytes:Math.floor(7.8*G),availableDiskBytes:20*G,hostReserveBytes:2*G,deviceReserveBytes:768*2**20,observedAt:NOW,cleanup:'verified-idle'};
const caps=values=>({state:'verified',values,evidence:['installed-help']});
const record=(engineId='llama.cpp',version='v1',sha='2')=>({engineId,adapterKind:'managed',availability:'probe-verified',identity:{version,executableDigest:H(sha),probeDigest:H('3')},capabilities:{formats:caps(['gguf']),backends:caps(['cuda']),optimizations:caps(['contextTokens','gpuLayers','flashAttention','cacheTypeK','cacheTypeV','batchSize','microbatchSize','ngram-cache-static','ngram-cache-dynamic'])},admission:{state:'unverified',reason:'metadata-only'}});
const model=(r=record(),n='4',config={},stage='screening',screeningIdentity=null,h=hardware)=>{const c={engineId:r.engineId,backend:'cuda',artifact:{sha256:H(n),revision:'a'.repeat(40),format:'gguf',quantization:'Q4_K_M',weightBytes:2*G,metadataDigest:H('5')},configuration:{parameters:{contextTokens:4096,gpuLayers:10000,...config},optimizations:[],baseline:Object.keys(config).length===0},workload:{kind:'quality',stage,protocol:stage==='screening'?'screen-v1':'promotion-v1',fixtureDigest:stage==='screening'?H('6'):H('7'),seed:42,repetitions:3,maxOutputTokens:256,comparisonMode:'controlled',cacheState:'cold',warmupTrials:0,warmupFixtureDigest:null,runnerSourceDigest:H('b'),...(stage==='promotion'?{screeningIdentity}:{})}};const id=candidateIdentity(c,r,h);c.compatibility={state:'verified',identityDigest:id.key,fit:{state:'fit',requiredMemoryBytes:3*G,placement:'cuda'},ownedLocal:true,watchdog:'verified',evidenceDigest:H('8'),observedAt:NOW,estimatedRuntimeMs:60000,optimizationEvidence:Object.hasOwn(config,'flashAttention')?[{id:'flash-attention',state:'configurable',scopeDigest:optimizationScope(c,r,h),values:[{flashAttention:config.flashAttention}],proofDigest:H('a'),observedAt:NOW}]:[]};return c;};
const run=(candidates,history=[],settings={},inventory=[record()],h=hardware)=>planEngineResearch({inventory,hardware:h,candidates,history,settings:{enabled:true,...settings},now:NOW});
const outcome=(c,r=record(),status='completed',metrics={correct:7,measured:9,expected:9,tokensPerSecond:20,ttftMs:100,peakMemoryBytes:3*G,elapsedMs:30000})=>{const i=candidateIdentity(c,r,hardware);return {key:i.key,experimentKey:i.experimentKey,comparisonKey:i.comparisonKey,controlKey:i.controlKey,stage:i.stage,workloadKind:i.workloadKind,baseline:i.baseline,engineId:r.engineId,status,observedAt:NOW-1000,archive:{id:'fixture-'+i.key,digest:H('9'),guardDigest:H('a'),cleanup:status==='completed'?'confirmed':status==='deferred'?'no-child':'unknown',comparable:status==='completed'},metrics:status==='completed'?metrics:null,...(status==='deferred'?{runtimeStarted:false,retryAt:NOW-100,priorEvidenceDigest:H('0')}:{})};};
test('default off, unknown health/cleanup, disk reserve, missing telemetry and malformed archive safely no-op',()=>{
 assert.equal(planEngineResearch({inventory:[record()],hardware,candidates:[model()]}).reason,'opt-in-disabled');
 for(const h of [{...hardware,cleanup:'unknown'},{...hardware,observedAt:NOW-31000},{...hardware,availableDiskBytes:G},{...hardware,availableHostBytes:G},{...hardware,availableDeviceBytes:null}]){const p=run([model()],[],{},[record()],h);assert.equal(p.selected.length,0);assert.equal(p.launchAuthorized,false);}
 assert.equal(run([model()],[{}]).reason,'archive-evidence-unverified');
});
test('strict exact identity changes across hardware, version, quant, artifact, config, workload not names',()=>{
 const r=record(),c=model(),key=candidateIdentity(c,r,hardware).key;
 for(const [x,rr,hh] of [[model(r,'a'),r,hardware],[{...c,artifact:{...c.artifact,quantization:'Q8_0'}},r,hardware],[c,{...r,identity:{...r.identity,version:'v2'}},hardware],[c,r,{...hardware,digest:H('0')}],[model(r,'4',{flashAttention:'on'}),r,hardware],[{...c,workload:{...c.workload,seed:43}},r,hardware]])assert.notEqual(candidateIdentity(x,rr,hh).key,key);
});
test('unknown engine, attached, blocked, unadvertised knob, bad fit or missing ownership never substitute fallback',()=>{
 const c=model(),r=record();
 const variants=[{...r,adapterKind:'attached'},{...r,availability:'installation-hint'},{...r,admission:{state:'blocked'}},{...r,capabilities:{...r.capabilities,backends:caps(['metal'])}},{...r,capabilities:{...r.capabilities,formats:{state:'unknown',values:[],evidence:[]}}}];
 for(const rr of variants){const p=run([c],[],{},[rr]);assert.equal(p.selected.length,0);assert.equal(p.launchAuthorized,false);}
 for(const compatibility of [{...c.compatibility,ownedLocal:false},{...c.compatibility,watchdog:'unknown'},{...c.compatibility,fit:{state:'fit',requiredMemoryBytes:9*G,placement:'cuda'}},{...c.compatibility,identityDigest:H('0')},{...c.compatibility,fit:{state:'unknown',requiredMemoryBytes:3*G,placement:'cuda'}}])assert.equal(run([{...c,compatibility}]).selected.length,0);
 const p=run([c],[],{maxMemoryBytes:2.5*G});assert.equal(p.selected.length,0);assert.match(p.decisions[0].reason,/ceiling/);
});
test('duplicate completed versus invalid/failed/incomplete and exact prelaunch deferral semantics',()=>{
 const c=model(),d=outcome(c);
 assert.equal(run([c],[d]).decisions[0].status,'already-measured');
 for(const s of ['failed','invalid','interrupted','active']){const p=run([c],[outcome(c,record(),s)]);assert.equal(p.selected.length,0);assert.notEqual(p.decisions[0].status,'already-measured');}
 assert.equal(run([c,c]).decisions[1].status,'duplicate');
 assert.equal(run([c],[d,d]).decisions[0].reason,'ambiguous-archive-identity');
 const old=outcome(c,record(),'deferred');assert.equal(run([c],[old]).selected.length,1);
 assert.equal(run([c],[{...old,priorEvidenceDigest:c.compatibility.evidenceDigest}]).selected.length,0);
 assert.equal(run([c],[{...old,archive:{...old.archive,cleanup:'unknown'}}]).reason,'archive-evidence-unverified');
});
test('screen before promotion and exact baseline before optimization; quality floor and old failed do not promote',()=>{
 const r=record(),base=model(),id=candidateIdentity(base,r,hardware).key,promote=model(r,'4',{},'promotion',id),opt=model(r,'4',{flashAttention:'on'});
 assert.equal(run([promote,opt]).selected.length,0);
 const h=outcome(base);const p=run([promote,opt],[h],{maxCandidates:2});assert.equal(p.selected.length,2);assert.ok(p.selected.some(x=>x.reason==='guarded-screen-promotion'));assert.ok(p.selected.some(x=>x.reason==='bounded-baseline-controlled-optimization'));
 const poor={...h,metrics:{...h.metrics,correct:1}};assert.equal(run([promote],[poor]).decisions[0].reason,'screening-below-promotion-threshold');
 const other=model(r,'b',{},'promotion',id);assert.equal(run([other],[h]).decisions[0].reason,'exact-screening-proof-required');
});
test('explore distinct engine baselines and bounded total runtime, deterministic order no publisher score inference',()=>{
 const a=record(),b=record('alternative','v2','b'),x=model(a,'4'),y=model(a,'5'),z=model(b,'6'),p=run([x,y,z],[],{maxCandidates:2,maxRuntimeMs:120000,maxJobMs:60000,explorationFraction:1},[a,b]);
 assert.equal(p.selected.length,2);assert.equal(new Set(p.selected.map(r=>r.engine.engineId)).size,2);assert.equal(p.estimatedRuntimeMs,120000);
 assert.deepEqual(p.selected,run([z,y,x],[],{maxCandidates:2,maxRuntimeMs:120000,maxJobMs:60000,explorationFraction:1},[a,b]).selected);
 assert.equal(run([x,y,z],[],{maxCandidates:3,maxRuntimeMs:60000,maxJobMs:60000},[a,b]).selected.length,1);
});
test('SSD optimization only exact typed cache identity and hard disk budget; no arbitrary args/spill',()=>{
 const r=record(),base=model(),c=model(r,'4',{flashAttention:'on'});c.configuration.optimizations=['ngram-cache-static'];c.configuration.storage={mode:'ngram-cache-static',maxBytes:G,initialCacheSha256:H('9')};c.compatibility.identityDigest=candidateIdentity(c,r,hardware).key;c.compatibility.optimizationEvidence.push({id:'ngram-cache-static',state:'configurable',scopeDigest:optimizationScope(c,r,hardware),values:[{storage:c.configuration.storage}],proofDigest:H('a'),observedAt:NOW});
 assert.equal(run([c],[outcome(base)]).selected.length,1);
 assert.equal(run([c],[outcome(base)],{},[r],{...hardware,availableDiskBytes:2.5*G}).selected.length,0);
 const bad={...c,configuration:{...c.configuration,storage:{...c.configuration.storage,initialCacheSha256:null}}};assert.equal(run([bad]).decisions[0].status,'invalid');
 const raw={...base,configuration:{...base.configuration,parameters:{...base.configuration.parameters,args:'--unsafe'}}};assert.equal(run([raw]).decisions[0].status,'invalid');
});
test('Pareto and matched regression only complete comparable exact cohort; no guessed score or significance',()=>{
 const a=model(),b=model(record(),'4',{flashAttention:'on'}),c=model(record(),'5'),x=outcome(a),y=outcome(b,record(),'completed',{...x.metrics,tokensPerSecond:25,ttftMs:80}),z=outcome(c);
 const front=enginePareto([x,y,z]);assert.equal(front.length,2);assert.equal(front.find(r=>r.comparisonKey===x.comparisonKey).frontier[0].key,y.key);
 const regress=engineRegressions([x,y,z]);assert.equal(regress[0].status,'matched-observed-delta');assert.equal(regress[0].tokensPerSecondRatio,1.25);assert.equal(regress[0].statisticalSignificance,'not-established');
 assert.equal(engineRegressions([y])[0].status,'unmatched-or-ambiguous-control');
 assert.equal(enginePareto([x,x,y])[0].observations,1);
 const mismatch={...y,metrics:{...y.metrics,measured:8,expected:8}};assert.equal(enginePareto([x,mismatch])[0].frontier.length,0);
});
test('existing scheduler integration is read-only review-only preview with default-off and no execution',async()=>{
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-engine-preview-'));try{
 const input={inventory:[record()],hardware,candidates:[model()],settings:{enabled:true},now:NOW};
 const p=await previewEngineResearchSchedule({input,home});assert.equal(p.schedulerPreview.dryRun,true);assert.equal(p.schedulerPreview.executed,0);assert.equal(p.schedulerPreview.decisions[0].action,'skip');assert.equal(p.schedulerPreview.decisions[0].reason,'review');assert.equal(p.launchAuthorized,false);assert.deepEqual(await fs.readdir(home),[]);
 assert.equal((await previewEngineResearchSchedule({input:{...input,settings:{}},home})).schedulerPreview,null);
 assert.deepEqual(nativeEngineConfigurationPreview({record:record('unmanaged')}).configurations,[]);
 }finally{await fs.rm(home,{recursive:true,force:true})}
});
test('typed optimization evidence exact model/hardware/engine scope and values; advertised support alone never varies',()=>{
 const r=record(),base=model(),c=model(r,'4',{flashAttention:'on'});
 assert.equal(inspectOptimizationPlan({candidate:c,engine:r,hardware,evidence:c.compatibility.optimizationEvidence,now:NOW}).allowed,true);
 for(const state of ['supported','default','unknown','unsupported']){const x=structuredClone(c);x.compatibility.optimizationEvidence[0].state=state;assert.equal(run([x],[outcome(base)]).selected.length,0);}
 for(const change of [x=>x.scopeDigest=H('0'),x=>x.observedAt=NOW-40000,x=>x.values=[{flashAttention:'off'}],x=>x.proofDigest=null]){const x=structuredClone(c);change(x.compatibility.optimizationEvidence[0]);assert.equal(run([x],[outcome(base)]).selected.length,0);}
 assert.equal(run([{...c,compatibility:{...c.compatibility,optimizationEvidence:[]}}],[outcome(base)]).selected.length,0);
 const q=model(r,'4',{cacheTypeV:'q8_0',flashAttention:'off'});assert.equal(inspectOptimizationPlan({candidate:q,engine:r,hardware,evidence:q.compatibility.optimizationEvidence,now:NOW}).reasons.includes('quantized-v-cache-requires-explicit-flash'),true);
 assert.equal(optimizationResearchCatalog().find(x=>x.id==='dflash').managedPreview,false);
});
test('controlled/best-achievable and cold/warm/warmup/repeat fingerprints separate; no cross-protocol pooling',()=>{
 const c=model(),r=record(),i=candidateIdentity(c,r,hardware);
 const other={...c,workload:{...c.workload,comparisonMode:'best-achievable',cacheState:'warm',warmupTrials:2,warmupFixtureDigest:H('c'),repetitions:5}};
 const j=candidateIdentity(other,r,hardware);assert.notEqual(i.key,j.key);assert.notEqual(i.comparisonKey,j.comparisonKey);
 assert.throws(()=>candidateIdentity({...c,workload:{...c.workload,warmupTrials:2}},r,hardware));
});
test('inference-only observed metrics preserve unavailable quality and never qualify quality promotion',()=>{
 const r=record(),c=model(),base={...c,workload:{...c.workload,kind:'inference'}};base.compatibility={...base.compatibility,identityDigest:candidateIdentity(base,r,hardware).key};
 const h=outcome(base,r,'completed',{correct:null,measured:3,expected:3,tokensPerSecond:42,ttftMs:80,peakMemoryBytes:3*G,elapsedMs:10000});
 const front=enginePareto([h]);assert.equal(front[0].status,'matched-performance-screen-frontier');assert.equal(front[0].frontier[0].strictRate,null);
 const bad={...h,metrics:{...h.metrics,correct:0}};assert.throws(()=>enginePareto([bad]));
 const promote={...base,workload:{...base.workload,stage:'promotion',protocol:'promotion-v1',screeningIdentity:h.key}};promote.compatibility={...base.compatibility,identityDigest:candidateIdentity(promote,r,hardware).key};
 assert.equal(run([promote],[h]).decisions[0].reason,'objective-quality-evidence-required-for-promotion');
});
