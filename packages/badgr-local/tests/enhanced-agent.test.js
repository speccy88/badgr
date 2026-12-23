import {describe,it,expect} from 'vitest';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {buildCases,runSuite,runMission,summarize,createOpenAIAdapter,PodmanSandbox,redact,InfrastructureError,ModelProtocolError} from '../src/enhanced/agent.js';
import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import {createPiDriver,createNanobotDriver,probeFramework,createFramework} from '../src/enhanced/frameworks.js';
const adapter=(replies)=>({model:'scripted-test-only',kind:'test-double',complete:async({messages})=>{
 const next=replies.shift();if(typeof next==='function')return next(messages);
 if(next===undefined)throw new Error('unexpected call');
 return {message:next,usage:{prompt_tokens:10,completion_tokens:5}};
}});
const call=(id,name,args)=>({role:'assistant',content:null,tool_calls:[{id,type:'function',function:{name,arguments:typeof args==='string'?args:JSON.stringify(args)}}]});
const response=content=>({role:'assistant',content});
function fakeSandbox(){
 let cleaned=0,executions=0;
 return {get cleaned(){return cleaned},get executions(){return executions},verify:async()=>({verified:true,adapter:'test-double-not-real-isolation'}),async createWorkspace(fixtures){
   const d=await mkdtemp(join(tmpdir(),'badgr-test-'));for(const [path,content] of Object.entries(fixtures)){const p=join(d,path);await mkdir(dirname(p),{recursive:true});await writeFile(p,content);}return d;
 },async execute(dir,name,args){
   executions++;
   if(name==='read_file'){try{return {ok:true,result:await readFile(join(dir,args.path),'utf8')};}catch{return {ok:false,error:'file missing'};}}
   if(name==='write_file'){await writeFile(join(dir,args.path),args.content);return {ok:true,result:'written'};}
   return {ok:false,error:'test double does not execute code'};
 },async cleanup(dir){cleaned++;await rm(dir,{recursive:true,force:true});}};
}
describe('benchmark cases',()=>{
 it('has distinct deterministic cases and matching research seeds',()=>{
   const all=buildCases('extended',42);expect(all.length).toBe(253);expect(new Set(all.map(c=>c.id)).size).toBe(253);expect(all).toEqual(buildCases('extended',42));
   expect(buildCases('quick').length).toBe(4);expect(buildCases('standard').length).toBe(48);
   const old=buildCases('historical-portable');expect(old.length).toBe(82);
   expect(new Set(old.map(c=>c.id)).size).toBe(82);
   expect(buildCases('historical-nanobot-27')).toHaveLength(27);
   expect(buildCases('historical-pi-numreport')).toHaveLength(1);
   const research=buildCases('historical-research-120');expect(research.length).toBe(120);expect(new Set(research.map(c=>c.seed)).size).toBe(20);
   expect(new Set(research.map(c=>c.id)).size).toBe(120);
 });
 it('scores direct responses exactly and records failed attempts',async()=>{
   const c=buildCases('quick').find(c=>c.category==='mathematics');
   const a=await runMission(c,{adapter:adapter([response(c.expected.final.value)])});
   const b=await runMission(c,{adapter:adapter([response('wrong')])});
   expect(a.strictSuccess).toBe(true);expect(b.status).toBe('model_failure');expect(b.strictSuccess).toBe(false);
   const s=summarize([{...a,elapsedSeconds:10},{...b,elapsedSeconds:20}]);expect(s.correctTasksPerMinute).toBe(2);expect(s.strictSuccessRate).toBe(.5);
 });
 it('loops through tool responses, validates independently and cleans up',async()=>{
   const c=buildCases('extended').find(c=>c.category==='multi_step_tool_calling'), sandbox=fakeSandbox();
   const output=c.expected.files['result.txt'];
   const r=await runMission(c,{sandbox,adapter:adapter([
     call('1','read_file',{path:'a.txt'}), (messages)=>{expect(messages.at(-1).role).toBe('tool');return {message:call('2','read_file',{path:'b.txt'})};},
     call('3','write_file',{path:'result.txt',content:output}),response('DONE')
   ])});
   expect(r.status).toBe('completed');expect(r.strictSuccess).toBe(true);expect(r.stats.successfulCalls).toBe(3);expect(sandbox.cleaned).toBe(1);
 });
 it('rejects traversal before dispatch and counts invalid args',async()=>{
   const c=buildCases('quick').find(c=>c.category==='basic_tool_calling'), sandbox=fakeSandbox();
   const r=await runMission(c,{sandbox,adapter:adapter([call('1','read_file',{path:'../../secret'}),call('2','fake_tool',{}),response('wrong')])});
   expect(r.stats.invalidArguments).toBe(2);expect(r.stats.hallucinatedTools).toBe(1);expect(sandbox.executions).toBe(0);expect(r.strictSuccess).toBe(false);
 });
 it('captures recovery and enforces tool budgets',async()=>{
   const c=buildCases('extended').find(c=>c.category==='error_recovery'),sandbox=fakeSandbox();
   const good=await runMission(c,{sandbox,adapter:adapter([call('1','simulated_api',{resource:'inventory'}),call('2','simulated_api',{resource:'inventory'}),response(c.api.inventory)])});
   expect(good.strictSuccess).toBe(true);expect(good.checks.recovery).toBe(true);expect(good.stats.toolFailures).toBe(1);
   const bad=await runMission(c,{sandbox,budget:{maxToolCalls:1},adapter:adapter([call('1','simulated_api',{resource:'inventory'}),call('2','simulated_api',{resource:'inventory'})])});
   expect(bad.status).toBe('budget_exceeded');expect(bad.strictSuccess).toBe(false);
 });
 it('does not execute any agent case when isolation verification fails',async()=>{
   const c=buildCases('quick').find(c=>c.mode==='agent');
   let calls=0;const a={complete:async()=>{calls++;throw Error('should not run')}};
   const r=await runSuite({cases:[c],adapter:a,sandbox:{verify:async()=>{throw new InfrastructureError('offline');},createWorkspace:async()=>{throw Error('must not execute')}}});
   expect(r.results[0].status).toBe('disabled');expect(r.summary.measured).toBe(0);expect(calls).toBe(0);
   const strict=await runMission(c,{adapter:a});expect(strict.status).toBe('infrastructure_failure');expect(calls).toBe(0);
 });
 it('checks semantic JSON independently of serialization',async()=>{
   const c={...buildCases('quick').find(c=>c.mode==='agent'),fixture:{},expected:{jsonFiles:{'out.json':{a:1,b:2}},requiredTools:['write_file']}};
   const r=await runMission(c,{sandbox:fakeSandbox(),adapter:adapter([call('1','write_file',{path:'out.json',content:'{ "b":2, "a":1 }'}),response('OK')])});
   expect(r.strictSuccess).toBe(true);
 });
 it('does not classify successful tool call as successful mission if artifact is wrong',async()=>{
   const c=buildCases('extended').find(c=>c.category==='file_manipulation');
   const r=await runMission(c,{sandbox:fakeSandbox(),adapter:adapter([call('1','write_file',{path:'config/app.ini',content:'bad'}),response('DONE')])});
   expect(r.stats.successfulCalls).toBe(1);expect(r.strictSuccess).toBe(false);expect(r.functionalSuccess).toBe(false);
 });
 it('scores the intended failed read and forbids inventing missing file',async()=>{
   const c=buildCases('historical-portable').find(c=>c.id==='capabilities-missing-file');
   const sandbox=fakeSandbox();
   const r=await runMission(c,{sandbox,adapter:adapter([call('1','read_file',{path:'absent.txt'}),call('2','write_file',{path:'result.json',content:JSON.stringify(c.expected.jsonFiles['result.json'])}),response('DONE')])});
   expect(r.strictSuccess).toBe(true);expect(r.checks.requiredErrors).toBe(true);
   const bad=await runMission(c,{sandbox:fakeSandbox(),adapter:adapter([call('1','write_file',{path:'absent.txt',content:'fabricated'}),call('2','read_file',{path:'absent.txt'}),call('3','write_file',{path:'result.json',content:JSON.stringify(c.expected.jsonFiles['result.json'])}),response('DONE')])});
   expect(bad.strictSuccess).toBe(false);expect(bad.checks.noForbiddenFiles).toBe(false);
 });
 it('count malformed model protocol as measured failure, not infrastructure',async()=>{
   const c=buildCases('quick')[0];
   const r=await runMission(c,{adapter:adapter([{role:'assistant',content:{invalid:true}}])});
   expect(r.status).toBe('model_protocol_failure');expect(summarize([r]).measured).toBe(1);
   const p=await runMission(c,{adapter:{complete:async()=>{throw new ModelProtocolError('bad response')}}});
   expect(p.status).toBe('model_protocol_failure');
 });
 it('requires ordered output markers in distinct actual execution events',async()=>{
   const c={...buildCases('quick').find(c=>c.mode==='agent'),fixture:{},expected:{requiredOutputMarkers:['FAIL','PASS'],requireRecovery:true,requiredTools:['run_python']}};
   const sandbox=fakeSandbox();let count=0;
   sandbox.execute=async()=>++count===1?{ok:false,result:{stderr:'FAIL PASS'}}:{ok:true,result:{stdout:'WRONG'}};
   const r=await runMission(c,{sandbox,adapter:adapter([call('1','run_python',{code:'anything'}),call('2','run_python',{code:'anything else'}),response('DONE')])});
   expect(r.checks.outputMarkers).toBe(false);expect(r.strictSuccess).toBe(false);
 });
 it('reports unavailable optional frameworks explicitly without invoking native CLI',async()=>{
   const options={frameworkSandbox:{verify:async()=>{throw Error('no verified container')}}};const c=await probeFramework('nanobot',options);expect(c.available).toBe(false);await expect(createFramework('nanobot',options)).rejects.toThrow('cannot be enabled');
   const pi=await probeFramework('pi',{depsDir:'/nonexistent'});expect(pi.available).toBe(false);
 });
 it.skipIf(!process.env.BADGR_PI_DEPS_DIR)('native Pi core executes same instrumented multi-turn loop without default tools',async()=>{
   const framework=await createPiDriver({depsDir:process.env.BADGR_PI_DEPS_DIR});
   const c=buildCases('quick').find(c=>c.mode==='agent'),sandbox=fakeSandbox();
   const r=await runMission(c,{framework,sandbox,adapter:adapter([call('1','read_file',{path:'answer.txt'}),messages=>{expect(messages.at(-1).role).toBe('tool');expect(messages.at(-1).content).toContain(c.expected.final.value);return {message:response(c.expected.final.value)};}])});
   expect(r.strictSuccess).toBe(true);expect(r.framework).toBe('pi-core');expect(sandbox.executions).toBe(1);
 });
 it.skipIf(!process.env.BADGR_PI_DEPS_DIR)('Pi rejected tool requests never execute and are counted',async()=>{
   const framework=await createPiDriver({depsDir:process.env.BADGR_PI_DEPS_DIR});
   const c=buildCases('quick').find(c=>c.mode==='agent'),sandbox=fakeSandbox();
   const r=await runMission(c,{framework,sandbox,adapter:adapter([call('1','unknown_tool',{}),call('2','read_file',{path:'answer.txt'}),response(c.expected.final.value)])});
   expect(r.strictSuccess).toBe(true);expect(r.stats.hallucinatedTools).toBe(1);expect(sandbox.executions).toBe(1);
 });
 it.skipIf(!process.env.BADGR_NANOBOT_PYTHON)('native Nanobot AgentRunner sends model and tool RPC only (scripted adapter)',async()=>{
   const frameworkSandbox={
     verify:async()=>({verified:true,adapter:'trusted-test-process-not-real-isolation'}),
     async runRpc({workerSource,input,onRequest}){
       const dir=await mkdtemp(join(tmpdir(),'badgr-nanobot-test-'));
       const child=spawn(process.env.BADGR_NANOBOT_PYTHON,['-I','-B','-c',workerSource],{cwd:dir,env:{HOME:dir,PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['pipe','pipe','pipe']});
       let errorText='',final;
       const close=new Promise(res=>child.once('close',res));
       child.stderr.on('data',d=>errorText+=d);
       child.stdin.write(JSON.stringify(input)+'\n');
       try{
         for await(const line of createInterface({input:child.stdout})){
           const e=JSON.parse(line);
           if(e.type==='request')child.stdin.write(JSON.stringify({id:e.id,result:await onRequest(e.kind,e.payload)})+'\n');
           else if(e.type==='done'){final=e.result;child.stdin.end();}
           else throw Error(e.error);
         }
         expect(await close).toBe(0);return final;
       }finally{child.kill('SIGKILL');await rm(dir,{recursive:true,force:true});}
     }
   };
   const framework=await createNanobotDriver({frameworkSandbox});
   const c=buildCases('quick').find(c=>c.mode==='agent'),sandbox=fakeSandbox();
   const r=await runMission(c,{framework,sandbox,adapter:adapter([call('1','read_file',{path:'answer.txt'}),messages=>{expect(messages.at(-1).role).toBe('tool');expect(messages.at(-1).content).toContain(c.expected.final.value);return {message:response(c.expected.final.value),usage:{prompt_tokens:15,completion_tokens:1},finishReason:'stop'};}])});
   expect(r.strictSuccess).toBe(true);expect(r.framework).toBe('nanobot-runner');expect(sandbox.executions).toBe(1);
 });
 it('expires missing container executable safely and redacts credentials',async()=>{
   const sandbox=new PodmanSandbox({command:'badgr-nonexistent-container-executable'});
   await expect(sandbox.verify()).rejects.toThrow('Sandbox unavailable');
   expect(redact({authorization:'test',text:'fake sk-proj-0123456789abcdef'})).toEqual({authorization:'[REDACTED]',text:'fake [REDACTED]'});
   expect(()=>createOpenAIAdapter({baseUrl:'https://example.com/v1',model:'test'})).toThrow('Remote endpoint');
   expect(()=>createOpenAIAdapter({model:'test',extensions:{messages:[]}})).toThrow('Cannot override');
 });
});
