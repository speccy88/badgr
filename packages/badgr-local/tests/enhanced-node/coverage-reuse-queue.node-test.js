import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stableHash} from '../../src/enhanced/store.js';
import {hardwareProfile} from '../../src/enhanced/coverage-resume.js';
import {selectCoverageReuse,reserveCoverageReuse,settleCoverageReuse} from '../../src/enhanced/coverage-reuse-queue.js';
const X='a'.repeat(64),REV='b'.repeat(40),now=Date.parse('2031-01-01T01:00:00Z');
const files=[{path:'packages/badgr-local/src/enhanced/agent.js',sha256:X,gitBlob:REV}];
const sourceProof={protocol:'verified-git-closure-v1',commit:REV,files,closureDigest:stableHash(files)};
const runtime='llama.cpp-cpu',hardware={source:'detected',platform:'linux',release:'test',architecture:'x64',cpu:{model:'fixture',logicalCores:2},memory:{totalBytes:8000,unified:false},gpus:[],runtimes:{[runtime]:{version:'test'}}};
function fixture(){
 const settings={domainStudy:true,domainResume:true,benchmarkMode:'agent',ssdMode:'off',domainTier:'screen',contextTokens:4096,promotionMode:'heldout',promotionCases:9,promotionMinStrict:.75,promotionMinCorrectPerMinute:1,stagedStudyHours:48,domainMinutes:10,maxJobMinutes:5,researchMode:'balanced'};
 const cfg={contextTokens:4096,gpuLayers:0},scope='scope',candidate={id:'c',sha256:X,installed:false,eligible:false,reason:'No untested compatible configuration available in bounded research mode',fit:{allowed:true},variant:{revision:REV}};
 const state={attempts:{key:{status:'completed',sha256:X,workloadScope:scope,configuration:{launchConfig:cfg}}},owned:{[X]:{file:'/fictional',sha256:X}},coverageReuse:{}};
 const manifest={artifactSha256:X,revision:REV,runnerSourceProof:sourceProof,hardware:hardwareProfile(hardware,runtime),adapter:{kind:runtime},fixtureProtocol:'domain-scorecard-v1',budget:{context:4096}};
 const cohortId=stableHash(manifest);
 const summary=n=>({measured:n,infrastructureFailures:0,disabled:0,cancelled:0,timeouts:0,strictSuccessRate:1,correctTasksPerMinute:10});
 const run=(id,level,n)=>({id,kind:'agent',payload:{kind:'run',level,requestedCases:n,completedCases:n,summary:summary(n)}});
 const quick=run('q','quick',4),held=run('h','standard-heldout-screening',9),batch={id:'b',payload:{kind:'coverage-batch',cohortId,manifest}};
 const life={id:'l',at:new Date(now-60000).toISOString(),payload:{completed:true,artifactId:'sha256:'+X,memorySafety:{breach:null,cleanup:{confirmed:true},swapoutDelta:0,killRequested:false},reportIds:['q','h','b']}};
 const known=new Map([['a',{}]]),chain={known:new Set(['a']),ordered:[{payload:{batchId:'b'}}]};
 const store={findCompletedAutomation:()=>life,get:id=>({q:quick,h:held,b:batch}[id])};
 let checked=0;
 const args={settings,state,store,candidates:[candidate],scope,hardware,runtime,sourceProof,configurations:()=>[{eligible:true,launchConfig:cfg}],retained:()=>true,verifyOwned:async()=>{checked++;return true},now,remainingMs:600000,recover:()=>({known,cases:new Array(27)}),verifyChain:()=>chain};
 return {args,settings,state,candidate,life,quick,held,manifest,cohortId,checked:()=>checked};
}
test('eligible deduped owned candidate selected only on exact finalized incomplete cohort; one reservation',async()=>{
 const f=fixture(),c=await selectCoverageReuse(f.args);assert.equal(c.cohortId,f.cohortId);assert.equal(c.known,1);assert.equal(c.budgetMs,300000);assert.equal(f.checked(),1);
 const key=reserveCoverageReuse(f.state,c,now);assert.equal(key.length,64);assert.equal(await selectCoverageReuse(f.args),null);
 assert.throws(()=>reserveCoverageReuse(f.state,c,now),/reservation/);
 const settled=settleCoverageReuse(f.state,f.cohortId,{now,lifecycle:null,store:f.args.store,executed:0});assert.equal(settled.status,'backoff');assert.equal(await selectCoverageReuse(f.args),null);
});
test('no forced acquisition, expired or retention-forbidden models; exact staged expiry caps budget',async()=>{
 for(const mutate of [f=>{f.args.retained=()=>false},f=>{f.args.verifyOwned=async()=>false},f=>{f.candidate.fit.allowed=false},f=>{f.candidate.installed=true},f=>{f.args.remainingMs=40000},f=>{f.life.at=new Date(now-49*3600000).toISOString()},f=>{f.settings.domainResume=false},f=>{f.state.owned[X].deletedAt='deleted'}]){
  const f=fixture();mutate(f);assert.equal(await selectCoverageReuse(f.args),null);
 }
 const f=fixture();f.args.retained=()=>now+60000;assert.equal((await selectCoverageReuse(f.args)).budgetMs,60000);
});
test('source/driver/revision/heldout mismatch or full completion never selects; no archive shortcut',async()=>{
 for(const mutate of [f=>{f.args.sourceProof={...sourceProof,commit:'c'.repeat(40)}},f=>{f.candidate.variant.revision='c'.repeat(40)},f=>{f.held.payload.summary.strictSuccessRate=.1},f=>{f.quick.payload.summary.timeouts=1},f=>{f.args.recover=()=>({known:new Map(Array.from({length:27},(_,i)=>[i,{}])),cases:new Array(27)});f.args.verifyChain=()=>({known:new Set(Array.from({length:27},(_,i)=>i)),ordered:[{payload:{batchId:'b'}}]})},f=>{f.settings.promotionMode='off';f.life.payload.reportIds=['q','b']},f=>{f.args.verifyChain=()=>{throw Error('invalid chain')}},f=>{f.args.hardware={...hardware,release:'other'}}]){
  const f=fixture();mutate(f);assert.equal(await selectCoverageReuse(f.args),null);assert.equal(f.checked(),0);
 }
});
test('unknown cleanup terminal and bounded attempts do not retry indefinitely',async()=>{
 const f=fixture(),choice=await selectCoverageReuse(f.args);reserveCoverageReuse(f.state,choice,now);
 assert.equal(settleCoverageReuse(f.state,f.cohortId,{now,lifecycle:null,store:f.args.store}).status,'unknown-cleanup');
 assert.equal(await selectCoverageReuse(f.args),null);
 const g=fixture();g.state.coverageReuse[g.cohortId]={calls:6};assert.equal(await selectCoverageReuse(g.args),null);
});
test('all-completed permits exact finalized retained low-score quick cohort without heldout, never unmeasured',async()=>{
 const f=fixture();f.settings.domainStudyPolicy='all-completed';f.quick.payload.summary={...f.quick.payload.summary,attempted:4,strictSuccessRate:0,correctTasksPerMinute:0,timeouts:2};f.life.payload.reportIds=['q','b'];
 assert(await selectCoverageReuse(f.args));
 for(const mutate of [r=>r.quick.payload.summary.attempted=3,r=>r.quick.payload.summary.cancelled=1,r=>r.quick.payload.summary.infrastructureFailures=1,r=>r.args.verifyChain=()=>{throw Error('unfinalized')}]){const g=fixture();g.settings.domainStudyPolicy='all-completed';g.quick.payload.summary.attempted=4;mutate(g);assert.equal(await selectCoverageReuse(g.args),null);}
});
test('ranked retention-only inspection favors independently guarded Quick quality and due dispatch still obeys exact cohort/backoff',async()=>{
 const a=fixture(),b=fixture();a.settings.domainStudyPolicy='all-completed';b.settings.domainStudyPolicy='all-completed';
 const Y='e'.repeat(64);a.quick.payload.summary.attempted=4;a.quick.payload.summary.strictSuccessRate=0;a.quick.payload.summary.correctTasksPerMinute=0;b.quick.payload.summary.attempted=4;
 b.candidate.sha256=Y;b.manifest.artifactSha256=Y;b.cohortId=stableHash(b.manifest);b.life.payload.artifactId='sha256:'+Y;b.life.payload.reportIds=['bq','bh','bb'];
 a.state.attempts.second={...b.state.attempts.key,sha256:Y};a.state.owned[Y]={file:'/other',sha256:Y};a.args.candidates=[a.candidate,b.candidate];a.args.store={findCompletedAutomation:key=>key==='second'?b.life:a.life,get:id=>({q:a.quick,h:a.held,b:{id:'b',payload:{kind:'coverage-batch',cohortId:a.cohortId,manifest:a.manifest}},bq:b.quick,bh:b.held,bb:{id:'bb',payload:{kind:'coverage-batch',cohortId:b.cohortId,manifest:b.manifest}}}[id])};
 a.args.verifyChain=(_store,id)=>({known:new Set(['a']),ordered:[{payload:{batchId:id===b.cohortId?'bb':'b'}}]});
 const strongest=await selectCoverageReuse({...a.args,rankChoices:true});assert.equal(strongest.artifactSha,Y);
 a.state.coverageReuse[b.cohortId]={calls:1,nextRetryAt:now+60000};
 const held=await selectCoverageReuse({...a.args,rankChoices:true,allowBackoff:true});assert.equal(held.artifactSha,Y); // inspect only
 assert.throws(()=>reserveCoverageReuse(a.state,held,now),/reservation/);
 assert.equal(await selectCoverageReuse({...a.args,preferredCohort:b.cohortId}),null); // dispatch cannot bypass backoff
 assert.equal((await selectCoverageReuse({...a.args,rankChoices:true})).artifactSha,X);
});
