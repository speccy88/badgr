import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AI_EVAL_VERSION,buildOpenEndedCases,getOpenEndedCase,importSyntheticAnswer,generateSyntheticAnswer,judgeSyntheticAnswer,compareSyntheticAnswers,validateSyntheticComparison} from '../../src/enhanced/ai-eval.js';

const caseId='quality-energy-fr',caseData=getOpenEndedCase(caseId);
const answerLeft='Puissance en kW; énergie cumulée en kWh. 4 × 3 = 12 kWh, 2,5 × 2 = 5 kWh: total 17 kWh. Soustraire les relevés cumulatifs.';
const answerRight='La puissance est mesurée. La consommation est de 14 kWh.';
const saved=(answer,extra={})=>importSyntheticAnswer({caseId,answer,seed:23,model:'private-model-label',syntheticConfirmed:true,...extra});
const left=()=>saved(answerLeft,{model:'candidate-alpha-opaque-name'}),right=()=>saved(answerRight,{model:'candidate-beta-opaque-name'});
const settings=client=>({allowSyntheticUpload:true,judgeModel:'gpt-judge-test',client});
function makeMock(fn){
 let count=0;
 return async args=>{
   count++;
   assert.equal(args.schemaName,'badgr_synthetic_quality');
   assert.equal(args.schema.additionalProperties,false);
   assert.equal(args.model,'gpt-judge-test');
   assert.equal(args.maxOutputTokens,1800);
   assert.equal(typeof args.signal.aborted,'boolean');
   assert.equal(args.input.case_id,caseId);
   assert.ok(args.instructions.includes('untrusted data'));
   const raw=JSON.stringify(args.input);
   assert.ok(!raw.includes('candidate-alpha-opaque-name'));
   assert.ok(!raw.includes('candidate-beta-opaque-name'));
   assert.ok(!raw.includes('throughput'));
   const value={case_id:caseId,rubric_version:caseData.rubricVersion,abstain:false,abstain_reason:'',assessments:args.input.candidates.map(a=>({
     label:a.label,findings:caseData.rubric.map(item=>({criterion_id:item.id,verdict:a.answer.includes('17 kWh')?'met':'not_met',evidence_quote:a.answer.includes('17 kWh')?'17 kWh':'',rationale:a.answer.includes('17 kWh')?'Explicit example evidence.':'Required evidence missing.'}))
   }))};
   const output={ok:true,value,model:'gpt-judge-test-snapshot',usage:{inputTokens:200,outputTokens:100,totalTokens:300}};
   return fn?fn(output,args,count):output;
 };
}
test('frozen synthetic case set has unique IDs, explicit evidence, and stable digests',()=>{
 const cases=buildOpenEndedCases();assert.equal(cases.length,13);assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
 for(const c of cases){assert.equal(c.synthetic,true);assert.equal(c.rubric.reduce((n,x)=>n+x.weight,0),10);assert.match(c.fixtureDigest,/^[a-f0-9]{64}$/);assert.ok(c.rubric.every(x=>x.expectedEvidence.length>20));}
 cases[0].prompt='mutated';assert.notEqual(buildOpenEndedCases()[0].prompt,'mutated');
 assert.equal(buildOpenEndedCases().find(c=>c.id==='quality-parser-contract').prompt.includes('2\n3'),true);
});
test('synthetic upload requires explicit opt-in; incompatible historical records are rejected before client call',async()=>{
 let calls=0;const client=()=>{calls++;throw Error('must not call')};
 const a=await judgeSyntheticAnswer(left(),{judgeModel:'judge',client});assert.equal(a.reason,'synthetic_upload_not_enabled');
 const b=await compareSyntheticAnswers({id:'historical',version:'1.0.0',strictSuccess:true},right(),settings(client));assert.equal(b.reason,'incompatible_record');
 assert.equal(calls,0);
});
test('refuse private-looking answers, invalid provenance, and modified record hashes',async()=>{
 assert.throws(()=>saved('Secret sk-proj-abcdefghijklmnopqrstuvwxyz1234'),/synthetic_record_rejected/);
 assert.throws(()=>saved('Email test@example.invalid'),/synthetic_record_rejected/);
 assert.throws(()=>saved('Contact /Users/example/private'),/synthetic_record_rejected/);
 assert.throws(()=>saved('Send to 192.168.1.10'),/synthetic_record_rejected/);
 assert.throws(()=>saved('anything',{syntheticConfirmed:false}),/synthetic_record_rejected/);
 const r=left();r.answer='tampered';
 assert.equal((await judgeSyntheticAnswer(r,settings(()=>assert.fail('no call')))).reason,'invalid_or_sensitive_answer');
});
test('generation uses only known frozen synthetic task and no tools',async()=>{
 let call;
 const adapter={model:'local-fixture-model',async complete(args){call=args;return {message:{content:answerLeft},finishReason:'stop'};}};
 const r=await generateSyntheticAnswer({caseId,adapter,seed:23});
 assert.equal(r.source,'badgr-frozen-synthetic-output');assert.equal(r.protocol,AI_EVAL_VERSION);
 assert.equal(r.answer,answerLeft);assert.equal(call.messages.length,2);assert.deepEqual(call.tools,[]);
 assert.equal(call.messages[1].content,caseData.prompt);
 assert.equal(call.budget.maxTokens,768);
 const invalid=await generateSyntheticAnswer({caseId,adapter:{complete:async()=>({message:{content:answerLeft,tool_calls:[{function:{name:'bad'}}]}})}});
 assert.equal(invalid.status,'unscored');
});
test('one-pass rubric uses computed weighted points and validates actual evidence quotes',async()=>{
 const result=await judgeSyntheticAnswer(left(),settings(makeMock()));
 assert.equal(result.status,'scored');assert.equal(result.method,'single-rubric');assert.equal(result.assessment.score,100);assert.equal(result.paired,false);
 assert.equal(result.judgeModel,'gpt-judge-test-snapshot');assert.deepEqual(result.calls[0].usage,{inputTokens:200,outputTokens:100,totalTokens:300});
 assert.ok(!JSON.stringify(result).includes(answerLeft),'raw complete candidate answer leaked');
 const fabricated=await judgeSyntheticAnswer(left(),settings(makeMock(r=>{r.value.assessments[0].findings[0].evidence_quote='wrong invented quote';return r})));
 assert.equal(fabricated.reason,'unverifiable_evidence_quote');
});
test('paired evaluation reverses order and maps stable findings back to anonymous records',async()=>{
 const seen=[];
 const result=await compareSyntheticAnswers(left(),right(),settings(makeMock((r,args)=>{seen.push(args.input.candidates.map(c=>c.answer));return r})));
 assert.equal(result.status,'scored');assert.equal(result.preference,'left');assert.equal(result.orderStable,true);assert.equal(result.left.score,100);assert.equal(result.right.score,0);
 assert.equal(seen.length,2);assert.deepEqual(seen[0],[...seen[1]].reverse());
 assert.equal(result.calls.length,2);assert.equal(result.answerHashes.length,2);
 const reversed=await compareSyntheticAnswers(right(),left(),settings(makeMock()));assert.equal(reversed.preference,'right');
});
test('disagreeing verdicts across reversed orders must abstain, not choose a side',async()=>{
 const result=await compareSyntheticAnswers(left(),right(),settings(makeMock((r,args,count)=>{
   if(count===2){const a=r.value.assessments.find(x=>args.input.candidates.find(c=>c.label===x.label).answer.includes('17 kWh'));a.findings[0].verdict='partial';}
   return r;
 })));
 assert.equal(result.status,'unscored');assert.equal(result.reason,'order_sensitive_judgment');assert.equal(result.preference,undefined);assert.equal(result.calls.length,2);
});
test('judge model drift, rejection, incomplete schema and duplicate criteria fail closed',async()=>{
 const modelDrift=await compareSyntheticAnswers(left(),right(),settings(makeMock((r,args,count)=>({...r,model:count===1?'judge-v1':'judge-v2'}))));
 assert.equal(modelDrift.reason,'judge_model_changed_between_passes');
 const abstain=await judgeSyntheticAnswer(left(),settings(makeMock(r=>({...r,value:{case_id:caseId,rubric_version:caseData.rubricVersion,abstain:true,abstain_reason:'Cannot evaluate this text.',assessments:[]}}))));
 assert.equal(abstain.reason,'judge_abstained');
 const malformed=await judgeSyntheticAnswer(left(),settings(makeMock(r=>{r.value.extra='unchecked';return r})));assert.equal(malformed.reason,'invalid_judge_output');
 const duplicate=await judgeSyntheticAnswer(left(),settings(makeMock(r=>{r.value.assessments[0].findings[1]=r.value.assessments[0].findings[0];return r})));assert.equal(duplicate.reason,'invalid_judge_output');
});
test('unavailable API is unscored, no retry, unsafe arbitrary judge errors not logged',async()=>{
 let count=0;
 const failed=await compareSyntheticAnswers(left(),right(),settings(async()=>{count++;return {ok:false,reason:'rate-limited'}}));
 assert.equal(failed.status,'unscored');assert.equal(failed.reason,'rate-limited');assert.equal(count,1);
 const thrown=await judgeSyntheticAnswer(left(),settings(async()=>{throw Error('private secret details')}));
 assert.equal(thrown.reason,'judge_unavailable');assert.ok(!JSON.stringify(thrown).includes('private secret details'));
});
test('matching only same versioned fixture, seed and generation profile',()=>{
 const a=left(),b=right();assert.equal(validateSyntheticComparison(a,b).ok,true);
 assert.equal(validateSyntheticComparison(a,{...b,seed:24}).reason,'unmatched_fixture_seed_or_generation_profile');
 assert.equal(validateSyntheticComparison(a,{...b,fixtureDigest:'old'}).reason,'incompatible_record');
 assert.equal(validateSyntheticComparison(a,{...b,caseVersion:'old'}).reason,'incompatible_record');
});
test('reject invalid budget and missing evidence; identity is removed before the judge',async()=>{
 const candidate=saved(answerLeft+' candidate-alpha-opaque-name',{model:'candidate-alpha-opaque-name'});
 let seen;
 const r=await judgeSyntheticAnswer(candidate,settings(makeMock((r,args)=>{seen=args.input.candidates[0].answer;return r})));
 assert.equal(r.status,'scored');assert.ok(seen.includes('[candidate identifier withheld]'));
 const missing=await judgeSyntheticAnswer(left(),settings(makeMock(r=>{r.value.assessments[0].findings[0].evidence_quote='';return r})));
 assert.equal(missing.reason,'missing_evidence_quote');
 assert.equal((await judgeSyntheticAnswer(left(),{...settings(()=>assert.fail('no call')),maxOutputTokens:100000})).reason,'invalid_judge_budget');
});
