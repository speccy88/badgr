import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {planAdaptiveContext,CONTEXT_LADDER} from '../../src/enhanced/adaptive-context.js';
import {planLongContextStudy,LONG_CONTEXT_PROTOCOL} from '../../src/enhanced/long-context.js';
import {stableHash} from '../../src/enhanced/store.js';
import {contextStudyFixture} from './helpers/context-study-fixture.js';
const G=2**30,runtime='llama.cpp-cuda',scope={artifactSha256:'a'.repeat(64),workloadScope:'b'.repeat(64),studyGroupIdentity:'c'.repeat(64)};
const model={format:'gguf',complete:true,weightBytes:1*G,shape:{architecture:'llama',layers:24,hiddenSize:2048,attentionHeads:16,kvHeads:4,keyHeadDim:128,valueHeadDim:128,contextLength:1048576,vocabSize:32768,metadataComplete:true,metadataSource:'gguf-header'}};
const hardware={platform:'linux',architecture:'x64',memory:{totalBytes:16*G,availableBytes:12*G,unified:false},gpus:[{vendor:'nvidia',totalBytes:8*G,freeBytes:7.75*G,unified:false}],runtimes:{[runtime]:{available:true,version:'test-fixture'}}};
const base={model,hardware,runtime,scope,settings:{minContextTokens:2048,maxContextTokens:1048576,maxMemoryBytes:8*G}};
function row(contextTokens,{correct=true,latency=1000}={}){
 const contextStudy={protocol:LONG_CONTEXT_PROTOCOL,targetContextTokens:contextTokens,promptTargetFraction:.7,cases:2,seed:42},plan=planLongContextStudy(contextStudy,contextTokens),studyIdentity=stableHash({contextTokens});
 return {sha256:scope.artifactSha256,workloadScope:scope.workloadScope,status:'completed',studyMatched:true,studyIdentity,
 configuration:{studyKind:'context',studyIdentity,studyGroupIdentity:scope.studyGroupIdentity,workload:'long-context-retrieval-v1',contextTokens,contextStudy},
 memorySafety:{kind:runtime,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,processSamples:3,devicePeakBytes:G,ceilingBytes:8*G,hostReserveBytes:G,minHostAvailableBytes:4*G,gpuReserveBytes:1,minGpuFreeBytes:G,residency:'gpu-reported-full',strictCudaEvidence:{state:'verified'},peakGpuProcessBytes:G},
 studyReport:contextStudyFixture(contextStudy,{correct,latency})};
}
test('ladder exposes 512 to 1Mi, stops actual protocol at 131072 without invented observations',()=>{
 assert.equal(CONTEXT_LADDER[0],512);assert.equal(CONTEXT_LADDER.at(-1),1048576);
 const p=planAdaptiveContext(base);assert.equal(p.next.contextTokens,2048);assert.equal(p.next.executionAuthorized,false);
 assert.equal(p.highestObservedAcceptedContext,null);assert.equal(p.highestPracticalContext,null);
 assert.equal(p.rows.at(-1).protocol,'not-yet-supported');assert.equal(p.rows.at(-1).advertised.state,'yes');assert.equal(p.rows.at(-1).accepted.state,'unknown');
});
test('measured exact contexts advance one band; actual prompt count is not configured capacity',()=>{
 const p=planAdaptiveContext({...base,prior:[row(2048)]});
 assert.equal(p.next.contextTokens,4096);assert.equal(p.highestObservedAcceptedContext,2048);
 assert.equal(p.highestObservedFitContext,2048);assert.equal(p.highestUsefulMeasuredPromptTokens,Math.floor(2048*.7));assert.equal(p.highestPracticalContext,2048);
});
test('host breach, ambiguous history, and token mismatch stop without claiming observed fit',()=>{
 const r=row(2048);r.memorySafety.breach={code:'host_swap_pressure'};
 const q=planAdaptiveContext({...base,prior:[r]});assert.equal(q.next,null);assert.equal(q.rows[0].stable.state,'no');assert.equal(q.highestObservedFitContext,null);
 const m=row(2048);m.studyReport.results[0].usage.promptTokens--;const p=planAdaptiveContext({...base,prior:[m]});assert.equal(p.next,null);assert.equal(p.highestUsefulMeasuredPromptTokens,null);
 const dup=planAdaptiveContext({...base,prior:[row(2048),row(2048)]});assert.equal(dup.next,null);assert.equal(dup.stopReason,'duplicate-exact-context-history');
});
test('quality failure and slow measured run do not advance',()=>{
 for(const r of [row(2048,{correct:false}),row(2048,{latency:130000})]){
  const p=planAdaptiveContext({...base,prior:[r]});assert.equal(p.next,null);assert.equal(p.highestPracticalContext,null);assert.equal(p.highestObservedAcceptedContext,2048);
 }
});
test('unknown header, unmatching scope, cap/time limits',()=>{
 const p=planAdaptiveContext({...base,model:{...model,shape:{...model.shape,metadataComplete:false}}});assert.equal(p.next,null);assert.equal(p.highestObservedAcceptedContext,null);
 const r=row(2048);r.sha256='d'.repeat(64);const q=planAdaptiveContext({...base,prior:[r]});assert.equal(q.ignoredNonmatchingRows,1);assert.equal(q.next.contextTokens,2048);
 assert.equal(planAdaptiveContext({...base,settings:{...base.settings,maxTrials:1},prior:[row(2048)]}).stopReason,'trial-budget-exhausted');
 assert.equal(planAdaptiveContext({...base,settings:{...base.settings,remainingMs:300000}}).stopReason,'insufficient-time-with-cleanup');
 const cap=planAdaptiveContext({...base,settings:{...base.settings,maxMemoryBytes:1}});assert.equal(cap.next,null);
});
test('unverified aggregate or short study cannot substitute exact case evidence',()=>{
 const r=row(2048);r.studyReport.results.pop();const p=planAdaptiveContext({...base,prior:[r]});assert.equal(p.highestObservedAcceptedContext,null);assert.equal(p.next,null);
 const altered=row(2048);altered.configuration.contextStudy.cases=3;assert.equal(planAdaptiveContext({...base,prior:[altered]}).next,null);
});

