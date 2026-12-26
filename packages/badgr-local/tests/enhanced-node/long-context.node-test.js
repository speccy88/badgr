import assert from 'node:assert/strict';
import {test} from 'node:test';
import {LONG_CONTEXT_PROTOCOL,buildLongContextWorkload,runLongContextCase,planLongContextStudy,runLongContextStudy,compareContextObservations,createNativeContextTokenizer,reviewLongContextReport,reviewPartialLongContextReport} from '../../src/enhanced/long-context.js';

// Test-only tokenizer and runtime. These validate algorithms, not actual context support.
const fakeCount=messages=>messages.map(m=>m.content.match(/\S+/g)?.length??0).reduce((a,b)=>a+b,0)+19;
const tokenizer={async count({messages}){return {verified:true,tokenCount:fakeCount(messages),source:'test-double-not-native-evidence',engineVersion:'test-only'}}};
const settings={temperature:.2,top_p:.95,top_k:20,thinking:false};
const spec={tokenizer,contextTokens:4096,targetTokens:2600,seed:42,maxOutputTokens:128,safetyMarginTokens:32,requestSettings:settings};
const fromFixture=(workload,options={})=>({async generate(req){
 assert.deepEqual(req.messages,workload.messages);assert.equal(req.tools,undefined);
 return {text:JSON.stringify(workload.expected),usage:{promptTokens:workload.preflight.tokenCount,outputTokens:25},metrics:{elapsedMs:120,ttftMs:50,promptMs:45},finishReason:'stop',residency:'test-only',...options};
}});
test('deterministic factual distractors, native-count search target and distinct placement',async()=>{
 const a=await buildLongContextWorkload({...spec,variant:'retrieval',position:'early'});
 const b=await buildLongContextWorkload({...spec,variant:'retrieval',position:'early'});
 assert.equal(a.workloadDigest,b.workloadDigest);assert.deepEqual(a.expected,b.expected);assert.deepEqual(a.messages,b.messages);
 assert.equal(a.preflight.tokenCount,fakeCount(a.messages));assert.ok(a.preflight.tokenCount<=spec.targetTokens);
 assert.ok(spec.targetTokens-a.preflight.tokenCount<=Math.max(64,Math.floor(spec.targetTokens*.03)));
 assert.ok(a.distractorRecords>=10);assert.ok(a.sourcePositions[0].recordFraction<.2);
 const c=await buildLongContextWorkload({...spec,variant:'retrieval',position:'late'});
 assert.ok(c.sourcePositions[0].recordFraction>.8);assert.notEqual(c.workloadDigest,a.workloadDigest);
 const d=await buildLongContextWorkload({...spec,variant:'multi-hop',position:'middle'});
 assert.equal(d.sourcePositions.length,2);assert.ok(d.sourcePositions.find(x=>x.source==='primary').recordFraction>.4);
 assert.ok(d.sourcePositions.find(x=>x.source==='secondary').recordFraction>.75);
 assert.ok(d.messages[1].content.includes('ASSET'));assert.ok(d.messages[1].content.includes('PERMIT'));
});
test('strict deterministic scoring and occupancy from matching runtime counts',async()=>{
 const workload=await buildLongContextWorkload({...spec,variant:'multi-hop',position:'early'});
 const result=await runLongContextCase({workload,backend:fromFixture(workload)});
 assert.equal(result.status,'scored');assert.equal(result.strictCorrect,true);assert.equal(result.accuracy,1);
 assert.equal(result.contextEvidence.verified,true);assert.equal(result.contextEvidence.promptOccupancy,workload.preflight.tokenCount/spec.contextTokens);
 assert.equal(result.contextEvidence.totalOccupancy,(workload.preflight.tokenCount+25)/spec.contextTokens);
 assert.equal(result.metrics.ttftMs,50);assert.ok(result.workloadDigest);assert.ok(result.comparisonFingerprint);
 assert.ok(!Object.hasOwn(result,'messages'));assert.ok(!Object.hasOwn(result,'expected'));assert.ok(!Object.hasOwn(result,'text'));
 const wrong=await runLongContextCase({workload,backend:fromFixture(workload,{text:JSON.stringify({...workload.expected,approved_ceiling:-1})})});
 assert.equal(wrong.status,'scored');assert.equal(wrong.strictCorrect,false);assert.equal(wrong.accuracy,2/3);
 const extra=await runLongContextCase({workload,backend:fromFixture(workload,{text:JSON.stringify({...workload.expected,extra:true})})});assert.equal(extra.strictCorrect,false);
 assert.equal(compareContextObservations(result,wrong).comparable,true);
 const other=await buildLongContextWorkload({...spec,targetTokens:2800,variant:'multi-hop',position:'early'});
 const otherResult=await runLongContextCase({workload:other,backend:fromFixture(other)});
 assert.equal(compareContextObservations(result,otherResult).comparable,false);
});
test('missing or mismatching provider counters, output overflow and truncation fail closed',async()=>{
 const workload=await buildLongContextWorkload({...spec,variant:'retrieval',position:'late'});
 for(const [patch,reason] of [
   [{usage:{promptTokens:null,outputTokens:25}},'runtime_token_usage_unavailable'],
   [{usage:{promptTokens:workload.preflight.tokenCount-1,outputTokens:25}},'runtime_prompt_count_mismatch'],
   [{usage:{promptTokens:workload.preflight.tokenCount,outputTokens:129}},'runtime_context_budget_exceeded'],
   [{truncated:true},'runtime_reported_truncation']
 ]){
  const result=await runLongContextCase({workload,backend:fromFixture(workload,patch)});
  assert.equal(result.status,'unscored');assert.equal(result.reason,reason);assert.equal(result.strictCorrect,null);assert.equal(result.contextEvidence.verified,false);
 }
 assert.equal((await runLongContextCase({workload:{...workload},backend:fromFixture(workload)})).reason,'unverified_workload');
});
test('invalid context budget and unavailable tokenizer prevent model calls',async()=>{
 let calls=0;
 const backend={kind:'mlx',model:'synthetic',async generate(){calls++;throw 0}};
 const result=await runLongContextStudy({backend,contextStudy:{targetContextTokens:4096}});
 assert.equal(result.status,'unsupported');assert.equal(result.reason,'tokenizer_unavailable');assert.equal(calls,0);
 await assert.rejects(buildLongContextWorkload({...spec,targetTokens:4000}),/invalid_context_budget/);
 await assert.rejects(buildLongContextWorkload({...spec,tokenizer:{count:async()=>({tokenCount:100,verified:false})}}),/unverified_tokenizer/);
});
test('native tokenizer uses exact chat count endpoint, same configured local endpoint and auth',async()=>{
 const calls=[];
 const backend={kind:'llama.cpp',baseURL:'http://127.0.0.1:9002/v1',model:'fictional',engineVersion:'test-only',authHeaders:{authorization:'Bearer test-token-not-a-real-key'},fetch:async(url,opts)=>{
  calls.push([url,JSON.parse(opts.body),opts.redirect]);assert.equal(opts.headers.authorization,'Bearer test-token-not-a-real-key');
  return new Response(JSON.stringify({input_tokens:422}),{status:200});
 }};
 const native=createNativeContextTokenizer(backend);
 const result=await native.count({messages:[{role:'user',content:'fictional'}],seed:7,maxOutputTokens:128,requestSettings:settings});
 assert.equal(result.tokenCount,422);assert.equal(result.source,'llama.cpp-chat-input-tokens');assert.equal(calls[0][0],'http://127.0.0.1:9002/v1/chat/completions/input_tokens');
 assert.equal(calls[0][1].chat_template_kwargs.enable_thinking,false);assert.equal(calls[0][2],'error');
 assert.throws(()=>createNativeContextTokenizer({...backend,baseURL:'https://example.invalid'}),/unsafe_tokenizer_endpoint/);
});
test('old native template-tokenize fallback never uses estimated byte counts',async()=>{
 const calls=[];
 const backend={kind:'llama.cpp',baseURL:'http://localhost:9002',model:'fictional',fetch:async(url,opts)=>{
   calls.push([url,JSON.parse(opts.body)]);
   if(url.endsWith('/input_tokens'))return new Response('{}',{status:404});
   if(url.endsWith('/apply-template'))return new Response(JSON.stringify({prompt:'<BOS> rendered'}));
   if(url.endsWith('/tokenize'))return new Response(JSON.stringify({tokens:[1,2,3,4,5]}));
   throw Error('unexpected');
 }};
 const t=createNativeContextTokenizer(backend);
 const first=await t.count({messages:[{role:'user',content:'fictional'}],seed:2,maxOutputTokens:128});
 assert.equal(first.tokenCount,5);assert.equal(first.source,'llama.cpp-apply-template-tokenize-add-special');
 assert.equal(calls[2][1].add_special,true);assert.equal(calls[2][1].parse_special,true);
 await t.count({messages:[{role:'user',content:'fictional again'}],seed:2,maxOutputTokens:128});
 assert.equal(calls.filter(([u])=>u.endsWith('/input_tokens')).length,1);
});
test('planned curve is increasing with multiple independent seeds, both variants and all positions',()=>{
 const p=planLongContextStudy({targetContextTokens:8192,cases:2,seed:13});
 assert.equal(p.trials.length,36);assert.equal(p.lengths.length,3);assert.deepEqual(p.seeds,[13,1022]);
 assert.ok(p.lengths[0].targetTokens<p.lengths[1].targetTokens&&p.lengths[1].targetTokens<p.lengths[2].targetTokens);
 for(const l of p.lengths){const rows=p.trials.filter(t=>t.targetTokens===l.targetTokens);assert.equal(rows.length,12);assert.equal(new Set(rows.map(r=>r.variant)).size,2);assert.equal(new Set(rows.map(r=>r.position)).size,3);assert.equal(new Set(rows.map(r=>r.seed)).size,2)}
});
function solveSynthetic(messages){
 const text=messages.at(-1).content,asset=text.match(/For asset (K-[A-F0-9]+),/)?.[1];
 const lines=text.split('\n'),row=lines.find(x=>x.startsWith('ASSET '+asset+' |')&&x.includes('status=APPROVED'));
 assert.ok(row);
 const value=key=>row.match(new RegExp(key+'=([^ |]+)'))?.[1];
 if(text.includes('clearance_code (string)')){
   const permit=value('permit'),line=lines.find(x=>x.startsWith('PERMIT '+permit+' |')&&x.includes('status=APPROVED'));
   assert.ok(line);const get=key=>line.match(new RegExp(key+'=([^ |]+)'))?.[1];
   return {permit_id:permit,clearance_code:get('clearance_code'),approved_ceiling:Number(get('approved_ceiling'))};
 }
 return {inspection_code:value('inspection_code'),approved_quantity:Number(value('approved_quantity'))};
}
test('a complete verified bucket requires every variant, position and independent seed',async()=>{
 let calls=0;
 const backend={async generate(req){calls++;return {text:JSON.stringify(solveSynthetic(req.messages)),usage:{promptTokens:fakeCount(req.messages),outputTokens:20},finishReason:'stop',metrics:{elapsedMs:9,ttftMs:3}}}};
 const ctx={targetContextTokens:2048,promptTargetFractions:[.7],cases:2,seed:13};
 const result=await runLongContextStudy({backend,contextStudy:ctx,tokenizer,maxStudyMs:10000});
 assert.equal(result.completed,true);assert.equal(calls,12);assert.equal(result.contextEvidence.verified,true);
 assert.equal(result.correctRate,1);assert.equal(result.lengths[0].byPosition.early.measured,4);assert.equal(result.lengths[0].byPosition.middle.measured,4);assert.equal(result.lengths[0].byPosition.late.measured,4);
 assert.equal(result.validatedThreshold.actualPromptTokenRange.min,result.measuredPromptTokens.min);
 assert.equal(result.validatedThreshold.trials,12);
 const wrong={async generate(req){const r=await backend.generate(req);return {...r,text:'{}'}}};
 const failed=await runLongContextStudy({backend:wrong,contextStudy:ctx,tokenizer,maxStudyMs:10000});
 assert.equal(failed.completed,true);assert.equal(failed.correctRate,0);assert.equal(failed.validatedThreshold,null);
});
test('study budget stops incomplete work and does not certify capacity',async()=>{
 let calls=0;
 const backend={async generate(req){calls++;await new Promise(resolve=>setTimeout(resolve,1200));return {text:'{}',usage:{promptTokens:fakeCount(req.messages),outputTokens:1},finishReason:'stop'};}};
 const ctx={targetContextTokens:2048,promptTargetFractions:[.7],cases:2,seed:13};
 const result=await runLongContextStudy({backend,contextStudy:ctx,tokenizer,maxStudyMs:1000,timeoutMs:1200});
 assert.equal(result.completed,false);assert.equal(result.validatedThreshold,null);assert.equal(result.contextEvidence.verified,false);assert.ok(calls<=1);
});
test('native tokenizer endpoint absence stops before any model generation',async()=>{
 let generations=0;
 const backend={kind:'llama.cpp',baseURL:'http://127.0.0.1:9031',model:'fictional',fetch:async()=>new Response('{}',{status:404}),async generate(){generations++;throw Error('must not infer')}};
 const result=await runLongContextStudy({backend,contextStudy:{targetContextTokens:4096,promptTargetFractions:[.7],cases:2},maxStudyMs:1000});
 assert.equal(result.status,'unsupported');assert.equal(result.reason,'tokenizer_unavailable');assert.equal(generations,0);
});
test('duplicate JSON keys or abnormal finish reason cannot count as strict correctness',async()=>{
 const workload=await buildLongContextWorkload({...spec,variant:'retrieval',position:'middle'});
 const duplicated='{"inspection_code":"wrong","inspection_code":'+JSON.stringify(workload.expected.inspection_code)+',"approved_quantity":'+workload.expected.approved_quantity+'}';
 const a=await runLongContextCase({workload,backend:fromFixture(workload,{text:duplicated})});
 assert.equal(a.status,'scored');assert.equal(a.strictCorrect,false);assert.equal(a.accuracy,0);
 const b=await runLongContextCase({workload,backend:fromFixture(workload,{finishReason:'length'})});
 assert.equal(b.strictCorrect,false);
});

