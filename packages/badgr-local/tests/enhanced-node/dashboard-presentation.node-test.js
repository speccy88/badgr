import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore,envelope} from '../../src/enhanced/store.js';
import {createDashboard} from '../../src/enhanced/dashboard.js';
import {isRun,hardwareLabel,inferenceView,latestMeasuredInference,agentView,tuningView} from '../../src/enhanced/dashboard/presentation.js';
const hw={platform:'linux',architecture:'x64',cpu:{model:'Synthetic CPU'},memory:{totalBytes:8*2**30},gpus:[{name:'Synthetic GPU'}]};
const record=(kind,payload)=>({kind,payload});
test('database overview counts run records and trial records separately, including beyond history window',async()=>{
 const home=mkdtempSync(join(tmpdir(),'badgr-dashboard-counts-'));let store,dashboard;
 try{
  store=await openStore(home);
  const records=[envelope('hardware',hw),envelope('catalog',{variants:[]}),envelope('performance',{kind:'run'}),envelope('performance',{kind:'native-bench'}),envelope('agent',{kind:'run'}),...Array.from({length:1001},()=>envelope('performance',{kind:'trial'})),envelope('agent',{kind:'trial'})];
  store.ingest(records);store.close();store=null;
  dashboard=await createDashboard({dir:home,port:0});
  const data=await fetch(dashboard.url+'/api/records').then(r=>r.json());
  assert.equal(data.records.length,1000);
  assert.deepEqual(data.summary,{hardwareProfiles:1,catalogSnapshots:1,performanceRuns:2,performanceTrials:1001,agentRuns:1,agentTrials:1});
  assert.equal((await fetch(dashboard.url+'/presentation.js')).status,200);
 }finally{store?.close();await dashboard?.close();rmSync(home,{recursive:true,force:true});}
});
test('native llama mean vs MLX matched median scopes and missing metrics stay explicit',()=>{
 const llama=inferenceView(record('performance',{kind:'native-bench',model:'Synthetic model',hardware:hw,settings:{backend:'cpu',gpuLayers:0,promptTokens:512,generationTokens:128,cpuOffloadsDisabled:true},tests:[{test:'pp512',rateTokensPerSecond:200},{test:'tg128',rateTokensPerSecond:30}]}));
 assert.equal(llama.promptRate,200);assert.equal(llama.generationRate,30);assert.equal(llama.ttft,null);assert.match(llama.protocol,/mean.*pp512\/tg128/);assert.match(llama.runtime,/cpu/);assert.match(llama.hardware,/Synthetic GPU/);
 const mlx=inferenceView(record('performance',{kind:'native-mlx',mlxLmVersion:'1.0',settings:{promptTokens:512,generationTokens:128},summary:{completed:3,matchedTokenLengths:2,promptTokensPerSecond:{median:100},generationTokensPerSecond:{median:20},ttftMs:{median:15}}}));
 assert.equal(mlx.promptRate,100);assert.equal(mlx.generationRate,20);assert.equal(mlx.ttft,15);assert.match(mlx.detail,/2\/3 matched/);
 const unmatched=inferenceView(record('performance',{kind:'native-mlx',summary:{completed:3,matchedTokenLengths:0,promptTokensPerSecond:{median:99},generationTokensPerSecond:{median:99},ttftMs:{median:10}}}));
 assert.equal(unmatched.promptRate,null);assert.equal(unmatched.generationRate,null);assert.equal(unmatched.ttft,10);
});
test('measurement and framework identity, trial exclusion and held-out tuning scope',()=>{
 const http=inferenceView(record('performance',{kind:'run',model:'X',probe:{kind:'llama.cpp-cuda'},config:{contextTokens:8192},summary:{generationTokensPerSecond:{median:42},ttftMs:{median:123}}}));
 assert.equal(http.runtime,'llama.cpp-cuda');assert.equal(http.generationRate,42);assert.equal(http.promptRate,null);assert.match(http.config,/8192/);
 assert.equal(inferenceView(record('performance',{kind:'trial'})),null);assert.equal(isRun(record('agent',{kind:'trial'})),false);
 const agent=agentView(record('agent',{kind:'run',model:'X',framework:'pi-core',level:'quick',hardware:hw,summary:{correctTasksPerMinute:2,strictSuccesses:3,measured:4}}));
 assert.equal(agent.framework,'pi-core');assert.equal(agent.measured,4);assert.match(hardwareLabel(hw),/8 GiB RAM/);
 const tune=tuningView(record('tuning',{model:'X',runtimeKind:'mlx',objective:'generation-speed',recommendation:{config:{contextTokens:8192},heldOutValidated:true,baselineObjectiveScore:10,heldOutObjectiveScore:12,heldOutImproved:true}}));
 assert.equal(tune.heldOut,12);assert.equal(tune.baseline,10);assert.equal(tune.validated,true);
});

test('overview prefers latest measured generation throughput over a newer TTFT-only endpoint',()=>{
 const placeholder=record('performance',{kind:'run',model:'default_model',summary:{ttftMs:{median:50}}});
 const native=record('performance',{kind:'native-mlx',model:'Synthetic Model',summary:{matchedTokenLengths:2,generationTokensPerSecond:{median:20},promptTokensPerSecond:{median:100}}});
 const older=record('performance',{kind:'native-bench',model:'Older Model',tests:[{test:'tg128',rateTokensPerSecond:30}]});
 const trial=record('performance',{kind:'trial',model:'Excluded Trial',summary:{generationTokensPerSecond:{median:900}}});
 const chosen=latestMeasuredInference([placeholder,trial,native,older]);
 assert.equal(chosen.model,'Synthetic Model');
 assert.equal(chosen.generationRate,20);
 assert.equal(chosen.ttft,null);
 assert.equal(latestMeasuredInference([placeholder,trial]).model,'default_model');
 assert.equal(latestMeasuredInference([trial]),null);
});