test('actual CLI requires dry-run and returns next advisory without archive creation',async()=>{
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {spawnSync}=await import('node:child_process');
 const dir=mkdtempSync(join(tmpdir(),'badgr-context-review-')),config=join(dir,'input.json');
 try{
  writeFileSync(config,JSON.stringify(base));
  const cli=new URL('../../bin/badgr-local.js',import.meta.url);
  const run=(args)=>spawnSync(process.execPath,[fileURLToPath(cli),'enhance','context-capacity-plan','--config',config,...args],{encoding:'utf8',timeout:10000});
  const ok=run(['--dry-run']);assert.equal(ok.status,0,ok.stderr);
  const p=JSON.parse(ok.stdout);assert.equal(p.next.contextTokens,2048);assert.equal(p.executionAuthorized,false);
  const partial=row(2048);partial.status='failed';partial.studyMatched=false;partial.studyReport.completed=false;partial.studyReport.status='partial';partial.studyReport.contextEvidence.verified=false;partial.studyReport.results=partial.studyReport.results.slice(0,12);
  writeFileSync(config,JSON.stringify({...base,prior:[partial]}));const observed=run(['--dry-run']);assert.equal(observed.status,0,observed.stderr);const diagnostic=JSON.parse(observed.stdout);assert.equal(diagnostic.rows[0].partialObservation.measured,12);assert.equal(diagnostic.rows[0].partialObservation.authenticatedHistory,false);assert.equal(diagnostic.next,null);
  assert.notEqual(run([]).status,0);assert.notEqual(run(['--dry-run','--execute']).status,0);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('clean lifecycle alone does not establish stable, accepted, or fit context',()=>{
 const failed=row(2048);failed.status='failed';delete failed.studyReport;
 const unmatched=row(2048);unmatched.studyMatched=false;
 const incomplete=row(2048);incomplete.studyReport.results[0].contextEvidence.verified=false;
 for(const r of [failed,unmatched,incomplete]){
   const p=planAdaptiveContext({...base,prior:[r]}),b=p.rows.find(x=>x.contextTokens===2048);
   assert.equal(b.guardClean.state,'yes');assert.equal(b.stable.state,'unknown');assert.equal(b.accepted.state,'unknown');assert.equal(b.fits.state,'unknown');
   assert.equal(p.highestGuardedStableContext,null);assert.equal(p.next,null);
 }
 const complete=planAdaptiveContext({...base,prior:[row(2048)]});assert.equal(complete.highestGuardedStableContext,2048);
 const breached=row(2048);breached.memorySafety.breach={code:'host_swap_pressure'};
 const b=planAdaptiveContext({...base,prior:[breached]}).rows[0];assert.equal(b.stable.state,'no');assert.equal(b.guardClean.state,'no');
});

test('read-only partial context observation cannot advance or prove useful/stable context',()=>{
 const r=row(2048);r.status='failed';r.studyMatched=false;r.studyReport.completed=false;r.studyReport.status='partial';r.studyReport.contextEvidence.verified=false;r.studyReport.results=r.studyReport.results.slice(0,12);
 const p=planAdaptiveContext({...base,prior:[r]});const b=p.rows.find(x=>x.contextTokens===2048);assert.equal(b.partialObservation.measured,12);assert.equal(b.partialObservation.planned,36);assert.equal(b.partialObservation.rankEligible,false);assert.equal(b.partialObservation.validatedThreshold,null);assert.equal(b.accepted.state,'unknown');assert.equal(b.stable.state,'unknown');assert.equal(p.highestUsefulMeasuredPromptTokens,null);assert.equal(p.next,null);
 const bad=structuredClone(r);bad.memorySafety.cleanup.confirmed=false;assert.equal(planAdaptiveContext({...base,prior:[bad]}).rows.find(x=>x.contextTokens===2048).partialObservation,undefined);
});
