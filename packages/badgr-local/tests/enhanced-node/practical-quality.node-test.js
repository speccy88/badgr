import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCases,DEFAULT_BUDGET} from '../../src/enhanced/fixtures/suites.js';
import {practicalPlan,summarizePractical} from '../../src/enhanced/practical-quality.js';
import {PRACTICAL_DOMAINS,PRACTICAL_PROTOCOL,practicalCaseHash} from '../../src/enhanced/fixtures/practical-holdout.js';
import {runSuite} from '../../src/enhanced/agent.js';
const cases=practicalPlan(), row=(c,pass=true)=>({id:c.id,caseHash:practicalCaseHash(c),version:c.version,category:c.category,seed:c.seed,mode:c.mode,budget:{...DEFAULT_BUDGET,...c.budget},status:pass?'completed':'model_failure',strictSuccess:pass,elapsedSeconds:3,isolation:c.mode==='agent'?{verified:true,imageId:'mock'}:null});
test('independent balanced 6 and 12 with no prior IDs or fixture changes',()=>{
 assert.equal(cases.length,12); assert.deepEqual(cases,buildCases(PRACTICAL_PROTOCOL));assert.deepEqual(cases,practicalPlan());
 for(const d of PRACTICAL_DOMAINS){assert.equal(practicalPlan(6).filter(c=>c.category===d).length,1);assert.equal(cases.filter(c=>c.category===d).length,2)}
 assert(cases.every(c=>!buildCases('standard',42).some(o=>o.id===c.id))); assert.throws(()=>practicalPlan(7));
});
test('exact denominators and digest separate screen from full, false is measured, missing is not',()=>{
 let a=summarizePractical({results:cases.map((c,i)=>row(c,i!==0))});assert.equal(a.strictSuccesses,11);assert.equal(a.measured,12);assert.equal(a.correctTasksPerMinute,60*11/36);assert(a.complete);
 let b=summarizePractical({cap:6,results:cases.slice(0,6).map(c=>row(c))});assert(b.complete);assert.notEqual(a.fingerprint,b.fingerprint);
 const invalid=cases.map(c=>row(c));invalid[0].caseHash='wrong';invalid[1].isolation=null;invalid[2].status='cancelled';invalid.push(invalid[3]);
 a=summarizePractical({results:invalid});assert.equal(a.measured,8);assert.equal(a.fingerprint,null);assert(!a.complete);
});
test('actual reference grader direct answers and absent sandbox remain explicit',async()=>{
 const map=new Map(cases.filter(c=>c.mode==='direct').map(c=>[c.prompt,JSON.stringify(c.expected.final.value)]));
 const r=await runSuite({level:PRACTICAL_PROTOCOL,adapter:{complete:async({messages})=>({message:{content:map.get(messages.at(-1).content)??'wrong'}})}});
 const s=summarizePractical({results:r.results});assert.equal(s.strictSuccesses,map.size);assert.equal(s.measured,map.size);assert(!s.complete);assert.equal(s.domains.find(d=>d.domain==='office').measured,0);
});
test('automation accepts explicit practical cap only; old configuration remains original protocol',async()=>{
 const {configureAutomation,readAutomationSettings}=await import('../../src/enhanced/automation.js');
 const {mkdtemp,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const home=await mkdtemp(join(tmpdir(),'badgr-practical-config-'));
 try{assert.equal(readAutomationSettings(home).promotionProtocol,'badgr.synthetic.v1');assert.throws(()=>configureAutomation({home,updates:{promotionProtocol:PRACTICAL_PROTOCOL}}),/cap/);assert.equal(configureAutomation({home,updates:{promotionMode:'heldout',promotionProtocol:PRACTICAL_PROTOCOL,promotionCases:6}}).promotionProtocol,PRACTICAL_PROTOCOL);}
 finally{await rm(home,{recursive:true,force:true});}
});
test('strict output contract rejects unauthorized additional artifact even with correct output',async()=>{
 const {mkdtemp,writeFile,rm,readFile}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const c=cases[0], sandbox={verify:async()=>({verified:true,adapter:'test-double'}),createWorkspace:async fixture=>{const dir=await mkdtemp(join(tmpdir(),'badgr-practical-'));for(const [p,v] of Object.entries(fixture))await writeFile(join(dir,p),v);return dir},execute:async(dir,name,args)=>{if(name==='inspect_json')return {ok:true,result:JSON.parse(await readFile(join(dir,args.path),'utf8'))};if(name==='write_file'){await writeFile(join(dir,args.path),args.content);return {ok:true,result:'written'}}throw Error('unexpected tool')},cleanup:dir=>rm(dir,{recursive:true,force:true})};
 const tool=(id,name,args)=>({tool_calls:[{id,type:'function',function:{name,arguments:JSON.stringify(args)}}]});
 for(const extra of [false,true]){const replies=[tool('1','inspect_json',{path:'calendar.json'}),tool('2','write_file',{path:'booking.json',content:'{"start":null,"end":null}'})];if(extra)replies.push(tool('3','write_file',{path:'extra.txt',content:'not authorized'}));replies.push({content:'DONE'});const r=await runSuite({level:PRACTICAL_PROTOCOL,cases:[c],sandbox,adapter:{complete:async()=>({message:replies.shift()})}});assert.equal(r.results[0].strictSuccess,!extra);assert.equal(r.results[0].checks.allowedFiles,!extra)}
});
