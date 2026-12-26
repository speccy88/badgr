import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contextStudyFixture,contextGuardFixture} from './helpers/context-study-fixture.js';
import {stagedQueue,queueIdentity,promotionEvidence,enqueuePromotion,protectsArtifact,nextStageCell,reserveStageCell,settleStageCell,finishPromotion,stagedEnabled} from '../../src/enhanced/staged-study.js';
const G=2**30,sha='a'.repeat(64),scope='scope',key='key',identity='exact';
const settings={stagedStudy:true,researchMode:'balanced',researchKnobs:'all',benchmarkMode:'agent',promotionMode:'heldout',promotionMinStrict:.75,promotionMinCorrectPerMinute:1,promotionCases:8,stagedStudyHours:48,stagedStudyMinutes:15,contextTokens:4096,maxContextTokens:8192,fitPolicy:'safe-fit',maxMemoryGiB:8,binary:'llama-server'};
const model={format:'gguf',complete:true,weightBytes:3*G,shape:{architecture:'llama',layers:24,hiddenSize:2048,attentionHeads:16,kvHeads:4,keyHeadDim:128,valueHeadDim:128,contextLength:8192,vocabSize:32768}};
const hardware={platform:'linux',architecture:'x64',memory:{totalBytes:16*G,availableBytes:12*G,unified:false},gpus:[{vendor:'nvidia',totalBytes:8*G,freeBytes:7.75*G,unified:false}],runtimes:{'llama.cpp-cuda':{available:true,version:'fixture'}}};
const runtime='llama.cpp-cuda';
function evidence(){
 const attempt={sha256:sha,status:'completed',workloadScope:scope,strictSuccessRate:1,correctTasksPerMinute:2,configuration:{launchConfig:{gpuLayers:10000}},heldout:{comparable:true,archiveId:'held'}};
 const payload={automationIdentity:key,artifactId:'sha256:'+sha,scheduleRunId:'run',completed:true,memorySafety:{breach:null,cleanup:{attempted:true,confirmed:true}},reportIds:['quick','held']};
 const report=(level,n)=>({kind:'agent',payload:{artifactId:payload.artifactId,scheduleRunId:'run',automationIdentity:key,kind:'run',level,summary:{measured:n,attempted:n,strictSuccessRate:1,correctTasksPerMinute:2}}});
 const store={findCompletedAutomation:()=>({id:'lifecycle',payload}),get:id=>({id,...report(id==='quick'?'quick':'standard-heldout-screening',id==='quick'?4:8)})};
 return {attempt,key,scope,settings,store,ownedVerified:true};
}
const enqueue=(q,over={})=>enqueuePromotion(q,{choices:[{...evidence(),...over}],scope,identity,settings,store:evidence().store,now:1});
const next=(q,extra={})=>nextStageCell(q,{identity,model,hardware,runtime,settings,now:2,...extra});
test('promotion requires exact quality and heldout archive, cleanup and owned artifact',()=>{
 const q=stagedQueue();assert.ok(stagedEnabled(settings));assert.equal(stagedEnabled({...settings,stagedStudy:false}),false);
 assert.ok(promotionEvidence(evidence()));
 assert.equal(promotionEvidence({...evidence(),attempt:{...evidence().attempt,strictSuccessRate:.25}}),null);
 assert.equal(promotionEvidence({...evidence(),attempt:{...evidence().attempt,heldout:{comparable:false}}}),null);
 assert.equal(enqueue(q,{ownedVerified:false}),null);assert.ok(enqueue(q));assert.ok(protectsArtifact(q,sha));assert.equal(enqueue(q),null);
});
test('exact runtime identity and lifetime bound queue; unknown pending cleanup blocks release',()=>{
 const q=stagedQueue();enqueue(q);const cell=next(q);assert.ok(cell);reserveStageCell(q,cell,'study-key');
 settleStageCell(q,{status:'failed',cleanupVerified:false,now:3});assert.equal(q.active.stage,'blocked-cleanup');assert.ok(protectsArtifact(q,sha));assert.equal(next(q),null);
 const r=stagedQueue();enqueue(r);assert.equal(next(r,{identity:'different'}),null);assert.equal(r.history.at(-1).reason,'runtime-or-policy-changed');assert.ok(!protectsArtifact(r,sha));
 assert.notEqual(queueIdentity({scope,runtime,binary:'a',version:'v',settings}),queueIdentity({scope,runtime,binary:'b',version:'v',settings}));
 const t=stagedQueue();enqueue(t);assert.equal(next(t,{now:t.active.expiresAt+1}),null);assert.equal(t.history.at(-1).reason,'study-budget-exhausted');
});
test('context to predicted Taguchi only with verified evidence; context and sampling separate',()=>{
 const q=stagedQueue();enqueue(q);
 for(let i=0;i<2;i++){const cell=next(q);assert.equal(cell.studyKind,'context');reserveStageCell(q,cell,'context-'+i);
  settleStageCell(q,{status:'completed',cleanupVerified:true,lifecycleId:'life'+i,metrics:{studyMatched:true,matched:true,repetitions:1,memorySafety:contextGuardFixture(runtime),studyReport:contextStudyFixture(cell.contextStudy)}});}
 let cell=next(q);assert.equal(cell.studyKind,'sampling');assert.equal(cell.contextTokens,8192);assert.equal(q.active.contextRecommendation.reliablePromptTokens,Math.floor(8192*.7));
 for(let i=0;i<10;i++){
  assert.ok(cell);reserveStageCell(q,cell,'sampling-'+i);settleStageCell(q,{status:'completed',cleanupVerified:true,lifecycleId:'s'+i,metrics:{studyMatched:true,matched:true,repetitions:2,strictSuccessRate:.75,correctTasksPerMinute:2,studyReport:{summary:{measured:8,attempted:8,wilson95:{lower:.3,upper:.9}}}}});cell=next(q);
 }
 assert.equal(cell,null);assert.equal(q.active,null);assert.equal(q.history.at(-1).reason,'completed-paired-confirmation');assert.equal(q.history.at(-1).samplingRecommendation.confirmation.length,1);
});
test('unsupported or partial context is terminal without sampling or fabricated threshold',()=>{
 const q=stagedQueue();enqueue(q);reserveStageCell(q,next(q),'unsupported');settleStageCell(q,{status:'failed',cleanupVerified:true,reason:'unsupported-tokenizer'});assert.equal(q.active,null);assert.equal(q.history.at(-1).reason,'unsupported-tokenizer');assert.equal(q.history.at(-1).samplingRecommendation,undefined);
});