test('production native tokenizer adapter report replays all exact 36 cases and separately measured prefill/decode samples with harmless mock transport',async()=>{let generated=0;const backend={kind:'llama.cpp',baseURL:'http://127.0.0.1:9002/v1',model:'synthetic',engineVersion:'fixture',fetch:async(_url,opts)=>new Response(JSON.stringify({input_tokens:fakeCount(JSON.parse(opts.body).messages)}),{status:200}),async generate(req){const i=generated++;return {text:JSON.stringify(solveSynthetic(req.messages)),usage:{promptTokens:fakeCount(req.messages),outputTokens:20},finishReason:'stop',metrics:{elapsedMs:100,ttftMs:15,promptMs:20,decodeMs:i%2?null:70,promptTokensPerSecond:40+i,generationTokensPerSecond:i%2?null:10+i}};}};const contextStudy={protocol:LONG_CONTEXT_PROTOCOL,targetContextTokens:4096,promptTargetFraction:.7,cases:2,seed:42};const report=await runLongContextStudy({backend,contextStudy,maxStudyMs:15000});assert.equal(generated,36);const replay=reviewLongContextReport({report,contextStudy});assert.equal(replay.verified,true);assert.equal(replay.measured,36);assert.deepEqual(replay.lengths,report.lengths);assert.equal(replay.lengths[0].promptTokensPerSecond.n,12);assert.equal(replay.lengths[0].generationTokensPerSecond.n,6);assert.equal(replay.lengths[0].outputTokens.p50,20);assert.equal(replay.validatedThreshold.actualPromptTokenRange.min,report.validatedThreshold.actualPromptTokenRange.min);});


