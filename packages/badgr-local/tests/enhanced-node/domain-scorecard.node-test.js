import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildDomainCases,selectDomainCases,summarizeDomainScorecard,runDomainStudy,DOMAINS,DOMAIN_PROTOCOL} from '../../src/enhanced/domain-scorecard.js';
import {buildCases,DEFAULT_BUDGET} from '../../src/enhanced/fixtures/suites.js';
const all=buildDomainCases(), budget={maxTokens:768};
function observed(c,ok=true,overrides={}){
 return {id:c.id,version:c.version,seed:c.seed,category:c.category,mode:c.mode,budget:{...DEFAULT_BUDGET,...c.budget,...budget},fixtureHash:createHash('sha256').update(JSON.stringify(c.fixture)).digest('hex'),status:ok?'completed':'model_failure',strictSuccess:ok,elapsedSeconds:2,framework:'reference',adapter:'test-fixture',isolation:c.mode==='agent'?{verified:true,imageId:'test-only'}:null,...overrides};
}
test('27 distinct original missions cover 9 domains in balanced prefix, distinct objective categories',()=>{
 assert.equal(all.length,27);assert.equal(new Set(all.map(c=>c.id)).size,27);assert.deepEqual(all,buildDomainCases());
 for(const n of [9,18,27])for(const d of DOMAINS)assert.equal(selectDomainCases(n).filter(c=>c.category===d).length,n/9);
 assert.throws(()=>selectDomainCases(10));assert.equal(all.filter(c=>c.category==='office').every(c=>c.mode==='agent'),true);
 assert(!all.some(c=>c.id.includes('badgr.synthetic.v1')));
});
test('full independently validated rows use strict denominators and measured sum of elapsed seconds',()=>{
 const score=summarizeDomainScorecard({results:all.map((c,i)=>observed(c,i!==0)),budget});
 assert.equal(score.protocol,DOMAIN_PROTOCOL);assert.equal(score.complete,true);
 const row=score.rows.find(r=>r.domain==='python_coding');
 assert.equal(row.expected,3);assert.equal(row.measured,3);assert.equal(row.strictSuccesses,2);assert.equal(row.elapsedSeconds,6);assert.equal(row.correctTasksPerMinute,20);assert.equal(row.strictSuccessRate,2/3);assert.match(row.fingerprint,/^[a-f0-9]{64}$/);
 assert.equal(score.rows.find(r=>r.domain==='office').strictSuccessRate,1);
});
test('bounded prefix, unavailable and cancelled results are no result, not zero score',()=>{
 const cases=selectDomainCases(9),results=cases.map(c=>observed(c)).filter(c=>c.category!=='science');
 results[0]={...results[0],status:'disabled',strictSuccess:false};
 const score=summarizeDomainScorecard({cases,results,budget,maxCases:9});
 assert.equal(score.complete,false);assert.equal(score.requested,9);assert.equal(score.expected,27);
 assert(score.rows.every(r=>r.fingerprint===null&&r.status!=='complete'));
 const science=score.rows.find(r=>r.domain==='science');assert.equal(science.measured,0);assert.equal(science.strictSuccessRate,null);assert.equal(science.correctTasksPerMinute,null);assert.equal(science.strictSuccesses,null);
 assert.equal(score.rows.find(r=>r.domain==='mathematics').expected,3);
});
test('duplicate records, altered seed, missing budget, missing isolation and fixture hashes fail closed',()=>{
 const results=all.map(c=>observed(c));
 results[0]= {...results[0],budget:undefined};
 results[1]= {...results[1],seed:999};
 results[2]= {...results[2],isolation:null};
 results[3]= {...results[3],fixtureHash:'0'.repeat(64)};
 results.push(results[4]);
 const x=summarizeDomainScorecard({budget,results});
 assert.equal(x.rows.filter(r=>r.status==='partial').length,5);
});
test('same full task budget and tool environment compare; changed budget and sandbox produce different identities',()=>{
 const a=summarizeDomainScorecard({budget,results:all.map(c=>observed(c))});
 const b=summarizeDomainScorecard({budget,results:all.map(c=>observed(c,false))});
 assert.equal(a.rows[0].fingerprint,b.rows[0].fingerprint);
 const c=summarizeDomainScorecard({budget,results:all.map(c=>observed(c,true,{isolation:{verified:true,imageId:'different'}}))});
 assert.notEqual(a.rows[0].fingerprint,c.rows[0].fingerprint);assert.equal(a.rows[3].fingerprint,c.rows[3].fingerprint);
 const d=summarizeDomainScorecard({budget:{maxTokens:1000},results:all.map(c=>observed(c,true,{budget:{...DEFAULT_BUDGET,maxTokens:1000}}))});
 assert.notEqual(a.rows[3].fingerprint,d.rows[3].fingerprint);
});
test('legacy quick only known exact matching fixtures: no science inference, no full domain rank',()=>{
 const cases=buildCases('quick',42),results=cases.map(c=>observed(c));
 const score=summarizeDomainScorecard({cases,results,budget,scope:'legacy-partial'});
 assert.equal(score.requested,1);assert.equal(score.rows.find(r=>r.domain==='mathematics').status,'partial');assert.equal(score.rows.find(r=>r.domain==='science').status,'not_measured');
 assert(score.rows.every(r=>r.fingerprint===null));
 const altered=cases.map(c=>({...c,prompt:'different'}));
 assert.equal(summarizeDomainScorecard({cases:altered,results,budget,scope:'legacy-partial'}).requested,0);
});
test('actual reference direct scorer executes deterministic tests, sandbox absent means agents disabled',async()=>{
 const answers=new Map(all.filter(c=>c.mode==='direct').map(c=>[c.prompt,c.expected.final.kind==='json'?JSON.stringify(c.expected.final.value):c.expected.final.value]));
 const r=await runDomainStudy({adapter:{kind:'test-fixture',model:'oracle-fixture',complete:async({messages})=>({message:{content:answers.get(messages.at(-1).content)??'wrong'},finishReason:'stop'})},maxStudyMs:30000,budget});
 assert.equal(r.results.length,27);const math=r.domainScorecard.rows.find(x=>x.domain==='mathematics');
 assert.equal(math.strictSuccessRate,1);assert.equal(math.measured,3);assert.equal(r.domainScorecard.rows.find(x=>x.domain==='terminal').status,'not_measured');
 assert.equal(r.domainScorecard.rows.find(x=>x.domain==='office').status,'not_measured');
});
