// SPDX-License-Identifier: Apache-2.0
// Tests exercise the grader with synthetic answer strings; none are real inference.
import test from 'node:test';
import assert from 'node:assert/strict';
import {GENERAL_PROTOCOL,GENERAL_PROTOCOL_DIGEST,GENERAL_CONFIG,GENERAL_CONFIG_DIGEST,GENERAL_CASES,GENERAL_DOMAINS,GENERAL_DIFFICULTIES,buildGeneralRequest,generalPlan,generalCaseHash,generalRequestDigest,assertGeneralRequest,gradeGeneralAnswer,scoreGeneralIntelligence} from '../../src/enhanced/general-intelligence.js';
const fakeAlias='test-model';
const caseBy=id=>GENERAL_CASES.find(c=>c.id==='gi-v1/'+id);
const answer=c=>JSON.stringify(Object.fromEntries(c.criteria.map(r=>[r.key,r.value])));
const provenance={protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,effectiveConfigDigest:GENERAL_CONFIG_DIGEST,artifactSha256:'a'.repeat(64),runtimeIdentityDigest:'b'.repeat(64),sourceClosureDigest:'c'.repeat(64),executionIsolationDigest:'d'.repeat(64),hardwareIdentityDigest:'e'.repeat(64),runtimeKind:'test-adapter',modelAlias:fakeAlias,directTextVerified:true,toolsDisabledVerified:true,externalNetworkDeniedVerified:true,independentTurnsVerified:true,watchdogArmed:true};
const trial=c=>({caseId:c.id,caseHash:generalCaseHash(c.id),requestDigest:generalRequestDigest(c.id,buildGeneralRequest(c.id,fakeAlias)),status:'ok',actualInference:true,responseModel:fakeAlias,toolCalls:0,externalRequests:0,returnedToolCalls:0,isolationVerified:true,finishReason:'stop',answer:answer(c),elapsedMs:100});
test('exact balanced 54-case corpus, 108 equal criteria, fixed protocol/config and independent requests',()=>{
 assert.equal(GENERAL_PROTOCOL_DIGEST,'dba288957a14c0d92a1c5eb09a6c67d83ec5338679397a2c82eea8ff5eb72cb1');
 assert.equal(GENERAL_CONFIG_DIGEST,'887c5a0ff41dfdd4993832211dd358c53e1755c39a0e8a2891f1119c371b2a85');
 assert.equal(GENERAL_CASES.length,54);assert.equal(new Set(GENERAL_CASES.map(c=>c.id)).size,54);
 assert.equal(GENERAL_DOMAINS.length,9);assert.equal(GENERAL_DIFFICULTIES.length,3);
 for(const domain of GENERAL_DOMAINS)for(const difficulty of GENERAL_DIFFICULTIES)assert.equal(GENERAL_CASES.filter(c=>c.domain===domain&&c.difficulty===difficulty).length,2);
 assert.equal(GENERAL_CASES.reduce((s,c)=>s+c.criteria.reduce((t,r)=>t+r.weight,0),0),108);
 assert.ok(GENERAL_CASES.every(c=>Object.isFrozen(c)&&Object.isFrozen(c.criteria)&&c.criteria.length===2&&new Set(c.criteria.map(r=>r.key)).size===2));
 assert.throws(()=>{GENERAL_CASES[0].criteria[0].value='mutated'});
 const plan=generalPlan(fakeAlias);assert.equal(plan.length,54);assert.equal(new Set(plan.map(p=>p.requestDigest)).size,54);
 for(const p of plan){assert.ok(assertGeneralRequest(p.id,p.request));assert.equal(p.request.messages.length,2);assert.ok(!('tools' in p.request));assert.equal(p.request.seed,GENERAL_CONFIG.seed);assert.equal(p.request.max_tokens,256);assert.equal(p.request.temperature,0);assert.equal(p.request.chat_template_kwargs.enable_thinking,false);assert.equal(p.request.cache_prompt,false);}
});
test('mutated context, remote URLs, previous turns, tools and sampling fail exact request assertion',()=>{
 const id=GENERAL_CASES[0].id,r=buildGeneralRequest(id,fakeAlias);
 for(const bad of [{...r,tools:[]},{...r,messages:[...r.messages,{role:'assistant',content:'past'}]},{...r,messages:[...r.messages,{role:'user',content:[{type:'image_url',image_url:{url:'https://example.com'}}]}]},{...r,seed:0},{...r,temperature:.7},{...r,chat_template_kwargs:{enable_thinking:true}},{...r,max_tokens:4096}])assert.throws(()=>assertGeneralRequest(id,bad));
 assert.throws(()=>buildGeneralRequest('missing',fakeAlias));assert.throws(()=>buildGeneralRequest(id,'\ninvalid'));
});
test('strict exact JSON, formats, duplicate names, typed numbers, aliases and partial criteria',()=>{
 const id=caseBy('mathematics/01').id;
 assert.ok(gradeGeneralAnswer(id,' { "lcm": 252, "gcd":42 } ').strictSuccess);
 assert.equal(gradeGeneralAnswer(id,'{"gcd":42,"lcm":111}').earned,1);
 assert.equal(gradeGeneralAnswer(id,'{"gcd":"42","lcm":252}').earned,1);
 const extra=gradeGeneralAnswer(id,'{"gcd":42,"lcm":252,"extra":null}');assert.equal(extra.earned,2);assert.equal(extra.strictSuccess,false);
 for(const raw of ['{"gcd":41,"gcd":42,"lcm":252}','{"gcd":42,"g\\u0063d":42,"lcm":252}','{"gcd":42,"lcm":252,}','{"gcd":[42],"lcm":252}','{"gcd":4e999,"lcm":252}'])assert.equal(gradeGeneralAnswer(id,raw).earned,0);
 assert.equal(gradeGeneralAnswer(id,'{"gcd":42,"lcm":252}',{finishReason:'length'}).earned,0);
 assert.ok(gradeGeneralAnswer(caseBy('stable-knowledge/01').id,'{"country":" japan ","ocean":"PACIFIC OCEAN"}').strictSuccess);
 assert.equal(gradeGeneralAnswer(caseBy('instruction-following/01').id,'{"token":"q7-b","accepted":false}').earned,1);
 assert.ok(gradeGeneralAnswer(caseBy('multilingual/01').id,'{"contraire":"ferme\\u0301","pluriel":"chevaux"}').strictSuccess);
});
test('semantic criteria distinguish unambiguous structured answers from strict format, never cherry-pick or guess',()=>{
 const id=caseBy('mathematics/01').id;
 for(const [raw,kind] of [['Result: {"gcd":42,"lcm":252}.','embedded-json'],['```json\n{"gcd":42,"lcm":252}\n```','fenced-json'],['gcd: 42\nlcm = 252','labeled-lines']]){
  const g=gradeGeneralAnswer(id,raw);assert.equal(g.earned,2);assert.equal(g.semanticFormat,kind);assert.equal(g.strictSuccess,false);assert.equal(g.formatValid,false);
 }
 assert.equal(gradeGeneralAnswer(id,'The result: {"gcd":42,"lcm":"252"}').earned,1);
 assert.equal(gradeGeneralAnswer(id,'gcd: 42\nlcm: "252"').earned,1);
 assert.equal(gradeGeneralAnswer(caseBy('stable-knowledge/01').id,'country: Japan\nocean: Pacific Ocean').earned,2);
 for(const raw of ['42 and 252','[42,252]','gcd:42\ngcd:42','gcd:42\nlcm:252\ngcd:1','Answer: {"gcd":42,"gcd":1,"lcm":252}','```json\n{"gcd":42,"gcd":1,"lcm":252}\n```','{"gcd":42,"lcm":252} or {"gcd":1,"lcm":1}','{"gcd":42,"lcm":252} followed by [1,1]','gcd: 1\n{"gcd":42,"lcm":252}','**gcd**: 1\n{"gcd":42,"lcm":252}','{"gcd":42,"lcm":252}\nAlternative lcm = 1','```json\n{"gcd":42,"lcm":252}','```json\n{"gcd":42,"lcm":252}\n```\n```text\n1\n```']){
  const g=gradeGeneralAnswer(id,raw);assert.equal(g.earned,0,raw);assert.equal(g.strictSuccess,false);
 }
});
test('independent arithmetic, combinatorics, logic and data sanity checks',()=>{
 const expected=(id,key)=>caseBy(id).criteria.find(r=>r.key===key).value;
 const gcd=(a,b)=>b?gcd(b,a%b):a;assert.equal(expected('mathematics/01','gcd'),gcd(84,126));assert.equal(expected('mathematics/01','lcm'),84*126/gcd(84,126));
 const outcomes=[];for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)if(i+j===8)outcomes.push([i,j]);assert.equal(expected('mathematics/04','outcomes'),outcomes.length);
 const arrangements=(str,prefix='',result=new Set())=>{if(!str.length)result.add(prefix);else for(let i=0;i<str.length;i++)arrangements(str.slice(0,i)+str.slice(i+1),prefix+str[i],result);return result;};
 const seq=arrangements('AABBCD');assert.equal(expected('mathematics/06','total'),seq.size);assert.equal(expected('mathematics/06','starts_a'),[...seq].filter(x=>x.startsWith('A')).length);
 const codes=[...arrangements('1234')].filter(x=>x.includes('24')&&!x.startsWith('3')&&!x.endsWith('3')&&x.indexOf('1')<x.indexOf('3'));assert.deepEqual(codes,[expected('logic/05','code')]);
 const booleans=[false,true],valid=[];for(const ana of booleans)for(const bo of booleans)for(const cy of booleans)if(Number(ana)+Number(bo)+Number(cy)===1&&ana===!bo&&bo===!cy&&cy===(!ana&&!bo))valid.push([ana,bo,cy]);assert.deepEqual(valid,[[false,true,false]]);
 assert.equal(expected('data-interpretation/06','pooled'),Number((54/14).toFixed(2)));assert.equal(expected('data-interpretation/06','unweighted'),Number(((4+3+6)/3).toFixed(2)));
 for(const c of GENERAL_CASES)assert.equal(gradeGeneralAnswer(c.id,answer(c)).earned,2,'fixture '+c.id);
});
test('synthetic complete cohort validates shape only; separate strict, rubric, domain, difficulty output and private publication gate',()=>{
 const trials=GENERAL_CASES.map(trial);trials[0].answer='{"country":"Japan","ocean":"wrong"}';trials[1].answer='{"frankenstein":"Mary Shelley","pride":"Jane Austen","extra":true}';trials[2].answer='The answer is '+trials[2].answer;
 const score=scoreGeneralIntelligence({trials,provenance,guardPassed:true});
 assert.equal(score.kind,'general-intelligence-scorecard');assert.equal(score.strict.correct,51);assert.equal(score.strict.fraction,51/54);assert.equal(score.criteria.earned,107);assert.equal(score.criteria.fraction,107/108);assert.deepEqual(score.rating,{kind:'semantic-criteria',fraction:107/108});
 assert.equal(score.strict.attempted,54);assert.equal(score.strict.measured,54);assert.equal(score.criteria.observedPossible,108);assert.equal(score.complete,true);assert.equal(score.comparisonEligible,true);assert.equal(score.publicationEligible,false);
 assert.equal(score.domains.length,9);assert.equal(score.difficulty.length,3);assert.ok(!Object.hasOwn(score.cases[0],'answer'));assert.ok(!JSON.stringify(score).includes('Jane Austen'));
});
test('partial cohorts, failures, unsafe evidence and missing guards have null rates and no comparison',()=>{
 const trials=GENERAL_CASES.map(trial);const short=scoreGeneralIntelligence({trials:trials.slice(0,6),provenance,guardPassed:true});
 assert.equal(short.complete,false);assert.equal(short.strict.measured,6);assert.equal(short.criteria.observedPossible,12);assert.equal(short.criteria.possible,108);assert.equal(short.comparisonEligible,false);assert.equal(short.strict.fraction,null);assert.equal(short.criteria.fraction,null);assert.equal(short.rating.fraction,null);
 assert.equal(short.domains[0].complete,true);assert.equal(short.domains[0].strict.fraction,null);
 for(const update of [{externalRequests:1},{toolCalls:1},{isolationVerified:false},{responseModel:'other'},{actualInference:false},{elapsedMs:0},{finishReason:'tool_calls'},{returnedToolCalls:undefined},{returnedToolCalls:null},{returnedToolCalls:-1},{returnedToolCalls:'0'},{returnedToolCalls:1},{finishReason:'tool_calls',returnedToolCalls:1.5},{finishReason:'tool_calls',returnedToolCalls:Number.MAX_SAFE_INTEGER+1},{answer:'é'.repeat(32769)},{status:'timeout'}]){
  const changed=[{...trials[0],...update},...trials.slice(1)];const score=scoreGeneralIntelligence({trials:changed,provenance,guardPassed:true});assert.equal(score.complete,false);assert.equal(score.strict.fraction,null);assert.equal(score.strict.measured,53);
 }
 const denied=scoreGeneralIntelligence({trials,provenance,guardPassed:false});assert.equal(denied.complete,true);assert.equal(denied.comparisonEligible,false);assert.equal(denied.strict.fraction,null);
 const toolAttempt=scoreGeneralIntelligence({trials:[{...trials[0],finishReason:'tool_calls',returnedToolCalls:1},...trials.slice(1)],provenance,guardPassed:true});assert.equal(toolAttempt.complete,true);assert.equal(toolAttempt.strict.correct,53);assert.equal(toolAttempt.criteria.earned,106);
 const truncated=scoreGeneralIntelligence({trials:[{...trials[0],finishReason:'length'},...trials.slice(1)],provenance,guardPassed:true});assert.equal(truncated.complete,true);assert.equal(truncated.strict.correct,53);assert.equal(truncated.criteria.earned,106);
 assert.throws(()=>scoreGeneralIntelligence({trials:[trials[0],trials[0]],provenance,guardPassed:true}));
 assert.throws(()=>scoreGeneralIntelligence({trials:[{...trials[0],caseHash:'0'.repeat(64)}],provenance,guardPassed:true}));
 assert.throws(()=>scoreGeneralIntelligence({trials:[{...trials[0],requestDigest:'0'.repeat(64)}],provenance,guardPassed:true}));
 for(const update of [{externalNetworkDeniedVerified:false},{toolsDisabledVerified:false},{directTextVerified:false},{independentTurnsVerified:false},{watchdogArmed:false},{artifactSha256:'unknown'},{sourceClosureDigest:'unknown'},{hardwareIdentityDigest:'unknown'},{effectiveConfigDigest:'0'.repeat(64)}])assert.throws(()=>scoreGeneralIntelligence({trials,provenance:{...provenance,...update},guardPassed:true}));
});
