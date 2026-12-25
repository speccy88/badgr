import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {buildCases,runMission,runSuite,summarize,PodmanSandbox,InfrastructureError,decodeSandboxToolEnvelope} from '../../src/enhanced/agent.js';
const mission={...buildCases('quick').find(c=>c.mode==='agent'),fixture:{},expected:{final:{kind:'exact',value:'DONE'},requiredTools:['run_python']}};
const direct=buildCases('quick').find(c=>c.mode==='direct');
const call={role:'assistant',content:null,tool_calls:[{id:'fixture-call',type:'function',function:{name:'run_python',arguments:'{"code":"pass"}'}}]};
const answer=text=>({role:'assistant',content:text});
const scripted=(...messages)=>({kind:'fixture',model:'fixture',complete:async()=>({message:messages.shift()})});
function sandbox(execute,verify=true){return {verify:async()=>({verified:verify,adapter:'fixture-not-isolated'}),async createWorkspace(files){const d=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-agent-fixture-'));for(const [name,content] of Object.entries(files)){const p=path.join(d,name);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,content);}return d;},execute,cleanup:d=>fs.rm(d,{recursive:true,force:true})};}
const unmeasured=r=>{assert.equal(r.status,'infrastructure_failure');const s=summarize([r]);assert.equal(s.measured,0);assert.equal(s.infrastructureFailures,1);assert.equal(s.strictSuccessRate,null);assert.equal(s.functionalSuccessRate,null);};
test('closed outer sandbox envelope distinguishes legitimate inner tool failure from unavailable infrastructure',()=>{
 const legitimate={response:{ok:false,result:{exitCode:1,stdout:'',stderr:'fixture assertion'}},state:{}};
 assert.deepEqual(decodeSandboxToolEnvelope({code:0,signal:null,stdout:JSON.stringify(legitimate)}),legitimate);
 assert.equal(decodeSandboxToolEnvelope({code:0,stdout:JSON.stringify({response:{ok:false,error:'missing output'},state:{}})}).response.ok,false);
 for(const r of [{code:1,stdout:'secret'},{code:null,signal:'SIGKILL',stdout:''},{code:125,stdout:''},{code:0,stdout:'malformed private output'},{code:0,stdout:'{"response":{"ok":false},"state":{}}'},{code:0,stdout:'{"response":{"ok":true,"result":"x"},"state":null}'},{code:0,stdout:'{"response":{"ok":true,"result":"x"},"state":{},"unexpected":1}'}])assert.throws(()=>decodeSandboxToolEnvelope(r),e=>e instanceof InfrastructureError&&!e.message.includes('secret')&&!e.message.includes('private'));
});
test('actual runMission keeps infrastructure tool/hidden judge errors out of measured denominator; model failure remains measured',async()=>{
 for(const run of [async()=>{throw new InfrastructureError('Operation cancelled or timed out');},async()=>{throw Error('host workspace read timed out');},async()=>({invalid:true})]){
  unmeasured(await runMission(mission,{sandbox:sandbox(run),adapter:scripted(call,answer('DONE'))}));
 }
 const legitimate=await runMission(mission,{sandbox:sandbox(async()=>({ok:false,result:{exitCode:1,stdout:'',stderr:'fixture assertion'}})),adapter:scripted(call,answer('WRONG'))});
 assert.equal(legitimate.status,'model_failure');assert.equal(summarize([legitimate]).measured,1);assert.equal(summarize([legitimate]).strictSuccessRate,0);
 const judge={...mission,fixture:{'candidate.py':'x=1'},expected:{final:{kind:'exact',value:'DONE'},python:{paths:['candidate.py'],code:'assert x==1'}}};
 unmeasured(await runMission(judge,{sandbox:sandbox(async()=>{throw new InfrastructureError('Judge timed out');}),adapter:scripted(answer('DONE'))}));
 const missing={...mission,expected:{files:{'not-created.txt':'expected'}}};
 const bad=await runMission(missing,{sandbox:sandbox(async()=>assert.fail('no tool expected')),adapter:scripted(answer('DONE'))});assert.equal(bad.status,'model_failure');assert.equal(summarize([bad]).measured,1);
});
test('actual model deadline remains measured, host/framework uncertainty and unverified isolation do not',async()=>{
 const r=await runMission(direct,{budget:{requestTimeoutMs:20,timeoutMs:1000},adapter:{kind:'fixture',model:'fixture',complete:async({signal})=>new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('fixture did not abort')),500);signal.addEventListener('abort',()=>{clearTimeout(t);reject(Error('actual request deadline'));},{once:true});})}});
 assert.equal(r.status,'timeout');assert.equal(summarize([r]).measured,1);
 const disconnected=await runMission(direct,{adapter:{complete:async()=>{throw Error('transport unavailable timed out');}}});unmeasured(disconnected);
 const framework={id:'fixture',run:async()=>({status:'unexpected-native-state',content:'DONE'})};unmeasured(await runMission(direct,{framework,adapter:scripted(answer('DONE'))}));
 const unt=summarize([{...r,status:'unknown-state'}]);assert.equal(unt.measured,0);assert.equal(unt.infrastructureFailures,1);assert.equal(unt.strictSuccessRate,null);
 let calls=0;const a={complete:async()=>{calls++;throw Error('unexpected');}};
 const s=await runSuite({cases:[mission],sandbox:sandbox(async()=>{},false),adapter:a});assert.equal(s.results[0].status,'disabled');assert.equal(s.summary.measured,0);assert.equal(calls,0);
 unmeasured(await runMission(mission,{sandbox:sandbox(async()=>{},false),adapter:a}));assert.equal(calls,0);
});
test('missing trusted workspace root after model completion is infrastructure, not wrong model output',async()=>{
 let workspace;const s=sandbox(async()=>assert.fail('no tool expected')),original=s.createWorkspace;s.createWorkspace=async files=>workspace=await original(files);
 const c={...mission,expected:{files:{'result.txt':'expected'}}};
 const r=await runMission(c,{sandbox:s,adapter:{complete:async()=>{await fs.rm(workspace,{recursive:true,force:true});return {message:answer('DONE')};}}});unmeasured(r);
});
// Controlled executable simulates the outer Podman command protocol only.
// It never runs Python, model text, shell code, a container or actual Podman.
test('actual PodmanSandbox outer command path rejects crash, malformed envelope, state and cleanup; ordinary inner error reaches model',{skip:process.platform==='win32'||process.getuid?.()===0},async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'badgr-podman-command-fixture-')),command=path.join(root,'command'),control=path.join(root,'control.json');let dir;
 try{
  const script='#!'+process.execPath+'\n'+`const fs=require('fs'),args=process.argv.slice(2),mode=JSON.parse(fs.readFileSync(${JSON.stringify(control)},'utf8')).mode;
if(args[0]==='info'){console.log(JSON.stringify({host:{security:{rootless:true},cgroupVersion:'v2'}}));return;}
if(args[0]==='image'){console.log('a'.repeat(64));return;}
if(args[0]==='rm'){process.exitCode=mode==='cleanup-failed'?1:0;return;}
if(args[0]==='container'&&args[1]==='exists'){process.exitCode=mode==='cleanup-present'?0:1;return;}
if(args[0]!=='run'){process.exitCode=125;return;}
if(args.at(-1).includes('badgr-isolation-ok')){console.log('badgr-isolation-ok');return;}
const input=JSON.parse(fs.readFileSync(0,'utf8'));
if(mode==='crash'){process.exitCode=1;return;}
if(mode==='malformed'){console.log('not-json');return;}
console.log(JSON.stringify({response:{ok:false,result:{exitCode:1,stdout:'',stderr:'synthetic inner command failure'}},state:mode==='bad-state'?{'../outside':'YQ=='}:input.state}));`;
  await fs.writeFile(command,script,{mode:0o700});const set=mode=>fs.writeFile(control,JSON.stringify({mode}));await set('normal');
  const box=new PodmanSandbox({command,image:'sha256:'+'a'.repeat(64),rootDir:root});assert.equal((await box.verify()).verified,true);dir=await box.createWorkspace({});
  for(const mode of ['crash','malformed','bad-state','cleanup-failed','cleanup-present']){await set(mode);await assert.rejects(box.execute(dir,'run_python',{code:'pass'}),InfrastructureError);}
  await set('normal');const actual=await box.execute(dir,'run_python',{code:'pass'});assert.equal(actual.ok,false);assert.equal(actual.result.exitCode,1);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('setup deadline before first model attempt stays unmeasured and late model answer cannot earn success',async()=>{
 let calls=0;const s=sandbox(async()=>assert.fail('no tool expected'));s.verify=async()=>{await new Promise(r=>setTimeout(r,35));return {verified:true};};
 const a={complete:async()=>{calls++;return {message:answer('DONE')};}};
 const noAttempt=await runMission(mission,{sandbox:s,adapter:a,budget:{timeoutMs:10,requestTimeoutMs:1000}});unmeasured(noAttempt);assert.equal(noAttempt.stats.iterations,0);assert.equal(calls,0);
 const late=await runMission(direct,{budget:{timeoutMs:1000,requestTimeoutMs:10},adapter:{complete:async()=>{await new Promise(r=>setTimeout(r,35));return {message:answer(direct.expected.final.value)};}}});
 assert.equal(late.status,'timeout');assert.equal(late.strictSuccess,false);assert.equal(late.stats.iterations,1);assert.equal(summarize([late]).measured,1);
 const noFrameworkAttempt=await runMission(direct,{framework:{id:'fixture',run:async()=>({status:'completed',content:direct.expected.final.value})},adapter:a});unmeasured(noFrameworkAttempt);assert.equal(calls,0);
});