test('actual runner partial replay retains measured cases, unavailable attempts and missing bands without capacity',async()=>{
 const ctl=new AbortController();let generated=0;
 const backend={kind:'llama.cpp',baseURL:'http://127.0.0.1:9002/v1',model:'synthetic',engineVersion:'fixture',fetch:async(_url,opts)=>new Response(JSON.stringify({input_tokens:fakeCount(JSON.parse(opts.body).messages)}),{status:200}),async generate(req){const i=generated++;if(i===3){ctl.abort();throw Error('synthetic stop');}return {text:i===1?'{}':JSON.stringify(solveSynthetic(req.messages)),usage:{promptTokens:fakeCount(req.messages),outputTokens:20},finishReason:'stop',metrics:{elapsedMs:100,ttftMs:15,promptTokensPerSecond:40+i,generationTokensPerSecond:i===1?null:10+i}};}};
 const contextStudy={protocol:LONG_CONTEXT_PROTOCOL,targetContextTokens:4096,promptTargetFraction:.7,cases:2,seed:42};const report=await runLongContextStudy({backend,contextStudy,signal:ctl.signal,maxStudyMs:15000});
 assert.equal(report.completed,false);assert.equal(report.results.length,4);assert.equal(reviewLongContextReport({report,contextStudy}).verified,false);
 const review=reviewPartialLongContextReport({report,contextStudy});assert.equal(review.verified,true);assert.equal(review.rankEligible,false);assert.equal(review.planned,36);assert.equal(review.attempted,4);assert.equal(review.measured,3);assert.equal(review.unscored,1);assert.equal(review.unattempted,32);assert.equal(review.unavailable,33);assert.equal(review.strictCorrect,2);assert.equal(review.correctRate,2/3);assert.equal(review.validatedThreshold,null);assert.equal(review.lengths[0].generationTokensPerSecond.n,2);assert.equal(review.lengths[0].byPosition.early.attempted,2);assert.equal(review.lengths[0].byVariant['multi-hop'].measured,0);assert.equal(review.lengths[1].correctRate,null);assert.equal(review.lengths[1].latencyMs.p50,null);
 for(const mutate of [r=>r.results.reverse(),r=>r.results[1]=r.results[0],r=>r.results[0].usage.promptTokens--,r=>r.results[3].strictCorrect=false,r=>r.results[3].accuracy=0,r=>r.results[3].contextEvidence.verified=true,r=>r.completed=true,r=>r.status='unsupported']){const r=structuredClone(report);mutate(r);assert.equal(reviewPartialLongContextReport({report:r,contextStudy}).verified,false);}
});

test('explicit unsupported native tokenizer is an unscored observation, not a zero grade',async()=>{
 const backend={kind:'llama.cpp',baseURL:'http://127.0.0.1:9031',model:'fictional',fetch:async()=>new Response('{}',{status:404}),async generate(){throw Error('must not infer')}};
 const contextStudy={targetContextTokens:4096,promptTargetFractions:[.7],cases:2};const report=await runLongContextStudy({backend,contextStudy,maxStudyMs:1000});const x=reviewPartialLongContextReport({report,contextStudy});assert.equal(x.verified,true);assert.equal(x.reportStatus,'unsupported');assert.equal(x.measured,0);assert.equal(x.attempted,1);assert.equal(x.unavailable,12);assert.equal(x.correctRate,null);assert.equal(x.validatedThreshold,null);assert.equal(x.authenticatedHistory,false);
});
