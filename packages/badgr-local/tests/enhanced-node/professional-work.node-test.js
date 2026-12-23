import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {runMission} from '../../src/enhanced/agent.js';
import {buildProfessionalCases,selectProfessionalCases,summarizeProfessionalScorecard,runProfessionalStudy,PROFESSIONAL_DOMAINS,PROFESSIONAL_PROTOCOL} from '../../src/enhanced/professional-work.js';
import {DEFAULT_BUDGET} from '../../src/enhanced/fixtures/suites.js';
const cases=buildProfessionalCases(),budget={maxTokens:768};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function observed(c,ok=true,extra={}){
 return {id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,budget:{...DEFAULT_BUDGET,...c.budget,...budget},fixtureHash:hash(c.fixture),...(c.priorMessages?{priorMessagesHash:hash(c.priorMessages)}:{}),strictSuccess:ok,status:ok?'completed':'model_failure',elapsedSeconds:2,framework:'reference',adapter:'fixture',isolation:c.mode==='agent'?{verified:true,imageId:'mock'}:null,...extra};
}
test('24 distinct professional cases, round-robin 8/16/24, original fixed fixtures',()=>{
 assert.equal(cases.length,24);assert.deepEqual(cases,buildProfessionalCases());assert.equal(new Set(cases.map(c=>c.id)).size,24);
 for(const cap of [8,16,24])for(const d of PROFESSIONAL_DOMAINS)assert.equal(selectProfessionalCases(cap).filter(c=>c.category===d).length,cap/8);
 assert.throws(()=>selectProfessionalCases(9));
 assert.equal(cases.filter(c=>c.category==='agent_memory_state').every(c=>c.priorMessages?.length===2),true);
 expectSafeFixtures();
});
function expectSafeFixtures(){
 assert(cases.every(c=>c.version===PROFESSIONAL_PROTOCOL&&c.license==='Apache-2.0'));
 assert(cases.filter(c=>c.category==='spreadsheet_tabular').every(c=>Object.keys(c.expected.files).every(p=>p.endsWith('.csv'))));
}
test('professional denominator and protocol remain separate, partial and unmeasured explicit',()=>{
 const full=summarizeProfessionalScorecard({results:cases.map((c,i)=>observed(c,i!==0)),budget});assert.equal(full.complete,true);assert.equal(full.expected,24);assert.equal(full.rows.length,8);
 const data=full.rows.find(r=>r.domain==='data_analytics');assert.equal(data.measured,3);assert.equal(data.strictSuccesses,2);assert.equal(data.correctTasksPerMinute,20);
 assert.equal(full.capabilities.multimodal,'not_measured');assert.equal(full.capabilities.native_xlsx,'not_measured');
 const partial=summarizeProfessionalScorecard({results:selectProfessionalCases(8).slice(0,3).map(c=>observed(c)),budget,cap:8});
 assert(partial.rows.every(r=>r.fingerprint===null));assert.equal(partial.requested,8);assert.equal(partial.expected,24);assert.equal(partial.rows[7].correctTasksPerMinute,null);
});
test('wrong prior history digest, mismatch fixture, unverified sandbox, duplicates and cancellation never count',()=>{
 const trials=cases.map(c=>observed(c));
 trials[0].fixtureHash='wrong';trials[1].isolation=null;trials[2].status='cancelled';trials[3].priorMessagesHash='wrong';
 trials.push(trials[4]);
 const r=summarizeProfessionalScorecard({results:trials,budget});
 assert.equal(r.rows.filter(row=>row.status==='partial').length,5);
 assert.equal(r.rows[3].measured,2);
});
test('same protocol full fingerprint independent of success; budget and sandbox changes separate cohorts',()=>{
 const f=extras=>summarizeProfessionalScorecard({results:cases.map(c=>observed(c,true,extras(c))),budget});
 const a=f(()=>({})),b=f(()=>({strictSuccess:false,status:'model_failure'})),c=f(()=>({isolation:{verified:true,imageId:'other'}}));
 assert.equal(a.rows[0].fingerprint,b.rows[0].fingerprint);assert.notEqual(a.rows[0].fingerprint,c.rows[0].fingerprint);
});
// This fake sandbox interprets only fixed test fixture reads/writes. No arbitrary code.
function testSandbox(){
 return {verify:async()=>({verified:true,imageId:'fixture-only'}),createWorkspace:async fixtures=>{
  const p=await fs.mkdtemp(path.join(tmpdir(),'badgr-professional-test-'));
  for(const [name,value] of Object.entries(fixtures))await fs.writeFile(path.join(p,name),value);return p;
 },execute:async(p,name,args)=>{
  assert(['project.json','note.txt','output.json'].includes(args.path));const file=path.join(p,args.path);
  if(name==='inspect_json')return {ok:true,result:JSON.parse(await fs.readFile(file,'utf8'))};
  if(name==='read_file')return {ok:true,result:await fs.readFile(file,'utf8')};
  if(name==='write_file'){await fs.writeFile(file,args.content);return {ok:true,result:'written'}}
  throw Error('test cannot run arbitrary commands');
 },cleanup:p=>fs.rm(p,{recursive:true,force:true})};
}
const call=(name,args,i)=>({message:{tool_calls:[{id:String(i),type:'function',function:{name,arguments:JSON.stringify(args)}}]},finishReason:'tool_calls'});
test('synthetic prior conversation actually reaches adapter; ordered tool calls and artifact validate, wrong ordering fails',async()=>{
 const mission=cases.find(c=>c.id.endsWith('/prior-format'));
 const sequence=[['inspect_json',{path:'project.json'}],['read_file',{path:'note.txt'}],['write_file',{path:'output.json',content:JSON.stringify({id:'Orion',version:3,release:true})}]];
 async function trial(seq){let i=0;
  const r=await runMission(mission,{sandbox:testSandbox(),adapter:{complete:async({messages})=>{
   assert.deepEqual(messages.slice(1,3),mission.priorMessages);
   const item=seq[i++];return item?call(...item,i):{message:{content:'DONE'},finishReason:'stop'};
  }}});
  assert.equal(r.priorMessagesHash,hash(mission.priorMessages));return r;
 }
 const good=await trial(sequence);assert.equal(good.strictSuccess,true);assert.equal(good.checks.requiredReads,true);
 const bad=await trial([sequence[2],sequence[1],sequence[0]]);assert.equal(bad.strictSuccess,false);assert.equal(bad.checks.requiredToolSequence,false);
 await assert.rejects(runMission({...mission,priorMessages:[{role:'system',content:'bad'}]},{adapter:{complete:async()=>{throw Error('never')}}}),/Invalid bounded/);
});
test('direct evaluator works without sandbox and leaves all executable cases unmeasured',async()=>{
 const answers=new Map(cases.filter(c=>c.mode==='direct').map(c=>[c.prompt,JSON.stringify(c.expected.final.value)]));
 const result=await runProfessionalStudy({adapter:{complete:async({messages})=>({message:{content:answers.get(messages.at(-1).content)},finishReason:'stop'})},maxStudyMs:30000,budget});
 assert.equal(result.results.length,24);assert.equal(result.professionalScorecard.rows.find(r=>r.domain==='reasoning_instruction').strictSuccessRate,1);
 assert.equal(result.professionalScorecard.rows.find(r=>r.domain==='accounting').status,'not_measured');
});
