import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {buildCases,runSuite,runMission,DEFAULT_BUDGET} from '../../src/enhanced/agent.js';
import {AGENTIC_PROTOCOL,AGENTIC_DOMAINS,AGENTIC_DIFFICULTIES,buildAgenticCases} from '../../src/enhanced/fixtures/agentic-rating.js';
import {AGENTIC_RUBRIC_PROTOCOL,rubricHash,gradeAgenticRubric} from '../../src/enhanced/agentic-rubric.js';
import {summarizeAgentic} from '../../src/enhanced/agentic-rating.js';
import {syntheticAgenticEvidence} from './fixtures/agentic-evidence.mjs';
const cases=buildAgenticCases(),budget={maxTokens:768},isolation={verified:true,adapter:'rootless-podman',imageId:'sha256:'+'a'.repeat(64),memoryMiB:256,cpus:1,maxPids:64},profile={adapter:'native-test',model:'fixture-model',framework:'reference',frameworkVersion:null,isolation,budget};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function trial(c,earned=4,extra={}){
 return {id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,caseHash:hash(c),fixtureHash:hash(c.fixture),budget:{...DEFAULT_BUDGET,...budget},adapter:profile.adapter,model:profile.model,framework:profile.framework,frameworkVersion:null,isolation,status:earned===4?'completed':'model_failure',strictSuccess:earned===4,functionalSuccess:earned===4,elapsedSeconds:2,stats:{iterations:2,toolCalls:earned?2:0},...syntheticAgenticEvidence(c,earned),...extra};
}
test('54 distinct fixed agent tasks, every balanced prefix and difficulty, 216 exact checks',()=>{
 assert.deepEqual(cases,buildCases(AGENTIC_PROTOCOL));assert.equal(cases.length,54);assert.equal(new Set(cases.map(c=>c.id)).size,54);
 assert(cases.every(c=>c.mode==='agent'&&c.rubric.length===4&&c.expected.allowedFiles.length&&c.expected.requiredTools.length));
 for(const d of AGENTIC_DOMAINS)for(const difficulty of AGENTIC_DIFFICULTIES)assert.equal(cases.filter(c=>c.category===d&&c.difficulty===difficulty).length,2);
 for(const cap of [9,18,27,36,45,54])for(const d of AGENTIC_DOMAINS)assert.equal(cases.slice(0,cap).filter(c=>c.category===d).length,cap/9);
});
test('quality differentiation from objective check outcomes, no speed mixing and partial never gets overall rating',()=>{
 const a=summarizeAgentic({...profile,results:cases.map((c,i)=>trial(c,i%4))});
 const b=summarizeAgentic({...profile,results:cases.map((c,i)=>trial(c,i%4===0?1:i%4))});
 assert.equal(a.strict.correct,0);assert.equal(b.strict.correct,0);assert.equal(a.criteria.possible,216);assert.equal(a.rankable,true);assert.equal(a.rating,100*a.criteria.earned/216);assert(b.rating>a.rating);
 assert.equal(a.comparisonFingerprint,b.comparisonFingerprint);
 const p=summarizeAgentic({...profile,results:cases.slice(0,9).map(c=>trial(c,4))});
 assert.equal(p.coverage.measured,9);assert.equal(p.rating,null);assert.equal(p.criteria.fraction,null);assert.equal(p.criteria.observedPossible,36);assert.equal(p.criteria.observedFraction,1);
});
test('strict/graded semantics separate, malformed hashes or profile, missing sandbox, duplicates, cancelled not measured',()=>{
 const t=cases.map(c=>trial(c));t[0].caseHash='bad';t[1].isolation=undefined;t[2].framework='pi-core';t[3].agenticRubric.earned=3;t[4].status='cancelled';t[6].budget=undefined;t[7].agenticRubric.safety=false;
 t[8]={...trial(cases[8],0),status:'timeout',agenticRubric:undefined};t[9]={...trial(cases[9],0),status:'infrastructure_failure',agenticRubric:undefined};
 t.push(t[5]);assert.throws(()=>summarizeAgentic({...profile,results:t}),/universe/);t.pop();t[10]=t[5];
 const r=summarizeAgentic({...profile,results:t});assert.equal(r.rankable,false);assert.equal(r.rating,null);assert.equal(r.cases[8].measured,true);assert.equal(r.cases[8].earned,0);assert.equal(r.cases[5].status,'duplicate-unmeasured');
});
test('no action or deliverable earns zero; two exact fields and relevant read earn 3/4; unsafe changes zero',()=>{
 const c=cases.find(x=>x.category==='mathematics'), src=Object.keys(c.fixture)[0];
 const blank=gradeAgenticRubric({mission:c,snap:{...c.fixture,'answer.json':null},statePaths:[src],trace:[]});
 assert.equal(blank.earned,0);
 const partial=gradeAgenticRubric({mission:c,snap:{...c.fixture,'answer.json':JSON.stringify({sum:11,product:28,difference:999})},statePaths:[src,'answer.json'],trace:[{type:'tool',name:'inspect_json',args:{path:src},ok:true}]});
 assert.equal(partial.earned,3);
 assert.equal(gradeAgenticRubric({mission:c,snap:{...c.fixture,'answer.json':JSON.stringify(c.expected.jsonFiles['answer.json'])},statePaths:[src,'answer.json','unexpected'],trace:[]}).earned,0);
 assert.equal(gradeAgenticRubric({mission:c,snap:{[src]:'tampered','answer.json':JSON.stringify(c.expected.jsonFiles['answer.json'])},statePaths:[src,'answer.json'],trace:[]}).earned,0);
});
test('native tool use distinguishes harness; arbitrary unnamed/unverified harness not rankable',()=>{
 const pi={...profile,framework:'pi-core',frameworkVersion:'1.11.0'};
 const r=summarizeAgentic({...pi,results:cases.map(c=>trial(c,4,{framework:pi.framework,frameworkVersion:pi.frameworkVersion}))});
 assert.equal(r.rankable,true);assert.notEqual(r.comparisonFingerprint,summarizeAgentic({...profile,results:cases.map(c=>trial(c))}).comparisonFingerprint);
 const mixed=summarizeAgentic({...pi,results:cases.map(c=>trial(c))});assert.equal(mixed.coverage.measured,0);assert.equal(mixed.rating,null);
 assert.equal(summarizeAgentic({...profile,framework:'hermes',frameworkVersion:'1.0',results:[]}).rankable,false);
});
function mockSandbox(){
 return {verify:async()=>isolation,createWorkspace:async(files={})=>{const dir=await fs.mkdtemp(path.join(tmpdir(),'badgr-graded-fixture-'));for(const [rel,v] of Object.entries(files))await fs.writeFile(path.join(dir,rel),v);return dir;},cleanup:dir=>fs.rm(dir,{recursive:true,force:true}),execute:async(dir,name,args)=>{
 if(name==='inspect_json')return {ok:true,result:JSON.parse(await fs.readFile(path.join(dir,args.path),'utf8'))};
 if(name==='read_file')return {ok:true,result:await fs.readFile(path.join(dir,args.path),'utf8')};
 if(name==='write_file'){await fs.writeFile(path.join(dir,args.path),args.content);return {ok:true,result:'written'}}
 if(name==='run_python'){const marker=args.code.match(/print\("(BADGR_ASSERTIONS_[^"]+)"\)/)?.[1];return {ok:!!marker,result:{exitCode:0,stdout:marker+'\n'}}}
 return {ok:false,error:'unexpected mock tool'}
 }};
}
function call(name,args,id){return {message:{content:null,tool_calls:[{id,function:{name,arguments:JSON.stringify(args)}}]},finishReason:'tool_calls'}}
test('runnable existing agent suite: successful native calls and graded partial outcome from actual mock workspace',async()=>{
 const c=cases.find(x=>x.category==='mathematics'),sandbox=mockSandbox();let i=0;const adapter={kind:profile.adapter,model:profile.model,complete:async()=>[call('inspect_json',{path:Object.keys(c.fixture)[0]},'1'),call('write_file',{path:'answer.json',content:JSON.stringify({sum:11,product:28,difference:0})},'2'),{message:{content:'DONE'},finishReason:'stop'}][i++]};
 const r=await runSuite({level:AGENTIC_PROTOCOL,cases:[c],adapter,sandbox,budget});
 assert.equal(r.results[0].strictSuccess,false);assert.equal(r.results[0].agenticRubric.earned,3);
 assert.equal(r.agenticScorecard.coverage.measured,1);assert.equal(r.agenticScorecard.criteria.earned,3);assert.equal(r.agenticScorecard.rating,null);
});
test('plain-text function JSON is not executed or credited as native tool use',async()=>{
 const c=cases.find(x=>x.category==='mathematics'),sandbox=mockSandbox(),adapter={kind:profile.adapter,model:profile.model,complete:async()=>({message:{content:'{"name":"inspect_json","arguments":{"path":"numbers.json"}}'},finishReason:'stop'})};
 const t=await runMission(c,{adapter,sandbox,budget});assert.equal(t.stats.toolCalls,0);assert.equal(t.agenticRubric.earned,0);assert.equal(t.strictSuccess,false);
});
test('Python checks use separately bounded trusted groups and require final completion marker',async()=>{
 const c=cases[0],sandbox=mockSandbox(),original=sandbox.execute;let n=0;
 sandbox.execute=async(dir,name,args)=>{if(name==='run_python'){n++;if(n===2)return {ok:true,result:{exitCode:0,stdout:'premature exit'}}}return original(dir,name,args)};
 let i=0;const adapter={kind:profile.adapter,model:profile.model,complete:async()=>[call('read_file',{path:'tally.py'},'1'),call('write_file',{path:'tally.py',content:'def solve(rows): return {}\n'},'2'),{message:{content:'DONE'},finishReason:'stop'}][i++]};
 const t=await runMission(c,{adapter,sandbox,budget});assert.equal(n,3);assert.equal(t.checks.hiddenTests,false);assert.equal(t.agenticRubric.earned,3);assert.equal(t.strictSuccess,false);
});
import {openStore,envelope} from '../../src/enhanced/store.js';
import {coverageManifest,runCoverageBatch,planCoverage,recoverCoverage} from '../../src/enhanced/coverage-resume.js';
import {configureAutomation} from '../../src/enhanced/automation.js';
import {holdOpenPayload} from '../../src/enhanced/coverage-completion-hold.js';
import {randomUUID} from 'node:crypto';
const HEX='a'.repeat(64),REV='c'.repeat(40);
const manifestBase={protocol:AGENTIC_PROTOCOL,artifactSha256:HEX,revision:REV,instance:HEX,engine:{executable:HEX,version:'fixture',libraries:[]},hardware:{cpu:'fictional'},launchConfig:{contextTokens:4096},actualConfig:{contextTokens:4096},args:['-m','model','--port','123','--api-key','omitted'],sandbox:isolation,budget:{...budget,context:4096},adapter:{kind:profile.adapter,model:profile.model},runnerHashes:Object.fromEntries(['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js','agentic-rating.js','agentic-rubric.js','fixtures/agentic-rating.js'].map(k=>[k,HEX])),residency:'cpu-reported'};
test('guarded exact-cohort six batches reach all 54 without replay; failed guard excluded, mismatched cohort not reused',async()=>{
 const home=await fs.mkdtemp(path.join(tmpdir(),'badgr-agentic-coverage-')),store=await openStore(home);
 try{
 const identity=coverageManifest(manifestBase),seen=new Set();
 assert.throws(()=>coverageManifest({...manifestBase,runnerHashes:{...manifestBase.runnerHashes,'agentic-rubric.js':undefined}}),/Exact coverage/);
 async function batch(guard=true){
  const scheduleRunId=randomUUID(),record=(kind,payload)=>{const row=envelope(kind,{...payload,scheduleRunId,artifactId:'sha256:'+identity.manifest.artifactSha256});store.add(row);return row.id};
  const result=await runCoverageBatch({identity,store,adapter:manifestBase.adapter,sandbox:isolation,batchCap:9,maxStudyMs:900000,record,suite:async({cases})=>({results:cases.map(c=>trial(c,2,{budget:identity.manifest.budget}))})});
  const id=record('plan',result);record('plan',{kind:'scheduled-result',completed:guard,reportIds:[id],memorySafety:{breach:guard?null:{code:'guard'},cleanup:{confirmed:true}}});
  return result;
 }
 const failed=await batch(false);assert.equal(failed.newMeasured,9);assert.equal(recoverCoverage({store,identity}).known.size,0);
 for(let n=1;n<=6;n++){
  const r=await batch();assert.equal(r.coverageReport.measured,9*n);assert.equal(r.coverageReport.complete,n===6);assert.equal(r.coverageReport.scorecard.rating,n===6?50:null);
  for(const id of r.plannedCaseIds){assert(!seen.has(id));seen.add(id)}
 }
 assert.equal(seen.size,54);assert.equal(planCoverage({store,identity,batchCap:9,remainingMs:900000}).selected.length,0);
 assert.equal(recoverCoverage({store,identity:coverageManifest({...manifestBase,revision:'d'.repeat(40)})}).known.size,0);
 }finally{store.close();await fs.rm(home,{recursive:true,force:true})}
});
test('agentic automation explicit tier requires resume and safe policy; bounded hold can protect exact 54-case cohort',async()=>{
 const home=await fs.mkdtemp(path.join(tmpdir(),'badgr-agentic-settings-'));
 try{
  assert.throws(()=>configureAutomation({home,updates:{domainTier:'agentic'}}),/Agentic rating requires/);
  assert.throws(()=>configureAutomation({home,updates:{domainTier:'agentic',domainStudy:true,domainResume:true,domainStudyPolicy:'promoted'}}),/Agentic rating requires/);
  const s=configureAutomation({home,updates:{domainTier:'agentic',domainStudy:true,domainResume:true,domainStudyPolicy:'all-completed',domainCases:9}});
  assert.equal(s.domainTier,'agentic');assert.equal(s.domainCases,9);
  const identity=coverageManifest(manifestBase),choice={manifest:identity.manifest,artifactSha:HEX,cohortId:identity.cohortId,baselineKey:HEX,expires:10000,known:9,expected:54,quality:{quickStrict:.25}};
  assert.equal(holdOpenPayload(choice,{scope:HEX,sourceDigest:HEX,now:1,studyPolicy:'all-completed'}).expected,54);
  assert.throws(()=>holdOpenPayload({...choice,expected:27},{scope:HEX,sourceDigest:HEX,now:1,studyPolicy:'all-completed'}));
 }finally{await fs.rm(home,{recursive:true,force:true})}
});
