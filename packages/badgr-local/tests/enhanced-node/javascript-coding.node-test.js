import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {PodmanSandbox} from '../../src/enhanced/agent.js';
import {JAVASCRIPT_CASES,JS_PROTOCOL_DIGEST,jsCodingRequest,extractJavascriptSource,admitJavascriptSandbox,gradeJavascriptTrial,summarizeJavascriptCoding,createJavascriptCodingAdapter,runJavascriptCoding} from '../../src/enhanced/javascript-coding.js';
import {enhancedCli} from '../../src/enhanced/cli.js';
import {openStore} from '../../src/enhanced/store.js';

const base={model:'fixture-not-real',sandboxImageId:'sha256:'+'a'.repeat(64),nodePath:'/usr/local/bin/node',nodeSha256:'b'.repeat(64),nodeVersion:'v24.2.0'};
const cleanup={containerRemoveExitCode:0,containerExistsExitCode:1,workspaceLstatCode:'ENOENT'};
const nonce=i=>String(i).padStart(8,'0')+'-1111-2222-3333-444444444444';
function mockSandbox(t,{refuse=false,failCleanup=false,wrongValue=false,duplicate=false}={}){
 let calls=0,groups=0;
 t.mock.method(PodmanSandbox.prototype,'verifyPythonCoding',async function(){assert.equal(this.command,'/usr/bin/podman');assert.equal(this.image,base.sandboxImageId);assert.equal(this.memoryMiB,256);assert.equal(this.cpus,1);assert.equal(this.maxPids,64);if(refuse)throw Error('synthetic unavailable');return {verified:true,imageId:base.sandboxImageId,adapter:'rootless-podman',memoryMiB:256,cpus:1,maxPids:64,verification:{containerNonce:nonce(900),cleanup}};});
 t.mock.method(PodmanSandbox.prototype,'executePythonCodingGroup',async({source,code,timeoutMs})=>{
  const i=++calls,marker=/MARKER="(MODELSCOUT_JS_[a-f0-9-]+)"/.exec(code)?.[1];assert(marker);
  assert.equal(timeoutMs,12000);assert.ok(code.includes('NODE_PATH="/usr/local/bin/node"'));assert.ok(code.includes('hashlib.file_digest'));assert.ok(code.includes("candidate.py').read_bytes()"));assert.ok(code.includes("candidate.cjs').write_bytes(candidate)"));assert.ok(!code.includes('from candidate import'));assert.ok(code.includes('subprocess.run([str(p)'));assert.ok(code.includes('node_marker'));assert.ok(code.includes('a.read(30001)'));assert.ok(code.includes('arguments mutated'));assert.ok(code.includes('stdin=subprocess.DEVNULL'));assert.ok(code.includes("env={'PATH':'/usr/bin:/usr/local/bin'"));
  let payload;if(source==='MODELSCOUT_INERT_PROBE_DATA'){assert.ok(code.includes('PROBE=True'));payload={status:'probe-ok',raw:null};}
  else{groups++;assert.ok(code.includes('PROBE=False'));assert.ok(!code.includes(source));const c=JAVASCRIPT_CASES.find(c=>source===fixtureSource(c));assert(c,'Only test-owned inert source bytes accepted in fixture; never executed');const line=code.split('\n').find(l=>l.startsWith('INPUT_JSON='));const args=JSON.parse(JSON.parse(line.slice('INPUT_JSON='.length)));const g=c.groups.find(g=>JSON.stringify(g.args)===JSON.stringify(args));assert(g);payload={status:'value',raw:wrongValue?'false':JSON.stringify(g.expected)};}
  return {containerNonce:nonce(duplicate&&groups?1:i),workspaceNonce:nonce(i+100),cleanup:failCleanup&&groups?{...cleanup,containerExistsExitCode:0}:cleanup,result:{ok:true,exitCode:0,stdout:marker+':'+JSON.stringify(payload)+'\n',stderr:''}};
 });
 return {counts:()=>({calls,groups})};
}
const fixtureSource=c=>'// inert scripted test '+c.id+'\nmodule.exports = function solve(){throw new Error("not executed")};';
async function serverFor(t,{wrongAlias=false,invalid=false,oversized=false}={}){
 let hits=0;
 const s=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;const q=JSON.parse(body);hits++;assert.equal(q.tools,undefined);assert.equal(q.stream,false);const c=JAVASCRIPT_CASES.find(c=>jsCodingRequest(c.id,base.model).messages[1].content===q.messages[1].content);assert(c);if(oversized){res.write('x'.repeat(600000));res.end('x'.repeat(600000));return;}
  res.end(JSON.stringify({model:wrongAlias?'other':base.model,choices:[{message:{content:invalid?'':fixtureSource(c)},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:50}}));
 });
 await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>s.close(resolve)));
 return {config:{...base,baseUrl:'http://127.0.0.1:'+s.address().port+'/v1'},hits:()=>hits};
}
test('12 immutable original tasks across generation/debugging, each three deterministic hidden groups',async()=>{
 assert.equal(JAVASCRIPT_CASES.length,12);assert.equal(JAVASCRIPT_CASES.filter(c=>c.kind==='generation').length,6);assert.match(JS_PROTOCOL_DIGEST,/^[a-f0-9]{64}$/);
 const refs={
  'sensor-buckets':xs=>{const m=new Map;for(const [min,v] of xs){const k=Math.floor(min/10)*10,o=m.get(k)??[k,0,0];o[1]+=v;o[2]++;m.set(k,o);}return [...m.values()].sort((a,b)=>a[0]-b[0]);},
  'duration-parts':ms=>{const s=Math.floor(ms/1000);return {hours:Math.floor(s/3600),minutes:Math.floor(s/60)%60,seconds:s%60};},
  'page-slice':(xs,p,n)=>({items:xs.slice((p-1)*n,p*n),totalPages:Math.ceil(xs.length/n)}),
  'virtual-path':s=>{const a=[];for(const x of s.split('/'))if(x==='..')a.pop();else if(x&&x!=='.')a.push(x);return '/'+a.join('/');},
  'overlay-record':(a,b)=>{const m=structuredClone(a);for(const [k,v] of Object.entries(b)){m[k]=v!==null&&typeof v==='object'&&!Array.isArray(v)&&m[k]!==null&&typeof m[k]==='object'&&!Array.isArray(m[k])?refs['overlay-record'](m[k],v):structuredClone(v);}return m;},
  'batch-state':xs=>{const m=new Map(xs),r={queued:0,running:0,done:0};for(const v of m.values())r[v]++;return r;},
  'parse-switch':s=>['true','yes','1'].includes(s.trim().toLowerCase()),
  'number-order':xs=>[...new Set(xs)].sort((a,b)=>a-b),
  'unicode-length':s=>Array.from(s).length,
  'async-map':xs=>Promise.all(xs.map(async x=>x*2)),
  'decimal-cents':s=>Number(s.replace('.','')),
  'left-lookup':(ids,rows)=>{const m=new Map(rows);return ids.map(id=>m.get(id)??'missing');}
 };
 let checked=0;for(const c of JAVASCRIPT_CASES){assert.equal(c.groups.length,3);const q=jsCodingRequest(c.id,base.model);assert.equal(q.messages[1].content,c.prompt);assert.equal(q.tools,undefined);for(const g of c.groups){assert.deepEqual(await refs[c.id.slice(11)](...structuredClone(g.args)),g.expected,c.id);checked++;}}assert.equal(checked,36);
});
test('single source extraction rejects multiple candidates and control bytes, preserves format difference',()=>{
 const src='module.exports=x=>x;';
 assert.equal(extractJavascriptSource(src).source,src);assert.equal(extractJavascriptSource('Explanation\n```javascript\n'+src+'\n```').formatCompliant,false);
 for(const text of ['',src+'\0','```python\n'+src+'\n```','```js\n'+src+'\n```\n```js\n'+src+'\n```','x'.repeat(16385)])assert.equal(extractJavascriptSource(text),null);
});
test('actual local CLI + synthetic isolation fixture: exact 36 group receipts, no generated source executed on host',async t=>{
 const mock=mockSandbox(t),s=await serverFor(t),dir=await mkdtemp(join(tmpdir(),'js-suite-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const home=join(dir,'home'),config=join(dir,'config.json'),printed=[];await writeFile(config,JSON.stringify(s.config));const io={say:x=>printed.push(JSON.parse(x)),err:()=>{}};
 assert.equal(await enhancedCli(['javascript-coding','--config',config,'--home',home,'--dry-run'],io),0);assert.equal(existsSync(home),false);assert.equal(mock.counts().calls,0);assert.equal(s.hits(),0);
 assert.equal(await enhancedCli(['javascript-coding','--config',config,'--home',home,'--execute'],io),0);
 const r=printed.at(-1).payload;assert.equal(r.strict.score,100);assert.equal(r.groups.passed,36);assert.equal(r.publicationEligible,false);assert.equal(r.comparisonEligible,false);assert.deepEqual(mock.counts(),{calls:37,groups:36});assert.equal(s.hits(),12);
 const db=await openStore(home);try{const rows=db.list({kind:'plan'});assert.equal(rows.filter(r=>r.payload.kind==='javascript-coding-trial-v1').length,12);assert.equal(db.list({kind:'agent'}).length,0);assert.ok(!JSON.stringify(rows).includes('not executed'));}finally{db.close();}
});
test('missing isolation refuses before model request or candidate transport; no score',async t=>{
 const mock=mockSandbox(t,{refuse:true}),s=await serverFor(t),r=await runJavascriptCoding({config:s.config});
 assert.equal(r.status,'sandbox-unavailable');assert.equal(r.strict.score,null);assert.equal(s.hits(),0);assert.deepEqual(mock.counts(),{calls:0,groups:0});
});
test('cleanup proof failure stops remaining groups and cases, all affected groups unmeasured',async t=>{
 const mock=mockSandbox(t,{failCleanup:true}),s=await serverFor(t),r=await runJavascriptCoding({config:s.config});
 assert.equal(r.status,'partial-unmeasured');assert.equal(r.strict.score,null);assert.equal(r.trials[0].status,'judge-unavailable');assert.equal(r.groups.measured,0);assert.equal(s.hits(),1);assert.deepEqual(mock.counts(),{calls:2,groups:1});
});
test('mismatched alias is unmeasured, no candidate runs; malformed actual model answer counts failed groups',async t=>{
 const mock=mockSandbox(t),s=await serverFor(t,{wrongAlias:true}),r=await runJavascriptCoding({config:s.config});
 assert.equal(r.strict.score,null);assert.equal(r.trials[0].status,'unverified-response');assert.equal(mock.counts().groups,0);
 const good=await serverFor(t,{invalid:true}),m=await runJavascriptCoding({config:good.config});assert.equal(m.strict.score,0);assert.equal(m.groups.measured,36);assert.equal(mock.counts().groups,0);
});
test('forged response, mutated receipt or bare summary cannot create a scored cohort',async t=>{
 mockSandbox(t);const s=await serverFor(t),session=await admitJavascriptSandbox(s.config),c=JAVASCRIPT_CASES[0];
 const forged=await gradeJavascriptTrial({session,caseId:c.id,model:base.model,response:{responseModel:base.model,text:fixtureSource(c),finishReason:'stop',returnedToolCalls:0,elapsedMs:1}});
 assert.equal(forged.status,'unverified-response');assert.throws(()=>summarizeJavascriptCoding([forged]),/missing code-owned/);
 assert.throws(()=>summarizeJavascriptCoding([{...forged,groups:forged.groups.map(g=>({...g,status:'passed',passed:true}))}],{session}),/receipt differs/);
 const adapter=createJavascriptCodingAdapter(s.config);
 await assert.rejects(adapter.generate(JAVASCRIPT_CASES[1].id),/admitted JS judge/);
});
test('oversized inference response is unmeasured; no generated source enters container',async t=>{
 const mock=mockSandbox(t),s=await serverFor(t,{oversized:true}),r=await runJavascriptCoding({config:s.config});
 assert.equal(r.strict.score,null);assert.equal(mock.counts().groups,0);assert.equal(s.hits(),1);
});

test('wrong observed hidden value is measured failure, not a pass from exit code alone',async t=>{
 const mock=mockSandbox(t,{wrongValue:true}),s=await serverFor(t),r=await runJavascriptCoding({config:s.config});
 assert.equal(r.coverage.complete,true);assert.equal(r.strict.score,0);assert.equal(r.groups.measured,36);assert.ok(r.groups.passed<36);assert.equal(mock.counts().groups,36);
 assert.equal(r.observedInference.nativeUsage.generatedTokens.total,600);assert.equal(r.observedInference.nativeUsage.reasoningTokens.total,null);
});
test('duplicate group identity cannot produce a score even after apparent cleanup',async t=>{
 const mock=mockSandbox(t,{duplicate:true}),s=await serverFor(t),r=await runJavascriptCoding({config:s.config});
 assert.equal(r.strict.score,null);assert.equal(r.groups.measured,0);assert.equal(r.trials[0].status,'judge-unavailable');assert.equal(mock.counts().groups,1);
});
