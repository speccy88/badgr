import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,writeFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {AUDITOR_CASES} from '../../src/enhanced/fixtures/code-auditor.js';
import {auditorRequest} from '../../src/enhanced/code-auditor.js';
import {runCodeReviewWorkflow,codeReviewWorkflowPreview} from '../../src/enhanced/code-review-workflow.js';
import {enhancedCli} from '../../src/enhanced/cli.js';
import {openStore,stableHash} from '../../src/enhanced/store.js';
async function fixture(fn){
 let requests=[];
 const s=createServer(async(req,res)=>{
  const chunks=[];for await(const c of req)chunks.push(c);
  const body=JSON.parse(Buffer.concat(chunks));requests.push(body);
  const c=AUDITOR_CASES.find(x=>body.messages[1].content.startsWith(auditorRequest(x.id).messages[1].content));
  try{assert(c);assert.equal(req.url,'/v1/chat/completions');assert.equal(body.max_tokens,256);assert.equal(body.stream,false);assert.equal(body.tools,undefined);assert.equal(req.headers.authorization,undefined);
   const correct=JSON.stringify({findings:c.defective?[[c.lineNumber,c.category,Object.keys(c.repairs).find(k=>c.repairs[k]===c.correctLine)]]:[]});
   const review=body.messages[1].content.includes('Prior normalized responses:');
   const initial=body.model==='generator'&&!review;
   const content=initial?'raw-invalid-DO-NOT-ARCHIVE':correct;
   const reply={model:body.model,choices:[{finish_reason:'stop',message:{content}}],usage:{prompt_tokens:100,completion_tokens:20,completion_tokens_details:{reasoning_tokens:3}}};
   if(fn?.(res,reply,body,requests.length)===true)return;
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(reply));
  }catch{res.statusCode=500;res.end();}
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const baseUrl='http://127.0.0.1:'+s.address().port+'/v1';
 return {requests,config:{generator:{model:'generator',baseUrl},auditor:{model:'auditor',baseUrl}},close:()=>new Promise(r=>s.close(r))};
}
test('real scripted local CLI pipeline, equal requested budgets and linked receipt chain, no raw output',async()=>{
 const f=await fixture(),home=await mkdtemp(join(tmpdir(),'review-workflow-')),cfg=join(home,'config.json');let store;
 try{
  await writeFile(cfg,JSON.stringify(f.config));const out=[];
  assert.equal(await enhancedCli(['code-review-workflow','--config',cfg,'--home',home,'--dry-run'],{say:x=>out.push(x)}),0);
  assert.equal(f.requests.length,0);assert.equal(JSON.parse(out[0]).maxRequests,42);await assert.rejects(access(join(home,'records.sqlite')));
  assert.equal(await enhancedCli(['code-review-workflow','--config',cfg,'--home',home,'--execute'],{say:x=>out.push(x)}),0);
  const r=JSON.parse(out[1]);assert.equal(r.complete,true);assert.equal(r.rankEligible,false);assert.equal(r.cost.attempted,42);assert.equal(r.cost.nativeUsage.generatedTokens.total,840);assert.equal(f.requests.length,42);
  assert.equal(r.armStats['self-review'].initialSuccesses,0);assert.equal(r.armStats['independent-alias-review'].initialSuccesses,0);
  assert.equal(r.armStats['self-review'].strictSuccesses,7);assert.equal(r.armStats['independent-alias-review'].strictSuccesses,7);
  assert(f.requests.every(x=>!x.messages.some(m=>m.content.includes('raw-invalid-DO-NOT-ARCHIVE'))));
  store=await openStore(home);
  const rows=store.list({kind:'plan',limit:1000}).map(x=>x.payload).sort((a,b)=>a.sequence-b.sequence);assert.equal(rows.length,100);
  let previous=null;for(const {digest,...body} of rows){assert.equal(body.previous,previous);assert.equal(digest,stableHash(body));previous=digest;}
  assert(!JSON.stringify(rows).includes('raw-invalid-DO-NOT-ARCHIVE'));assert(!JSON.stringify(rows).includes(f.config.generator.baseUrl));
 }finally{store?.close();await f.close();await rm(home,{recursive:true,force:true});}
});
test('invalid alias/remote/credentials and same alias rejected without HTTP',()=>{
 const make=(generator,auditor={model:'other',baseUrl:'http://127.0.0.1:1234/v1'})=>({generator,auditor});
 for(const baseUrl of ['https://example.com/v1','http://127.0.0.1.evil/v1','http://user:secret@127.0.0.1/v1','http://127.0.0.1/v1?q=x','http://127.0.0.1/other','http://127.1/v1'])assert.throws(()=>codeReviewWorkflowPreview(make({model:'generator',baseUrl})));
 assert.throws(()=>codeReviewWorkflowPreview(make({model:'other',baseUrl:'http://127.0.0.1:1234/v1'})));
});
test('alias mismatch, redirects and over-limit responses cause typed unmeasured failures and missing full comparison',async()=>{
 const f=await fixture((res,r,b,n)=>{
  if(n===1){r.model='wrong';return false;}
  if(n===2){res.writeHead(302,{location:'https://example.com/'});res.end();return true;}
  if(n===3){res.writeHead(200,{'content-type':'application/json'});res.end('x'.repeat(1048577));return true;}
 });
 const rows=[];
 try{const r=await runCodeReviewWorkflow({config:f.config,append:async row=>rows.push(row)});
  assert.equal(r.complete,false);assert.equal(r.comparison,null);assert.equal(r.cost.nativeUsage.generatedTokens.total,null);assert.equal(rows.filter(x=>x.kind.endsWith('stage-v1')&&x.status==='infrastructure-failure').length,3);
 }finally{await f.close();}
});
test('ledger failure prevents request and abort after intent records no HTTP attempt',async()=>{
 const f=await fixture();
 try{
  await assert.rejects(runCodeReviewWorkflow({config:f.config,append:async r=>{if(r.kind.endsWith('stage-intent-v1'))throw Error('disk');}}),/disk/);
  assert.equal(f.requests.length,0);
  const controller=new AbortController(),rows=[];
  const out=await runCodeReviewWorkflow({config:f.config,signal:controller.signal,append:async r=>{rows.push(r);if(r.kind.endsWith('stage-intent-v1'))controller.abort();}});
  assert.equal(f.requests.length,0);assert.equal(out.complete,false);assert.equal(out.cost.attempted,0);
  assert.equal(rows.find(r=>r.kind.endsWith('stage-v1')).attempted,false);
  await assert.rejects(runCodeReviewWorkflow({config:f.config,append:async r=>{if(r.kind.endsWith('stage-v1'))throw Error('disk');}}),/disk/);
  assert.equal(f.requests.length,1);
 }finally{await f.close();}
});
