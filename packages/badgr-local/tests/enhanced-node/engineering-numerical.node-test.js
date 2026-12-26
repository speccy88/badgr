import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ENGINEERING_CASES,ENGINEERING_DIGEST,engineeringRequest,engineeringPreview,gradeEngineeringResponse,createEngineeringAdapter,runEngineeringNumerical} from '../../src/enhanced/engineering-numerical.js';
import {enhancedCli} from '../../src/enhanced/cli.js';
import {openStore} from '../../src/enhanced/store.js';
const byPair=(id,language='en')=>ENGINEERING_CASES.find(c=>c.pairId===id&&c.language===language),grade=(id,v)=>gradeEngineeringResponse(byPair(id).id,JSON.stringify(v));
const correct=c=>JSON.stringify(c.answer),fixture=reply=>({kind:'synthetic',model:'fixture',async complete({id,request}){const c=ENGINEERING_CASES.find(c=>c.id===id);assert.deepEqual(request,engineeringRequest(id,'fixture'));assert.equal(request.tools,undefined);const result=reply?reply(c):correct(c);return {responseModel:'fixture',text:result,finishReason:'stop',returnedToolCalls:0};}});
test('24 paired original cases, 12 distinct concepts, exact independent numeric answers',()=>{
 assert.equal(ENGINEERING_CASES.length,24);assert.equal(new Set(ENGINEERING_CASES.map(c=>c.pairId)).size,12);
 const independentlyComputed=[9/150,12*.35,4700*220e-6,850*90*60,.8*4200*7.5,2.4/(8*60),480/.08,1/.125,162/200,1.35/.0015,37.5/15,(42+(3.5-1.25)*8)/1000];
 for(const [i,c] of ENGINEERING_CASES.entries()){const other=ENGINEERING_CASES[i^1];assert.equal(c.pairId,other.pairId);assert.notEqual(c.language,other.language);assert.notEqual(c.prompt,other.prompt);assert.deepEqual(c.answer,other.answer);assert.ok(Math.abs(c.answer.value-independentlyComputed[Math.floor(i/2)])<1e-8);const q=engineeringRequest(c.id,'fixture');assert.equal(q.messages.length,2);assert.equal(q.stream,false);assert.equal(q.tools,undefined);assert.equal(gradeEngineeringResponse(c.id,correct(c)).strictSuccess,true);}
 assert.match(ENGINEERING_DIGEST,/^[a-f0-9]{64}$/);assert.equal(engineeringPreview().rankEligible,false);
});
test('exact dimensional conversion, tolerance boundary, unknown wrong dimension and noncoercion',()=>{
 for(const [id,value,unit] of [['ohm-current',60,'mA'],['dc-power',.0042,'kW'],['rc-time',1034,'ms'],['energy-duration',1.275,'kWh'],['heat-capacity',25.2,'kJ'],['volume-flow',300,'L/min'],['uniform-pressure',6,'kPa'],['period-frequency',.008,'kHz'],['energy-efficiency',81,'%'],['density',.9,'g/cm3'],['mean-speed',9,'km/h'],['volume-balance',60,'L']])assert.equal(grade(id,{value,unit}).strictSuccess,true,id);
 assert.equal(grade('dc-power',{value:4.2039,unit:'W'}).strictSuccess,true);assert.equal(grade('dc-power',{value:4.2043,unit:'W'}).strictSuccess,false);
 for(const unit of ['A','w','WA','W/s','unknown']){const r=grade('dc-power',{value:4.2,unit});assert.equal(r.unitCorrect,false);assert.equal(r.numericCorrect,false);}
 const bad=grade('dc-power',{value:4200,unit:'W'});assert.equal(bad.unitCorrect,true);assert.equal(bad.numericCorrect,false);
 const id=byPair('dc-power').id;for(const raw of ['{"value":"4.2","unit":"W"}','{"value":true,"unit":"W"}','{"value":4.2,"value":4.2,"unit":"W"}','{"value":4.2,"unit":"W","extra":1}','{"value":Infinity,"unit":"W"}','{"value":1e999,"unit":"W"}','{"value":4,2,"unit":"W"}','```json\n{"value":4.2,"unit":"W"}\n```','{"value":4.2,"unit":"W"} extra'])assert.equal(gradeEngineeringResponse(id,raw).formatValid,false,raw);
 assert.equal(gradeEngineeringResponse(id,'{"unit":"W","value":4.2e0}').strictSuccess,true);
 assert.equal(gradeEngineeringResponse(id,'{"value":4.2,"unit":"W"}',{finishReason:'length'}).strictSuccess,false);
 assert.equal(gradeEngineeringResponse(id,'{"value":4.2,"unit":"W"}',{returnedToolCalls:1}).strictSuccess,false);
});
test('separate language ratings only when complete; infra unavailable not model zero, measured wrong unit/format fail',async()=>{
 const r=await runEngineeringNumerical({adapter:fixture(c=>{if(c.language==='fr'&&c.pairId==='rc-time')throw Error('synthetic transport');return c.language==='en'&&c.pairId==='dc-power'?'{"value":4.2,"unit":"A"}':c.language==='en'&&c.pairId==='period-frequency'?'{malformed':correct(c);})});
 assert.equal(r.byLanguage.en.coverage.complete,true);assert.equal(r.byLanguage.en.engineeringRating,100*(10/12));assert.equal(r.byLanguage.en.unitCorrect,10);assert.equal(r.byLanguage.en.numericCorrect,10);assert.equal(r.byLanguage.en.formatCorrect,11);
 assert.equal(r.byLanguage.fr.coverage.measured,11);assert.equal(r.byLanguage.fr.coverage.infrastructureFailures,1);assert.equal(r.byLanguage.fr.engineeringRating,null);assert.equal(r.byLanguage.fr.observedStrictFraction,1);assert.equal(r.coverage.complete,false);assert.equal(r.rankEligible,false);assert.equal('engineeringRating' in r,false);
 const controller=new AbortController();const a=fixture();const original=a.complete;let n=0;a.complete=async req=>{const answer=await original(req);if(++n===3)controller.abort();return answer;};const partial=await runEngineeringNumerical({adapter:a,signal:controller.signal});assert.equal(partial.coverage.attempted,3);assert.equal(partial.byLanguage.en.coverage.cancelled,1);assert.equal(partial.byLanguage.en.coverage.unattempted,10);assert.equal(partial.byLanguage.fr.coverage.unattempted,11);assert.equal(partial.byLanguage.en.engineeringRating,null);assert.equal(partial.byLanguage.fr.engineeringRating,null);
});
test('actual explicit CLI dry run makes no requests; attached mock HTTP exact aliases, typed archive and no raw content',async()=>{
 const d=await mkdtemp(join(tmpdir(),'engineering-cli-')),home=join(d,'home'),config=join(d,'config.json'),printed=[];let hits=0,redirectHits=0;
 const server=createServer(async(req,res)=>{if(req.url==='/redirect-target'){redirectHits++;res.end('unexpected');return;}let body='';for await(const chunk of req)body+=chunk;const q=JSON.parse(body),c=ENGINEERING_CASES.find(c=>JSON.stringify(engineeringRequest(c.id,'fixture'))===JSON.stringify(q));assert(c);assert.equal(q.tools,undefined);hits++;
  if(hits===2){res.writeHead(302,{Location:'/redirect-target'});res.end();return;}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({model:hits===4?'different':'fixture',choices:[{message:{content:hits===3?'MALFORMED-DO-NOT-PERSIST':correct(c)},finish_reason:'stop'}]}));});
 try{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));await writeFile(config,JSON.stringify({model:'fixture',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1'}));const io={say:x=>printed.push(JSON.parse(x)),err:()=>{}};
  assert.equal(await enhancedCli(['engineering-numerical','--config',config,'--home',home,'--dry-run'],io),0);assert.equal(hits,0);assert.equal(printed.at(-1).launch,false);
  assert.equal(await enhancedCli(['engineering-numerical','--config',config,'--home',home],io),1);assert.equal(await enhancedCli(['engineering-numerical','--config',config,'--home',home,'--execute'],io),2);assert.equal(hits,24);assert.equal(redirectHits,0);const p=printed.at(-1).payload;assert.equal(p.byLanguage.en.engineeringRating,100*(11/12));assert.equal(p.byLanguage.fr.engineeringRating,null);assert.equal(p.byLanguage.fr.coverage.infrastructureFailures,2);assert.equal(p.rankEligible,false);
  const db=await openStore(home);try{const all=db.list({kind:'plan'});assert.equal(all.filter(r=>r.payload.kind==='engineering-numerical-trial-v1').length,24);assert.equal(all.filter(r=>r.payload.kind==='engineering-numerical-run-v1').length,1);assert.doesNotMatch(JSON.stringify(all),/MALFORMED-DO-NOT-PERSIST|127\.0\.0\.1/);assert.equal(db.list({kind:'agent'}).length,0);}finally{db.close();}
 }finally{await new Promise(resolve=>server.close(resolve));await rm(d,{recursive:true,force:true});}
});
test('transport refuses nonliteral/remote, credentials, noncanonical path and oversized response mock',async t=>{
 for(const baseUrl of ['http://localhost:8080/v1','http://127.1:8080/v1','https://example.org/v1','http://user:secret@127.0.0.1/v1','http://127.0.0.1/v1?x=1'])assert.throws(()=>createEngineeringAdapter({baseUrl,model:'fixture'}));
 const a=createEngineeringAdapter({baseUrl:'http://127.0.0.1:8080/v1',model:'fixture'});const c=ENGINEERING_CASES[0];t.mock.method(globalThis,'fetch',async()=>new Response('x'.repeat(1048577),{status:200}));await assert.rejects(a.complete({id:c.id,request:engineeringRequest(c.id,'fixture')}),/byte limit/);await assert.rejects(a.complete({id:c.id,request:{model:'fixture'}}),/fixed protocol/);
});
