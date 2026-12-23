import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planConfigurations,configurationScope,researchArtifactKey,selectConfiguration,bestResearchResult,bestHeldoutResearchResult} from '../../src/enhanced/config-research.js';
const GIB=2**30;
const settings={researchMode:'balanced',researchKnobs:'all',maxResearchConfigs:6,fitPolicy:'safe-fit',contextTokens:4096,maxMemoryGiB:8,binary:'llama-server'};
const hw={platform:'linux',architecture:'x64',memory:{totalBytes:16*GIB,availableBytes:12*GIB,unified:false},gpus:[{vendor:'nvidia',totalBytes:8*GIB,freeBytes:7.75*GIB,unified:false}],runtimes:{'llama.cpp-cuda':{available:true,version:'fixture build'},'llama.cpp-cpu':{available:true,version:'fixture CPU'}}};
const runtime='llama.cpp-cuda';
const model={id:'synthetic-model',format:'gguf',complete:true,weightBytes:4*GIB,shape:{architecture:'llama',layers:24,hiddenSize:2048,attentionHeads:16,kvHeads:4,keyHeadDim:128,valueHeadDim:128,contextLength:16384,vocabSize:32768}};
const help='--n-gpu-layers N\n--cache-type-k TYPE\n  allowed values: f32, f16, q8_0, q4_0\n--cache-type-v TYPE\n  allowed values: f16, q8_0, q4_0\n--flash-attn on|off|auto\n--batch-size N\n--ubatch-size N';
const plan=(options={})=>planConfigurations({model,hardware:hw,runtime,help,settings,...options});
test('native configuration research is bounded, exact, and refuses unadvertised cache options',()=>{
 const list=plan();
 assert.deepEqual(list.map(p=>p.id),['baseline','kv-q8','batch-256-128','flash-on','kv-q4','batch-512-256']);
 assert.ok(list.every(x=>x.eligible));
 assert.equal(list[1].launchConfig.cacheTypeK,'q8_0');assert.equal(list[1].launchConfig.cacheTypeV,'q8_0');
 assert.ok(list[1].fit.estimate.kvBytes<list[0].fit.estimate.kvBytes);
 assert.equal(list[2].launchConfig.microbatchSize,128);
 const limited=plan({settings:{...settings,maxResearchConfigs:3}});assert.equal(limited.length,3);
 assert.deepEqual(plan({help:help.replace('allowed values: f16, q8_0, q4_0','allowed values: f16')}).map(p=>p.id),['baseline','batch-256-128','flash-on','batch-512-256']);
 assert.deepEqual(plan({help:''}).map(p=>p.id),['baseline']);
 assert.deepEqual(plan({settings:{...settings,researchMode:'off'}}).map(p=>p.id),['baseline']);
 assert.deepEqual(plan({settings:{...settings,researchKnobs:'cache'}}).map(p=>p.id),['baseline','kv-q8','kv-q4']);
 assert.ok(plan({settings:{...settings,maxMemoryGiB:1}}).every(p=>!p.eligible));
});
test('scope separates launch knobs, runtime version, binary and fit; unchanged identity stable',()=>{
 const [base,other]=plan();
 const scope=c=>configurationScope('workload-scope',{binary:'llama-server',version:'fixture build',fitPolicy:'safe-fit',configuration:c});
 assert.notEqual(scope(base),scope(other));assert.equal(scope(base),scope({...base,label:'different label'}));
 assert.notEqual(scope(base),configurationScope('workload-scope',{binary:'alternative',version:'fixture build',fitPolicy:'safe-fit',configuration:base}));
});
test('exact completed variants and verified legacy baseline are skipped; failed variants not auto-retried',()=>{
 const sha='a'.repeat(64),baseScope='workload-scope',configurations=plan(),baseline=configurations[0];
 const legacyKey=researchArtifactKey(baseScope,sha),attempts={[legacyKey]:{status:'completed',archiveIds:['run-old']}};
 const store={get:id=>id==='run-old'?{kind:'agent',payload:{kind:'run',profileConfig:{runtimeKind:runtime,launchConfig:{...baseline.launchConfig,contextTokens:settings.contextTokens}}}}:null};
 const select=(extra={})=>selectConfiguration({configurations,baseScope,artifactSha:sha,settings,hardware:hw,runtime,attempts,store,...extra});
 const first=select();assert.equal(first.configuration.id,'kv-q8');
 attempts[first.key]={status:'completed'};
 const second=select();assert.equal(second.configuration.id,'batch-256-128');
 attempts[second.key]={status:'failed',reason:'memory safety breach'};
 assert.equal(select().configuration.id,'flash-on');
 const changed=select({settings:{...settings,binary:'other'}});
 assert.notEqual(changed.key,first.key);
});
test('quick and held-out comparisons use separate exact matching scopes',()=>{
 const attempts={a:{id:'a',status:'completed',scope:'w',benchmarkMode:'agent',strictSuccessRate:1,correctTasksPerMinute:2,heldout:{comparable:true,workloadId:'held-8',measured:8,strictSuccessRate:.75,correctTasksPerMinute:1}},
  b:{id:'b',status:'completed',scope:'cfg',workloadScope:'w',benchmarkMode:'agent',strictSuccessRate:.75,correctTasksPerMinute:8,heldout:{comparable:true,workloadId:'held-8',measured:8,strictSuccessRate:1,correctTasksPerMinute:1}},
  c:{id:'c',status:'completed',scope:'another',workloadScope:'w',benchmarkMode:'agent',strictSuccessRate:.5,correctTasksPerMinute:99,heldout:{comparable:true,workloadId:'held-12',measured:12,strictSuccessRate:1,correctTasksPerMinute:10}},
  d:{id:'d',status:'failed',workloadScope:'w',benchmarkMode:'agent',strictSuccessRate:1,correctTasksPerMinute:100}};
 assert.equal(bestResearchResult(attempts,'w','agent').id,'a');
 const groups=bestHeldoutResearchResult(attempts,'w');
 assert.equal(groups.find(g=>g.workloadId==='held-8').best.id,'b');
 assert.equal(groups.find(g=>g.workloadId==='held-12').candidates,1);
});

