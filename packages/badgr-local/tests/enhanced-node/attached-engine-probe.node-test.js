import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createAttachedEngineAdapter} from '../../src/enhanced/engine-platform.js';
import {probeAttachedMetadata} from '../../src/enhanced/attached-engine-probe.js';

const fixture=async(handler,run)=>{
 const server=http.createServer(handler);server.listen(0,'127.0.0.1');await once(server,'listening');
 try{return await run('http://127.0.0.1:'+server.address().port,server);}
 finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
};
const json=(res,value)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
const row=(engine,url,options={})=>createAttachedEngineAdapter(engine,{baseURL:url,...options});
const checkFailed=(v,reason)=>{assert.equal(v.availability,'probe-failed');assert.equal(v.admission.reason,reason);assert.equal(v.admission.state,'blocked');assert.equal(v.protocol.modelCount,null);assert.equal(v.identity.version,null);assert.equal(v.identity.probeDigest,null);};
test('actual loopback protocol GETs only, Ollama version and strict rosters, no native model identity or generation',async()=>{
 const requests=[];
 await fixture((req,res)=>{requests.push([req.method,req.url,req.headers.authorization]);if(req.url==='/api/tags')json(res,{models:[{name:'local-model'},{name:'remote',remote_host:'external.example'},{name:'hosted:cloud'}]});else if(req.url==='/api/version')json(res,{version:'0.34.4'});else json(res,{data:[{id:'fixture-private-model'},{id:'hosted/cloud'}],version:'not-runtime-proof'});},async url=>{
  const a=row('ollama',url,{apiKey:'synthetic-fixture-token'}),o=await a.probe();assert.equal(o.protocol.modelCount,1);assert.equal(o.identity.version,'0.34.4');assert.equal(o.availability,'probe-verified');assert.equal(o.admission.state,'blocked');assert.equal(o.identity.executableDigest,null);assert.equal(o.identity.probeDigest,null);assert.equal(o.capabilities.backends.state,'unknown');assert.equal(a.load,undefined);assert.equal(a.generate,undefined);
  const x=await row('vllm',url.replace('127.0.0.1','localhost')+'/v1').probe();assert.equal(x.protocol.modelCount,1);assert.equal(x.identity.version,null);assert.equal(x.implementationFamily,'unknown');assert.doesNotMatch(JSON.stringify(x),/fixture-private-model|synthetic-fixture-token|localhost/);
  assert.deepEqual(requests,[['GET','/api/tags','Bearer synthetic-fixture-token'],['GET','/api/version','Bearer synthetic-fixture-token'],['GET','/v1/models',undefined]]);
 });
});
test('reject remote, DNS ambiguous, credentials, obfuscated and ambiguous loopback URLs before issuing any request',async()=>{
 for(const url of ['http://example.invalid','http://127.1','http://2130706433','http://0x7f000001','http://127.0.0.1.example.invalid','http://localhost.','http://127.0.0.1@localhost','http://localhost?q=1','http://localhost#x','http://localhost\\evil','http://127.0.0.2']){
  assert.throws(()=>row('vllm',url),/loopback/i);await assert.rejects(probeAttachedMetadata(url),/loopback/i);
 }
});
test('malformed or missing model rosters, duplicate IDs, malformed provided version and JSON failures stay categorical',async()=>{
 for(const [engine,reply,reason] of [['ollama',{},'invalid-model-roster'],['ollama',{models:[{id:'a'}]},'invalid-model-roster'],['vllm',{data:[null]},'invalid-model-roster'],['vllm',{data:[{id:'a'},{id:'a'}]},'invalid-model-roster'],['vllm',{data:Array.from({length:4097},(_,i)=>({id:String(i)}))},'invalid-model-roster'],['ollama',{models:[]},'invalid-version']]){
  await fixture((req,res)=>json(res,req.url==='/api/version'?{version:{secret:'no raw values'}}:reply),async url=>checkFailed(await row(engine,url).probe(),reason));
 }
 await fixture((req,res)=>{res.setHeader('Content-Type','application/json');res.end('{invalid');},async url=>checkFailed(await row('vllm',url).probe(),'invalid-json'));
});
test('reject redirects without following them, oversized headers/body and compressed responses',async()=>{
 let requests=0;
 await fixture((req,res)=>{requests++;res.writeHead(302,{location:'/never'});res.end();},async url=>checkFailed(await row('vllm',url).probe(),'redirect-denied'));assert.equal(requests,1);
 await fixture((req,res)=>{res.writeHead(200,{'Content-Type':'application/json','X-Oversize':'x'.repeat(17000)});res.end('{}');},async url=>checkFailed(await row('vllm',url).probe(),'header-limit'));
 await fixture((req,res)=>{res.writeHead(200,{'Content-Type':'application/json','Content-Length':String(2*2**20+1)});res.end('x');},async url=>checkFailed(await row('vllm',url).probe(),'body-limit'));
 await fixture((req,res)=>{res.writeHead(200,{'Content-Type':'application/json'});res.write('x'.repeat(2**20));res.end('x'.repeat(2**20+1));},async url=>checkFailed(await row('vllm',url).probe(),'body-limit'));
 await fixture((req,res)=>{res.writeHead(200,{'Content-Type':'application/json','Content-Encoding':'gzip'});res.end('not decoded');},async url=>checkFailed(await row('vllm',url).probe(),'unsupported-response'));
});
test('outer cancellation during streaming response and absolute deadline shut down the GET; no second request on refusal',async()=>{
 let controller=new AbortController(),requests=0;
 await fixture((req,res)=>{requests++;res.writeHead(200,{'Content-Type':'application/json'});res.write('{"models":[');setTimeout(()=>controller.abort(),30);},async url=>checkFailed(await row('ollama',url).probe({signal:controller.signal}),'cancelled'));assert.equal(requests,1);
 await fixture((req,res)=>{res.writeHead(200,{'Content-Type':'application/json'});res.write('{"data":[');},async url=>{const start=Date.now();checkFailed(await row('vllm',url).probe(),'deadline-exceeded');assert.ok(Date.now()-start<8000);});
});
test('actual CLI archives a categorical failed borrowed capability and never stores endpoint body/model/auth or scores',async()=>{
 const cli=fileURLToPath(new URL('../../bin/badgr-local.js',import.meta.url)),run=promisify(execFile),root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-endpoint-cli-')),home=path.join(root,'private');
 try{await fixture((req,res)=>json(res,{private:'synthetic-private-endpoint-body'}),async url=>{
  const failed=await run(process.execPath,[cli,'enhance','engine-probe','--home',home,'--engine','ollama','--endpoint',url,'--archive'],{timeout:15000}).then(()=>null,e=>e);
  assert.equal(failed.code,2);const v=JSON.parse(failed.stdout);checkFailed(v,'invalid-model-roster');assert.match(v.archiveId,/^engine-capability-/);assert.doesNotMatch(failed.stdout,/synthetic-private-endpoint-body|127\.0\.0\.1/);
  const archive=JSON.parse((await run(process.execPath,[cli,'enhance','engine-archive','--home',home],{timeout:10000})).stdout);assert.equal(archive.local.length,0);assert.equal(archive.capabilities.length,1);assert.equal(archive.capabilities[0].availability,'probe-failed');assert.equal(archive.capabilities[0].admissionState,'blocked');assert.equal(archive.capabilities[0].measurementScope,'none-metadata-only');assert.doesNotMatch(JSON.stringify(archive),/synthetic-private-endpoint-body|127\.0\.0\.1/);
 });}finally{await fs.rm(root,{recursive:true,force:true});}
});
test('early status/header rejection and later peer reset settle once, consume terminal errors, and discard partial body',async()=>{
 for(const [status,headers,reason] of [[503,{'Content-Type':'application/json'},'http-status'],[200,{'Content-Type':'text/plain'},'unsupported-response'],[200,{'Content-Type':'application/json','Content-Length':String(2*2**20+1)},'body-limit'],[200,{'Content-Type':'application/json','Content-Length':'20'},'incomplete-response']]){
  await fixture((req,res)=>{res.writeHead(status,headers);res.write('x');const socket=res.socket;setTimeout(()=>socket.destroy(),30);},async url=>{checkFailed(await row('vllm',url).probe(),reason);await new Promise(resolve=>setTimeout(resolve,50));});
 }
});
test('actual CLI cancellation during socket body never appends the requested archive or creates its home',async()=>{
 const {enhancedCli}=await import('../../src/enhanced/cli.js'),root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-endpoint-cancel-')),home=path.join(root,'private'),output=[];
 try{await fixture((req,res)=>{res.writeHead(200,{'Content-Type':'application/json'});res.write('{"models":[');setTimeout(()=>process.emit('SIGINT'),20);},async url=>{
  const code=await enhancedCli(['engine-probe','--home',home,'--engine','ollama','--endpoint',url,'--archive'],{say:x=>output.push(x),err:x=>assert.fail(x)});
  assert.equal(code,130);assert.equal(output.length,1);const v=JSON.parse(output[0]);checkFailed(v,'cancelled');assert.equal(v.archiveId,undefined);await assert.rejects(fs.stat(home),{code:'ENOENT'});
 });}finally{await fs.rm(root,{recursive:true,force:true});}
});
