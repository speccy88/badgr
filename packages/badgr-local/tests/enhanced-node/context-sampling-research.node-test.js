import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planContextSampling,normalizeSampling,samplingRequest,taguchiSummary,contextCapacity} from '../../src/enhanced/context-sampling-research.js';
const GIB=2**30,h={platform:'linux',architecture:'x64',memory:{totalBytes:16*GIB,availableBytes:12*GIB,unified:false},gpus:[{vendor:'nvidia',totalBytes:8*GIB,freeBytes:7.75*GIB,unified:false}],runtimes:{'llama.cpp-cuda':{available:true,version:'fixture'}}};
const model={format:'gguf',complete:true,weightBytes:3*GIB,shape:{architecture:'llama',layers:24,hiddenSize:2048,attentionHeads:16,kvHeads:4,keyHeadDim:128,valueHeadDim:128,contextLength:16384,vocabSize:32768}};
const base={model,hardware:h,runtime:'llama.cpp-cuda',settings:{fitPolicy:'safe-fit',contextTokens:4096,maxMemoryGiB:8,maxContextTokens:16384,maxStudyTrials:10},baseScope:'synthetic'};
test('L9 contains baseline, three levels per factor and all pairs once, confirmation only after nine matched cells',()=>{
 const plans=planContextSampling({...base,kind:'sampling'});assert.equal(plans.length,9);assert.ok(plans.every(p=>p.eligible&&p.repetitions===2));assert.deepEqual(plans[0].sampling,normalizeSampling({}));assert.deepEqual(plans[0].seeds,[42,100045]);
 for(const a of ['temperature','topP','topK'])for(const b of ['temperature','topP','topK'])if(a!==b)assert.equal(new Set(plans.map(p=>p.sampling[a]+':'+p.sampling[b])).size,9);
 assert.throws(()=>planContextSampling({...base,settings:{...base.settings,maxStudyTrials:4},kind:'sampling'}),/nine cells/);
 const history=plans.map((p,i)=>({studyIdentity:p.studyIdentity,status:'completed',matched:true,strictSuccessRate:i/8,correctTasksPerMinute:i+1,repetitions:2}));
 assert.equal(planContextSampling({...base,kind:'sampling',prior:history.slice(0,8)}).length,1);
 const remaining=planContextSampling({...base,kind:'sampling',prior:history});assert.equal(remaining.length,1);assert.deepEqual(remaining[0].seeds,[223344,557799]);assert.ok(remaining[0].taguchiPrediction.predictedCombination);assert.equal(remaining[0].id,'taguchi-confirm-predicted');
 assert.equal(planContextSampling({...base,kind:'sampling',prior:[...history,{studyIdentity:remaining[0].studyIdentity,status:'completed'}]}).length,0);
});
test('context sweep limited by true native context, cap, and fit; no tiny prompt credit',()=>{
 const plans=planContextSampling({...base,kind:'context'});assert.deepEqual(plans.map(x=>x.contextTokens),[4096,8192,16384]);assert.ok(plans.every(x=>x.contextStudy.targetContextTokens===x.contextTokens));assert.equal(planContextSampling({...base,kind:'context',model:{...model,shape:{...model.shape,contextLength:undefined}}}).length,0);
 assert.ok(planContextSampling({...base,kind:'context',settings:{...base.settings,maxMemoryGiB:1}}).every(x=>!x.eligible));
 assert.equal(contextCapacity([{status:'completed',configuration:{studyKind:'context'},studyMatched:true,studyReport:{contextEvidence:{verified:false},validatedThreshold:16384},memorySafety:{breach:null,cleanup:{confirmed:true}}}]).maximumReliableContext,null);
});
test('sampling bounds, actual API names, and complete-array summaries',()=>{
 assert.throws(()=>normalizeSampling({temperature:9}));assert.throws(()=>normalizeSampling({command:'foo'}));assert.equal(samplingRequest({topK:40}).top_k,40);assert.equal(samplingRequest({topP:.8}).top_p,.8);
 const rows=planContextSampling({...base,kind:'sampling'}).map((p,i)=>({configuration:p,status:'completed',studyMatched:true,repetitions:2,strictSuccessRate:i/8,correctTasksPerMinute:i+1}));
 assert.equal(taguchiSummary(rows.slice(0,8)).complete,false);assert.equal(taguchiSummary(rows).complete,true);
 assert.equal(taguchiSummary(rows).mainEffects.temperature.length,3);
});

test('complete L9 predicts best marginal combination outside observed array and confirms with independent seeds',()=>{
 const plans=planContextSampling({...base,kind:'sampling'});
 const score=s=>.42+.08*Number(s.temperature===.7)+.1*Number(s.topP===.8)+.12*Number(s.topK===40);
 const observations=plans.map(p=>({configuration:p,studyIdentity:p.studyIdentity,status:'completed',matched:true,studyMatched:true,strictSuccessRate:score(p.sampling),correctTasksPerMinute:2,repetitions:2,studyReport:{summary:{measured:8,attempted:8,wilson95:{lower:.2,upper:.9}}}}));
 const analysis=taguchiSummary(observations);
 const prediction={temperature:.7,topP:.8,topK:40,thinking:false};
 assert.deepEqual(analysis.predictedCombination.sampling,prediction);
 assert.equal(analysis.predictedCombination.observedInArray,false);
 assert.ok(analysis.observedBest.uncertainty);
 const next=planContextSampling({...base,kind:'sampling',prior:observations});
 assert.equal(next.length,1);assert.deepEqual(next[0].sampling,prediction);
 assert.deepEqual(next[0].seeds,[223344,557799]);assert.equal(next[0].workload,'sampling-confirmation-v1');
 assert.deepEqual(next[0].taguchiPrediction.observedBest,analysis.observedBest);
 const confirmed=taguchiSummary([...observations,{...observations[0],configuration:next[0],strictSuccessRate:.8,correctTasksPerMinute:3}]);
 assert.equal(confirmed.confirmation[0].predictedMatch,true);assert.equal(confirmed.confirmation[0].deltaVsObservedBest.comparison,'descriptive-only-independent-seeds');
 assert.equal(confirmed.confirmation[0].uncertainty.lower,.2);
 const damaged=[...observations];damaged[8]={...damaged[8],configuration:{...damaged[8].configuration,sampling:{...damaged[8].configuration.sampling,topK:40}}};
 assert.equal(taguchiSummary(damaged).complete,false);
 const other=planContextSampling({...base,settings:{...base.settings,binary:'other-server'},kind:'sampling'});
 assert.notEqual(other[0].studyGroupIdentity,plans[0].studyGroupIdentity);
 const mixed=[...observations];mixed[8]={...mixed[8],configuration:other[8]};
 assert.equal(taguchiSummary(mixed).complete,false);
 const invalidConfirmation={...observations[0],configuration:next[0],strictSuccessRate:.8,correctTasksPerMinute:3,studyReport:{}};
 assert.deepEqual(taguchiSummary([...observations,invalidConfirmation]).confirmation,[]);
 assert.equal(planContextSampling({...base,kind:'sampling',prior:[...observations,observations[0]]}).length,0);
});
