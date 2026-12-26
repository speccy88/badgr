import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contextStudyFixture,contextGuardFixture} from './helpers/context-study-fixture.js';
import {reviewLongContextReport} from '../../src/enhanced/long-context.js';
import {planContextSampling,normalizeSampling,samplingRequest,taguchiSummary,contextCapacity} from '../../src/enhanced/context-sampling-research.js';
const GIB=2**30,h={platform:'linux',architecture:'x64',memory:{totalBytes:16*GIB,availableBytes:12*GIB,unified:false},gpus:[{vendor:'nvidia',totalBytes:8*GIB,freeBytes:7.75*GIB,unified:false}],runtimes:{'llama.cpp-cuda':{available:true,version:'fixture'}}};
const model={format:'gguf',complete:true,weightBytes:3*GIB,shape:{architecture:'llama',layers:24,hiddenSize:2048,attentionHeads:16,kvHeads:4,keyHeadDim:128,valueHeadDim:128,contextLength:16384,vocabSize:32768}};
const base={model,hardware:h,runtime:'llama.cpp-cuda',settings:{fitPolicy:'safe-fit',contextTokens:4096,maxMemoryGiB:8,maxContextTokens:16384,maxStudyTrials:11},baseScope:'synthetic'};
test('L9 contains baseline, three levels per factor and all pairs once, confirmation only after nine matched cells',()=>{
 const plans=planContextSampling({...base,kind:'sampling'});assert.equal(plans.length,9);assert.ok(plans.every(p=>p.eligible&&p.repetitions===2));assert.deepEqual(plans[0].sampling,normalizeSampling({}));assert.deepEqual(plans[0].seeds,[42,100045]);
 for(const a of ['temperature','topP','topK'])for(const b of ['temperature','topP','topK'])if(a!==b)assert.equal(new Set(plans.map(p=>p.sampling[a]+':'+p.sampling[b])).size,9);
 assert.throws(()=>planContextSampling({...base,settings:{...base.settings,maxStudyTrials:4},kind:'sampling'}),/nine cells/);
 const history=plans.map((p,i)=>({studyIdentity:p.studyIdentity,status:'completed',matched:true,strictSuccessRate:i/8,correctTasksPerMinute:i+1,repetitions:2}));
 assert.equal(planContextSampling({...base,kind:'sampling',prior:history.slice(0,8)}).length,1);
 const remaining=planContextSampling({...base,kind:'sampling',prior:history});assert.ok([1,2].includes(remaining.length));assert.deepEqual(remaining[0].seeds,[223344,557799]);assert.ok(remaining[0].taguchiPrediction.predictedCombination);assert.equal(remaining[0].id,'taguchi-confirm-predicted');
 assert.equal(planContextSampling({...base,kind:'sampling',prior:[...history,...remaining.map(p=>({studyIdentity:p.studyIdentity,status:'completed'}))]}).length,0);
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
 assert.equal(next.length,2);assert.deepEqual(next[0].sampling,prediction);assert.equal(next[1].workload,'sampling-control-v1');assert.deepEqual(next[1].seeds,next[0].seeds);
 assert.deepEqual(next[0].seeds,[223344,557799]);assert.equal(next[0].workload,'sampling-confirmation-v1');
 assert.deepEqual(next[0].taguchiPrediction.observedBest,analysis.observedBest);
 const confirmed=taguchiSummary([...observations,{...observations[0],configuration:next[0],strictSuccessRate:.8,correctTasksPerMinute:3}]);
 assert.equal(confirmed.confirmation[0].predictedMatch,true);assert.equal(confirmed.confirmation[0].deltaVsObservedBest.comparison,'descriptive-only-independent-seeds');
 assert.equal(confirmed.confirmation[0].uncertainty.lower,.2);
 assert.equal(confirmed.pairedRecommendation.status,'incomplete');
 const pairs=(success,seconds)=>[223344,557799].flatMap(repeatSeed=>Array.from({length:4},(_,i)=>({repeatSeed,caseId:'case-'+i,strictSuccess:success,elapsedSeconds:seconds})));
 const result=(configuration,success,seconds,rate)=>({...observations[0],configuration,strictSuccessRate:rate,correctTasksPerMinute:success?2:0,studyReport:{summary:{measured:8,attempted:8,wilson95:{lower:.1,upper:.9}},pairedCases:pairs(success,seconds)}});
 const good=taguchiSummary([...observations,result(next[0],true,1,1),result(next[1],false,2,0)]);
 assert.equal(good.pairedRecommendation.status,'supported');assert.deepEqual(good.pairedRecommendation.recommendation,prediction);assert.equal(good.pairedRecommendation.pairedQuality.wins,8);
 const equal=taguchiSummary([...observations,result(next[0],true,2,1),result(next[1],true,2,1)]);
 assert.equal(equal.pairedRecommendation.status,'inconclusive-or-poorer');assert.deepEqual(equal.pairedRecommendation.recommendation,normalizeSampling({}));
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

test('context capacity replays 36 cases and measured performance by band, never trusts stored threshold or missing rate',()=>{const c=planContextSampling({...base,kind:'context'})[0],report=contextStudyFixture(c.contextStudy);report.validatedThreshold={actualPromptTokenRange:{min:999999}};const r={configuration:c,studyIdentity:c.studyIdentity,status:'completed',studyMatched:true,studyReport:report,memorySafety:contextGuardFixture()},x=contextCapacity([r]);assert.equal(x.maximumReliableContext,Math.floor(c.contextTokens*.7));assert.equal(x.measurements.length,1);const [band]=x.measurements[0].lengths;assert.equal(band.measured,12);assert.equal(band.promptTokensPerSecond.n,12);assert.equal(band.promptTokensPerSecond.p50,105);assert.equal(band.generationTokensPerSecond.n,6);assert.equal(band.generationTokensPerSecond.p50,14);assert.equal(band.decodeMs.n,6);assert.equal(band.outputTokens.p50,40);assert.equal(band.ttftMs.p50,20);assert.equal(contextCapacity([r,r]).measurements.length,0);assert.equal(contextCapacity([{...r,memorySafety:{...r.memorySafety,swapoutDelta:1}}]).maximumReliableContext,null);const legacy={...r,studyReport:{completed:true,contextEvidence:{verified:true},validatedThreshold:999999}};assert.equal(contextCapacity([legacy]).maximumReliableContext,null);assert.equal(contextCapacity([legacy]).unverified.length,1);});
test('exact report replay refuses duplicates, counter/fingerprint/occupancy/sampling drift and accepts true measured incorrect results',()=>{const study=planContextSampling({...base,kind:'context'})[0].contextStudy;for(const mutate of [r=>r.results[1]=r.results[0],r=>r.results[0].usage.promptTokens--,r=>r.results[0].comparisonFingerprint='f'.repeat(64),r=>r.results[0].contextEvidence.promptOccupancy=.99,r=>r.results[0].settings.temperature=.8,r=>r.results[0].metrics.decodeMs=-1]){const r=contextStudyFixture(study);mutate(r);assert.equal(reviewLongContextReport({report:r,contextStudy:study}).verified,false);}const r=contextStudyFixture(study,{correct:false});for(const x of r.results){delete x.metrics.promptTokensPerSecond;delete x.metrics.generationTokensPerSecond;}const q=reviewLongContextReport({report:r,contextStudy:study});assert.equal(q.verified,true);assert.equal(q.correctRate,0);assert.equal(q.validatedThreshold,null);assert.equal(q.promptTokensPerSecond.n,0);assert.equal(q.promptTokensPerSecond.p50,null);});

test('clean exact partial archive is descriptive only, not capacity or a full measurement',()=>{
 const c=planContextSampling({...base,kind:'context'})[0],report=contextStudyFixture(c.contextStudy);report.completed=false;report.status='partial';report.contextEvidence.verified=false;report.results=report.results.slice(0,12);
 const r={configuration:c,studyIdentity:c.studyIdentity,status:'failed',studyMatched:false,studyReport:report,memorySafety:contextGuardFixture()};const out=contextCapacity([r]);
 assert.equal(out.maximumReliableContext,null);assert.equal(out.measurements.length,0);assert.equal(out.partialObservations.length,1);const p=out.partialObservations[0];assert.equal(p.measured,12);assert.equal(p.planned,36);assert.equal(p.unattempted,24);assert.equal(p.validatedThreshold,null);assert.equal(p.rankEligible,false);assert.equal(p.lengths[1].correctRate,null);
 assert.equal(contextCapacity([r,r]).partialObservations.length,0);assert.equal(contextCapacity([{...r,memorySafety:{...r.memorySafety,swapoutDelta:1}}]).partialObservations.length,0);assert.equal(contextCapacity([{...r,studyIdentity:'f'.repeat(64)}]).partialObservations.length,0);
});
