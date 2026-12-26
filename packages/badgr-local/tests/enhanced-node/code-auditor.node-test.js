import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {AUDITOR_CASES,AUDITOR_CATEGORIES} from '../../src/enhanced/fixtures/code-auditor.js';
import {auditFixtureIntegrity,auditorRequest,gradeAuditorResponse,parseAuditorFindings,runCodeAuditor,createCodeAuditorAdapter,AUDITOR_DIGEST} from '../../src/enhanced/code-auditor.js';
import {enhancedCli} from '../../src/enhanced/cli.js';
import {openStore} from '../../src/enhanced/store.js';

const response=c=>JSON.stringify({findings:c.defective?[[c.lineNumber,c.category,Object.keys(c.repairs).find(k=>c.repairs[k]===c.correctLine)]]:[]});
const adapter=(reply=(_,c)=>response(c))=>({kind:'scripted-fixture',model:'no-real-model',async complete(req){const c=AUDITOR_CASES.find(c=>auditorRequest(c.id).messages[1].content===req.messages[1].content);assert(c);assert.equal(req.tools.length,0);const answer=reply(req,c);return {message:{content:answer},responseModel:'no-real-model',finishReason:'stop',usage:{prompt_tokens:100,completion_tokens:20,completion_tokens_details:{reasoning_tokens:0}}};}});
test('21 original fixture integrity: two broken + clean control per category, exactly one passing authored repair',async()=>{
 const rows=await auditFixtureIntegrity();
 assert.equal(rows.length,21);
 for(const category of AUDITOR_CATEGORIES){const rs=rows.filter(r=>r.category===category);assert.equal(rs.length,3);assert.equal(rs.filter(r=>r.defective).length,2);}
 for(const r of rows){assert.equal(r.original.passed===r.original.total,!r.defective);assert.equal(Object.values(r.repairs).filter(x=>x.passed===x.total).length,1);}
 assert.match(AUDITOR_DIGEST,/^[a-f0-9]{64}$/);
});
test('correct control, exact line and category, incorrect repair and false positive separate',async()=>{
 const bad=AUDITOR_CASES.find(c=>c.defective),good=AUDITOR_CASES.find(c=>!c.defective);
 assert.equal((await gradeAuditorResponse(bad.id,response(bad))).strictSuccess,true);
 const wrong=Object.keys(bad.repairs).find(k=>bad.repairs[k]!==bad.correctLine);
 const r=await gradeAuditorResponse(bad.id,JSON.stringify({findings:[[bad.lineNumber,bad.category,wrong]]}));
 assert.equal(r.detection.tp,1);assert.equal(r.authoredRepair.passedAll,false);assert.equal(r.strictSuccess,false);
 const missed=await gradeAuditorResponse(bad.id,'{"findings":[]}');assert.equal(missed.detection.fn,1);
 const falsePos=await gradeAuditorResponse(good.id,JSON.stringify({findings:[[good.lineNumber,good.category,'A']]}));
 assert.equal(falsePos.detection.fp,1);assert.equal(falsePos.detection.correctControl,false);
 assert.equal((await gradeAuditorResponse(good.id,response(good))).strictSuccess,true);
 const wrongLine=bad.lineNumber===1?2:1;
 const wrongLocation=await gradeAuditorResponse(bad.id,JSON.stringify({findings:[[wrongLine,bad.category,'A']]}));assert.equal(wrongLocation.detection.fp,1);assert.equal(wrongLocation.detection.fn,1);
});
test('strict schema rejects duplicates, out-of-range, invalid JSON, code, markdown, and never executes offered text',async()=>{
 for(const raw of ['{"findings":[],"findings":[]}','{"findings":[[1,"logic","A"],[1,"logic","B"]]}','{"findings":[[100,"logic","A"]]}','{"findings":[[1,"logic","process.exit(0)"]]}','```json\n{"findings":[]}\n```','\u00a0{"findings":[]}','{"findings":[]} extra'])assert.equal(parseAuditorFindings(raw,5),null);
 assert.deepEqual(parseAuditorFindings(' { "findings": [ [2, "logic", "B"] ] } ',5),[[2,'logic','B']]);
 const c=AUDITOR_CASES.find(c=>!c.defective);
 for(const arg of [{finishReason:'length'},{returnedToolCalls:1}]){const r=await gradeAuditorResponse(c.id,'{"findings":[]}',arg);assert.equal(r.formatValid,false);assert.equal(r.strictSuccess,false);assert.equal(r.detection,null);}
});
test('complete exact scripted suite produces independent detection/repair coverage, not real measurement claim',async()=>{
 const r=await runCodeAuditor({adapter:adapter()});assert.equal(r.coverage.measured,21);assert.equal(r.auditRating,100);assert.equal(r.fullDetection.tp,14);assert.equal(r.fullDetection.fp,0);assert.equal(r.fullDetection.fn,0);assert.equal(r.fullDetection.f1,1);assert.equal(r.fullDetection.correctControls,7);assert.equal(r.summary.authoredRepairSelection.passed,14);assert.equal(r.rankEligible,false);assert.equal(r.summary.nativeUsage.generatedTokens.total,420);
});
test('no findings gives true control passes and misses, F1 zero, undefined precision',async()=>{
 const r=await runCodeAuditor({adapter:adapter(()=>'{"findings":[]}')});
 assert.equal(r.summary.strictSuccesses,7);assert.equal(r.fullDetection.fn,14);assert.equal(r.fullDetection.precision,null);assert.equal(r.fullDetection.f1,0);assert.equal(r.summary.authoredRepairSelection.passRate,null);
});
test('malformed output never counted clean, parsed subset explicit; infrastructure keeps full rating null',async()=>{
 const malformed=await runCodeAuditor({adapter:adapter(()=>'{broken')});
 assert.equal(malformed.auditRating,0);assert.equal(malformed.summary.parsed,0);assert.equal(malformed.fullDetection,null);
 assert.equal(malformed.summary.detectionParsedOnly.f1,null);
 const oneFail=adapter((_,c)=>{if(c.id==='audit-02')throw Error('fixture infrastructure');return response(c);});
 const partial=await runCodeAuditor({adapter:oneFail});
 assert.equal(partial.coverage.measured,20);assert.equal(partial.coverage.unmeasured,1);assert.equal(partial.auditRating,null);assert.equal(partial.fullDetection,null);
 assert.equal(partial.results.find(r=>r.id==='audit-02').grade,null);
});
test('native token counters missing or inconsistent remain null; abort leaves partial score null',async()=>{
 const a=adapter();const orig=a.complete;let calls=0;const controller=new AbortController();
 a.complete=async req=>{const r=await orig(req);if(++calls===2)controller.abort();delete r.usage;return r;};
 const r=await runCodeAuditor({adapter:a,signal:controller.signal});assert.equal(r.auditRating,null);assert.equal(r.coverage.measured,1);assert.equal(r.summary.nativeUsage.generatedTokens.total,null);
});
test('coverage reconciles entire requested roster after pre-abort and mid-run cancellation, per category',async()=>{
 const controller=new AbortController();controller.abort();const pre=await runCodeAuditor({adapter:adapter(),signal:controller.signal});
 assert.deepEqual(pre.coverage,{requested:21,attempted:0,measured:0,unmeasured:21,attemptedUnmeasured:0,unattempted:21,infrastructureFailures:0,requestTimeouts:0,cancelled:0,complete:false});
 assert.equal(pre.cleanControlOutcomes.coverage.requested,7);assert.equal(pre.cleanControlOutcomes.completeCorrectRate,null);
 const mid=new AbortController(),a=adapter(),orig=a.complete;let calls=0;
 a.complete=async req=>{if(++calls===2)throw Error('fixture transport');const r=await orig(req);if(calls===4)mid.abort();return r;};
 const r=await runCodeAuditor({adapter:a,signal:mid.signal});
 assert.deepEqual(r.coverage,{requested:21,attempted:4,measured:2,unmeasured:19,attemptedUnmeasured:2,unattempted:17,infrastructureFailures:1,requestTimeouts:0,cancelled:1,complete:false});
 for(const k of ['requested','attempted','measured','unmeasured','attemptedUnmeasured','unattempted','infrastructureFailures','requestTimeouts','cancelled'])assert.equal(Object.values(r.byCategory).reduce((n,v)=>n+v.coverage[k],0),r.coverage[k]);
 assert.equal(r.auditRating,null);assert.equal(r.fullDetection,null);assert.equal(r.rankEligible,false);
 assert.equal(r.cleanControlOutcomes.coverage.measured,2);assert.equal(r.cleanControlOutcomes.correct,2);assert.equal(r.cleanControlOutcomes.measuredCorrectRate,1);assert.equal(r.cleanControlOutcomes.completeCorrectRate,null);
});
test('clean-control outcomes retain malformed, false-positive, and unmeasured controls separately',async()=>{
 const controls=AUDITOR_CASES.filter(c=>!c.defective);const a=adapter((_,c)=>{if(c.id===controls[0].id)return '{broken';if(c.id===controls[1].id)return JSON.stringify({findings:[[c.lineNumber,c.category,'A']]});if(c.id===controls[2].id)throw Error('fixture infrastructure');return response(c);});
 const r=await runCodeAuditor({adapter:a});const ctr=r.cleanControlOutcomes;
 assert.equal(ctr.coverage.requested,7);assert.equal(ctr.coverage.measured,6);assert.equal(ctr.correct,4);assert.equal(ctr.falsePositive,1);assert.equal(ctr.invalidFormat,1);assert.equal(ctr.measuredCorrectRate,4/6);assert.equal(ctr.completeCorrectRate,null);
 assert.equal(r.summary.detectionParsedOnly.parsedControls,5);assert.equal(r.auditRating,null);assert.equal(r.fullDetection,null);
 for(const c of controls){const row=r.byCategory[c.category].cleanControlOutcomes;assert.equal(row.coverage.requested,1);assert.equal(row.correct+row.falsePositive+row.invalidFormat,row.coverage.measured);}
 const malformed=await runCodeAuditor({adapter:adapter((_,c)=>c.defective?response(c):'{broken')});assert.equal(malformed.cleanControlOutcomes.completeCorrectRate,0);assert.equal(malformed.cleanControlOutcomes.invalidFormat,7);assert.equal(malformed.fullDetection,null);assert.equal(malformed.auditRating,100*(14/21));
});
test('actual CLI entrypoint: dry preview no archive; explicit loopback scripted HTTP run persisted as distinct plan records',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'audit-cli-')),home=join(dir,'home'),config=join(dir,'config.json'),printed=[];
 const server=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;const obj=JSON.parse(body);assert.equal(obj.tools,undefined);assert.equal(obj.stream,false);const c=AUDITOR_CASES.find(c=>auditorRequest(c.id).messages[1].content===obj.messages[1].content);assert(c);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:response(c)},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:2},model:'fixture'}));});
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));await writeFile(config,JSON.stringify({model:'fixture',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1'}));
  const io={say:x=>printed.push(JSON.parse(x)),err:()=>{}};
  assert.equal(await enhancedCli(['code-auditor','--config',config,'--home',home,'--dry-run'],io),0);
  assert.equal(printed.at(-1).launch,false);assert.equal(await enhancedCli(['code-auditor','--config',config,'--home',home],io),1);
  assert.equal(await enhancedCli(['code-auditor','--config',config,'--home',home,'--execute'],io),0);
  assert.equal(printed.at(-1).payload.auditRating,100);assert.equal(printed.at(-1).payload.rankEligible,false);assert.equal(printed.at(-1).payload.cleanControlOutcomes.completeCorrectRate,1);assert.equal(printed.at(-1).payload.coverage.unattempted,0);
  const store=await openStore(home);try{const rows=store.list({kind:'plan'});assert.equal(rows.filter(r=>r.payload.kind==='code-auditor-trial-v1').length,21);assert.equal(rows.filter(r=>r.payload.kind==='code-auditor-run-v1').length,1);assert.equal(store.list({kind:'agent'}).length,0);}finally{store.close();}
  await writeFile(config,JSON.stringify({model:'fixture',baseUrl:'https://example.org/v1'}));
  assert.equal(await enhancedCli(['code-auditor','--config',config,'--home',home,'--execute'],io),1);
 }finally{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
});
test('actual returned tool call without content is a measured model noncompliance, not an infra failure',async()=>{
 const a=adapter();a.complete=async()=>({responseModel:'no-real-model',message:{tool_calls:[{id:'not-executed',function:{name:'ignored'}}]},finishReason:'tool_calls',usage:{prompt_tokens:10,completion_tokens:3}});
 const r=await runCodeAuditor({adapter:a});assert.equal(r.coverage.measured,21);assert.equal(r.auditRating,0);assert.equal(r.fullDetection,null);
});

test('actual CLI alias mismatch, absent alias, oversized streamed response and redirect are unmeasured',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'audit-transport-')),home=join(dir,'home'),config=join(dir,'config.json'),printed=[];
 let hits=0,redirectHits=0;
 const server=createServer(async(req,res)=>{
  if(req.url==='/redirect-target'){redirectHits++;res.end('not permitted');return;}
  let body='';for await(const chunk of req)body+=chunk;const obj=JSON.parse(body);
  const c=AUDITOR_CASES.find(c=>auditorRequest(c.id).messages[1].content===obj.messages[1].content);assert(c);hits++;
  if(hits===1){res.writeHead(200,{'Content-Type':'application/json'});res.write('x'.repeat(600000));res.end('x'.repeat(600000));return;}
  if(hits===4){res.writeHead(302,{Location:'/redirect-target'});res.end();return;}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({...(hits===2?{model:'different'}:hits===3?{}:{model:'fixture'}),choices:[{message:{content:response(c)},finish_reason:'stop'}]}));
 });
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));await writeFile(config,JSON.stringify({model:'fixture',baseUrl:'http://127.0.0.1:'+server.address().port+'/v1'}));
  const io={say:x=>printed.push(JSON.parse(x)),err:()=>{}};
  assert.equal(await enhancedCli(['code-auditor','--config',config,'--home',home,'--execute'],io),2);
  const p=printed.at(-1).payload;assert.equal(p.coverage.unmeasured,4);assert.equal(p.coverage.measured,17);assert.equal(p.auditRating,null);assert.equal(p.fullDetection,null);assert.equal(redirectHits,0);
  const db=await openStore(home);try{const trials=db.list({kind:'plan'}).filter(r=>r.payload.kind==='code-auditor-trial-v1');assert.equal(trials.filter(r=>r.payload.trial.status==='infrastructure_failure').length,4);assert.ok(trials.filter(r=>r.payload.trial.status==='infrastructure_failure').every(r=>r.payload.trial.grade===null&&r.payload.trial.usage===null));}finally{db.close();}
 }finally{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
});
test('exact local adapter rejects noncanonical, credentialed, path/fragment/query and remote URLs before any request',()=>{
 for(const baseUrl of ['http://127.1:8080/v1','http://127.0.0.1:8080/v1?other=1','http://user:secret@localhost:8080/v1','https://example.org/v1','http://127.0.0.1:8080/v1#x','http://127.0.0.1:8080/arbitrary'])assert.throws(()=>createCodeAuditorAdapter({baseUrl,model:'fixture'}));
 assert.equal(createCodeAuditorAdapter({baseUrl:'http://127.0.0.1:8080/v1',model:'fixture'}).model,'fixture');
});