test('legacy acquisition-only state is superseded only with exact pinned two-cycle resume and verified lifecycle proof',async()=>{
 const {assessTerminalResearchGroup}=await import('../../src/enhanced/config-research.js');
 const {openStore,envelope}=await import('../../src/enhanced/store.js'),{mkdtempSync,rmSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const home=mkdtempSync(join(tmpdir(),'badgr-legacy-transfer-'));
 const store=await openStore(home);
 try{
  const baseScope='d'.repeat(64),sha='a'.repeat(64), legacyKey=researchArtifactKey(baseScope,sha),cfgs=plan({settings:{...settings,maxResearchConfigs:2}});
  const at=n=>new Date(Date.UTC(2026,0,1,0,n)).toISOString(),settingsNow={...settings,retention:'delete-after-test',benchmarkMode:'agent'};
  const descriptor={id:'fixture/model@rev:weights.gguf',source:'huggingface',repo:'fixture/model',revision:'f'.repeat(40),weightBytes:1000,files:[{path:'weights.gguf',sizeBytes:1000,sha256:sha}]};
  const legacy={scope:baseScope,sha256:sha,id:descriptor.id,status:'failed',reason:'Download cancelled or timed out',finishedAt:at(2),retryAt:at(17),attempt:1};
  const attempts={[legacyKey]:legacy};
  const put=(kind,payload,id,time)=>{const row=envelope(kind,payload,{id,at:time});store.add(row);return row;};
  const cat=put('catalog',{automationCatalog:true,variants:[descriptor]},'old-cat',at(0));
  const nextCat=put('catalog',{automationCatalog:true,variants:[]},'new-cat',at(20));
  const failRows=cfgs.map((cfg,i)=>{
   const scope=configurationScope(baseScope,{binary:settingsNow.binary,version:hw.runtimes[runtime].version,fitPolicy:settingsNow.fitPolicy,configuration:cfg}),key=researchArtifactKey(scope,sha),id='runtime-'+i;
   const row=put('plan',{kind:'scheduled-result',automationIdentity:key,artifactId:'sha256:'+sha,completed:false,stage:'load',reportIds:[],memorySafety:{cleanup:{attempted:true,confirmed:true},breach:{code:'telemetry_unavailable'}}},id,at(21+i*2));
   attempts[key]={status:'failed',scope,workloadScope:baseScope,configuration:cfg,sha256:sha,finishedAt:at(22+i*2),retryAt:at(35),archiveIds:[id]};
   return row;
  });
  const old=put('plan',{kind:'automation-cycle',catalogId:cat.id,runtime,benchmarkMode:'agent',startedAt:at(1),finishedAt:at(2),results:[{id:descriptor.id,status:'failed',reason:legacy.reason,resumedBytes:0,downloadedBytes:700,partialPreserved:true}]},'old-cycle',at(2));
  const resumed={id:descriptor.id,status:'failed',resumedBytes:700,downloadedBytes:300,acquisition:{allowed:true,transferBytes:300},workloadScope:baseScope,configuration:cfgs[0],archiveIds:[failRows[0].id]};
  const newer=put('plan',{kind:'automation-cycle',catalogId:nextCat.id,runtime,benchmarkMode:'agent',startedAt:at(20),finishedAt:at(22),results:[resumed]},'resumed-cycle',at(22));
  const assess=(overrides={})=>assessTerminalResearchGroup({configurations:cfgs,planVerified:true,baseScope,artifactSha:sha,settings:settingsNow,hardware:hw,runtime,attempts,store,now:Date.parse(at(40)),allowTerminalFailures:true,ownedDescriptor:descriptor,...overrides});
  const result=assess();assert.equal(result.terminal,true);assert.equal(result.reason,'all-supported-configurations-terminal-no-score');assert.equal(result.failureEvidence.length,2);assert.equal(result.supersededTransfers.length,1);assert.equal(result.supersededTransfers[0].partialCycleId,old.id);assert.equal(result.supersededTransfers[0].resumedCycleId,newer.id);assert.equal(result.supersededTransfers[0].resumedCatalogMatches,false);
  // Absent historical records, mismatched catalog SHA/revision, incomplete
  // transfer, unknown cleanup or active retry must all preserve the artifact.
  const alter=fn=>({...store,list:o=>store.list(o).map(fn)});
  const corrupt=(row,field,value)=>row.id===newer.id?{...row,payload:{...row.payload,results:[{...resumed,[field]:value}]}}:row;
  assert.equal(assess({store:{...store,list:()=>[]}}).terminal,false);
  assert.equal(assess({store:alter(r=>corrupt(r,'downloadedBytes',299))}).terminal,false);
  assert.equal(assess({store:alter(r=>corrupt(r,'archiveIds',['unproven']))}).terminal,false);
  assert.equal(assess({ownedDescriptor:{...descriptor,revision:'e'.repeat(40)}}).terminal,false);
  assert.equal(assess({now:Date.parse(at(10))}).terminal,false);
  assert.equal(assess({store:{...store,listScheduledAutomation:key=>key===legacyKey?[{payload:{completed:false}}]:store.listScheduledAutomation(key)}}).terminal,false);
  const key=failRows[1].payload.automationIdentity;
  assert.equal(assess({store:{...store,findLatestScheduledAutomation:k=>k===key?{...failRows[1],payload:{...failRows[1].payload,memorySafety:{cleanup:{attempted:true,confirmed:false}}}}:store.findLatestScheduledAutomation(k)}}).terminal,false);
 }finally{store.close();rmSync(home,{recursive:true,force:true});}
});
